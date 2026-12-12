import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { AppError } from "../../utils/AppError.js";

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * Creates an in-memory fixed-window rate limiter keyed by Express's resolved `req.ip`.
 * Relies on Express's `trust proxy` configuration rather than reading raw forwarded headers.
 */
export function createRateLimiter({
  windowMs,
  max,
  message = "Too many requests. Please try again later.",
  now = () => Date.now(),
}) {
  const hits = new Map();

  const cleanupTimer = setInterval(() => {
    const currentTime = now();
    for (const [key, entry] of hits.entries()) {
      if (currentTime >= entry.resetAt) {
        hits.delete(key);
      }
    }
  }, windowMs);
  cleanupTimer.unref?.();

  function rateLimiter(req, res, next) {
    const currentTime = now();
    const key = getClientIp(req);
    const existing = hits.get(key);

    const entry =
      !existing || currentTime >= existing.resetAt
        ? { count: 0, resetAt: currentTime + windowMs }
        : existing;

    entry.count += 1;
    hits.set(key, entry);

    const remaining = Math.max(0, max - entry.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - currentTime) / 1000));

    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(retryAfterSeconds));

    if (entry.count > max) {
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return next(new AppError(429, ERROR_CODES.RATE_LIMITED, message));
    }

    return next();
  }

  rateLimiter.reset = () => {
    hits.clear();
  };

  return rateLimiter;
}

export const loginRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.loginWindowMs,
  max: env.authRateLimit.loginMax,
  message: "Too many login attempts. Please try again later.",
});

export const registerRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.registerWindowMs,
  max: env.authRateLimit.registerMax,
  message: "Too many registration attempts. Please try again later.",
});

export const forgotPasswordRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.loginWindowMs,
  max: env.authRateLimit.loginMax,
  message: "Too many password reset attempts. Please try again later.",
});
