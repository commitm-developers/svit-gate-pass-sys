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
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

describe("Student profile API (/api/v1/profile)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await Promise.all([User.syncIndexes(), StudentProfile.syncIndexes()]);
  }, 60_000);

  afterEach(async () => {
    await Promise.all([StudentProfile.deleteMany({}), User.deleteMany({})]);
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createAndAuthUser(overrides = {}) {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const user = await User.create({
      username: `student_${suffix}`,
      email: `student_${suffix}@svit.edu.in`,
      passwordHash,
      name: "Aarav Patel",
      role: ROLES.STUDENT,
      isActive: true,
      isEmailVerified: true,
      ...overrides,
    });

    const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });
    return { user, cookie: `${AUTH_COOKIE_NAME}=${token}` };
  }

  const validProfilePayload = {
    fullName: "Aarav Patel",
    phone: "9876543210",
    parentPhone: "9876543211",
    permanentAddress: "12 MG Road, Vadodara, Gujarat",
    enrollmentNumber: "svit2024cs001",
    department: "Computer Engineering",
    year: 3,
    hostelBlock: "B",
    roomNumber: "204",
    parentName: "Rajesh Patel",
  };

  describe("authentication and RBAC", () => {
    it("returns 401 when unauthenticated", async () => {
      const getRes = await request(app).get("/api/v1/profile");
      expect(getRes.status).toBe(401);
      expect(getRes.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

      const putRes = await request(app).put("/api/v1/profile").send(validProfilePayload);
      expect(putRes.status).toBe(401);
      expect(putRes.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
    });

    it("returns 403 for security and admin roles", async () => {
      const security = await createAndAuthUser({ role: ROLES.SECURITY });
      const admin = await createAndAuthUser({ role: ROLES.ADMIN });

      const secGet = await request(app).get("/api/v1/profile").set("Cookie", security.cookie);
      expect(secGet.status).toBe(403);
      expect(secGet.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

      const adminPut = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", admin.cookie)
        .send(validProfilePayload);
      expect(adminPut.status).toBe(403);
      expect(adminPut.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
    });
  });

  describe("GET and PUT /api/v1/profile", () => {
    it("returns an incomplete default profile before the student saves any details", async () => {
      const { user, cookie } = await createAndAuthUser();

      const res = await request(app).get("/api/v1/profile").set("Cookie", cookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.profile).toMatchObject({
        user: user.id,
        username: user.username,
        email: user.email,
        fullName: "Aarav Patel",
        isComplete: false,
      });
      expect(res.body.data.profile.missingFields).toContain("phone");
      expect(res.body.data.profile.missingFields).toContain("roomNumber");
    });

    it("creates and updates own profile, enforces read-only username/email, and computes isComplete on server", async () => {
      const { user, cookie } = await createAndAuthUser();

      const putRes = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({
          ...validProfilePayload,
          isComplete: true,
          username: "spoofed_username",
          email: "spoofed@svit.edu.in",
          user: "507f1f77bcf86cd799439011",
        });

      expect(putRes.status).toBe(200);
      expect(putRes.body.success).toBe(true);
      expect(putRes.body.data.profile).toMatchObject({
        user: user.id,
        username: user.username,
        email: user.email,
        fullName: "Aarav Patel",
        phone: "9876543210",
        parentPhone: "9876543211",
        enrollmentNumber: "SVIT2024CS001",
        department: "Computer Engineering",
        year: 3,
        hostelBlock: "B",
        roomNumber: "204",
        parentName: "Rajesh Patel",
        // Still false until livePhoto & hostelCertificate are uploaded (PROF-BE-02)
        isComplete: false,
      });
      expect(putRes.body.data.profile.missingFields).toEqual(["livePhoto", "hostelCertificate"]);

      // Once documents exist on the profile, server marks isComplete=true
      await StudentProfile.findOneAndUpdate(
        { user: user.id },
        {
          livePhoto: {
            url: "https://cdn.example.com/photo.jpg",
            publicId: "photo_1",
            capturedAt: new Date(),
          },
          hostelCertificate: {
            url: "https://cdn.example.com/cert.pdf",
            publicId: "cert_1",
            mimeType: "application/pdf",
            uploadedAt: new Date(),
          },
        },
      );

      const getRes = await request(app).get("/api/v1/profile").set("Cookie", cookie);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.profile.isComplete).toBe(true);
      expect(getRes.body.data.profile.missingFields).toEqual([]);
    });

    it("isolates profiles so a student can only view and update their own profile", async () => {
      const studentA = await createAndAuthUser({ username: "student_a", email: "a@svit.edu.in" });
      const studentB = await createAndAuthUser({ username: "student_b", email: "b@svit.edu.in" });

      await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentA.cookie)
        .send({ ...validProfilePayload, roomNumber: "101", enrollmentNumber: "SVIT001" });

      const getB = await request(app).get("/api/v1/profile").set("Cookie", studentB.cookie);
      expect(getB.status).toBe(200);
      expect(getB.body.data.profile.user).toBe(studentB.user.id);
      expect(getB.body.data.profile.roomNumber).toBe("");

      // Even if studentB passes studentA's user id in body, only studentB's profile is updated
      const putB = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentB.cookie)
        .send({ user: studentA.user.id, roomNumber: "305" });
      expect(putB.status).toBe(200);
      expect(putB.body.data.profile.user).toBe(studentB.user.id);
      expect(putB.body.data.profile.roomNumber).toBe("305");

      const getA = await request(app).get("/api/v1/profile").set("Cookie", studentA.cookie);
      expect(getA.body.data.profile.roomNumber).toBe("101");
    });

    it("returns 400 validation error for invalid fields or matching student/parent phone", async () => {
      const { cookie } = await createAndAuthUser();

      const badPhone = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({ phone: "not-a-phone", year: 9 });
      expect(badPhone.status).toBe(400);
      expect(badPhone.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

      await request(app).put("/api/v1/profile").set("Cookie", cookie).send({ phone: "9876543210" });

      const sameParentPhone = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({ parentPhone: "9876543210" });
      expect(sameParentPhone.status).toBe(400);
      expect(sameParentPhone.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    });

    it("returns 409 when enrollmentNumber is already claimed by another student", async () => {
      const studentA = await createAndAuthUser({ username: "stu_1", email: "stu1@svit.edu.in" });
      const studentB = await createAndAuthUser({ username: "stu_2", email: "stu2@svit.edu.in" });

      await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentA.cookie)
        .send({ enrollmentNumber: "SVIT2024CS099" });

      const conflict = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentB.cookie)
        .send({ enrollmentNumber: "svit2024cs099" });

      expect(conflict.status).toBe(409);
      expect(conflict.body.error.code).toBe(ERROR_CODES.DUPLICATE_VALUE);
    });

    it("enforces exact 10-digit phone numbers (rejects <10, >10, and non-digits with 400)", async () => {
      const { cookie } = await createAndAuthUser();

      for (const invalidPhone of ["123456789", "12345678901", "+919876543210", "98765abcde"]) {
        const res = await request(app)
          .put("/api/v1/profile")
          .set("Cookie", cookie)
          .send({ phone: invalidPhone });
        expect(res.status, `Expected 400 for phone=${invalidPhone}`).toBe(400);
        expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
      }

      const validRes = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", cookie)
        .send({ phone: "9876543210" });
      expect(validRes.status).toBe(200);
      expect(validRes.body.data.profile.phone).toBe("9876543210");
    });

    it("returns 409 when phone number is already registered by another student, and allows self-update with same phone", async () => {
      const studentA = await createAndAuthUser({ username: "ph_1", email: "ph1@svit.edu.in" });
      const studentB = await createAndAuthUser({ username: "ph_2", email: "ph2@svit.edu.in" });
      const studentC = await createAndAuthUser({ username: "ph_3", email: "ph3@svit.edu.in" });

      // Two incomplete profiles without a phone number do not collide (sparse unique index).
      const noPhoneB = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentB.cookie)
        .send({ roomNumber: "102" });
      const noPhoneC = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentC.cookie)
        .send({ roomNumber: "103" });
      expect(noPhoneB.status).toBe(200);
      expect(noPhoneC.status).toBe(200);

      const firstSave = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentA.cookie)
        .send({ phone: "9123456789" });
      expect(firstSave.status).toBe(200);

      // Re-saving own existing phone number succeeds.
      const selfResave = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentA.cookie)
        .send({ phone: "9123456789", roomNumber: "205" });
      expect(selfResave.status).toBe(200);
      expect(selfResave.body.data.profile.phone).toBe("9123456789");

      // Another student claiming the same phone number is rejected with 409.
      const duplicate = await request(app)
        .put("/api/v1/profile")
        .set("Cookie", studentB.cookie)
        .send({ phone: "9123456789" });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.code).toBe(ERROR_CODES.DUPLICATE_VALUE);
      expect(duplicate.body.error.message).toBe("Phone number is already registered");
    });
  });
});
