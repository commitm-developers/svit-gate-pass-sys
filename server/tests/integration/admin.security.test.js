import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";

vi.mock("../../src/modules/email-otp/emailOtp.mailer.js", () => ({
  sendOtpEmail: vi.fn().mockResolvedValue({ messageId: "mock-otp-id" }),
}));
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import { AUTH_COOKIE_NAME, BCRYPT_SALT_ROUNDS } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { EmailOtp } from "../../src/modules/email-otp/emailOtp.model.js";

describe("Admin security accounts API", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 60_000);

  afterEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createAndAuthCookie(overrides = {}) {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    const user = await User.create({
      username: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      email: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@svit.edu.in`,
      passwordHash,
      name: "Test User",
      role: ROLES.ADMIN,
      isActive: true,
      isEmailVerified: true,
      ...overrides,
    });

    const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });
    return { user, cookie: `${AUTH_COOKIE_NAME}=${token}` };
  }

  const securityPayload = {
    username: "guard_01",
    email: "guard01@svit.edu.in",
    password: "GuardPassword1",
    name: "Ramesh Kumar",
  };

  describe("authentication and RBAC enforcement", () => {
    it("returns 401 when not logged in", async () => {
      const postRes = await request(app).post("/api/v1/admin/security").send(securityPayload);
      expect(postRes.status).toBe(401);
      expect(postRes.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

      const getRes = await request(app).get("/api/v1/admin/security");
      expect(getRes.status).toBe(401);

      const patchRes = await request(app).patch(
        "/api/v1/admin/security/507f1f77bcf86cd799439011/deactivate",
      );
      expect(patchRes.status).toBe(401);
    });

    it("returns 401 for an invalid JWT cookie", async () => {
      const res = await request(app)
        .get("/api/v1/admin/security")
        .set("Cookie", `${AUTH_COOKIE_NAME}=invalid.jwt.token`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
    });

    it.each([ROLES.STUDENT, ROLES.SECURITY])(
      "returns 403 FORBIDDEN when logged in as %s",
      async (role) => {
        const { cookie } = await createAndAuthCookie({ role });

        const postRes = await request(app)
          .post("/api/v1/admin/security")
          .set("Cookie", cookie)
          .send(securityPayload);
        expect(postRes.status).toBe(403);
        expect(postRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

        const getRes = await request(app).get("/api/v1/admin/security").set("Cookie", cookie);
        expect(getRes.status).toBe(403);

        const patchRes = await request(app)
          .patch("/api/v1/admin/security/507f1f77bcf86cd799439011/deactivate")
          .set("Cookie", cookie);
        expect(patchRes.status).toBe(403);
      },
    );
  });

  describe("POST /api/v1/admin/security", () => {
    it("allows admin to create a security account with hashed password", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });

      const res = await request(app)
        .post("/api/v1/admin/security")
        .set("Cookie", cookie)
        .send(securityPayload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        username: "guard_01",
        email: "guard01@svit.edu.in",
        name: "Ramesh Kumar",
        role: ROLES.SECURITY,
        isActive: true,
      });
      expect(res.body.data.user.passwordHash).toBeUndefined();

      const stored = await User.findById(res.body.data.user.id).select("+passwordHash");
      expect(await bcrypt.compare(securityPayload.password, stored.passwordHash)).toBe(true);
    });

    it("returns 409 DUPLICATE_VALUE for duplicate email or username", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });

      await request(app).post("/api/v1/admin/security").set("Cookie", cookie).send(securityPayload);

      const dupEmail = await request(app)
        .post("/api/v1/admin/security")
        .set("Cookie", cookie)
        .send({ ...securityPayload, username: "guard_02" });
      expect(dupEmail.status).toBe(409);
      expect(dupEmail.body.error.code).toBe(ERROR_CODES.DUPLICATE_VALUE);

      const dupUser = await request(app)
        .post("/api/v1/admin/security")
        .set("Cookie", cookie)
        .send({ ...securityPayload, email: "guard02@svit.edu.in" });
      expect(dupUser.status).toBe(409);
      expect(dupUser.body.error.code).toBe(ERROR_CODES.DUPLICATE_VALUE);
    });

    it("returns 400 VALIDATION_ERROR for invalid input", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });

      const res = await request(app)
        .post("/api/v1/admin/security")
        .set("Cookie", cookie)
        .send({ username: "x", email: "bad", password: "123" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    });
  });

  describe("GET /api/v1/admin/security", () => {
    it("lists only security accounts with pagination and optional isActive filter", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });
      await createAndAuthCookie({
        role: ROLES.STUDENT,
        username: "stud_1",
        email: "s1@svit.edu.in",
      });

      const guard1 = await User.create({
        username: "guard_1",
        email: "g1@svit.edu.in",
        passwordHash: "hash",
        role: ROLES.SECURITY,
        isActive: true,
      });
      await User.create({
        username: "guard_2",
        email: "g2@svit.edu.in",
        passwordHash: "hash",
        role: ROLES.SECURITY,
        isActive: false,
      });

      const res = await request(app)
        .get("/api/v1/admin/security?page=1&limit=10")
        .set("Cookie", cookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accounts).toHaveLength(2);
      expect(res.body.data.accounts.every((u) => u.role === ROLES.SECURITY)).toBe(true);
      expect(res.body.data.pagination).toEqual({
        page: 1,
        limit: 10,
        total: 2,
        totalPages: 1,
      });

      const activeOnly = await request(app)
        .get("/api/v1/admin/security?isActive=true")
        .set("Cookie", cookie);
      expect(activeOnly.status).toBe(200);
      expect(activeOnly.body.data.accounts).toHaveLength(1);
      expect(activeOnly.body.data.accounts[0].id).toBe(guard1.id);
    });
  });

  describe("PATCH /api/v1/admin/security/:id/deactivate", () => {
    it("deactivates a security account and blocks future login", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });

      const created = await request(app)
        .post("/api/v1/admin/security")
        .set("Cookie", cookie)
        .send(securityPayload);
      const guardId = created.body.data.user.id;

      const res = await request(app)
        .patch(`/api/v1/admin/security/${guardId}/deactivate`)
        .set("Cookie", cookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.isActive).toBe(false);

      const loginRes = await request(app).post("/api/v1/auth/login").send({
        identifier: securityPayload.username,
        password: securityPayload.password,
      });
      expect(loginRes.status).toBe(403);
      expect(loginRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
    });

    it("returns 404 NOT_FOUND for a student ID or nonexistent ID", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });
      const { user: student } = await createAndAuthCookie({
        role: ROLES.STUDENT,
        username: "student_x",
        email: "studentx@svit.edu.in",
      });

      const studentRes = await request(app)
        .patch(`/api/v1/admin/security/${student.id}/deactivate`)
        .set("Cookie", cookie);
      expect(studentRes.status).toBe(404);
      expect(studentRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);

      const missingRes = await request(app)
        .patch("/api/v1/admin/security/507f1f77bcf86cd799439011/deactivate")
        .set("Cookie", cookie);
      expect(missingRes.status).toBe(404);
    });

    it("returns 400 VALIDATION_ERROR for an invalid ID format", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });

      const res = await request(app)
        .patch("/api/v1/admin/security/not-an-object-id/deactivate")
        .set("Cookie", cookie);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    });
  });

  describe("security accounts cannot be self-registered", () => {
    it("forces student role even when role='security' is sent to /auth/register", async () => {
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...securityPayload, role: ROLES.SECURITY });

      expect(res.status).toBe(201);
      expect(res.body.data).toEqual({
        requiresEmailVerification: true,
        email: securityPayload.email,
      });

      expect(await User.findOne({ email: securityPayload.email })).toBeNull();
      const pending = await EmailOtp.findOne({ email: securityPayload.email }).lean();
      expect(pending).not.toBeNull();
      expect(pending.pendingUser.role).toBe(ROLES.STUDENT);
    });
  });

  describe("GET /api/v1/admin/security/:id and POST /reset-password", () => {
    it("returns security account detail and resets password with session revocation", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });
      const created = await request(app)
        .post("/api/v1/admin/security")
        .set("Cookie", cookie)
        .send(securityPayload);
      const guardId = created.body.data.user.id;

      const detailRes = await request(app)
        .get(`/api/v1/admin/security/${guardId}`)
        .set("Cookie", cookie);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.security.user.id).toBe(guardId);
      expect(detailRes.body.data.security.profile).toBeNull();

      const loginBefore = await request(app).post("/api/v1/auth/login").send({
        identifier: securityPayload.username,
        password: securityPayload.password,
      });
      expect(loginBefore.status).toBe(200);
      const guardCookie = loginBefore.headers["set-cookie"];
      expect(guardCookie).toBeDefined();

      const resetRes = await request(app)
        .post(`/api/v1/admin/security/${guardId}/reset-password`)
        .set("Cookie", cookie)
        .send({ password: "NewGuardPass1" });
      expect(resetRes.status).toBe(200);
      expect(resetRes.body.data.user.id).toBe(guardId);

      // Old cookie is revoked
      const meAfter = await request(app).get("/api/v1/auth/me").set("Cookie", guardCookie);
      expect(meAfter.status).toBe(401);

      // New password works
      const loginAfter = await request(app).post("/api/v1/auth/login").send({
        identifier: securityPayload.username,
        password: "NewGuardPass1",
      });
      expect(loginAfter.status).toBe(200);
    });
  });
});
