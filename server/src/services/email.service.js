import { sendMail } from "../utils/mailer.js";

/**
 * Sends an email through the single pooled Nodemailer SMTP mailer (`utils/mailer.js`).
 */
export async function sendEmail({ to, subject, html, text }, options) {
  return sendMail({ to, subject, html, text }, options);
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

  return sendMail({ to, subject, html, text }, options);
}
