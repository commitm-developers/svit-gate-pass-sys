import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "../auth/user.model.js";
import { sendOtpEmail } from "./emailOtp.mailer.js";
import { EmailOtp } from "./emailOtp.model.js";

const GENERIC_RESEND_MESSAGE =
  "If an unverified account exists for that email, a verification code has been sent.";

export function hashOtp(otp) {
  return crypto.createHash("sha256").update(String(otp)).digest("hex");
}

export function generateOtp() {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function hashesMatch(providedHash, storedHash) {
  const a = Buffer.from(providedHash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function normalizeEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

/**
 * Generates, hashes, stores, and emails a 6-digit OTP for the given address.
 * When `pendingUser` is supplied (during registration), the hashed signup payload
 * is stored temporarily until the OTP is verified — no `User` document is created yet.
 */
export async function sendOtp(rawEmail, { pendingUser, now = Date.now(), emailOptions } = {}) {
  const email = normalizeEmail(rawEmail);
  const otp = generateOtp();
  const otpHash = hashOtp(otp);
  const expiryMinutes = env.emailOtp.expiryMinutes;
  const expiresAt = new Date(now + expiryMinutes * 60 * 1000);
  const lastSentAt = new Date(now);

  const updateFields = {
    otpHash,
    attempts: 0,
    expiresAt,
    lastSentAt,
    ...(pendingUser !== undefined ? { pendingUser } : {}),
  };

  await EmailOtp.findOneAndUpdate(
    { email },
    { $set: updateFields },
    { upsert: true, returnDocument: "after" },
  );

  await sendOtpEmail(email, otp, { expiryMinutes, ...emailOptions });

  return {
    message: "Verification code sent to your email.",
    expiresInMinutes: expiryMinutes,
  };
}

/**
 * Public resend endpoint handler.
 * Works for pending registrations (not yet in `User`) as well as legacy unverified users.
 * Avoids revealing whether an account exists, and enforces a per-email resend cooldown.
 */
export async function requestOtp(rawEmail, { now = Date.now(), emailOptions } = {}) {
  const email = normalizeEmail(rawEmail);
  const [user, existing] = await Promise.all([
    User.findOne({ email }).select("email isEmailVerified").lean(),
    EmailOtp.findOne({ email }).select("lastSentAt pendingUser").lean(),
  ]);

  if (user?.isEmailVerified) {
    return { message: GENERIC_RESEND_MESSAGE };
  }

  const hasPendingSignup = Boolean(existing?.pendingUser);
  const hasUnverifiedUser = Boolean(user && !user.isEmailVerified);
  if (!hasPendingSignup && !hasUnverifiedUser) {
    return { message: GENERIC_RESEND_MESSAGE };
  }

  const cooldownMs = env.emailOtp.resendCooldownSeconds * 1000;
  if (existing?.lastSentAt && now - new Date(existing.lastSentAt).getTime() < cooldownMs) {
    throw new AppError(429, ERROR_CODES.RATE_LIMITED, "Please wait before requesting another OTP.");
  }

  await sendOtp(email, { now, emailOptions });
  return { message: GENERIC_RESEND_MESSAGE };
}

/**
 * Verifies a 6-digit OTP against its stored SHA-256 hash, enforcing expiry and max attempts.
 * Creates the actual `User` document ONLY once the OTP is verified.
 */
export async function verifyOtp({ email: rawEmail, otp }, { now = Date.now() } = {}) {
  const email = normalizeEmail(rawEmail);
  const record = await EmailOtp.findOne({ email });

  if (!record || record.expiresAt.getTime() <= now) {
    if (record) {
      await EmailOtp.deleteOne({ _id: record._id });
    }
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "OTP is invalid or has expired");
  }

  const maxAttempts = env.emailOtp.maxAttempts;
  if (record.attempts >= maxAttempts) {
    await EmailOtp.deleteOne({ _id: record._id });
    throw new AppError(
      429,
      ERROR_CODES.RATE_LIMITED,
      "Maximum verification attempts exceeded. Please request a new OTP.",
    );
  }

  const providedHash = hashOtp(otp);
  if (!hashesMatch(providedHash, record.otpHash)) {
    const updated = await EmailOtp.findOneAndUpdate(
      { _id: record._id },
      { $inc: { attempts: 1 } },
      { returnDocument: "after" },
    );
    if (!updated || updated.attempts >= maxAttempts) {
      await EmailOtp.deleteOne({ _id: record._id });
      throw new AppError(
        429,
        ERROR_CODES.RATE_LIMITED,
        "Maximum verification attempts exceeded. Please request a new OTP.",
      );
    }
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "Invalid OTP. Please try again.");
  }

  if (record.pendingUser) {
    const { username, name, passwordHash } = record.pendingUser;
    const existing = await User.findOne({ $or: [{ email }, { username }] })
      .select("email username")
      .lean();

    if (existing) {
      await EmailOtp.deleteOne({ _id: record._id });
      if (existing.email === email) {
        throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Email already exists", [
          { path: "email", message: "Email already exists" },
        ]);
      }
      throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Username already exists", [
        { path: "username", message: "Username already exists" },
      ]);
    }

    try {
      await User.create({
        username,
        email,
        name: name || "",
        passwordHash,
        role: ROLES.STUDENT,
        isActive: true,
        isEmailVerified: true,
      });
    } catch (error) {
      await EmailOtp.deleteOne({ _id: record._id });
      if (error?.code === 11000) {
        const field = error?.keyPattern?.email ? "email" : "username";
        const message = field === "email" ? "Email already exists" : "Username already exists";
        throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, message, [{ path: field, message }]);
      }
      throw error;
    }
  } else {
    await User.updateOne({ email }, { $set: { isEmailVerified: true } });
  }

  await EmailOtp.deleteOne({ _id: record._id });

  return {
    verified: true,
    message: "Email verified! You can now log in.",
  };
}
