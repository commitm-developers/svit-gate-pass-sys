import { ZodError } from "zod";
import { env } from "../config/env.js";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

// Pure function: turns any thrown value into { status, code, message, details }
export function normalizeError(error, { isProduction }) {
  if (error instanceof AppError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Invalid input",
      details: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    };
  }

  // Mongoose schema validation
  if (error?.name === "ValidationError" && error.errors) {
    return {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Invalid input",
      details: Object.values(error.errors).map((item) => ({
        path: item.path,
        message: item.message,
      })),
    };
  }

  // Mongoose bad id or wrong type, e.g. /gate-passes/abc
  if (error?.name === "CastError") {
    return {
      status: 400,
      code: ERROR_CODES.INVALID_VALUE,
      message: `Invalid value for ${error.path}`,
    };
  }

  // MongoDB unique index violation (duplicate email/username/passNo)
  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern ?? {})[0] ?? "value";
    return {
      status: 409,
      code: ERROR_CODES.DUPLICATE_VALUE,
      message: `${field} already exists`,
      details: [{ path: field, message: "already exists" }],
    };
  }

  if (error?.name === "TokenExpiredError") {
    return { status: 401, code: ERROR_CODES.TOKEN_EXPIRED, message: "Session expired" };
  }

  if (error?.name === "JsonWebTokenError" || error?.name === "NotBeforeError") {
    return { status: 401, code: ERROR_CODES.UNAUTHORIZED, message: "Invalid token" };
  }

  // Errors from express.json()
  if (error?.type === "entity.parse.failed") {
    return {
      status: 400,
      code: ERROR_CODES.INVALID_JSON,
      message: "Request body is not valid JSON",
    };
  }

  if (error?.type === "entity.too.large") {
    return {
      status: 413,
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: "Request body is too large",
    };
  }

  // Anything else is a bug: never leak internals in production
  return {
    status: 500,
    code: ERROR_CODES.INTERNAL_ERROR,
    message: isProduction ? "Something went wrong" : error?.message || "Internal server error",
  };
}

export const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const { status, code, message, details } = normalizeError(error, {
    isProduction: env.isProduction,
  });

  if (status >= 500) {
    (req.log ?? logger).error({ err: error }, "Unhandled error");
  }

  res.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
};
