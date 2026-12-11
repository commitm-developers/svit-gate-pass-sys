import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import { AUTH_COOKIE_NAME, BCRYPT_SALT_ROUNDS } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { StudentProfile } from "../../src/modules/profile/studentProfile.model.js";

describe("Student profile API", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StudentProfile.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await StudentProfile.deleteMany({});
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
      role: ROLES.STUDENT,
      isActive: true,
      ...overrides,
    });

    const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });
    return { user, cookie: `${AUTH_COOKIE_NAME}=${token}` };
  }

  const completePayload = {
    fullName: "Aarav Patel",
    dateOfBirth: "2004-05-17",
    gender: "male",
    phone: "9876543210",
    permanentAddress: "123 MG Road",
    city: "Ahmedabad",
    state: "Gujarat",
    pincode: "380015",
    enrollmentNo: "22CS001",
    branch: "Computer Science",
    academicYear: "3rd Year",
    semester: 5,
    hostelName: "Boys Hostel A",
    roomNo: "214",
    photoUrl: "https://example.com/photo.jpg",
    certificateUrl: "https://example.com/certificate.pdf",
  };

  describe("authentication and RBAC enforcement", () => {
    it("returns 401 for GET and PUT when not logged in", async () => {
      const getRes = await request(app).get("/api/v1/profile");
      expect(getRes.status).toBe(401);
      expect(getRes.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

      const putRes = await request(app).put("/api/v1/profile").send(completePayload);
      expect(putRes.status).toBe(401);
      expect(putRes.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
    });

    it("returns 403 for security and admin roles", async () => {
      const security = await createAndAuthCookie({ role: ROLES.SECURITY });
      const securityRes = await request(app).get("/api/v1/profile").set("Cookie", security.cookie);
      expect(securityRes.status).toBe(403);
      expect(securityRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

      const admin = await createAndAuthCookie({ role: ROLES.ADMIN });
      const adminRes = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", admin.cookie)
        .send(completePayload);
      expect(adminRes.status).toBe(403);
      expect(adminRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
    });
  });

  describe("GET /api/v1/profile", () => {
    it("creates and returns an empty, incomplete profile on first access", async () => {
      const { user, cookie } = await createAndAuthCookie();

      const res = await request(app).get("/api/v1/profile").set("Cookie", cookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.profile).toMatchObject({
        user: user.id,
        fullName: "",
        isComplete: false,
      });
      expect(res.body.data.profile.id).toBeDefined();
      expect(await StudentProfile.countDocuments({ user: user.id })).toBe(1);
    });
  });

  describe("PUT /api/v1/profile", () => {
    it("stores a partial update and stays incomplete", async () => {
      const { cookie } = await createAndAuthCookie();

      const res = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({ fullName: "Aarav Patel", phone: "9876543210", semester: 5 });

      expect(res.status).toBe(200);
      expect(res.body.data.profile).toMatchObject({
        fullName: "Aarav Patel",
        phone: "9876543210",
        semester: 5,
        isComplete: false,
      });
    });

    it("marks the profile complete only when every required field is present", async () => {
      const { cookie } = await createAndAuthCookie();

      const res = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send(completePayload);

      expect(res.status).toBe(200);
      expect(res.body.data.profile.isComplete).toBe(true);
      expect(res.body.data.profile.branch).toBe("Computer Science");
      expect(res.body.data.profile.dateOfBirth).toContain("2004-05-17");

      const getRes = await request(app).get("/api/v1/profile").set("Cookie", cookie);
      expect(getRes.body.data.profile.isComplete).toBe(true);
    });

    it("ignores client-supplied isComplete and user fields", async () => {
      const { user, cookie } = await createAndAuthCookie();
      const other = await createAndAuthCookie();

      const res = await request(app).put("/api/v1/profile").set("Cookie", cookie).send({
        fullName: "Aarav Patel",
        isComplete: true,
        user: other.user.id,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.profile.isComplete).toBe(false);
      expect(res.body.data.profile.user).toBe(user.id);
    });

    it("rejects invalid input with a validation error", async () => {
      const { cookie } = await createAndAuthCookie();

      const res = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({ phone: "123", semester: 9 });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    });

    it("updates the same profile document instead of creating duplicates", async () => {
      const { user, cookie } = await createAndAuthCookie();

      await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({ fullName: "First Name" });
      const res = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({ fullName: "Second Name" });

      expect(res.status).toBe(200);
      expect(res.body.data.profile.fullName).toBe("Second Name");
      expect(await StudentProfile.countDocuments({ user: user.id })).toBe(1);
    });
  });

  describe("profile isolation between students", () => {
    it("a student can only read and write their own profile", async () => {
      const studentA = await createAndAuthCookie();
      const studentB = await createAndAuthCookie();

      await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentA.cookie)
        .send({ fullName: "Aarav Patel", phone: "9876543210" });

      const bGet = await request(app).get("/api/v1/profile").set("Cookie", studentB.cookie);
      expect(bGet.body.data.profile.fullName).toBe("");
      expect(bGet.body.data.profile.phone).toBe("");

      await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentB.cookie)
        .send({ fullName: "Priya Shah", phone: "9123456780" });

      const aGet = await request(app).get("/api/v1/profile").set("Cookie", studentA.cookie);
      expect(aGet.body.data.profile).toMatchObject({
        fullName: "Aarav Patel",
        phone: "9876543210",
      });
    });
  });
});
