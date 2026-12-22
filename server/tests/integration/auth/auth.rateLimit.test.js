import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import request from "supertest";

vi.mock("../../../src/modules/email-otp/emailOtp.mailer.js", () => ({
  sendOtpEmail: vi.fn().mockResolvedValue({ messageId: "mock-otp-id" }),
}));
import app from "../../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../../src/config/database.js";
import { env } from "../../../src/config/env.js";
import { ROLES } from "../../../src/constants/roles.js";
import {
  createRateLimiter,
  getIpAndAccountKeys,
  loginRateLimiter,
  registerRateLimiter,
} from "../../../src/modules/auth/auth.rateLimit.js";
import { RateLimitEntry } from "../../../src/modules/auth/rateLimit.model.js";
import { createMongoRateLimitStore } from "../../../src/modules/auth/rateLimit.store.js";
import { BCRYPT_SALT_ROUNDS } from "../../../src/modules/auth/auth.service.js";
import { User } from "../../../src/modules/auth/user.model.js";

describe("Auth rate limiting", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 60_000);

  beforeEach(() => {
    loginRateLimiter.reset();
    registerRateLimiter.reset();
  });

  afterEach(async () => {
    vi.useRealTimers();
    await Promise.all([User.deleteMany({}), RateLimitEntry.deleteMany({})]);
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it("allows login requests within limit and returns 429 with standard error shape when exceeded", async () => {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    await User.create({
      username: "ratelimit_user",
      email: "ratelimit@svit.edu.in",
      passwordHash,
      role: ROLES.STUDENT,
      isActive: true,
      isEmailVerified: true,
    });

    for (let i = 0; i < env.authRateLimit.loginMax; i += 1) {
      const res = await request(app).post("/api/v1/auth/login").send({
        identifier: "ratelimit_user",
        password: "WrongPassword1",
      });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app).post("/api/v1/auth/login").send({
      identifier: "ratelimit_user",
      password: "Password123",
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many login attempts. Please try again later.",
      },
    });
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it(
    "allows registration requests within limit and returns 429 with standard error shape when exceeded",
    async () => {
      for (let i = 0; i < env.authRateLimit.registerMax; i += 1) {
        const res = await request(app)
          .post("/api/v1/auth/register")
          .send({
            username: `reg_user_${i}`,
            email: `reg_user_${i}@svit.edu.in`,
            password: "Password123",
          });
        expect(res.status).toBe(201);
      }

      const blocked = await request(app).post("/api/v1/auth/register").send({
        username: "reg_user_extra",
        email: "reg_user_extra@svit.edu.in",
        password: "Password123",
      });

      expect(blocked.status).toBe(429);
      expect(blocked.body).toEqual({
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many registration attempts. Please try again later.",
        },
      });
      expect(blocked.headers["retry-after"]).toBeDefined();
    },
    20_000,
  );

  it("resets rate limits after the configured window elapses", async () => {
    vi.useFakeTimers({ now: 1_700_000_000_000, toFake: ["Date"] });

    for (let i = 0; i < env.authRateLimit.loginMax; i += 1) {
      const res = await request(app).post("/api/v1/auth/login").send({
        identifier: "missing_user",
        password: "Password123",
      });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app).post("/api/v1/auth/login").send({
      identifier: "missing_user",
      password: "Password123",
    });
    expect(blocked.status).toBe(429);

    vi.advanceTimersByTime(env.authRateLimit.loginWindowMs);

    const afterWindow = await request(app).post("/api/v1/auth/login").send({
      identifier: "missing_user",
      password: "Password123",
    });
    expect(afterWindow.status).toBe(401);
  });

  it("shares rate-limit counters across multiple limiter instances via MongoDB store", async () => {
    const storeA = createMongoRateLimitStore({ prefix: "shared-login", windowMs: 60_000 });
    const storeB = createMongoRateLimitStore({ prefix: "shared-login", windowMs: 60_000 });

    const instanceA = createRateLimiter({
      windowMs: 60_000,
      max: 2,
      getKeys: getIpAndAccountKeys,
      store: storeA,
    });
    const instanceB = createRateLimiter({
      windowMs: 60_000,
      max: 2,
      getKeys: getIpAndAccountKeys,
      store: storeB,
    });

    const makeRes = () => ({ setHeader: vi.fn() });

    const nextA = vi.fn();
    await instanceA({ ip: "10.0.0.1", body: { identifier: "shared_acct" } }, makeRes(), nextA);
    expect(nextA).toHaveBeenCalledWith();

    const nextB = vi.fn();
    await instanceB({ ip: "10.0.0.2", body: { identifier: "shared_acct" } }, makeRes(), nextB);
    expect(nextB).toHaveBeenCalledWith();

    // 3rd attempt on instanceA from yet another IP is blocked because shared_acct hit 2
    const nextBlocked = vi.fn();
    await instanceA(
      { ip: "10.0.0.3", body: { identifier: "shared_acct" } },
      makeRes(),
      nextBlocked,
    );
    expect(nextBlocked.mock.calls[0][0].status).toBe(429);
    expect(nextBlocked.mock.calls[0][0].code).toBe("RATE_LIMITED");
  });
});
