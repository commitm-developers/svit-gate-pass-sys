import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";

const sendOtpEmailMock = vi.fn().mockResolvedValue({ messageId: "mock-otp-msg-id" });

vi.mock("../../src/modules/email-otp/emailOtp.mailer.js", () => ({
  sendOtpEmail: sendOtpEmailMock,
}));

function extractOtpFromLastEmail() {
  const lastCall = sendOtpEmailMock.mock.calls.at(-1);
  expect(lastCall).toBeDefined();
  const otp = lastCall[1];
  expect(otp).toMatch(/^\d{6}$/);
  return otp;
}

describe("Email OTP verification flow", () => {
  let mongoServer;
  let originalEnableEmailOtp;
  let originalOtpMaxAttempts;
  let originalOtpCooldown;

  beforeAll(async () => {
    originalEnableEmailOtp = process.env.ENABLE_EMAIL_OTP;
    originalOtpMaxAttempts = process.env.OTP_MAX_ATTEMPTS;
    originalOtpCooldown = process.env.OTP_RESEND_COOLDOWN_SECONDS;
    mongoServer = await MongoMemoryServer.create();
  }, 60_000);

  afterAll(async () => {
    if (originalEnableEmailOtp === undefined) {
      delete process.env.ENABLE_EMAIL_OTP;
    } else {
      process.env.ENABLE_EMAIL_OTP = originalEnableEmailOtp;
    }
    if (originalOtpMaxAttempts === undefined) {
      delete process.env.OTP_MAX_ATTEMPTS;
    } else {
      process.env.OTP_MAX_ATTEMPTS = originalOtpMaxAttempts;
    }
    if (originalOtpCooldown === undefined) {
      delete process.env.OTP_RESEND_COOLDOWN_SECONDS;
    } else {
      process.env.OTP_RESEND_COOLDOWN_SECONDS = originalOtpCooldown;
    }
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function loadAppWithFlag(enabled) {
    vi.resetModules();
    process.env.ENABLE_EMAIL_OTP = enabled ? "true" : "false";
    process.env.OTP_MAX_ATTEMPTS = "3";
    process.env.OTP_RESEND_COOLDOWN_SECONDS = "60";

    const [
      { default: app },
      { connectDatabase, disconnectDatabase },
      authModels,
      otpModels,
      authRateLimit,
      otpRateLimit,
    ] = await Promise.all([
      import("../../src/app.js"),
      import("../../src/config/database.js"),
      import("../../src/modules/auth/user.model.js"),
      import("../../src/modules/email-otp/emailOtp.model.js"),
      import("../../src/modules/auth/auth.rateLimit.js"),
      import("../../src/modules/email-otp/emailOtp.rateLimit.js"),
    ]);

    await connectDatabase(mongoServer.getUri());
    await authModels.User.syncIndexes();
    await otpModels.EmailOtp.syncIndexes();

    return {
      app,
      disconnectDatabase,
      User: authModels.User,
      EmailOtp: otpModels.EmailOtp,
      resetLimiters: () => {
        authRateLimit.registerRateLimiter.reset();
        authRateLimit.loginRateLimiter.reset();
        otpRateLimit.sendOtpRateLimiter.reset();
        otpRateLimit.verifyOtpRateLimiter.reset();
      },
    };
  }

  describe("when ENABLE_EMAIL_OTP=true", () => {
    let ctx;

    beforeAll(async () => {
      ctx = await loadAppWithFlag(true);
    });

    beforeEach(() => {
      sendOtpEmailMock.mockClear();
      ctx.resetLimiters();
    });

    afterEach(async () => {
      await ctx.User.deleteMany({});
      await ctx.EmailOtp.deleteMany({});
    });

    afterAll(async () => {
      await ctx.disconnectDatabase();
    });

    it("registers without issuing a session, stores hashed OTP, blocks login until verified, and unlocks login after verify", async () => {
      const registerRes = await request(ctx.app).post("/api/v1/auth/register").send({
        username: "otp_student",
        email: "otp.student@svit.edu.in",
        password: "Password123",
        name: "Priya Shah",
      });

      expect(registerRes.status).toBe(201);
      expect(registerRes.body).toEqual({
        success: true,
        data: {
          requiresEmailVerification: true,
          email: "otp.student@svit.edu.in",
        },
      });
      expect(registerRes.headers["set-cookie"]).toBeUndefined();

      const savedUser = await ctx.User.findOne({ email: "otp.student@svit.edu.in" }).lean();
      expect(savedUser).toBeNull();

      expect(sendOtpEmailMock).toHaveBeenCalledTimes(1);
      const otp = extractOtpFromLastEmail();

      const savedOtp = await ctx.EmailOtp.findOne({ email: "otp.student@svit.edu.in" }).lean();
      expect(savedOtp).not.toBeNull();
      expect(savedOtp.otpHash).not.toBe(otp);
      expect(savedOtp.otpHash).toBe(crypto.createHash("sha256").update(otp).digest("hex"));
      expect(savedOtp.pendingUser).toMatchObject({
        username: "otp_student",
        name: "Priya Shah",
        role: "student",
      });

      // Login returns 401 while still only in pending storage (not a registered User yet)
      const blockedLogin = await request(ctx.app).post("/api/v1/auth/login").send({
        identifier: "otp.student@svit.edu.in",
        password: "Password123",
      });
      expect(blockedLogin.status).toBe(401);
      expect(blockedLogin.body).toMatchObject({
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Invalid credentials",
        },
      });

      // Verify OTP succeeds
      const verifyRes = await request(ctx.app).post("/api/v1/auth/email-otp/verify-otp").send({
        email: "otp.student@svit.edu.in",
        otp,
      });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body).toMatchObject({
        success: true,
        data: { verified: true },
      });

      const verifiedUser = await ctx.User.findOne({ email: "otp.student@svit.edu.in" }).lean();
      expect(verifiedUser.isEmailVerified).toBe(true);
      expect(await ctx.EmailOtp.findOne({ email: "otp.student@svit.edu.in" })).toBeNull();

      // Login now succeeds
      const loginRes = await request(ctx.app).post("/api/v1/auth/login").send({
        identifier: "otp.student@svit.edu.in",
        password: "Password123",
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.success).toBe(true);
      expect(loginRes.headers["set-cookie"]).toBeDefined();
    });

    it("enforces max verification attempts and deletes OTP record once exceeded", async () => {
      await request(ctx.app).post("/api/v1/auth/register").send({
        username: "otp_attempts",
        email: "attempts@svit.edu.in",
        password: "Password123",
        name: "Attempt User",
      });
      const validOtp = extractOtpFromLastEmail();
      const wrongOtp = validOtp === "000000" ? "111111" : "000000";

      const r1 = await request(ctx.app)
        .post("/api/v1/auth/email-otp/verify-otp")
        .send({ email: "attempts@svit.edu.in", otp: wrongOtp });
      expect(r1.status).toBe(400);

      const r2 = await request(ctx.app)
        .post("/api/v1/auth/email-otp/verify-otp")
        .send({ email: "attempts@svit.edu.in", otp: wrongOtp });
      expect(r2.status).toBe(400);

      const r3 = await request(ctx.app)
        .post("/api/v1/auth/email-otp/verify-otp")
        .send({ email: "attempts@svit.edu.in", otp: wrongOtp });
      expect(r3.status).toBe(429);
      expect(await ctx.EmailOtp.findOne({ email: "attempts@svit.edu.in" })).toBeNull();
    });

    it("enforces resend cooldown and allows resend after cooldown expires", async () => {
      await request(ctx.app).post("/api/v1/auth/register").send({
        username: "otp_resend",
        email: "resend@svit.edu.in",
        password: "Password123",
        name: "Resend User",
      });
      expect(sendOtpEmailMock).toHaveBeenCalledTimes(1);

      const tooSoon = await request(ctx.app)
        .post("/api/v1/auth/email-otp/send-otp")
        .send({ email: "resend@svit.edu.in" });
      expect(tooSoon.status).toBe(429);

      // Push lastSentAt back past the 60s cooldown window
      await ctx.EmailOtp.updateOne(
        { email: "resend@svit.edu.in" },
        { $set: { lastSentAt: new Date(Date.now() - 61_000) } },
      );

      const resent = await request(ctx.app)
        .post("/api/v1/auth/email-otp/send-otp")
        .send({ email: "resend@svit.edu.in" });
      expect(resent.status).toBe(200);
      expect(sendOtpEmailMock).toHaveBeenCalledTimes(2);
    });
  });

  describe("when ENABLE_EMAIL_OTP=false", () => {
    let ctx;

    beforeAll(async () => {
      ctx = await loadAppWithFlag(false);
    });

    beforeEach(() => {
      sendOtpEmailMock.mockClear();
      ctx.resetLimiters();
    });

    afterEach(async () => {
      await ctx.User.deleteMany({});
      await ctx.EmailOtp.deleteMany({});
    });

    afterAll(async () => {
      await ctx.disconnectDatabase();
    });

    it("preserves the original Register -> Login flow without sending an OTP", async () => {
      const registerRes = await request(ctx.app).post("/api/v1/auth/register").send({
        username: "plain_student",
        email: "plain@svit.edu.in",
        password: "Password123",
        name: "Plain User",
      });

      expect(registerRes.status).toBe(201);
      expect(registerRes.body.success).toBe(true);
      expect(registerRes.body.data.user).toMatchObject({
        username: "plain_student",
        email: "plain@svit.edu.in",
      });
      expect(registerRes.headers["set-cookie"]).toBeDefined();
      expect(sendOtpEmailMock).not.toHaveBeenCalled();

      const loginRes = await request(ctx.app).post("/api/v1/auth/login").send({
        identifier: "plain@svit.edu.in",
        password: "Password123",
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.headers["set-cookie"]).toBeDefined();
    });
  });
});
