import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { PASS_STATUSES } from "../../src/constants/passStatus.js";
import { ROLES } from "../../src/constants/roles.js";
import { AUTH_COOKIE_NAME } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { GatePass } from "../../src/modules/gate-passes/gatePass.model.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";
import * as uploadService from "../../src/services/upload.service.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe("GET /api/v1/dashboard/admin/currently-out", () => {
  let mongoServer;
  let sequence = 0;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await GatePass.syncIndexes();
    await StudentProfile.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await GatePass.deleteMany({});
    await StudentProfile.deleteMany({});
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createUserCookie(overrides = {}) {
    const user = await User.create({
      username: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      email: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@svit.edu.in`,
      passwordHash: "test-hash-not-a-real-hash",
      name: "Test User",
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

  async function createStudentWithProfile(profileOverrides = {}) {
    const { user } = await createUserCookie();
    const profile = await StudentProfile.create({
      user: user.id,
      fullName: user.name,
      enrollmentNumber: `ENR${Date.now()}${Math.floor(Math.random() * 1000)}`,
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      livePhoto: { url: "https://example.com/photo.jpg", publicId: "photo-1" },
      ...profileOverrides,
    });
    return { user, profile };
  }

  async function createPassDirect(studentId, overrides = {}) {
    sequence += 1;
    const now = Date.now();
    return GatePass.create({
      passNumber: `GP-2601-${String(3000 + sequence)}`,
      student: studentId,
      purpose: "Home visit",
      validFrom: new Date(now - 2 * HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
      expectedReturnAt: new Date(now + HOUR_MS),
      actualOutAt: new Date(now - HOUR_MS),
      ...overrides,
    });
  }

  function getCurrentlyOut(cookie) {
    const req = request(app).get("/api/v1/dashboard/admin/currently-out");
    if (cookie) req.set("Cookie", cookie);
    return req;
  }

  it("returns 401 unauthenticated and 403 for students", async () => {
    const unauth = await getCurrentlyOut(null);
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const student = await createUserCookie();
    const forbidden = await getCurrentlyOut(student.cookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("lists OUT and OVERDUE students with photo, room, destination and times, overdue first", async () => {
    const outStudent = await createStudentWithProfile();
    const overdueStudent = await createStudentWithProfile({ roomNumber: "315" });
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const now = Date.now();
    await createPassDirect(outStudent.user.id, {
      status: PASS_STATUSES.OUT,
      expectedReturnAt: new Date(now + DAY_MS),
    });
    await createPassDirect(overdueStudent.user.id, {
      status: PASS_STATUSES.OVERDUE,
      expectedReturnAt: new Date(now - DAY_MS),
    });
    await createPassDirect(outStudent.user.id, { status: PASS_STATUSES.GENERATED });
    await createPassDirect(overdueStudent.user.id, { status: PASS_STATUSES.RETURNED });

    const signSpy = vi
      .spyOn(uploadService, "getSignedFileUrl")
      .mockReturnValue("https://signed.example/fresh-photo.jpg");

    try {
      const res = await getCurrentlyOut(security.cookie);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ count: 2, overdueCount: 1, outCount: 1 });
      expect(signSpy).toHaveBeenCalledWith("photo-1", { resourceType: "image", format: "jpg" });

      const [first, second] = res.body.data.students;
      expect(first).toMatchObject({
        status: PASS_STATUSES.OVERDUE,
        studentId: overdueStudent.user.id,
        studentName: "Test User",
        photoUrl: "https://signed.example/fresh-photo.jpg",
        hostelBlock: "Boys Hostel A",
        roomNumber: "315",
        destination: "Home visit",
      });
      expect(new Date(first.expectedReturnAt).getTime()).toBe(now - DAY_MS);
      expect(new Date(first.actualOutAt).getTime()).toBeLessThan(now);

      expect(second).toMatchObject({
        status: PASS_STATUSES.OUT,
        studentId: outStudent.user.id,
        roomNumber: "214",
      });
    } finally {
      signSpy.mockRestore();
    }
  });

  it("returns an empty list when nobody is out, and is accessible to admins", async () => {
    const admin = await createUserCookie({ role: ROLES.ADMIN });

    const res = await getCurrentlyOut(admin.cookie);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ count: 0, overdueCount: 0, outCount: 0, students: [] });
  });
});
