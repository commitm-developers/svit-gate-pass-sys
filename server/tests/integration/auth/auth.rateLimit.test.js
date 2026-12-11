import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import request from "supertest";
import app from "../../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../../src/config/database.js";
import { env } from "../../../src/config/env.js";
import { ROLES } from "../../../src/constants/roles.js";
import { loginRateLimiter, registerRateLimiter } from "../../../src/modules/auth/auth.rateLimit.js";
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
    await User.deleteMany({});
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

  it("allows registration requests within limit and returns 429 with standard error shape when exceeded", async () => {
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
  });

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
});
