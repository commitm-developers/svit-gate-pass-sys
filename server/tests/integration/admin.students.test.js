import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import { AUTH_COOKIE_NAME, BCRYPT_SALT_ROUNDS } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

describe("Admin students & verification API", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await Promise.all([User.syncIndexes(), StudentProfile.syncIndexes()]);
  }, 60_000);

  afterEach(async () => {
    await Promise.all([User.deleteMany({}), StudentProfile.deleteMany({})]);
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createAndAuthCookie(overrides = {}) {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const user = await User.create({
      username: `user_${suffix}`,
      email: `user_${suffix}@svit.edu.in`,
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

  async function createStudentWithProfile(userOverrides = {}, profileOverrides = {}) {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const user = await User.create({
      username: `stu_${suffix}`,
      email: `stu_${suffix}@svit.edu.in`,
      passwordHash,
      name: "Student User",
      role: ROLES.STUDENT,
      isActive: true,
      isEmailVerified: true,
      ...userOverrides,
    });

    const profile = await StudentProfile.create({
      user: user._id,
      fullName: user.name,
      roomNumber: "101",
      hostelBlock: "A",
      ...profileOverrides,
    });

    return { user, profile };
  }

  describe("authentication and RBAC", () => {
    it("returns 401 when unauthenticated", async () => {
      const res = await request(app).get("/api/v1/admin/students");
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
    });

    it("returns 403 for student and security users", async () => {
      const { cookie: studentCookie } = await createAndAuthCookie({ role: ROLES.STUDENT });
      const { cookie: securityCookie } = await createAndAuthCookie({ role: ROLES.SECURITY });

      const stuRes = await request(app).get("/api/v1/admin/students").set("Cookie", studentCookie);
      expect(stuRes.status).toBe(403);
      expect(stuRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

      const secRes = await request(app).get("/api/v1/admin/students").set("Cookie", securityCookie);
      expect(secRes.status).toBe(403);
      expect(secRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
    });
  });

  describe("GET /api/v1/admin/students", () => {
    it("lists students with pagination and searches by name, username, and room", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });

      await createStudentWithProfile(
        { username: "asha.rao", name: "Asha Rao" },
        { fullName: "Asha Rao", roomNumber: "204", enrollmentNumber: "SVIT2024CS001" },
      );
      await createStudentWithProfile(
        { username: "rohan.mehta", name: "Rohan Mehta" },
        { fullName: "Rohan Mehta", roomNumber: "315", enrollmentNumber: "SVIT2024EC002" },
      );
      // Student without a StudentProfile document yet
      await createAndAuthCookie({
        role: ROLES.STUDENT,
        username: "neha.patel",
        name: "Neha Patel",
      });

      const page1 = await request(app)
        .get("/api/v1/admin/students?page=1&limit=2")
        .set("Cookie", cookie);
      expect(page1.status).toBe(200);
      expect(page1.body.success).toBe(true);
      expect(page1.body.data.students).toHaveLength(2);
      expect(page1.body.data.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      const byName = await request(app)
        .get("/api/v1/admin/students?search=Asha")
        .set("Cookie", cookie);
      expect(byName.status).toBe(200);
      expect(byName.body.data.students).toHaveLength(1);
      expect(byName.body.data.students[0].username).toBe("asha.rao");

      const byUsername = await request(app)
        .get("/api/v1/admin/students?search=neha.patel")
        .set("Cookie", cookie);
      expect(byUsername.status).toBe(200);
      expect(byUsername.body.data.students).toHaveLength(1);
      expect(byUsername.body.data.students[0].verificationStatus).toBe("PENDING");

      const byRoom = await request(app)
        .get("/api/v1/admin/students?search=315")
        .set("Cookie", cookie);
      expect(byRoom.status).toBe(200);
      expect(byRoom.body.data.students).toHaveLength(1);
      expect(byRoom.body.data.students[0].username).toBe("rohan.mehta");

      // Special regex characters in search should be safely escaped
      const regexSafe = await request(app)
        .get("/api/v1/admin/students?search=.*%2B%3F")
        .set("Cookie", cookie);
      expect(regexSafe.status).toBe(200);
      expect(regexSafe.body.data.students).toHaveLength(0);
    });

    it("filters students by verificationStatus", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });
      await createStudentWithProfile(
        { username: "verified.stu" },
        { verificationStatus: "VERIFIED" },
      );
      await createStudentWithProfile(
        { username: "pending.stu" },
        { verificationStatus: "PENDING" },
      );

      const res = await request(app)
        .get("/api/v1/admin/students?verificationStatus=VERIFIED")
        .set("Cookie", cookie);
      expect(res.status).toBe(200);
      expect(res.body.data.students).toHaveLength(1);
      expect(res.body.data.students[0].username).toBe("verified.stu");
    });
  });

  describe("GET /api/v1/admin/students/:id", () => {
    it("returns full student profile by user id and 404 for unknown/non-student id", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });
      const { user: secUser } = await createAndAuthCookie({ role: ROLES.SECURITY });
      const { user: stuUser } = await createStudentWithProfile(
        { username: "kiran.joshi", name: "Kiran Joshi" },
        { fullName: "Kiran Joshi", roomNumber: "112", department: "IT", year: 2 },
      );

      const okRes = await request(app)
        .get(`/api/v1/admin/students/${stuUser.id}`)
        .set("Cookie", cookie);
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.student.username).toBe("kiran.joshi");
      expect(okRes.body.data.student.roomNumber).toBe("112");
      expect(okRes.body.data.student.verificationStatus).toBe("PENDING");

      const secRes = await request(app)
        .get(`/api/v1/admin/students/${secUser.id}`)
        .set("Cookie", cookie);
      expect(secRes.status).toBe(404);

      const missingRes = await request(app)
        .get(`/api/v1/admin/students/${new mongoose.Types.ObjectId()}`)
        .set("Cookie", cookie);
      expect(missingRes.status).toBe(404);

      const badIdRes = await request(app)
        .get("/api/v1/admin/students/not-an-id")
        .set("Cookie", cookie);
      expect(badIdRes.status).toBe(400);
    });
  });

  describe("PATCH /api/v1/admin/students/:id/verification", () => {
    it("verifies and rejects a student profile with remarks", async () => {
      const { cookie } = await createAndAuthCookie({ role: ROLES.ADMIN });
      const { user: stuUser } = await createStudentWithProfile({ username: "verify.me" });

      const verifyRes = await request(app)
        .patch(`/api/v1/admin/students/${stuUser.id}/verification`)
        .set("Cookie", cookie)
        .send({ status: "VERIFIED", remarks: "Documents checked" });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.student.verificationStatus).toBe("VERIFIED");
      expect(verifyRes.body.data.student.verificationRemarks).toBe("Documents checked");
      expect(verifyRes.body.data.student.verifiedAt).toBeTruthy();

      // Reject without remarks must fail validation
      const badRejectRes = await request(app)
        .patch(`/api/v1/admin/students/${stuUser.id}/verification`)
        .set("Cookie", cookie)
        .send({ status: "REJECTED" });
      expect(badRejectRes.status).toBe(400);
      expect(badRejectRes.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

      const rejectRes = await request(app)
        .patch(`/api/v1/admin/students/${stuUser.id}/verification`)
        .set("Cookie", cookie)
        .send({ status: "REJECTED", remarks: "Blurry hostel certificate" });
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.data.student.verificationStatus).toBe("REJECTED");
      expect(rejectRes.body.data.student.verificationRemarks).toBe("Blurry hostel certificate");
    });
  });
});
