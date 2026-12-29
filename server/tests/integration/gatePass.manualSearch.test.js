import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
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
import { createGatePass } from "../../src/modules/gate-passes/gatePass.service.js";
import { PassCounter } from "../../src/modules/gate-passes/passCounter.model.js";
import { ScanLog } from "../../src/modules/gate-passes/scanLog.model.js";
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

const HOUR_MS = 60 * 60 * 1000;

describe("POST /api/v1/gate-passes/verify/search", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StudentProfile.syncIndexes();
    await GatePass.syncIndexes();
    await PassCounter.syncIndexes();
    await ScanLog.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await ScanLog.deleteMany({});
    await GatePass.deleteMany({});
    await PassCounter.deleteMany({});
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

  async function createStudentWithProfile() {
    const student = await createUserCookie();
    await StudentProfile.create({
      user: student.user.id,
      fullName: "Aarav Patel",
      phone: "9876543210",
      parentPhone: "9123456780",
      permanentAddress: "123 MG Road",
      enrollmentNumber: "22CS001",
      department: "Computer Science",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      parentName: "Patel Parent",
      livePhoto: { url: "https://example.com/photo.jpg" },
      hostelCertificate: { url: "https://example.com/certificate.pdf" },
    });
    return student;
  }

  async function createPassFor(studentId) {
    const now = Date.now();
    return createGatePass({
      student: studentId,
      purpose: "Home visit",
      validFrom: new Date(now - HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
      expectedReturnAt: new Date(now + HOUR_MS),
    });
  }

  function postSearch(cookie, query) {
    const req = request(app).post("/api/v1/gate-passes/verify/search");
    if (cookie) req.set("Cookie", cookie);
    return req.send({ query });
  }

  it("returns 401 unauthenticated and 403 for students", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);

    const unauth = await postSearch(null, pass.passNumber);
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const forbidden = await postSearch(student.cookie, pass.passNumber);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("returns 400 for a missing or blank query", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const missing = await request(app)
      .post("/api/v1/gate-passes/verify/search")
      .set("Cookie", security.cookie)
      .send({});
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    const blank = await postSearch(security.cookie, "   ");
    expect(blank.status).toBe(400);
    expect(blank.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("finds a GENERATED pass by pass number (case-insensitive) and returns the verify card; admin may search too", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postSearch(security.cookie, pass.passNumber.toLowerCase());

    expect(res.status).toBe(200);
    const card = res.body.data;
    expect(card.pass).toMatchObject({
      id: pass.id,
      passNumber: pass.passNumber,
      status: PASS_STATUSES.GENERATED,
    });
    expect(card.allowedAction).toBe("exit");
    expect(card.destination).toBe("Home visit");
    expect(card.reason).toBe("Home visit");
    expect(card.student).toMatchObject({
      id: student.user.id,
      photoUrl: "https://example.com/photo.jpg",
      roomNo: "214",
      hostelName: "Boys Hostel A",
      enrollmentNo: "22CS001",
      branch: "Computer Science",
    });

    const logs = await ScanLog.find({ action: "search" }).lean();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actor: security.user._id,
      pass: pass._id,
      result: "success",
      reason: "",
      passStatus: PASS_STATUSES.GENERATED,
    });

    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const adminRes = await postSearch(admin.cookie, pass.passNumber);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.pass.id).toBe(pass.id);
  });

  it("finds the active OUT pass by exact student username (case-insensitive) with allowedAction entry", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postSearch(security.cookie, student.user.username.toUpperCase());

    expect(res.status).toBe(200);
    expect(res.body.data.pass.id).toBe(pass.id);
    expect(res.body.data.status).toBe(PASS_STATUSES.OUT);
    expect(res.body.data.allowedAction).toBe("entry");
  });

  it("rejects a RETURNED pass found by number with PASS_ALREADY_USED and logs it", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    await transitionPassStatus(pass, PASS_STATUSES.RETURNED);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postSearch(security.cookie, pass.passNumber);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const logs = await ScanLog.find({ action: "search" }).lean();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      pass: pass._id,
      result: "rejected",
      reason: ERROR_CODES.PASS_ALREADY_USED,
      passStatus: PASS_STATUSES.RETURNED,
    });
  });

  it("returns 404 for an unknown query and for a username with no active pass", async () => {
    const student = await createStudentWithProfile();
    const returnedPass = await createPassFor(student.user.id);
    await transitionPassStatus(returnedPass, PASS_STATUSES.OUT);
    await transitionPassStatus(returnedPass, PASS_STATUSES.RETURNED);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const unknownRes = await postSearch(security.cookie, "GP-9999-9999");
    expect(unknownRes.status).toBe(404);
    expect(unknownRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);

    const usernameRes = await postSearch(security.cookie, student.user.username);
    expect(usernameRes.status).toBe(404);
    expect(usernameRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);

    const logs = await ScanLog.find({ action: "search" }).sort({ createdAt: 1 }).lean();
    expect(logs).toHaveLength(2);
    expect(
      logs.every(
        (l) => l.result === "rejected" && l.reason === ERROR_CODES.NOT_FOUND && l.pass === null,
      ),
    ).toBe(true);
  });
});
