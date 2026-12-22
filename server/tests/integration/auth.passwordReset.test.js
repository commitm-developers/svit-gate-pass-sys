import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { ROLES } from "../../src/constants/roles.js";
import { BCRYPT_SALT_ROUNDS } from "../../src/modules/auth/auth.service.js";
import {
  forgotPasswordRateLimiter,
  resetPasswordRateLimiter,
} from "../../src/modules/auth/auth.rateLimit.js";
import { User } from "../../src/modules/auth/user.model.js";
import * as emailService from "../../src/services/email.service.js";

describe("POST /api/v1/auth/forgot-password and /reset-password", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 60_000);

  beforeEach(() => {
    forgotPasswordRateLimiter.reset();
    resetPasswordRateLimiter.reset();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function seedUser(overrides = {}) {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    return User.create({
      username: "student_01",
      email: "student01@svit.edu.in",
      passwordHash,
      name: "Aarav Patel",
      role: ROLES.STUDENT,
      isActive: true,
      isEmailVerified: true,
      ...overrides,
    });
  }

  it("returns the same non-revealing 200 response for existing and non-existing emails", async () => {
    await seedUser();
    const emailSpy = vi
      .spyOn(emailService, "sendPasswordResetEmail")
      .mockResolvedValue({ provider: "console", id: "console-mock" });

    const existingRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "STUDENT01@svit.edu.in" });

    const missingRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody@svit.edu.in" });

    expect(existingRes.status).toBe(200);
    expect(missingRes.status).toBe(200);
    expect(existingRes.body).toEqual(missingRes.body);
    expect(existingRes.body.data.message).toBe(
      "If an account with that email exists, a password reset link has been sent.",
    );
    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect(emailSpy.mock.calls[0][0].to).toBe("student01@svit.edu.in");
    expect(emailSpy.mock.calls[0][0].resetUrl).toMatch(/\/reset-password\?token=[a-f0-9]+$/);
  });

  it("resets password with a valid token and rejects reusing the same single-use token", async () => {
    await seedUser();
    const emailSpy = vi
      .spyOn(emailService, "sendPasswordResetEmail")
      .mockResolvedValue({ provider: "console", id: "console-mock" });

    await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "student01@svit.edu.in" });

    const resetUrl = new URL(emailSpy.mock.calls[0][0].resetUrl);
    const token = resetUrl.searchParams.get("token");

    const resetRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "NewPassword123" });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);
    expect(resetRes.headers["set-cookie"]?.[0]).toMatch(/Expires=Thu, 01 Jan 1970/);

    // Single-use: second attempt with the same token must fail
    const reuseRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "AnotherPassword123" });

    expect(reuseRes.status).toBe(400);
    expect(reuseRes.body.success).toBe(false);
    expect(reuseRes.body.error.message).toMatch(/invalid or expired/i);

    // New password logs in; old password does not
    const newLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ identifier: "student01@svit.edu.in", password: "NewPassword123" });
    expect(newLogin.status).toBe(200);

    const oldLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ identifier: "student01@svit.edu.in", password: "Password123" });
    expect(oldLogin.status).toBe(401);
  });

  it("rejects an expired password reset token", async () => {
    const user = await seedUser();
    const emailSpy = vi
      .spyOn(emailService, "sendPasswordResetEmail")
      .mockResolvedValue({ provider: "console", id: "console-mock" });

    await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "student01@svit.edu.in" });

    const token = new URL(emailSpy.mock.calls[0][0].resetUrl).searchParams.get("token");

    await User.updateOne(
      { _id: user._id },
      { $set: { passwordResetExpiresAt: new Date(Date.now() - 1000) } },
    );

    const res = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "NewPassword123" });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/invalid or expired/i);
  });

  it("validates email on forgot-password and password strength on reset-password", async () => {
    const badForgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "not-an-email" });
    expect(badForgot.status).toBe(400);

    const badReset = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: "some-token", password: "weak" });
    expect(badReset.status).toBe(400);
  });
});
