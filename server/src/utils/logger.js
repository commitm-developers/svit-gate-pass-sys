import pino from "pino";
import { env } from "../config/env.js";

const level = env.logLevel ?? (env.isTest ? "silent" : env.isProduction ? "info" : "debug");

export const REDACT_PATHS = Object.freeze([
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "req.body.code",
  "*.password",
  "*.passwordHash",
  "*.passwordResetTokenHash",
  "*.token",
  "*.qrToken",
  "*.resetUrl",
]);

export const logger = pino({
  level,
  // Never write secrets into logs
  redact: {
    paths: [...REDACT_PATHS],
    censor: "[redacted]",
  },
  transport:
    env.isProduction || env.isTest
      ? undefined
      : { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } },
});
