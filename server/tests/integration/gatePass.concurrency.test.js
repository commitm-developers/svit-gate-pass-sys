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
import {
  createGatePass,
  generatePassNumber,
} from "../../src/modules/gate-passes/gatePass.service.js";
import { PassCounter } from "../../src/modules/gate-passes/passCounter.model.js";
import { signQrToken } from "../../src/modules/gate-passes/qr.service.js";
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

const HOUR_MS = 60 * 60 * 1000;

describe("Gate pass concurrency safety", () => {
  let mongoServer;
  let sequence = 0;
  let phoneCounter = 0;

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
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const user = await User.create({
      username: `user_${suffix}`,
      email: `user_${suffix}@svit.edu.in`,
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

  async function completeProfile(userId) {
    phoneCounter += 1;
    return StudentProfile.create({
      user: userId,
      fullName: "Aarav Patel",
      phone: String(9876543200 + phoneCounter),
      parentPhone: "9123456780",
      permanentAddress: "123 MG Road",
      enrollmentNumber: `22CS${++sequence}`,
      department: "Computer Science",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      parentName: "Patel Parent",
      livePhoto: { url: "https://example.com/photo.jpg" },
      hostelCertificate: { url: "https://example.com/certificate.pdf" },
      verificationStatus: "VERIFIED",
    });
  }

  function futurePayload() {
    const outTime = new Date(Date.now() + HOUR_MS);
    const inTime = new Date(Date.now() + 5 * HOUR_MS);
    return {
      purpose: "Home visit",
      outTime: outTime.toISOString(),
      inTime: inTime.toISOString(),
    };
  }

  function createPassDirect(studentId) {
    return createGatePass({
      student: studentId,
      purpose: "Home visit",
      validFrom: new Date(Date.now() - HOUR_MS),
      validTo: new Date(Date.now() + 2 * HOUR_MS),
      expectedReturnAt: new Date(Date.now() + HOUR_MS),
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

  it("allows only one pass when a student double-submits create", async () => {
    const student = await createUserCookie();
    await completeProfile(student.user.id);
    const body = futurePayload();

    const post = () =>
      request(app).post("/api/v1/gate-passes").set("Cookie", student.cookie).send(body);
    const results = await Promise.allSettled([post(), post()]);
    const responses = results.map((result) => result.value);
    const statuses = responses.map((res) => res.status).sort((a, b) => a - b);

    expect(statuses).toEqual([201, 409]);
    const rejected = responses.find((res) => res.status === 409);
    expect(rejected.body.error.code).toBe(ERROR_CODES.ACTIVE_PASS_EXISTS);
    expect(await GatePass.countDocuments({ student: student.user.id })).toBe(1);

    const created = responses.find((res) => res.status === 201);
    const stored = await GatePass.findById(created.body.data.pass.id).lean();
    expect(stored.activeKey).toBe(String(student.user.id));
  });

  it("keeps cancel and exit scans consistent under a race", async () => {
    const student = await createUserCookie();
    const security = await createUserCookie({ role: ROLES.SECURITY });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const pass = await createPassDirect(student.user.id);
      const token = signFor(pass);

      const [cancelRes, exitRes] = await Promise.all([
        request(app)
          .post(`/api/v1/gate-passes/${pass.id}/cancel`)
          .set("Cookie", student.cookie)
          .send({}),
        request(app)
          .post("/api/v1/gate-passes/verify/exit")
          .set("Cookie", security.cookie)
          .send({ code: token }),
      ]);

      const stored = await GatePass.findById(pass.id).lean();
      const successes = [cancelRes.status, exitRes.status].filter((status) => status === 200);
      expect(successes).toHaveLength(1);

      if (cancelRes.status === 200) {
        expect(exitRes.status).toBe(409);
        expect(stored.status).toBe(PASS_STATUSES.CANCELLED);
        expect(stored.cancelledAt).toBeInstanceOf(Date);
        expect(stored.actualOutAt ?? null).toBeNull();
      } else {
        expect(exitRes.status).toBe(200);
        expect(cancelRes.status).toBe(409);
        expect(cancelRes.body.error.code).toBe(ERROR_CODES.INVALID_STATUS_TRANSITION);
        expect(stored.status).toBe(PASS_STATUSES.OUT);
        expect(stored.actualOutAt).toBeInstanceOf(Date);
        expect(stored.cancelledAt ?? null).toBeNull();
      }
    }
  });

  it("clears activeKey when the pass reaches a terminal status", async () => {
    const student = await createUserCookie();
    await completeProfile(student.user.id);
    const created = await request(app)
      .post("/api/v1/gate-passes")
      .set("Cookie", student.cookie)
      .send(futurePayload());
    expect(created.status).toBe(201);
    const pass = await GatePass.findById(created.body.data.pass.id);

    await transitionPassStatus(pass, PASS_STATUSES.CANCELLED);

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.CANCELLED);
    expect(stored.activeKey).toBeUndefined();

    const nextBody = futurePayload();
    const next = await request(app)
      .post("/api/v1/gate-passes")
      .set("Cookie", student.cookie)
      .send(nextBody);
    expect(next.status).toBe(201);
    expect(next.body.data.pass.passNumber).not.toBe(created.body.data.pass.passNumber);
  });

  it("keeps unique pass numbers under concurrent generation", async () => {
    const numbers = await Promise.all(
      Array.from({ length: 10 }, () => generatePassNumber(new Date("2026-01-15T10:00:00.000Z"))),
    );
    expect(new Set(numbers).size).toBe(10);
  });
});
