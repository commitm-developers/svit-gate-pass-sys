import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import request from "supertest";

const sendOtpEmailMock = vi.hoisted(() => vi.fn().mockResolvedValue({ messageId: "mock-otp-id" }));

vi.mock("../../src/modules/email-otp/emailOtp.mailer.js", () => ({
  sendOtpEmail: sendOtpEmailMock,
}));

import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { AUTH_COOKIE_NAME } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { EmailOtp } from "../../src/modules/email-otp/emailOtp.model.js";
import { registerRateLimiter } from "../../src/modules/auth/auth.rateLimit.js";
import {
  sendOtpRateLimiter,
  verifyOtpRateLimiter,
} from "../../src/modules/email-otp/emailOtp.rateLimit.js";
import { ROLES } from "../../src/constants/roles.js";

describe("POST /api/v1/auth/register", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 180_000);

  beforeEach(() => {
    sendOtpEmailMock.mockClear();
    registerRateLimiter.reset();
    sendOtpRateLimiter.reset();
    verifyOtpRateLimiter.reset();
  });

  afterEach(async () => {
    await User.deleteMany({});
    await EmailOtp.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  const validStudent = {
    username: "student_01",
    email: "student01@svit.edu.in",
    password: "Password123",
    name: "Aarav Patel",
  };

  it("stores pending registration with hashed password and OTP without creating a User yet", async () => {
    const res = await request(app).post("/api/v1/auth/register").send(validStudent);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      success: true,
      data: {
        requiresEmailVerification: true,
        email: "student01@svit.edu.in",
      },
    });
    expect(res.body.data.user).toBeUndefined();
    expect(res.body.data.token).toBeUndefined();
    expect(res.body.token).toBeUndefined();

    const setCookie = (res.headers["set-cookie"] || []).join("; ");
    expect(setCookie).not.toContain(`${AUTH_COOKIE_NAME}=`);

    expect(sendOtpEmailMock).toHaveBeenCalledTimes(1);
    expect(sendOtpEmailMock.mock.calls[0][0]).toBe("student01@svit.edu.in");
    expect(sendOtpEmailMock.mock.calls[0][1]).toMatch(/^\d{6}$/);

    // Not saved in the main users collection until OTP is verified
    expect(await User.findOne({ email: validStudent.email })).toBeNull();

    const pending = await EmailOtp.findOne({ email: validStudent.email }).lean();
    expect(pending).not.toBeNull();
    expect(pending.pendingUser.role).toBe(ROLES.STUDENT);
    expect(pending.pendingUser.passwordHash).not.toBe(validStudent.password);
    expect(await bcrypt.compare(validStudent.password, pending.pendingUser.passwordHash)).toBe(
      true,
    );
    expect(await bcrypt.compare("WrongPassword1", pending.pendingUser.passwordHash)).toBe(false);
  });

  it("forces student role even if a privileged role is sent in the body", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validStudent, role: ROLES.ADMIN });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      requiresEmailVerification: true,
      email: validStudent.email,
    });

    expect(await User.findOne({ email: validStudent.email })).toBeNull();
    const pending = await EmailOtp.findOne({ email: validStudent.email }).lean();
    expect(pending).not.toBeNull();
    expect(pending.pendingUser.role).toBe(ROLES.STUDENT);

    const otp = sendOtpEmailMock.mock.calls.at(-1)[1];
    const verifyRes = await request(app)
      .post("/api/v1/auth/email-otp/verify-otp")
      .send({ email: validStudent.email, otp });
    expect(verifyRes.status).toBe(200);

    const stored = await User.findOne({ email: validStudent.email }).lean();
    expect(stored).not.toBeNull();
    expect(stored.role).toBe(ROLES.STUDENT);
    expect(stored.isEmailVerified).toBe(true);
    expect(await EmailOtp.findOne({ email: validStudent.email })).toBeNull();
  });

  it("rejects login and wrong OTP without creating a User, then creates User and session after valid OTP", async () => {
    const agent = request.agent(app);

    const registerRes = await agent.post("/api/v1/auth/register").send(validStudent);
    expect(registerRes.status).toBe(201);
    expect(await User.findOne({ email: validStudent.email })).toBeNull();

    const blockedLogin = await agent.post("/api/v1/auth/login").send({
      identifier: validStudent.email,
      password: validStudent.password,
    });
    expect(blockedLogin.status).toBe(401);
    expect(blockedLogin.body.error.message).toBe("Invalid credentials");

    const otp = sendOtpEmailMock.mock.calls.at(-1)[1];
    const wrongOtp = otp === "000000" ? "111111" : "000000";
    const badVerify = await agent.post("/api/v1/auth/email-otp/verify-otp").send({
      email: validStudent.email,
      otp: wrongOtp,
    });
    expect(badVerify.status).toBe(400);
    expect(await User.findOne({ email: validStudent.email })).toBeNull();

    const verifyRes = await agent.post("/api/v1/auth/email-otp/verify-otp").send({
      email: validStudent.email,
      otp,
    });
    expect(verifyRes.status).toBe(200);
    expect(await EmailOtp.findOne({ email: validStudent.email })).toBeNull();

    const loginRes = await agent.post("/api/v1/auth/login").send({
      identifier: validStudent.email,
      password: validStudent.password,
    });
    expect(loginRes.status).toBe(200);

    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.success).toBe(true);
    expect(meRes.body.data.user).toMatchObject({
      username: "student_01",
      email: "student01@svit.edu.in",
      role: ROLES.STUDENT,
      isEmailVerified: true,
    });

    const profileRes = await agent.get("/api/v1/profile");
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.success).toBe(true);

    const logoutRes = await agent.post("/api/v1/auth/logout");
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get("/api/v1/auth/me");
    expect(meAfterLogout.status).toBe(401);

    const profileAfterLogout = await agent.get("/api/v1/profile");
    expect(profileAfterLogout.status).toBe(401);
  });

  it("returns 409 when email already exists in User (case-insensitive)", async () => {
    await request(app).post("/api/v1/auth/register").send(validStudent);
    const otp = sendOtpEmailMock.mock.calls.at(-1)[1];
    await request(app)
      .post("/api/v1/auth/email-otp/verify-otp")
      .send({ email: validStudent.email, otp });

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        ...validStudent,
        username: "another_student",
        email: "STUDENT01@SVIT.EDU.IN",
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("DUPLICATE_VALUE");
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "email" })]),
    );
  });

  it("returns 409 when username already exists in User (case-insensitive)", async () => {
    await request(app).post("/api/v1/auth/register").send(validStudent);
    const otp = sendOtpEmailMock.mock.calls.at(-1)[1];
    await request(app)
      .post("/api/v1/auth/email-otp/verify-otp")
      .send({ email: validStudent.email, otp });

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        ...validStudent,
        username: "STUDENT_01",
        email: "other@svit.edu.in",
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("DUPLICATE_VALUE");
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "username" })]),
    );
  });

  it("returns 400 VALIDATION_ERROR with field details for invalid input", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      username: "a",
      email: "bad-email",
      password: "123",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(res.body.error.details)).toBe(true);
    const paths = res.body.error.details.map((detail) => detail.path);
    expect(paths).toEqual(expect.arrayContaining(["username", "email", "password"]));
  });

  it("rejects out-of-range usernames/passwords and malformed emails before creating user or sending OTP", async () => {
    for (const username of ["short_7", "a".repeat(16)]) {
      registerRateLimiter.reset();
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validStudent, username });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }

    for (const password of ["Pass123", "Pass123456789012"]) {
      registerRateLimiter.reset();
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validStudent, password });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }

    for (const email of [
      "abc",
      "abc@",
      "abc@domain",
      "abc@domain.",
      "a b@c.com",
      "test@@gmail.com",
    ]) {
      registerRateLimiter.reset();
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validStudent, email });
      expect(res.status, `Expected 400 for email=${email}`).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }

    expect(await User.countDocuments()).toBe(0);
    expect(sendOtpEmailMock).not.toHaveBeenCalled();

    registerRateLimiter.reset();
    const normalizedRes = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validStudent, email: "  STUDENT01@SVIT.EDU.IN  " });
    expect(normalizedRes.status).toBe(201);
    expect(normalizedRes.body.data.email).toBe("student01@svit.edu.in");
  });
});
