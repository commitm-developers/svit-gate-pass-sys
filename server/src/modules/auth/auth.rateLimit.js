import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { AppError } from "../../utils/AppError.js";
import { createMemoryRateLimitStore, createMongoRateLimitStore } from "./rateLimit.store.js";

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function getAccountIdentifier(req) {
  const body = req.body;
  if (!body || typeof body !== "object") return "";
  const raw = body.identifier ?? body.email ?? body.username;
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

export function getIpKeys(req) {
  return [`ip:${getClientIp(req)}`];
}

export function getIpAndAccountKeys(req) {
  const keys = [`ip:${getClientIp(req)}`];
  const account = getAccountIdentifier(req);
  if (account) {
    keys.push(`acct:${account}`);
  }
  return keys;
}

function applyLimitHeaders(res, { max, count, resetAt, currentTime }) {
  const remaining = Math.max(0, max - count);
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - currentTime) / 1000));

  res.setHeader("RateLimit-Limit", String(max));
  res.setHeader("RateLimit-Remaining", String(remaining));
  res.setHeader("RateLimit-Reset", String(retryAfterSeconds));

  return { isExceeded: count > max, retryAfterSeconds };
}

/**
 * Creates a fixed-window rate limiter.
 * Supports synchronous in-memory stores and asynchronous shared stores (e.g. MongoDB).
 */
export function createRateLimiter({
  windowMs,
  max,
  message = "Too many requests. Please try again later.",
  now = () => Date.now(),
  getKeys = getIpKeys,
  store,
}) {
  const activeStore = store ?? createMemoryRateLimitStore({ windowMs, now });

  function handleEntries(entries, currentTime, res, next) {
    let worst = entries[0];
    for (const entry of entries) {
      if (entry.count > worst.count) {
        worst = entry;
      }
    }

    const { isExceeded, retryAfterSeconds } = applyLimitHeaders(res, {
      max,
      count: worst.count,
      resetAt: worst.resetAt,
      currentTime,
    });

    if (isExceeded) {
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return next(new AppError(429, ERROR_CODES.RATE_LIMITED, message));
    }

    return next();
  }

  function rateLimiter(req, res, next) {
    const currentTime = now();
    const keys = getKeys(req);
    const results = keys.map((key) => activeStore.increment(key, currentTime));

    if (results.some((r) => r && typeof r.then === "function")) {
      return Promise.all(results)
        .then((entries) => handleEntries(entries, currentTime, res, next))
        .catch(next);
    }

    return handleEntries(results, currentTime, res, next);
  }

  rateLimiter.reset = () => activeStore.reset();

  return rateLimiter;
}

function buildDefaultStore(prefix, windowMs) {
  if (env.isProduction) {
    return createMongoRateLimitStore({ prefix, windowMs });
  }
  return undefined;
}

export const loginRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.loginWindowMs,
  max: env.authRateLimit.loginMax,
  message: "Too many login attempts. Please try again later.",
  getKeys: getIpAndAccountKeys,
  store: buildDefaultStore("auth-login", env.authRateLimit.loginWindowMs),
});

export const registerRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.registerWindowMs,
  max: env.authRateLimit.registerMax,
  message: "Too many registration attempts. Please try again later.",
  getKeys: getIpKeys,
  store: buildDefaultStore("auth-register", env.authRateLimit.registerWindowMs),
});

export const forgotPasswordRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.loginWindowMs,
  max: env.authRateLimit.loginMax,
  message: "Too many password reset attempts. Please try again later.",
  getKeys: getIpAndAccountKeys,
  store: buildDefaultStore("auth-forgot", env.authRateLimit.loginWindowMs),
});

export function getUserOrIpKeys(req) {
  if (req.user?.id) {
    return [`user:${req.user.id}`];
  }
  return getIpKeys(req);
}

export const resetPasswordRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.loginWindowMs,
  max: env.authRateLimit.loginMax,
  message: "Too many password reset attempts. Please try again later.",
  getKeys: getIpKeys,
  store: buildDefaultStore("auth-reset", env.authRateLimit.loginWindowMs),
});

export const scanRateLimiter = createRateLimiter({
  windowMs: env.scanRateLimit.windowMs,
  max: env.scanRateLimit.max,
  message: "Too many scan attempts. Please slow down and try again.",
  getKeys: getUserOrIpKeys,
  store: buildDefaultStore("scan", env.scanRateLimit.windowMs),
});
