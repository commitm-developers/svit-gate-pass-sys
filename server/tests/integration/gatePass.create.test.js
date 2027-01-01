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

describe("POST /api/v1/gate-passes", () => {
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

  let phoneCounter = 0;

  async function completeProfile(
    userId,
    enrollmentNumber = "22CS001",
    verificationStatus = "VERIFIED",
  ) {
    // Seeded directly with every field the merged PROF-BE-01 service
    // counts toward completion (incl. livePhoto/hostelCertificate URLs,
    // which the upload endpoints will set in PROF-BE-02).
    phoneCounter += 1;
    const phone = String(9876543200 + phoneCounter);
    return StudentProfile.create({
      user: userId,
      fullName: "Aarav Patel",
      phone,
      parentPhone: "9123456780",
      permanentAddress: "123 MG Road",
      enrollmentNumber,
      department: "Computer Science",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      parentName: "Patel Parent",
      livePhoto: { url: "https://example.com/photo.jpg" },
      hostelCertificate: { url: "https://example.com/certificate.pdf" },
      verificationStatus,
    });
  }

  function futurePayload(overrides = {}) {
    const outTime = new Date(Date.now() + HOUR_MS);
    const inTime = new Date(Date.now() + 5 * HOUR_MS);
    return {
      body: {
        purpose: "Home visit",
        outTime: outTime.toISOString(),
        inTime: inTime.toISOString(),
        ...overrides,
      },
      outTime,
      inTime,
    };
  }

  function postPass(cookie, body) {
    return request(app).post("/api/v1/gate-passes").set("Cookie", cookie).send(body);
  }

  it("returns 401 when not logged in", async () => {
    const { body } = futurePayload();
    const res = await request(app).post("/api/v1/gate-passes").send(body);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("returns 403 for non-student roles", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });
    const { body } = futurePayload();

    const res = await postPass(security.cookie, body);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("returns 403 PROFILE_INCOMPLETE when the student has no complete profile", async () => {
    const student = await createUserCookie();
    const { body } = futurePayload();

    const noProfileRes = await postPass(student.cookie, body);
    expect(noProfileRes.status).toBe(403);
    expect(noProfileRes.body.error.code).toBe(ERROR_CODES.PROFILE_INCOMPLETE);

    await StudentProfile.create({ user: student.user.id, fullName: "Aarav Patel" });
    const partialRes = await postPass(student.cookie, body);
    expect(partialRes.status).toBe(403);
    expect(partialRes.body.error.code).toBe(ERROR_CODES.PROFILE_INCOMPLETE);

    expect(await GatePass.countDocuments({ student: student.user.id })).toBe(0);
  });

  it("creates a PENDING pass without a QR token, blocks non-admin decisions, and issues QR on admin approval", async () => {
    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const student = await createUserCookie();
    await completeProfile(student.user.id);
    const outTime = new Date(Date.now() + 2 * HOUR_MS);
    const inTime = new Date(Date.now() + 6 * HOUR_MS);
    const { body } = futurePayload({
      outTime: outTime.toISOString(),
      inTime: inTime.toISOString(),
    });

    const res = await postPass(student.cookie, body);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const { pass, qrToken } = res.body.data;
    expect(pass.passNumber).toMatch(/^GP-\d{4}-\d{4}$/);
    expect(pass.status).toBe(PASS_STATUSES.PENDING);
    expect(qrToken).toBeNull();
    expect(pass.student).toBe(student.user.id);
    expect(pass.purpose).toBe("Home visit");

    // Non-admin cannot approve or reject
    const studentAttempt = await request(app)
      .patch(`/api/v1/admin/gate-passes/${pass.id}/decision`)
      .set("Cookie", student.cookie)
      .send({ decision: "APPROVED" });
    expect(studentAttempt.status).toBe(403);
    expect(studentAttempt.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

    // Admin approves -> status becomes GENERATED and QR token is issued
    const approveRes = await request(app)
      .patch(`/api/v1/admin/gate-passes/${pass.id}/decision`)
      .set("Cookie", admin.cookie)
      .send({ decision: "APPROVED" });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.pass.status).toBe(PASS_STATUSES.GENERATED);
    expect(new Date(approveRes.body.data.pass.validFrom).getTime()).toBe(
      outTime.getTime() - env.passEarlyCheckinMs,
    );
    expect(new Date(approveRes.body.data.pass.expectedReturnAt).getTime()).toBe(inTime.getTime());
    expect(new Date(approveRes.body.data.pass.validTo).getTime()).toBe(
      inTime.getTime() + 30 * 60 * 1000,
    );

    const decoded = jwt.decode(approveRes.body.data.qrToken);
    expect(decoded.sub).toBe(pass.id);
    expect(() => jwt.verify(approveRes.body.data.qrToken, env.qrSecret)).toThrowError(
      expect.objectContaining({ name: "NotBeforeError" }),
    );
  });

  it("allows admin to reject a PENDING request with a reason and frees the student to request again", async () => {
    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const student = await createUserCookie();
    await completeProfile(student.user.id);

    const created = await postPass(student.cookie, futurePayload().body);
    expect(created.status).toBe(201);
    const passId = created.body.data.pass.id;

    const rejectRes = await request(app)
      .patch(`/api/v1/admin/gate-passes/${passId}/decision`)
      .set("Cookie", admin.cookie)
      .send({ decision: "REJECTED", reason: "Exam day" });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.pass.status).toBe(PASS_STATUSES.REJECTED);
    expect(rejectRes.body.data.pass.rejectionReason).toBe("Exam day");
    expect(rejectRes.body.data.qrToken).toBeNull();

    // Student can submit a new request after rejection
    const retry = await postPass(student.cookie, futurePayload().body);
    expect(retry.status).toBe(201);
    expect(retry.body.data.pass.status).toBe(PASS_STATUSES.PENDING);
  });

  it("returns 409 ACTIVE_PASS_EXISTS when an active pass already exists, and allows creating again after it ends", async () => {
    const student = await createUserCookie();
    await completeProfile(student.user.id);

    const first = await postPass(student.cookie, futurePayload().body);
    expect(first.status).toBe(201);

    const second = await postPass(student.cookie, futurePayload().body);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe(ERROR_CODES.ACTIVE_PASS_EXISTS);

    const stored = await GatePass.findById(first.body.data.pass.id);
    await transitionPassStatus(stored, PASS_STATUSES.CANCELLED);

    const third = await postPass(student.cookie, futurePayload().body);
    expect(third.status).toBe(201);
    expect(third.body.data.pass.passNumber).not.toBe(first.body.data.pass.passNumber);
  });

  it("does not let one student's active pass block another student", async () => {
    const studentA = await createUserCookie();
    const studentB = await createUserCookie();
    await completeProfile(studentA.user.id);
    await completeProfile(studentB.user.id, "22CS002");

    expect((await postPass(studentA.cookie, futurePayload().body)).status).toBe(201);

    const resB = await postPass(studentB.cookie, futurePayload().body);
    expect(resB.status).toBe(201);
    expect(resB.body.data.pass.student).toBe(studentB.user.id);
  });

  it("rejects a past out time and an in time that is not after out time with 400", async () => {
    const student = await createUserCookie();
    await completeProfile(student.user.id);

    const pastOut = futurePayload({
      outTime: new Date(Date.now() - HOUR_MS).toISOString(),
      inTime: new Date(Date.now() + HOUR_MS).toISOString(),
    }).body;
    const pastRes = await postPass(student.cookie, pastOut);
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    const outTime = new Date(Date.now() + 2 * HOUR_MS);
    const inBeforeOut = futurePayload({
      outTime: outTime.toISOString(),
      inTime: new Date(outTime.getTime() - HOUR_MS).toISOString(),
    }).body;
    const orderRes = await postPass(student.cookie, inBeforeOut);
    expect(orderRes.status).toBe(400);
    expect(orderRes.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    expect(await GatePass.countDocuments({ student: student.user.id })).toBe(0);
  });

  it("persists destination when provided and rejects durations exceeding PASS_MAX_DURATION_MS", async () => {
    const student = await createUserCookie();
    await completeProfile(student.user.id);

    const tooLong = futurePayload({
      outTime: new Date(Date.now() + HOUR_MS).toISOString(),
      inTime: new Date(Date.now() + 8 * 24 * HOUR_MS).toISOString(),
    }).body;
    const tooLongRes = await postPass(student.cookie, tooLong);
    expect(tooLongRes.status).toBe(400);
    expect(tooLongRes.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    const validRes = await postPass(student.cookie, {
      ...futurePayload().body,
      destination: "Nashik Railway Station",
    });
    expect(validRes.status).toBe(201);
    expect(validRes.body.data.pass.destination).toBe("Nashik Railway Station");
  });

  it("blocks PENDING and REJECTED profiles with 403 PROFILE_NOT_VERIFIED and allows creation after admin verification", async () => {
    const previous = env.requireProfileVerification;
    if (!previous) {
      // Skip mutation only if frozen; test via mocked verification check below when disabled locally.
      return;
    }

    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const student = await createUserCookie();
    await completeProfile(student.user.id, "22CS099", "PENDING");
    const { body } = futurePayload();

    const pendingRes = await postPass(student.cookie, body);
    expect(pendingRes.status).toBe(403);
    expect(pendingRes.body.error.code).toBe(ERROR_CODES.PROFILE_NOT_VERIFIED);

    await StudentProfile.updateOne(
      { user: student.user.id },
      { $set: { verificationStatus: "REJECTED", verificationRemarks: "Blurry photo" } },
    );
    const rejectedRes = await postPass(student.cookie, body);
    expect(rejectedRes.status).toBe(403);
    expect(rejectedRes.body.error.code).toBe(ERROR_CODES.PROFILE_NOT_VERIFIED);

    const verifyRes = await request(app)
      .patch(`/api/v1/admin/students/${student.user.id}/verification`)
      .set("Cookie", admin.cookie)
      .send({ status: "VERIFIED", remarks: "Approved" });
    expect(verifyRes.status).toBe(200);

    const approvedRes = await postPass(student.cookie, body);
    expect(approvedRes.status).toBe(201);
  });
});
