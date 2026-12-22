import "dotenv/config";
import { z } from "zod";

const MONGO_URI_PATTERN = /^mongodb(\+srv)?:\/\//;
const HTTP_ORIGIN_PATTERN = /^https?:\/\/[^/\s?#]+$/i;

function isValidClientUrlList(value) {
  const origins = String(value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length > 0 && origins.every((origin) => HTTP_ORIGIN_PATTERN.test(origin));
}

// Optional numeric settings may be copied from .env.example as "KEY=".
// Treat empty as unset so the schema default applies instead of
// coercing "" to 0.
const emptyToUndefined = (value) => (value === "" ? undefined : value);

const baseSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().regex(MONGO_URI_PATTERN, "must start with mongodb:// or mongodb+srv://"),
  JWT_SECRET: z.string().min(32, "must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("1d"),
  QR_SECRET: z.string().min(32, "must be at least 32 characters"),
<<<<<<< HEAD
  CLIENT_URL: z
    .string()
    .default("http://localhost:5173")
    .refine(isValidClientUrlList, "must contain valid comma-separated http(s) origins"),
=======
  AI_SERVICE_URL: z.string().url().default("http://127.0.0.1:8000"),
  CLIENT_URL: z.string().default("http://localhost:5173"),
>>>>>>> 1d9f5ed (feat: add AI fee receipt verification)
  LOG_LEVEL: z.preprocess(
    emptyToUndefined,
    z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
  ),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  ADMIN_USERNAME: z.string().optional(),
  ADMIN_EMAIL: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  ADMIN_NAME: z.string().optional(),
  AUTH_LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  AUTH_LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  AUTH_REGISTER_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(60 * 60 * 1000),
  AUTH_REGISTER_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  SCAN_RATE_LIMIT_WINDOW_MS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(60_000),
  ),
  SCAN_RATE_LIMIT_MAX: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(60),
  ),
  PASS_EXPIRY_INTERVAL_MS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(60_000),
  ),
  PASS_OVERDUE_GRACE_MS: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int()
      .min(0)
      .default(30 * 60 * 1000),
  ),
  PASS_MAX_DURATION_MS: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int()
      .positive()
      .default(7 * 24 * 60 * 60 * 1000),
  ),
  PASS_EARLY_CHECKIN_MS: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int()
      .min(0)
      .default(60 * 60 * 1000),
  ),
  EMAIL_PROVIDER: z.preprocess(
    (value) => (value === "" || value === "resend" ? undefined : value),
    z.enum(["console", "smtp"]).default("smtp"),
  ),
  EMAIL_FROM: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  PASSWORD_RESET_TOKEN_TTL_MS: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),
  ),
  REQUIRE_PROFILE_VERIFICATION: z.preprocess(
    emptyToUndefined,
    z.enum(["true", "false"]).optional(),
  ),
  ENABLE_EMAIL_OTP: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).optional()),
  OTP_EXPIRY_MINUTES: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(5),
  ),
  OTP_MAX_ATTEMPTS: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(5)),
  OTP_RESEND_COOLDOWN_SECONDS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(60),
  ),
  OTP_SMTP_HOST: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).default("smtp.gmail.com"),
  ),
  OTP_SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(465)),
  OTP_SMTP_USER: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  OTP_SMTP_PASS: z.preprocess(emptyToUndefined, z.string().optional()),
  OTP_EMAIL_FROM: z.preprocess(emptyToUndefined, z.string().trim().optional()),
});

function isAllowedProductionOrigin(origin) {
  return (
    origin.startsWith("https://") ||
    origin.startsWith("http://localhost:") ||
    origin === "http://localhost" ||
    origin.startsWith("http://127.0.0.1:") ||
    origin === "http://127.0.0.1"
  );
}

const schema = baseSchema.superRefine((data, ctx) => {
  if (data.JWT_SECRET && data.QR_SECRET && data.JWT_SECRET === data.QR_SECRET) {
    ctx.addIssue({
      code: "custom",
      path: ["QR_SECRET"],
      message: "must be different from JWT_SECRET",
    });
  }

  if (data.NODE_ENV === "production") {
    const origins = data.CLIENT_URL.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
    const hasInvalidOrigin = origins.some((origin) => !isAllowedProductionOrigin(origin));
    if (origins.length === 0 || hasInvalidOrigin) {
      ctx.addIssue({
        code: "custom",
        path: ["CLIENT_URL"],
        message: "must use https:// origins in production (except localhost)",
      });
    }
  }
});

// Every variable the app reads. A test checks that .env.example lists all of them.
export const ENV_KEYS = Object.keys(baseSchema.shape);

function formatIssue(issue) {
  const name = issue.path.join(".");
  const isMissing = /received undefined/i.test(issue.message) || issue.message === "Required";
  return `${name}: ${isMissing ? "is required but missing" : issue.message}`;
}

// Pure function, so it can be unit tested without touching process.env
export function parseEnv(raw) {
  const result = schema.safeParse(raw);
  if (!result.success) {
    return { ok: false, errors: result.error.issues.map(formatIssue) };
  }
  return { ok: true, data: result.data };
}

const result = parseEnv(process.env);

if (!result.ok) {
  process.stderr.write(
    `Invalid environment configuration:\n${result.errors.map((e) => `  - ${e}`).join("\n")}\n`,
  );
  process.exit(1);
}

const data = result.data;

export const env = Object.freeze({
  nodeEnv: data.NODE_ENV,
  isProduction: data.NODE_ENV === "production",
  isTest: data.NODE_ENV === "test",
  port: data.PORT,
  mongodbUri: data.MONGODB_URI,
  jwtSecret: data.JWT_SECRET,
  jwtExpiresIn: data.JWT_EXPIRES_IN,
  qrSecret: data.QR_SECRET,
  aiServiceUrl: data.AI_SERVICE_URL,
  corsOrigins: data.CLIENT_URL.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  logLevel: data.LOG_LEVEL,
  cloudinary: Object.freeze({
    cloudName: data.CLOUDINARY_CLOUD_NAME || "",
    apiKey: data.CLOUDINARY_API_KEY || "",
    apiSecret: data.CLOUDINARY_API_SECRET || "",
  }),
  admin: Object.freeze({
    username: data.ADMIN_USERNAME || "",
    email: data.ADMIN_EMAIL || "",
    password: data.ADMIN_PASSWORD || "",
    name: data.ADMIN_NAME || "",
  }),
  authRateLimit: Object.freeze({
    loginWindowMs: data.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS,
    loginMax: data.AUTH_LOGIN_RATE_LIMIT_MAX,
    registerWindowMs: data.AUTH_REGISTER_RATE_LIMIT_WINDOW_MS,
    registerMax: data.AUTH_REGISTER_RATE_LIMIT_MAX,
  }),
  scanRateLimit: Object.freeze({
    windowMs: data.SCAN_RATE_LIMIT_WINDOW_MS,
    max: data.SCAN_RATE_LIMIT_MAX,
  }),
  passExpiryIntervalMs: data.PASS_EXPIRY_INTERVAL_MS,
  passOverdueGraceMs: data.PASS_OVERDUE_GRACE_MS,
  passMaxDurationMs: data.PASS_MAX_DURATION_MS,
  passEarlyCheckinMs: data.PASS_EARLY_CHECKIN_MS,
  email: Object.freeze({
    provider: data.EMAIL_PROVIDER,
    from: data.EMAIL_FROM || data.OTP_EMAIL_FROM || data.OTP_SMTP_USER || "",
  }),
  passwordResetTokenTtlMs: data.PASSWORD_RESET_TOKEN_TTL_MS,
  requireProfileVerification: data.REQUIRE_PROFILE_VERIFICATION === "true",
  enableEmailOtp: data.ENABLE_EMAIL_OTP !== "false",
  emailOtp: Object.freeze({
    expiryMinutes: data.OTP_EXPIRY_MINUTES,
    maxAttempts: data.OTP_MAX_ATTEMPTS,
    resendCooldownSeconds: data.OTP_RESEND_COOLDOWN_SECONDS,
    smtp: Object.freeze({
      host: data.OTP_SMTP_HOST,
      port: data.OTP_SMTP_PORT,
      user: data.OTP_SMTP_USER || "",
      pass: data.OTP_SMTP_PASS || "",
      from: data.OTP_EMAIL_FROM || data.OTP_SMTP_USER || "",
    }),
  }),
});
