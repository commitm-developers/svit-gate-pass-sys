import pino from "pino";
import { env } from "../config/env.js";

const level = env.logLevel ?? (env.isTest ? "silent" : env.isProduction ? "info" : "debug");

export const logger = pino({
  level,
  // Never write secrets into logs
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'res.headers["set-cookie"]',
      "*.password",
      "*.passwordHash",
      "*.token",
    ],
    censor: "[redacted]",
  },
  transport:
    env.isProduction || env.isTest
      ? undefined
      : { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } },
});
