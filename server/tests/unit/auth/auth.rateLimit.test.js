import { describe, it, expect, vi } from "vitest";
import { env } from "../../../src/config/env.js";
import { ERROR_CODES } from "../../../src/constants/errorCodes.js";
import { createRateLimiter } from "../../../src/modules/auth/auth.rateLimit.js";
import { AppError } from "../../../src/utils/AppError.js";

function createMockRes() {
  const headers = {};
  return {
    headers,
    setHeader(name, value) {
      headers[name] = value;
    },
  };
}

describe("createRateLimiter", () => {
  it("loads default authRateLimit configuration values", () => {
    expect(env.authRateLimit).toEqual({
      loginWindowMs: 900_000,
      loginMax: 10,
      registerWindowMs: 3_600_000,
      registerMax: 5,
    });
  });

  it("allows requests within the configured limit and sets rate-limit headers", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
    const req = { ip: "203.0.113.10" };

    const res1 = createMockRes();
    const next1 = vi.fn();
    limiter(req, res1, next1);
    expect(next1).toHaveBeenCalledWith();
    expect(res1.headers["RateLimit-Limit"]).toBe("2");
    expect(res1.headers["RateLimit-Remaining"]).toBe("1");

    const res2 = createMockRes();
    const next2 = vi.fn();
    limiter(req, res2, next2);
    expect(next2).toHaveBeenCalledWith();
    expect(res2.headers["RateLimit-Remaining"]).toBe("0");
  });

  it("passes a 429 AppError when requests exceed the limit", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      message: "Too many attempts",
    });
    const req = { ip: "203.0.113.20" };

    limiter(req, createMockRes(), vi.fn());

    const res2 = createMockRes();
    const next2 = vi.fn();
    limiter(req, res2, next2);

    const err = next2.mock.calls[0][0];
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(429);
    expect(err.code).toBe(ERROR_CODES.RATE_LIMITED);
    expect(err.message).toBe("Too many attempts");
    expect(res2.headers["Retry-After"]).toBe("60");
  });

  it("resets the counter after the configured window elapses", () => {
    let currentTime = 1_000_000;
    const limiter = createRateLimiter({
      windowMs: 10_000,
      max: 1,
      now: () => currentTime,
    });
    const req = { ip: "203.0.113.30" };

    const next1 = vi.fn();
    limiter(req, createMockRes(), next1);
    expect(next1).toHaveBeenCalledWith();

    const nextBlocked = vi.fn();
    limiter(req, createMockRes(), nextBlocked);
    expect(nextBlocked.mock.calls[0][0]).toBeInstanceOf(AppError);

    currentTime += 10_000;
    const nextAfterReset = vi.fn();
    limiter(req, createMockRes(), nextAfterReset);
    expect(nextAfterReset).toHaveBeenCalledWith();
  });

  it("keys by req.ip rather than trusting arbitrary x-forwarded-for headers", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 1 });

    const next1 = vi.fn();
    limiter(
      { ip: "198.51.100.5", headers: { "x-forwarded-for": "1.1.1.1" } },
      createMockRes(),
      next1,
    );
    expect(next1).toHaveBeenCalledWith();

    const next2 = vi.fn();
    limiter(
      { ip: "198.51.100.5", headers: { "x-forwarded-for": "2.2.2.2" } },
      createMockRes(),
      next2,
    );
    expect(next2.mock.calls[0][0]).toBeInstanceOf(AppError);
    expect(next2.mock.calls[0][0].status).toBe(429);
  });
});
