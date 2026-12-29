import { env } from "../../config/env.js";
import { createRateLimiter, getIpAndAccountKeys } from "../auth/auth.rateLimit.js";
import { createMongoRateLimitStore } from "../auth/rateLimit.store.js";

function buildStore(prefix, windowMs) {
  if (env.isProduction) {
    return createMongoRateLimitStore({ prefix, windowMs });
  }
  return undefined;
}

export const sendOtpRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.loginWindowMs,
  max: env.authRateLimit.loginMax,
  message: "Too many OTP requests. Please try again later.",
  getKeys: getIpAndAccountKeys,
  store: buildStore("email-otp-send", env.authRateLimit.loginWindowMs),
});

export const verifyOtpRateLimiter = createRateLimiter({
  windowMs: env.authRateLimit.loginWindowMs,
  max: env.authRateLimit.loginMax,
  message: "Too many OTP verification attempts. Please try again later.",
  getKeys: getIpAndAccountKeys,
  store: buildStore("email-otp-verify", env.authRateLimit.loginWindowMs),
});
