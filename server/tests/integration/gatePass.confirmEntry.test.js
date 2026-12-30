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
import { signQrToken } from "../../src/modules/gate-passes/qr.service.js";
import { confirmEntryForScan } from "../../src/modules/gate-passes/scan.service.js";
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

describe("POST /api/v1/gate-passes/verify/entry", () => {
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
      validFrom: new Date(now - HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
      expectedReturnAt: new Date(now + HOUR_MS),
      ...overrides,
    });
  }

  function signFor(pass, overrides = {}) {
    const now = Date.now();
    return signQrToken({
      passId: pass.id,
      validFrom: new Date(now - HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
      ...overrides,
    }).token;
  }

  function postEntry(cookie, code) {
    const req = request(app).post("/api/v1/gate-passes/verify/entry");
    if (cookie) req.set("Cookie", cookie);
    return req.send({ code });
  }

  it("returns 401 unauthenticated and 403 for the student role", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const token = signFor(pass);

    const unauth = await postEntry(null, token);
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const studentRes = await postEntry(student.cookie, token);
    expect(studentRes.status).toBe(403);
    expect(studentRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("returns 400 FAILED for a blank code (VALIDATION_ERROR)", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postEntry(security.cookie, "   ");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("moves OUT to RETURNED stamping actualInAt, enteredBy and on-time isLate=false", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const before = Date.now();
    const res = await postEntry(security.cookie, signFor(pass));
    const after = Date.now();

    expect(res.status).toBe(200);
    const { pass: updatedPass, student: cardStudent, allowedAction, isLate } = res.body.data;
    expect(updatedPass.status).toBe(PASS_STATUSES.RETURNED);
    expect(res.body.data.status).toBe(PASS_STATUSES.RETURNED);
    expect(allowedAction).toBeNull();
    expect(isLate).toBe(false);
    expect(updatedPass.isLate).toBe(false);
    expect(updatedPass.enteredBy).toBe(security.user.id);
    expect(updatedPass.returnedAt).toBe(updatedPass.actualInAt);
    expect(cardStudent.photoUrl).toBe("https://example.com/photo.jpg");

    const actualInAt = new Date(updatedPass.actualInAt).getTime();
    expect(actualInAt).toBeGreaterThanOrEqual(before);
    expect(actualInAt).toBeLessThanOrEqual(after);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.RETURNED);
    expect(String(stored.enteredBy)).toBe(security.user.id);
    expect(stored.isLate).toBe(false);
  });

  it("flags OVERDUE late entries isLate=true", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id, {
      expectedReturnAt: new Date(Date.now() - 2 * HOUR_MS),
    });
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    await transitionPassStatus(pass, PASS_STATUSES.OVERDUE);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postEntry(security.cookie, signFor(pass));

    expect(res.status).toBe(200);
    expect(res.body.data.pass.status).toBe(PASS_STATUSES.RETURNED);
    expect(res.body.data.isLate).toBe(true);
    expect(res.body.data.pass.isLate).toBe(true);
  });

  it("computes isLate at the exact grace boundary (deadline + 30m, service now injected)", async () => {
    const student = await createStudentWithProfile();
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const expectedReturnAt = new Date(Date.now() - HOUR_MS);

    const onBoundaryPass = await createPassFor(student.user.id, { expectedReturnAt });
    await transitionPassStatus(onBoundaryPass, PASS_STATUSES.OUT);
    const onBoundary = await confirmEntryForScan({
      code: signFor(onBoundaryPass),
      guardId: security.user.id,
      now: new Date(expectedReturnAt.getTime() + 30 * 60 * 1000),
    });
    expect(onBoundary.isLate).toBe(false);
    expect(onBoundary.pass.isLate).toBe(false);

    const latePass = await createPassFor(student.user.id, { expectedReturnAt });
    await transitionPassStatus(latePass, PASS_STATUSES.OUT);
    const late = await confirmEntryForScan({
      code: signFor(latePass),
      guardId: security.user.id,
      now: new Date(expectedReturnAt.getTime() + 30 * 60 * 1000 + 1000),
    });
    expect(late.isLate).toBe(true);
    expect(late.pass.isLate).toBe(true);
  });

  it("rejects entry for a GENERATED pass (not exited yet) with INVALID_STATUS_TRANSITION", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postEntry(security.cookie, signFor(pass));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.INVALID_STATUS_TRANSITION);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.GENERATED);
    expect(stored.actualInAt).toBeNull();
  });

  it("rejects a second entry and invalidates the QR for verify afterwards", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const security = await createUserCookie({ role: ROLES.SECURITY });
    const token = signFor(pass);

    const first = await postEntry(security.cookie, token);
    expect(first.status).toBe(200);

    const second = await postEntry(security.cookie, token);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const verifyRes = await request(app)
      .post("/api/v1/gate-passes/verify")
      .set("Cookie", security.cookie)
      .send({ code: token });
    expect(verifyRes.status).toBe(409);
    expect(verifyRes.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.actualInAt.toISOString()).toBe(first.body.data.pass.actualInAt);
  });

  it("allows exactly one of two concurrent entry confirmations", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const token = signFor(pass);
    const guardA = await createUserCookie({ role: ROLES.SECURITY });
    const guardB = await createUserCookie({ role: ROLES.SECURITY });

    const results = await Promise.allSettled([
      postEntry(guardA.cookie, token),
      postEntry(guardB.cookie, token),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled" && r.value.status === 200);
    const rejected = results.filter((r) => r.status === "fulfilled" && r.value.status === 409);
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].value.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.RETURNED);
    expect(String(stored.enteredBy)).toBe(fulfilled[0].value.body.data.pass.enteredBy);
  });

  it("rejects RETURNED, CANCELLED and EXPIRED passes with their distinct codes", async () => {
    const student = await createStudentWithProfile();
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const returnedPass = await createPassFor(student.user.id);
    await transitionPassStatus(returnedPass, PASS_STATUSES.OUT);
    await transitionPassStatus(returnedPass, PASS_STATUSES.RETURNED);
    const returnedRes = await postEntry(security.cookie, signFor(returnedPass));
    expect(returnedRes.status).toBe(409);
    expect(returnedRes.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const cancelledPass = await createPassFor(student.user.id);
    await transitionPassStatus(cancelledPass, PASS_STATUSES.CANCELLED);
    const cancelledRes = await postEntry(security.cookie, signFor(cancelledPass));
    expect(cancelledRes.status).toBe(409);
    expect(cancelledRes.body.error.code).toBe(ERROR_CODES.PASS_CANCELLED);

    const expiredPass = await GatePass.create({
      passNumber: "GP-2601-9903",
      student: student.user.id,
      status: PASS_STATUSES.EXPIRED,
      purpose: "Home visit",
      validFrom: new Date(Date.now() - HOUR_MS),
      validTo: new Date(Date.now() + 2 * HOUR_MS),
      expiredAt: new Date(Date.now() - 30 * MINUTE_MS),
    });
    const expiredRes = await postEntry(security.cookie, signFor(expiredPass));
    expect(expiredRes.status).toBe(409);
    expect(expiredRes.body.error.code).toBe(ERROR_CODES.PASS_EXPIRED);
  });

  it("rejects tampered tokens without touching the pass", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const wrongSecret = jwt.sign({ sub: pass.id }, "a-completely-different-secret-32chars", {
      expiresIn: 3600,
      jwtid: "nonce-1",
    });
    const wrongRes = await postEntry(security.cookie, wrongSecret);
    expect(wrongRes.status).toBe(401);
    expect(wrongRes.body.error.code).toBe(ERROR_CODES.QR_INVALID);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.OUT);
    expect(stored.actualInAt).toBeNull();
  });

  it("records a late return even when the QR token has expired", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id, {
      expectedReturnAt: new Date(Date.now() - 2 * HOUR_MS),
    });
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const expiredToken = jwt.sign(
      { sub: pass.id, exp: Math.floor((Date.now() - HOUR_MS) / 1000) },
      env.qrSecret,
      { jwtid: "nonce-expired" },
    );
    const expiredRes = await postEntry(security.cookie, expiredToken);

    expect(expiredRes.status).toBe(200);
    expect(expiredRes.body.data).toMatchObject({
      status: PASS_STATUSES.RETURNED,
      allowedAction: null,
      isLate: true,
    });
    expect(expiredRes.body.data.pass.actualInAt).toBeTruthy();

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.RETURNED);
    expect(stored.actualInAt).toBeInstanceOf(Date);
    expect(stored.isLate).toBe(true);
  });

  it("still rejects an expired token for a GENERATED pass on entry", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const expiredToken = jwt.sign(
      { sub: pass.id, exp: Math.floor((Date.now() - HOUR_MS) / 1000) },
      env.qrSecret,
      { jwtid: "nonce-expired" },
    );
    const res = await postEntry(security.cookie, expiredToken);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(ERROR_CODES.QR_EXPIRED);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.GENERATED);
    expect(stored.actualInAt).toBeNull();
  });
});
