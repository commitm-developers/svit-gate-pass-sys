import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import {
  AUTH_COOKIE_NAME,
  BCRYPT_SALT_ROUNDS,
  JWT_ALGORITHM,
} from "../../src/modules/auth/auth.service.js";
import { loginRateLimiter } from "../../src/modules/auth/auth.rateLimit.js";
import { User } from "../../src/modules/auth/user.model.js";

describe("Auth session endpoints", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 180_000);

  beforeEach(() => {
    loginRateLimiter.reset();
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

  async function createStudent() {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    return User.create({
      username: `student_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      email: `student_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@svit.edu.in`,
      passwordHash,
      name: "Session Student",
      role: ROLES.STUDENT,
      isActive: true,
      isEmailVerified: true,
    });
  }

  it("GET /api/v1/auth/me returns 401 without a session cookie", async () => {
    const res = await request(app).get("/api/v1/auth/me");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("GET /api/v1/auth/me returns the logged-in user (no password hash)", async () => {
    const student = await createStudent();
    const agent = request.agent(app);

    const loginRes = await agent
      .post("/api/v1/auth/login")
      .send({ email: student.email, password: "Password123" });
    expect(loginRes.status).toBe(200);

    const res = await agent.get("/api/v1/auth/me");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      id: student.id,
      email: student.email,
      role: ROLES.STUDENT,
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it("POST /api/v1/auth/logout clears the cookie and ends the session", async () => {
    const student = await createStudent();
    const agent = request.agent(app);

    await agent.post("/api/v1/auth/login").send({ email: student.email, password: "Password123" });

    const logoutRes = await agent.post("/api/v1/auth/logout");
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body).toMatchObject({ success: true });

    const setCookie = (logoutRes.headers["set-cookie"] || []).join("; ");
    expect(setCookie).toContain("token=");
    expect(setCookie).toMatch(/Expires=Thu, 01 Jan 1970/i);

    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(401);
  });

  it("POST /api/v1/auth/logout is idempotent without a session", async () => {
    const res = await request(app).post("/api/v1/auth/logout");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("rejects expired auth tokens on protected endpoints", async () => {
    const student = await createStudent();
    const expiredToken = jwt.sign(
      { sub: student.id, role: student.role, tokenVersion: 0 },
      env.jwtSecret,
      { algorithm: JWT_ALGORITHM, expiresIn: -10 },
    );

    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${expiredToken}`);
    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe(ERROR_CODES.TOKEN_EXPIRED);

    const profileRes = await request(app)
      .get("/api/v1/profile")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${expiredToken}`);
    expect(profileRes.status).toBe(401);
    expect(profileRes.body.error.code).toBe(ERROR_CODES.TOKEN_EXPIRED);
  });
});
