import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { AUTH_COOKIE_NAME, JWT_ALGORITHM } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { registerRateLimiter } from "../../src/modules/auth/auth.rateLimit.js";
import { ROLES } from "../../src/constants/roles.js";

describe("POST /api/v1/auth/register", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 180_000);

  beforeEach(() => {
    registerRateLimiter.reset();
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

  const validStudent = {
    username: "student_01",
    email: "student01@svit.edu.in",
    password: "Password123",
    name: "Aarav Patel",
  };

  it("registers a new student, hashes password with bcrypt, and omits passwordHash", async () => {
    const res = await request(app).post("/api/v1/auth/register").send(validStudent);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      username: "student_01",
      email: "student01@svit.edu.in",
      name: "Aarav Patel",
      role: ROLES.STUDENT,
      isActive: true,
    });
    expect(res.body.data.user.id).toBeTypeOf("string");
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.tokenVersion).toBeUndefined();
    expect(res.body.data.token).toBeUndefined();
    expect(res.body.token).toBeUndefined();

    const setCookie = (res.headers["set-cookie"] || []).join("; ");
    expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Path=\//i);
    expect(setCookie).toMatch(/SameSite=Lax/i);

    const stored = await User.findById(res.body.data.user.id).select("+passwordHash");
    expect(stored).not.toBeNull();
    expect(stored.passwordHash).not.toBe(validStudent.password);
    expect(await bcrypt.compare(validStudent.password, stored.passwordHash)).toBe(true);
    expect(await bcrypt.compare("WrongPassword1", stored.passwordHash)).toBe(false);
  });

  it("forces student role even if a privileged role is sent in the body", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validStudent, role: ROLES.ADMIN });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe(ROLES.STUDENT);

    const rawCookie = (res.headers["set-cookie"] || [])[0] || "";
    const token = rawCookie.split(";")[0].split("=")[1];
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: [JWT_ALGORITHM] });
    expect(decoded.role).toBe(ROLES.STUDENT);
  });

  it("establishes an authenticated session immediately after registration", async () => {
    const agent = request.agent(app);

    const registerRes = await agent.post("/api/v1/auth/register").send(validStudent);
    expect(registerRes.status).toBe(201);

    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.success).toBe(true);
    expect(meRes.body.data.user).toMatchObject({
      username: "student_01",
      email: "student01@svit.edu.in",
      role: ROLES.STUDENT,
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

  it("returns 409 when email already exists (case-insensitive)", async () => {
    await request(app).post("/api/v1/auth/register").send(validStudent);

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

  it("returns 409 when username already exists (case-insensitive)", async () => {
    await request(app).post("/api/v1/auth/register").send(validStudent);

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
});
