import nodemailer from "nodemailer";
import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { AppError } from "../../utils/AppError.js";

function getSmtpConfig(overrides = {}) {
  const host = overrides.host ?? env.emailOtp.smtp.host;
  const port = Number(overrides.port ?? env.emailOtp.smtp.port);
  const user = overrides.user ?? env.emailOtp.smtp.user;
  const pass = overrides.pass ?? env.emailOtp.smtp.pass;
  const from = overrides.from ?? (env.emailOtp.smtp.from || user);
  const expiryMinutes = overrides.expiryMinutes ?? env.emailOtp.expiryMinutes;
  return { host, port, user, pass, from, expiryMinutes };
}

/**
 * Sends a 6-digit registration OTP email using Nodemailer (Gmail SMTP).
 * Isolated to the email-otp module so existing email.service.js flows stay untouched.
 */
export async function sendOtpEmail(toEmail, otp, options = {}) {
  const { host, port, user, pass, from, expiryMinutes } = getSmtpConfig(options);

  if (!user || !pass) {
    throw new AppError(
      500,
      ERROR_CODES.INTERNAL_ERROR,
      "OTP SMTP is not configured. Please set OTP_SMTP_USER and OTP_SMTP_PASS.",
    );
  }

  const createTransport = options.createTransport ?? nodemailer.createTransport;
  const transporter = createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  const subject = "Verify your SVIT Gate Pass email";
  const text = [
    "Hi,",
    "",
    `Your SVIT Gate Pass verification code is: ${otp}`,
    "",
    `This code expires in ${expiryMinutes} minutes. If you did not create an account, you can ignore this email.`,
  ].join("\n");
  const html = [
    "<p>Hi,</p>",
    `<p>Your SVIT Gate Pass verification code is: <strong style="font-size:20px;letter-spacing:4px;">${otp}</strong></p>`,
    `<p>This code expires in ${expiryMinutes} minutes. If you did not create an account, you can ignore this email.</p>`,
  ].join("");

  return transporter.sendMail({
    from,
    to: toEmail,
    subject,
    text,
    html,
  });
}
