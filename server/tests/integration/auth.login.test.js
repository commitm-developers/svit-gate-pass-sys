import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ROLES } from "../../src/constants/roles.js";
import { AUTH_COOKIE_NAME, BCRYPT_SALT_ROUNDS } from "../../src/modules/auth/auth.service.js";
import { loginRateLimiter } from "../../src/modules/auth/auth.rateLimit.js";
import { User } from "../../src/modules/auth/user.model.js";

describe("POST /api/v1/auth/login", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 60_000);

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

  it("logs in with username, issues httpOnly auth cookie, and omits token and passwordHash from body", async () => {
    const created = await seedUser();

    const res = await request(app).post("/api/v1/auth/login").send({
      identifier: "STUDENT_01",
      password: "Password123",
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      id: created.id,
      username: "student_01",
      email: "student01@svit.edu.in",
      name: "Aarav Patel",
      role: ROLES.STUDENT,
      isActive: true,
    });
    expect(res.body.data.token).toBeUndefined();
    expect(res.body.data.accessToken).toBeUndefined();
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const setCookie = res.headers["set-cookie"];
    expect(Array.isArray(setCookie)).toBe(true);
    const cookieHeader = setCookie.find((entry) => entry.startsWith(`${AUTH_COOKIE_NAME}=`));
    expect(cookieHeader).toBeDefined();
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("SameSite=Lax");
    expect(cookieHeader).toContain("Path=/");

    const tokenValue = cookieHeader.split(";")[0].split("=")[1];
    const decoded = jwt.verify(tokenValue, env.jwtSecret);
    expect(decoded.sub).toBe(created.id);
    expect(decoded.role).toBe(ROLES.STUDENT);
  });

  it("logs in with email address (via identifier or email field)", async () => {
    const created = await seedUser();

    const viaIdentifier = await request(app).post("/api/v1/auth/login").send({
      identifier: "STUDENT01@SVIT.EDU.IN",
      password: "Password123",
    });
    expect(viaIdentifier.status).toBe(200);
    expect(viaIdentifier.body.data.user.id).toBe(created.id);
    expect(viaIdentifier.headers["set-cookie"]).toBeDefined();

    const viaEmail = await request(app).post("/api/v1/auth/login").send({
      email: "student01@svit.edu.in",
      password: "Password123",
    });
    expect(viaEmail.status).toBe(200);
    expect(viaEmail.body.data.user.id).toBe(created.id);
    expect(viaEmail.headers["set-cookie"]).toBeDefined();
  });

  it("rejects incorrect password with 401 and does not issue a cookie", async () => {
    await seedUser();

    const res = await request(app).post("/api/v1/auth/login").send({
      identifier: "student_01",
      password: "WrongPassword1",
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects nonexistent username or email with the same 401 error and no cookie", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({
      identifier: "nobody@svit.edu.in",
      password: "Password123",
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(res.body.error.message).toBe("Invalid credentials");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects inactive user login with 403 and does not issue a cookie", async () => {
    await seedUser({ isActive: false });

    const res = await request(app).post("/api/v1/auth/login").send({
      identifier: "student_01",
      password: "Password123",
    });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("returns 400 VALIDATION_ERROR when login identifier is missing and issues no cookie", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({
      password: "Password123",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "identifier" })]),
    );
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("returns 400 VALIDATION_ERROR when password is missing and issues no cookie", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({
      identifier: "student_01",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "password" })]),
    );
    expect(res.headers["set-cookie"]).toBeUndefined();
  });
});
