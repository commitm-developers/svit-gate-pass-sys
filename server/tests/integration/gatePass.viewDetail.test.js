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
import { PassCounter } from "../../src/modules/gate-passes/passCounter.model.js";
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

const HOUR_MS = 60 * 60 * 1000;

describe("Gate pass detail & historical QR API (GET /api/v1/gate-passes/:id)", () => {
  let mongoServer;
  let sequence = 0;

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

  let phoneCounter = 0;

  async function createStudentWithProfile(enrollmentNumber = "22CS001") {
    const student = await createUserCookie({ name: "Aarav Patel" });
    phoneCounter += 1;
    const phone = String(9876543209 + phoneCounter);
    await StudentProfile.create({
      user: student.user.id,
      fullName: "Aarav Patel",
      phone,
      parentPhone: "9123456780",
      permanentAddress: "123 MG Road",
      enrollmentNumber,
      department: "Computer Engineering",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      parentName: "Patel Parent",
      livePhoto: { url: "https://example.com/photo.jpg" },
      hostelCertificate: { url: "https://example.com/certificate.pdf" },
      verificationStatus: "VERIFIED",
      verifiedAt: new Date("2026-01-01T10:00:00.000Z"),
    });
    return student;
  }

  async function createPassViaApi(cookie, overrides = {}) {
    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const outTime = new Date(Date.now() + 2 * HOUR_MS);
    const inTime = new Date(Date.now() + 6 * HOUR_MS);
    const res = await request(app)
      .post("/api/v1/gate-passes")
      .set("Cookie", cookie)
      .send({
        purpose: "Home visit",
        destination: "Nashik",
        outTime: outTime.toISOString(),
        inTime: inTime.toISOString(),
        ...overrides,
      });
    expect(res.status).toBe(201);
    const approveRes = await request(app)
      .patch(`/api/v1/admin/gate-passes/${res.body.data.pass.id}/decision`)
      .set("Cookie", admin.cookie)
      .send({ decision: "APPROVED" });
    expect(approveRes.status).toBe(200);
    return approveRes.body.data;
  }

  it("returns original qrToken, student profile info, and omits qrToken from listPasses", async () => {
    const student = await createStudentWithProfile();
    const { pass, qrToken } = await createPassViaApi(student.cookie);

    expect(pass.qrToken).toBeUndefined();
    expect(typeof qrToken).toBe("string");

    const listRes = await request(app).get("/api/v1/gate-passes").set("Cookie", student.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.passes[0].qrToken).toBeUndefined();

    const detailRes = await request(app)
      .get(`/api/v1/gate-passes/${pass.id}`)
      .set("Cookie", student.cookie);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.success).toBe(true);
    expect(detailRes.body.data.qrToken).toBe(qrToken);
    expect(detailRes.body.data.pass.qrToken).toBeUndefined();
    expect(detailRes.body.data.pass).toMatchObject({
      id: pass.id,
      passNumber: pass.passNumber,
      purpose: "Home visit",
      destination: "Nashik",
      status: PASS_STATUSES.GENERATED,
    });
    expect(detailRes.body.data.student).toMatchObject({
      fullName: "Aarav Patel",
      enrollmentNumber: "22CS001",
      department: "Computer Engineering",
      year: 3,
      phone: "9876543210",
      photoUrl: "https://example.com/photo.jpg",
    });
    expect(detailRes.body.data.verification).toMatchObject({
      exitedBy: null,
      enteredBy: null,
      profileVerificationStatus: "VERIFIED",
    });
  });

  it("preserves original QR and guard info through OUT -> RETURNED and keeps pass non-scannable", async () => {
    const student = await createStudentWithProfile();
    const guard = await createUserCookie({ role: ROLES.SECURITY, name: "Guard Ramesh" });
    const { pass, qrToken } = await createPassViaApi(student.cookie);

    // Make the pass window currently active so security can scan exit/entry.
    await GatePass.findByIdAndUpdate(pass.id, {
      $set: { validFrom: new Date(Date.now() - HOUR_MS) },
    });
    // Also sign a currently active token or use passNumber for exit/entry; keep original qrToken stored.
    const exitRes = await request(app)
      .post("/api/v1/gate-passes/verify/exit")
      .set("Cookie", guard.cookie)
      .send({ code: pass.passNumber });
    expect(exitRes.status).toBe(200);

    const outDetail = await request(app)
      .get(`/api/v1/gate-passes/${pass.id}`)
      .set("Cookie", student.cookie);
    expect(outDetail.status).toBe(200);
    expect(outDetail.body.data.pass.status).toBe(PASS_STATUSES.OUT);
    expect(outDetail.body.data.qrToken).toBe(qrToken);
    expect(outDetail.body.data.pass.actualOutAt).toBeTruthy();
    expect(outDetail.body.data.verification.exitedBy).toMatchObject({
      id: guard.user.id,
      name: "Guard Ramesh",
    });

    const entryRes = await request(app)
      .post("/api/v1/gate-passes/verify/entry")
      .set("Cookie", guard.cookie)
      .send({ code: pass.passNumber });
    expect(entryRes.status).toBe(200);

    const returnedDetail = await request(app)
      .get(`/api/v1/gate-passes/${pass.id}`)
      .set("Cookie", student.cookie);
    expect(returnedDetail.status).toBe(200);
    expect(returnedDetail.body.data.pass.status).toBe(PASS_STATUSES.RETURNED);
    expect(returnedDetail.body.data.qrToken).toBe(qrToken);
    expect(returnedDetail.body.data.pass.actualOutAt).toBeTruthy();
    expect(returnedDetail.body.data.pass.actualInAt).toBeTruthy();
    expect(returnedDetail.body.data.verification.enteredBy).toMatchObject({
      id: guard.user.id,
      name: "Guard Ramesh",
    });

    // Viewing the returned pass did not reactivate it, and its QR remains rejected.
    const verifyReturned = await request(app)
      .post("/api/v1/gate-passes/verify")
      .set("Cookie", guard.cookie)
      .send({ code: qrToken });
    expect(verifyReturned.status).toBe(409);
    expect(verifyReturned.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);

    const exitReturned = await request(app)
      .post("/api/v1/gate-passes/verify/exit")
      .set("Cookie", guard.cookie)
      .send({ code: qrToken });
    expect(exitReturned.status).toBe(409);
    expect(exitReturned.body.error.code).toBe(ERROR_CODES.PASS_ALREADY_USED);
  });

  it("returns historical details for EXPIRED and CANCELLED passes without making them scannable", async () => {
    const student = await createStudentWithProfile();
    const guard = await createUserCookie({ role: ROLES.SECURITY });

    const createdCancelled = await createPassViaApi(student.cookie);
    await request(app)
      .post(`/api/v1/gate-passes/${createdCancelled.pass.id}/cancel`)
      .set("Cookie", student.cookie)
      .send({});

    const cancelledDetail = await request(app)
      .get(`/api/v1/gate-passes/${createdCancelled.pass.id}`)
      .set("Cookie", student.cookie);
    expect(cancelledDetail.status).toBe(200);
    expect(cancelledDetail.body.data.pass.status).toBe(PASS_STATUSES.CANCELLED);
    expect(cancelledDetail.body.data.qrToken).toBe(createdCancelled.qrToken);

    const scanCancelled = await request(app)
      .post("/api/v1/gate-passes/verify")
      .set("Cookie", guard.cookie)
      .send({ code: cancelledDetail.body.data.qrToken });
    expect(scanCancelled.status).toBe(409);
    expect(scanCancelled.body.error.code).toBe(ERROR_CODES.PASS_CANCELLED);

    const createdExpired = await createPassViaApi(student.cookie);
    const expiredDoc = await GatePass.findById(createdExpired.pass.id);
    await transitionPassStatus(expiredDoc, PASS_STATUSES.EXPIRED);

    const expiredDetail = await request(app)
      .get(`/api/v1/gate-passes/${createdExpired.pass.id}`)
      .set("Cookie", student.cookie);
    expect(expiredDetail.status).toBe(200);
    expect(expiredDetail.body.data.pass.status).toBe(PASS_STATUSES.EXPIRED);
    expect(expiredDetail.body.data.qrToken).toBe(createdExpired.qrToken);

    const scanExpired = await request(app)
      .post("/api/v1/gate-passes/verify")
      .set("Cookie", guard.cookie)
      .send({ code: expiredDetail.body.data.qrToken });
    expect(scanExpired.status).toBe(409);
    expect(scanExpired.body.error.code).toBe(ERROR_CODES.PASS_EXPIRED);
  });

  it("returns qrToken: null when no original QR was stored and never generates a new token", async () => {
    const student = await createStudentWithProfile();
    sequence += 1;
    const legacyPass = await GatePass.create({
      passNumber: `GP-2601-${String(sequence).padStart(4, "0")}`,
      student: student.user.id,
      status: PASS_STATUSES.RETURNED,
      purpose: "Legacy trip",
      validFrom: new Date(Date.now() - 5 * HOUR_MS),
      validTo: new Date(Date.now() - HOUR_MS),
      expectedReturnAt: new Date(Date.now() - 2 * HOUR_MS),
      returnedAt: new Date(Date.now() - 2 * HOUR_MS),
    });

    const res = await request(app)
      .get(`/api/v1/gate-passes/${legacyPass.id}`)
      .set("Cookie", student.cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.qrToken).toBeNull();
    expect(res.body.data.pass.status).toBe(PASS_STATUSES.RETURNED);

    const stored = await GatePass.findById(legacyPass.id).select("+qrToken").lean();
    expect(stored.qrToken).toBe("");
  });

  it("blocks viewing another student's pass with 404", async () => {
    const studentA = await createStudentWithProfile("22CS001");
    const studentB = await createStudentWithProfile("22CS002");
    const { pass } = await createPassViaApi(studentA.cookie);

    const otherRes = await request(app)
      .get(`/api/v1/gate-passes/${pass.id}`)
      .set("Cookie", studentB.cookie);

    expect(otherRes.status).toBe(404);
    expect(otherRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);
  });
});
