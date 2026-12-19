import cors from "cors";
import { env } from "./env.js";
import { AppError } from "../utils/AppError.js";
import { ERROR_CODES } from "../constants/errorCodes.js";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getHeaderOrigin(headerValue) {
  if (!headerValue || typeof headerValue !== "string") return null;
  try {
    return new URL(headerValue).origin;
  } catch {
    return null;
  }
}

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new AppError(403, ERROR_CODES.CORS_NOT_ALLOWED, "Origin not allowed"));
  },
  credentials: true, // needed for httpOnly cookie auth
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600,
});

// Defense-in-depth CSRF guard for cookie-authenticated mutations
// (especially when SameSite=None is active in cross-site production).
export function verifyRequestOrigin(req, _res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const originHeader = req.headers.origin;
  if (originHeader) {
    if (!env.corsOrigins.includes(originHeader)) {
      return next(new AppError(403, ERROR_CODES.CORS_NOT_ALLOWED, "Origin not allowed"));
    }
    return next();
  }

  const refererOrigin = getHeaderOrigin(req.headers.referer);
  if (refererOrigin && !env.corsOrigins.includes(refererOrigin)) {
    return next(new AppError(403, ERROR_CODES.CORS_NOT_ALLOWED, "Origin not allowed"));
  }

  return next();
}
