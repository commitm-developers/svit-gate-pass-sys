import nodemailer from "nodemailer";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { AppError } from "./AppError.js";
import { logger } from "./logger.js";

let cachedTransporter = null;
let cachedConfigKey = "";

function readMailConfig(overrides = {}) {
  const host = String(overrides.host ?? process.env.MAIL_HOST ?? "").trim();
  const port = Number(overrides.port ?? process.env.MAIL_PORT ?? 587);
  const user = String(overrides.user ?? process.env.MAIL_USER ?? "").trim();
  const pass = String(overrides.pass ?? process.env.MAIL_PASS ?? "");
  const from = String(overrides.from ?? process.env.MAIL_FROM ?? user).trim();

  return { host, port, user, pass, from };
}

function getTransporter(config, createTransport = nodemailer.createTransport) {
  const key = `${config.host}|${config.port}|${config.user}|${config.pass}`;
  if (
    cachedTransporter &&
    cachedConfigKey === key &&
    createTransport === nodemailer.createTransport
  ) {
    return cachedTransporter;
  }

  const transporter = createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    pool: true,
    maxConnections: 5,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });

  if (createTransport === nodemailer.createTransport) {
    cachedTransporter = transporter;
    cachedConfigKey = key;
  }

  return transporter;
}

/**
 * Resets the cached pooled transporter (primarily for tests).
 */
export function resetMailerTransport() {
  if (cachedTransporter?.close) {
    cachedTransporter.close();
  }
  cachedTransporter = null;
  cachedConfigKey = "";
}

/**
 * Sends an email via the pooled Nodemailer SMTP transport configured by MAIL_* env variables.
 * Works identically with Brevo SMTP, Gmail SMTP, Amazon SES SMTP, or any standard SMTP relay.
 */
export async function sendMail({ to, subject, text, html }, options = {}) {
  const config = readMailConfig(options);

  if (!config.host || !config.user || !config.pass) {
    throw new AppError(
      500,
      ERROR_CODES.INTERNAL_ERROR,
      "SMTP mailer is not configured. Set MAIL_HOST, MAIL_USER, and MAIL_PASS.",
    );
  }

  const transporter = getTransporter(config, options.createTransport);

  try {
    const info = await transporter.sendMail({
      from: config.from || config.user,
      to,
      subject,
      text,
      html,
    });
    logger.info({ to, subject, messageId: info?.messageId || null }, "Email sent via SMTP");
    return { messageId: info?.messageId || null };
  } catch (error) {
    logger.error({ err: error?.message, to, subject }, "SMTP email delivery failed");
    throw new AppError(502, ERROR_CODES.INTERNAL_ERROR, "Failed to send email");
  }
}
