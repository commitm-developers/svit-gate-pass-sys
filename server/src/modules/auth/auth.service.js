import crypto from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { sendPasswordResetEmail } from "../../services/email.service.js";
import { AppError } from "../../utils/AppError.js";
import { sendOtp } from "../email-otp/emailOtp.service.js";
import { User } from "./user.model.js";

export const BCRYPT_SALT_ROUNDS = 10;
export const AUTH_COOKIE_NAME = "token";
export const JWT_ALGORITHM = "HS256";

let dummyPasswordHashPromise;
function getDummyPasswordHash() {
  if (!dummyPasswordHashPromise) {
    dummyPasswordHashPromise = bcrypt.hash(
      crypto.randomBytes(24).toString("hex"),
      BCRYPT_SALT_ROUNDS,
    );
  }
  return dummyPasswordHashPromise;
}

const DURATION_MULTIPLIERS_MS = Object.freeze({
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
});
const DEFAULT_COOKIE_MAX_AGE_MS = DURATION_MULTIPLIERS_MS.d;

export function parseExpiresInMs(expiresIn = env.jwtExpiresIn) {
  if (typeof expiresIn === "number" && Number.isFinite(expiresIn) && expiresIn > 0) {
    return expiresIn * 1000;
  }

  const match = /^(\d+)([smhd])$/.exec(String(expiresIn).trim());
  if (!match) {
    return DEFAULT_COOKIE_MAX_AGE_MS;
  }

  const [, amount, unit] = match;
  return Number(amount) * DURATION_MULTIPLIERS_MS[unit];
}

export function getAuthCookieOptions({ isProduction = env.isProduction, maxAge } = {}) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: maxAge ?? parseExpiresInMs(),
  };
}

export function clearAuthCookie(res) {
  const { maxAge, ...options } = getAuthCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, options);
}

export function issueSession(user) {
  const tokenVersion = user.tokenVersion ?? 0;
  const token = jwt.sign({ sub: user.id, role: user.role, tokenVersion }, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.jwtExpiresIn,
  });

  return { user: user.toJSON(), token };
}

export async function registerStudent({ username, email, password, name }) {
  const existing = await User.findOne({ $or: [{ email }, { username }] })
    .select("email username")
    .lean();

  if (existing) {
    if (existing.email === email) {
      throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Email already exists", [
        { path: "email", message: "Email already exists" },
      ]);
    }

    throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Username already exists", [
      { path: "username", message: "Username already exists" },
    ]);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  if (env.enableEmailOtp) {
    await sendOtp(email, {
      pendingUser: {
        username,
        name: name ?? "",
        passwordHash,
        role: ROLES.STUDENT,
      },
    });
    return { requiresEmailVerification: true, email };
  }

  const user = await User.create({
    username,
    email,
    passwordHash,
    ...(name !== undefined ? { name } : {}),
    role: ROLES.STUDENT,
  });

  return issueSession(user);
}

export async function loginUser({ identifier, password }) {
  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  }).select("+passwordHash");

  if (!user) {
    await bcrypt.compare(password, await getDummyPasswordHash());
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, "Invalid credentials");
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, "Invalid credentials");
  }

  if (!user.isActive) {
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      "Account is inactive. Please contact an administrator.",
    );
  }

  if (env.enableEmailOtp && user.role === ROLES.STUDENT && !user.isEmailVerified) {
    throw new AppError(
      403,
      ERROR_CODES.EMAIL_NOT_VERIFIED,
      "Please verify your email before logging in",
    );
  }

  return issueSession(user);
}

export async function revokeSessionsForToken(token) {
  if (!token || typeof token !== "string") return;
  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: [JWT_ALGORITHM] });
    if (!decoded?.sub) return;
    const tokenVersion = decoded.tokenVersion ?? 0;
    await User.findOneAndUpdate(
      {
        _id: decoded.sub,
        $or: [
          { tokenVersion },
          ...(tokenVersion === 0 ? [{ tokenVersion: { $exists: false } }] : []),
        ],
      },
      { $inc: { tokenVersion: 1 } },
    );
  } catch {
    // Ignore invalid or expired tokens during logout so cookie clearing always succeeds.
  }
}

function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";

export async function requestPasswordReset({ email }) {
  const user = await User.findOne({ email });
  if (user && user.isActive) {
    const rawToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetTokenHash = hashResetToken(rawToken);
    user.passwordResetExpiresAt = new Date(Date.now() + env.passwordResetTokenTtlMs);
    await user.save();

    const baseUrl = (env.corsOrigins[0] || "http://localhost:5173").replace(/\/+$/, "");
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl });
  }

  return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
}

export async function resetPassword({ token, password }) {
  const tokenHash = hashResetToken(token);
  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const updatedUser = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isActive: true,
    },
    {
      $set: { passwordHash },
      $inc: { tokenVersion: 1 },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
    },
    { returnDocument: "after" },
  );

  if (!updatedUser) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "Invalid or expired password reset token");
  }

  return { message: "Password has been reset successfully." };
}
