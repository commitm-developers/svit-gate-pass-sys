import { env } from "../../config/env.js";
import { sendMail } from "../../utils/mailer.js";

/**
 * Sends a 6-digit registration OTP email using the pooled Nodemailer SMTP mailer.
 */
export async function sendOtpEmail(toEmail, otp, options = {}) {
  const expiryMinutes = options.expiryMinutes ?? env.emailOtp.expiryMinutes;
  const from = options.from ?? (env.emailOtp.from || env.mail.from);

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

  return sendMail(
    { to: toEmail, subject, text, html },
    {
      ...options,
      ...(from ? { from } : {}),
    },
  );
}
