import { env } from "../config/env.js";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

const RESEND_API_URL = "https://api.resend.com/emails";

/**
 * Sends an email through the configured provider ("console" or "resend").
 * Supports dependency injection of provider options and fetch for testing.
 */
export async function sendEmail(
  { to, subject, html, text },
  {
    provider = env.email.provider,
    apiKey = env.email.resendApiKey,
    from = env.email.from,
    fetchImpl = globalThis.fetch,
  } = {},
) {
  if (provider === "console") {
    logger.info({ to, from, subject }, "Email dispatched via console provider");
    return { provider: "console", id: "console-mock" };
  }

  if (provider === "resend") {
    if (!apiKey) {
      throw new AppError(500, ERROR_CODES.INTERNAL_ERROR, "Email provider is not configured");
    }

    const response = await fetchImpl(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      logger.error({ status: response.status, errorText }, "Resend email delivery failed");
      throw new AppError(502, ERROR_CODES.INTERNAL_ERROR, "Failed to send email");
    }

    const payload = await response.json().catch(() => ({}));
    return { provider: "resend", id: payload?.id || null };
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
