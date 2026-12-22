import { Writable } from "node:stream";
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import pino from "pino";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import { scanRateLimiter } from "../../src/modules/auth/auth.rateLimit.js";
import { AUTH_COOKIE_NAME } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { REDACT_PATHS } from "../../src/utils/logger.js";

describe("Security hardening (QA-03)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await scanRateLimiter.reset();
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createUserCookie(overrides = {}) {
    const user = await User.create({
      username: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      email: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@svit.edu.in`,
      passwordHash: "test-hash-not-a-real-hash",
      name: "Guard Test",
      role: ROLES.SECURITY,
      isActive: true,
      isEmailVerified: true,
      ...overrides,
    });

    const token = jwt.sign(
      { sub: user.id, role: user.role, tokenVersion: user.tokenVersion ?? 0 },
      env.jwtSecret,
      { algorithm: "HS256", expiresIn: env.jwtExpiresIn },
    );
    return { user, cookie: `${AUTH_COOKIE_NAME}=${token}` };
  }

  it("rate-limits scan endpoints and returns 429 RATE_LIMITED with Retry-After", async () => {
    const guard = await createUserCookie();

    // Exhaust the configured scan limit (default 60/min in tests).
    for (let i = 0; i < env.scanRateLimit.max; i += 1) {
      await request(app)
        .post("/api/v1/gate-passes/verify")
        .set("Cookie", guard.cookie)
        .send({ code: "not-a-valid-token" });
    }

    const blocked = await request(app)
      .post("/api/v1/gate-passes/verify")
      .set("Cookie", guard.cookie)
      .send({ code: "not-a-valid-token" });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe(ERROR_CODES.RATE_LIMITED);
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it("rejects state-changing requests with a disallowed Origin or Referer header", async () => {
    const badOrigin = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", "https://evil.example")
      .send({});
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe(ERROR_CODES.CORS_NOT_ALLOWED);

    const badReferer = await request(app)
      .post("/api/v1/auth/logout")
      .set("Referer", "https://evil.example/attack")
      .send({});
    expect(badReferer.status).toBe(403);
    expect(badReferer.body.error.code).toBe(ERROR_CODES.CORS_NOT_ALLOWED);

    const allowedOrigin = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", env.corsOrigins[0])
      .send({});
    expect(allowedOrigin.status).toBe(200);
  });

  it("rejects auth cookies signed with a non-HS256 algorithm", async () => {
    const guard = await createUserCookie();
    const hs384Token = jwt.sign(
      { sub: guard.user.id, role: guard.user.role, tokenVersion: 0 },
      env.jwtSecret,
      { algorithm: "HS384", expiresIn: "1h" },
    );

    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${hs384Token}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("redacts sensitive tokens, reset links, and scan codes in Pino logs", () => {
    const lines = [];
    const sink = new Writable({
      write(chunk, _enc, cb) {
        lines.push(chunk.toString("utf8"));
        cb();
      },
    });
    const testLogger = pino({ redact: { paths: [...REDACT_PATHS], censor: "[redacted]" } }, sink);

    testLogger.info({
      req: { headers: { cookie: "token=secret" }, body: { code: "qr-scan-secret" } },
      payload: {
        qrToken: "qr-jwt-secret",
        resetUrl: "https://app.example/reset?token=raw-reset",
        passwordResetTokenHash: "sha256-reset-hash",
      },
    });

    const output = lines.join("");
    expect(output).not.toContain("token=secret");
    expect(output).not.toContain("qr-scan-secret");
    expect(output).not.toContain("qr-jwt-secret");
    expect(output).not.toContain("raw-reset");
    expect(output).not.toContain("sha256-reset-hash");
    expect(output).toContain("[redacted]");
  });
});
