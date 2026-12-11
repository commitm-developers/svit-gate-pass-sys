import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "./user.model.js";

export const BCRYPT_SALT_ROUNDS = 10;
export const AUTH_COOKIE_NAME = "token";

// Hash of a throwaway string, used only to spend the same bcrypt
// time when a login identifier does not exist (timing equalization).
const DUMMY_PASSWORD_HASH = "$2b$10$J6Eabkv8svwWWKjTIRyPWOfwvMA0XJUnZO81OO3TTrWv5Cz/BJKYe";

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

  const user = await User.create({
    username,
    email,
    passwordHash,
    ...(name !== undefined ? { name } : {}),
    role: ROLES.STUDENT,
  });

  return user.toJSON();
}

export async function loginUser({ identifier, password }) {
  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  }).select("+passwordHash");

  // Always run a bcrypt compare (against a dummy hash when the
  // identifier is unknown) so responses do not reveal whether an
  // account exists through timing.
  const isPasswordValid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !isPasswordValid) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, "Invalid credentials");
  }

  if (!user.isActive) {
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      "Account is inactive. Please contact an administrator.",
    );
  }

  const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

  return { user: user.toJSON(), token };
}
