import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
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
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";
import * as uploadService from "../../src/services/upload.service.js";

const HOUR_MS = 60 * 60 * 1000;

describe("POST /api/v1/gate-passes/verify", () => {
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

  function postVerify(cookie, code) {
    const req = request(app).post("/api/v1/gate-passes/verify");
    if (cookie) req.set("Cookie", cookie);
    return req.send({ code });
  }

  it("returns 401 without a session cookie", async () => {
    const res = await postVerify(null, "TOKEN-123");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("returns 403 for the student role", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);

    const res = await postVerify(student.cookie, signFor(pass));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("returns 400 for a missing or blank code", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const missing = await request(app)
      .post("/api/v1/gate-passes/verify")
      .set("Cookie", security.cookie)
      .send({});
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    const blank = await postVerify(security.cookie, "   ");
    expect(blank.status).toBe(400);
    expect(blank.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("returns the student card with allowedAction exit for a GENERATED pass (security and admin)", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const token = signFor(pass);

    const security = await createUserCookie({ role: ROLES.SECURITY });
    const res = await postVerify(security.cookie, token);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const card = res.body.data;
    expect(card.allowedAction).toBe("exit");
    expect(card.status).toBe(PASS_STATUSES.GENERATED);
    expect(card.destination).toBe("Home visit");
    expect(card.reason).toBe("Home visit");
    expect(card.pass).toMatchObject({
      id: pass.id,
      passNumber: pass.passNumber,
      status: PASS_STATUSES.GENERATED,
    });
    expect(card.pass.validFrom).toBeDefined();
    expect(card.pass.expectedReturnAt).toBeDefined();
    expect(card.student).toMatchObject({
      id: student.user.id,
      name: "Test User",
      photoUrl: "https://example.com/photo.jpg",
      roomNo: "214",
      hostelName: "Boys Hostel A",
      enrollmentNo: "22CS001",
      branch: "Computer Science",
    });
    expect(card.student.passwordHash).toBeUndefined();

    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const adminRes = await postVerify(admin.cookie, token);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.pass.id).toBe(pass.id);
  });

  it("allows entry for OUT and OVERDUE passes", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const outRes = await postVerify(security.cookie, signFor(pass));
    expect(outRes.status).toBe(200);
    expect(outRes.body.data.allowedAction).toBe("entry");
    expect(outRes.body.data.status).toBe(PASS_STATUSES.OUT);

    await transitionPassStatus(pass, PASS_STATUSES.OVERDUE);
    const overdueRes = await postVerify(security.cookie, signFor(pass));
    expect(overdueRes.status).toBe(200);
    expect(overdueRes.body.data.allowedAction).toBe("entry");
    expect(overdueRes.body.data.status).toBe(PASS_STATUSES.OVERDUE);
  });

  it("allows verifying a late return with an expired QR token once the pass is OUT", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const expiredToken = jwt.sign(
      { sub: pass.id, exp: Math.floor((Date.now() - HOUR_MS) / 1000) },
      env.qrSecret,
      { jwtid: "nonce-expired-late-return" },
    );
    const res = await postVerify(security.cookie, expiredToken);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: PASS_STATUSES.OUT,
      allowedAction: "entry",
      qrExpired: true,
    });
  });

  it("rejects tampered and wrongly-signed tokens with QR_INVALID", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const wrongSecret = jwt.sign({ sub: pass.id }, "a-completely-different-secret-32chars", {
      expiresIn: 3600,
      jwtid: "nonce-1",
    });
    const wrongRes = await postVerify(security.cookie, wrongSecret);
    expect(wrongRes.status).toBe(401);
    expect(wrongRes.body.error.code).toBe(ERROR_CODES.QR_INVALID);

    const garbageRes = await postVerify(security.cookie, "not-a-real-token");
    expect(garbageRes.status).toBe(401);
    expect(garbageRes.body.error.code).toBe(ERROR_CODES.QR_INVALID);
  });

  it("rejects expired tokens with QR_EXPIRED and future tokens with QR_NOT_YET_VALID", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const expiredToken = jwt.sign(
      { sub: pass.id, exp: Math.floor((Date.now() - HOUR_MS) / 1000) },
      env.qrSecret,
      { jwtid: "nonce-expired" },
    );
    const expiredRes = await postVerify(security.cookie, expiredToken);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe(ERROR_CODES.QR_EXPIRED);

    const futureToken = signFor(pass, {
      validFrom: new Date(Date.now() + HOUR_MS),
      validTo: new Date(Date.now() + 2 * HOUR_MS),
    });
    const futureRes = await postVerify(security.cookie, futureToken);
    expect(futureRes.status).toBe(401);
    expect(futureRes.body.error.code).toBe(ERROR_CODES.QR_NOT_YET_VALID);
  });

  it("returns 404 for a validly signed token whose pass does not exist", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });
    const unknownId = new mongoose.Types.ObjectId().toString();
    const token = signQrToken({
      passId: unknownId,
      validTo: new Date(Date.now() + HOUR_MS),
    }).token;

    const res = await postVerify(security.cookie, token);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.NOT_FOUND);
  });

  it("rejects RETURNED passes with PASS_ALREADY_USED", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    await transitionPassStatus(pass, PASS_STATUSES.RETURNED);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postVerify(security.cookie, signFor(pass));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);
  });

  it("rejects CANCELLED passes with PASS_CANCELLED", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.CANCELLED);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postVerify(security.cookie, signFor(pass));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.PASS_CANCELLED);
  });

  it("rejects EXPIRED passes with PASS_EXPIRED even when the token window is still valid", async () => {
    const student = await createStudentWithProfile();
    const pass = await GatePass.create({
      passNumber: "GP-2601-9901",
      student: student.user.id,
      status: PASS_STATUSES.EXPIRED,
      purpose: "Home visit",
      validFrom: new Date(Date.now() - HOUR_MS),
      validTo: new Date(Date.now() + 2 * HOUR_MS),
      expiredAt: new Date(Date.now() - 30 * 60 * 1000),
    });
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postVerify(security.cookie, signFor(pass));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.PASS_EXPIRED);
  });

  it("rejects CANCELLED future passes with 409 PASS_CANCELLED instead of 401 QR_NOT_YET_VALID", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id, {
      validFrom: new Date(Date.now() + HOUR_MS),
      validTo: new Date(Date.now() + 3 * HOUR_MS),
    });
    await transitionPassStatus(pass, PASS_STATUSES.CANCELLED);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postVerify(security.cookie, signFor(pass));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.PASS_CANCELLED);
  });

  it("verifies, confirms exit, and confirms entry using a GP-YYMM-NNNN pass number", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const verifyRes = await postVerify(security.cookie, pass.passNumber.toLowerCase());
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.pass.id).toBe(pass.id);
    expect(verifyRes.body.data.allowedAction).toBe("exit");

    const exitRes = await request(app)
      .post("/api/v1/gate-passes/verify/exit")
      .set("Cookie", security.cookie)
      .send({ code: pass.passNumber });
    expect(exitRes.status).toBe(200);
    expect(exitRes.body.data.status).toBe(PASS_STATUSES.OUT);
    expect(exitRes.body.data.allowedAction).toBe("entry");

    const entryRes = await request(app)
      .post("/api/v1/gate-passes/verify/entry")
      .set("Cookie", security.cookie)
      .send({ code: pass.passNumber });
    expect(entryRes.status).toBe(200);
    expect(entryRes.body.data.status).toBe(PASS_STATUSES.RETURNED);
    expect(entryRes.body.data.allowedAction).toBeNull();
  });

  it("refreshes expired signed photo URLs using livePhoto.publicId when verifying a pass", async () => {
    const student = await createUserCookie();
    await StudentProfile.create({
      user: student.user.id,
      fullName: "Prashant Girge",
      phone: "9876543210",
      parentPhone: "9123456780",
      permanentAddress: "123 MG Road",
      enrollmentNumber: "22CS002",
      department: "Computer Science",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "215",
      parentName: "Girge Parent",
      livePhoto: {
        url: "https://example.com/expired-photo.png",
        publicId: "svit-gate-pass/students/u1/live-photo/abc",
        format: "png",
      },
      hostelCertificate: { url: "https://example.com/certificate.pdf" },
    });
    const pass = await createPassFor(student.user.id);
    const token = signFor(pass);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const signSpy = vi
      .spyOn(uploadService, "getSignedFileUrl")
      .mockReturnValue("https://signed.example/fresh-photo.png");

    try {
      const res = await postVerify(security.cookie, token);
      expect(res.status).toBe(200);
      expect(signSpy).toHaveBeenCalledWith("svit-gate-pass/students/u1/live-photo/abc", {
        resourceType: "image",
        format: "png",
      });
      expect(res.body.data.student.photoUrl).toBe("https://signed.example/fresh-photo.png");
    } finally {
      signSpy.mockRestore();
    }
  });
});
