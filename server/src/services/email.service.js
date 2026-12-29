import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

/**
 * Sends an email through the configured provider ("console" or "smtp").
 * Reuses the OTP_SMTP_* Nodemailer settings for SMTP delivery.
 * Supports dependency injection of provider options and createTransport for testing.
 */
export async function sendEmail(
  { to, subject, html, text },
  {
    provider = env.email.provider,
    from = env.email.from || env.emailOtp.smtp.from || env.emailOtp.smtp.user,
    smtp = env.emailOtp.smtp,
    createTransport = nodemailer.createTransport,
  } = {},
) {
  if (provider === "console") {
    logger.info({ to, from, subject }, "Email dispatched via console provider");
    return { provider: "console", id: "console-mock" };
  }

  if (provider === "smtp") {
    const host = smtp?.host;
    const port = Number(smtp?.port);
    const user = smtp?.user;
    const pass = smtp?.pass;

    if (!user || !pass) {
      throw new AppError(
        500,
        ERROR_CODES.INTERNAL_ERROR,
        "Email SMTP provider is not configured. Please set OTP_SMTP_USER and OTP_SMTP_PASS.",
      );
    }

    const transporter = createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    try {
      const info = await transporter.sendMail({
        from: from || user,
        to,
        subject,
        html,
        text,
      });
      return { provider: "smtp", id: info?.messageId || null };
    } catch (error) {
      logger.error({ err: error?.message, to, subject }, "SMTP email delivery failed");
      throw new AppError(502, ERROR_CODES.INTERNAL_ERROR, "Failed to send email");
    }
  }

  throw new AppError(500, ERROR_CODES.INTERNAL_ERROR, `Unsupported email provider: ${provider}`);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends a password reset email containing the single-use reset link.
 */
export async function sendPasswordResetEmail({ to, name, resetUrl }, options) {
  const greeting = name ? `Hi ${name},` : "Hi,";
  const escapedGreeting = escapeHtml(greeting);
  const escapedResetUrl = escapeHtml(resetUrl);
  const subject = "Reset your SVIT Gate Pass password";
  const text = [
    greeting,
    "",
    "We received a request to reset your SVIT Gate Pass password.",
    `Reset your password using this link: ${resetUrl}`,
    "",
    "This link expires shortly and can only be used once. If you did not request a reset, you can ignore this email.",
  ].join("\n");
  const html = [
    `<p>${escapedGreeting}</p>`,
    "<p>We received a request to reset your SVIT Gate Pass password.</p>",
    `<p><a href="${escapedResetUrl}">Reset your password</a></p>`,
    "<p>This link expires shortly and can only be used once. If you did not request a reset, you can ignore this email.</p>",
  ].join("");

  return sendEmail({ to, subject, html, text }, options);
}
