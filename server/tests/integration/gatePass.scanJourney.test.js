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
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";
import { signQrToken } from "../../src/modules/gate-passes/qr.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

const HOUR_MS = 60 * 60 * 1000;

// QA-01 journey coverage: the per-endpoint suites cover each scan
// API in isolation; this file exercises the full GENERATED -> OUT ->
// RETURNED sequence through HTTP, including a wrong-role attempt
// mid-journey and the end-to-end late-return flag.
describe("gate pass scan journey (QA-01)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StudentProfile.syncIndexes();
    await GatePass.syncIndexes();
    await PassCounter.syncIndexes();
  }, 180_000);

  afterEach(async () => {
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

  async function createPassFor(studentId, overrides = {}) {
    const now = Date.now();
    return createGatePass({
      student: studentId,
      purpose: "Home visit",
      validFrom: new Date(now - 3 * HOUR_MS),
      validTo: new Date(now + HOUR_MS),
      expectedReturnAt: new Date(now + HOUR_MS),
      ...overrides,
    });
  }

  function signFor(pass) {
    const now = Date.now();
    return signQrToken({
      passId: pass.id,
      validFrom: new Date(now - HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
    }).token;
  }

  function postScan(path, cookie, code) {
    const req = request(app).post(path);
    if (cookie) req.set("Cookie", cookie);
    return req.send({ code });
  }

  const postVerify = (cookie, code) => postScan("/api/v1/gate-passes/verify", cookie, code);
  const postExit = (cookie, code) => postScan("/api/v1/gate-passes/verify/exit", cookie, code);
  const postEntry = (cookie, code) => postScan("/api/v1/gate-passes/verify/entry", cookie, code);

  it("walks GENERATED -> OUT -> RETURNED via HTTP, blocks a student-role entry mid-journey, and flags the late return", async () => {
    const student = await createStudentWithProfile();
    const guard = await createUserCookie({ role: ROLES.SECURITY });
    const now = Date.now();
    // Expected return two hours ago: any entry now is past deadline + grace.
    const pass = await createPassFor(student.user.id, {
      expectedReturnAt: new Date(now - 2 * HOUR_MS),
    });
    const token = signFor(pass);

    const verifyExit = await postVerify(guard.cookie, token);
    expect(verifyExit.status).toBe(200);
    expect(verifyExit.body.data).toMatchObject({
      status: PASS_STATUSES.GENERATED,
      allowedAction: "exit",
    });

    const exitRes = await postExit(guard.cookie, token);
    expect(exitRes.status).toBe(200);
    expect(exitRes.body.data).toMatchObject({
      status: PASS_STATUSES.OUT,
      allowedAction: "entry",
    });

    let stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.OUT);
    expect(stored.actualOutAt).toBeTruthy();
    expect(String(stored.exitedBy)).toBe(guard.user.id);

    const verifyEntry = await postVerify(guard.cookie, token);
    expect(verifyEntry.status).toBe(200);
    expect(verifyEntry.body.data).toMatchObject({
      status: PASS_STATUSES.OUT,
      allowedAction: "entry",
    });

    // Wrong role mid-journey: the student cannot confirm their own entry.
    const studentEntry = await postEntry(student.cookie, token);
    expect(studentEntry.status).toBe(403);
    expect(studentEntry.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

    stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.OUT);
    expect(stored.actualInAt).toBeFalsy();

    const entryRes = await postEntry(guard.cookie, token);
    expect(entryRes.status).toBe(200);
    expect(entryRes.body.data).toMatchObject({
      status: PASS_STATUSES.RETURNED,
      allowedAction: null,
      isLate: true,
    });

    stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.RETURNED);
    expect(stored.actualInAt).toBeTruthy();
    expect(String(stored.enteredBy)).toBe(guard.user.id);
    expect(stored.isLate).toBe(true);

    // The used pass (and its QR) is now rejected everywhere.
    const verifyUsed = await postVerify(guard.cookie, token);
    expect(verifyUsed.status).toBe(409);
    expect(verifyUsed.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const exitUsed = await postExit(guard.cookie, token);
    expect(exitUsed.status).toBe(409);
    expect(exitUsed.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);
  });

  it("rejects exit confirmation for an OVERDUE pass without changing it", async () => {
    const student = await createStudentWithProfile();
    const guard = await createUserCookie({ role: ROLES.SECURITY });
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    await transitionPassStatus(pass, PASS_STATUSES.OVERDUE);

    const res = await postExit(guard.cookie, signFor(pass));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.OVERDUE);
    expect(stored.actualInAt).toBeFalsy();
  });
});
