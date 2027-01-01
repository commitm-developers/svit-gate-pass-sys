import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import { AUTH_COOKIE_NAME } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { buildDashboardSummary } from "../../src/modules/dashboard/dashboard.service.js";
import { GatePass } from "../../src/modules/gate-passes/gatePass.model.js";
import { PassCounter } from "../../src/modules/gate-passes/passCounter.model.js";
import { signQrToken } from "../../src/modules/gate-passes/qr.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";
import { istDateKey } from "../../src/utils/ist.js";

const HOUR_MS = 60 * 60 * 1000;

describe("Dashboard counts stay in sync with the pass lifecycle", () => {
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
    return {
      purpose: "Home visit",
      outTime: new Date(Date.now() + HOUR_MS).toISOString(),
      inTime: new Date(Date.now() + 5 * HOUR_MS).toISOString(),
    };
  }

  function cookieHeader(cookie) {
    return { Cookie: cookie };
  }

  it("returns 401 without a session", async () => {
    const res = await request(app).get("/api/v1/dashboard/admin/summary");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("reflects create, exit, entry and cancel on the role dashboards", async () => {
    const studentA = await createUserCookie();
    const studentB = await createUserCookie();
    await completeProfile(studentA.user.id);
    await completeProfile(studentB.user.id);
    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const createA = await request(app)
      .post("/api/v1/gate-passes")
      .set("Cookie", studentA.cookie)
      .send(futurePayload());
    expect(createA.status).toBe(201);
    const createB = await request(app)
      .post("/api/v1/gate-passes")
      .set("Cookie", studentB.cookie)
      .send(futurePayload());
    expect(createB.status).toBe(201);

    const approveA = await request(app)
      .patch(`/api/v1/admin/gate-passes/${createA.body.data.pass.id}/decision`)
      .set(cookieHeader(admin.cookie))
      .send({ decision: "APPROVED" });
    expect(approveA.status).toBe(200);
    const approveB = await request(app)
      .patch(`/api/v1/admin/gate-passes/${createB.body.data.pass.id}/decision`)
      .set(cookieHeader(admin.cookie))
      .send({ decision: "APPROVED" });
    expect(approveB.status).toBe(200);

    const studentStats = await request(app)
      .get("/api/v1/dashboard/student/stats")
      .set(cookieHeader(studentA.cookie));
    expect(studentStats.status).toBe(200);
    expect(studentStats.body.data.totals).toMatchObject({ allTime: 1, thisWeek: 1 });
    expect(studentStats.body.data.weeklySeries.at(-1).date).toBe(istDateKey(new Date()));

    const beforeExit = await request(app)
      .get("/api/v1/dashboard/admin/summary")
      .set(cookieHeader(security.cookie));
    expect(beforeExit.status).toBe(200);
    expect(beforeExit.body.data).toMatchObject({ strength: 2, present: 2, currentlyOut: 0 });
    expect(beforeExit.body.data.periods.today).toBe(2);

    // The API only accepts future out times, so sign a currently-valid QR
    // token for the stored pass to exercise guard exit/entry immediately.
    const exitToken = signQrToken({
      passId: createA.body.data.pass.id,
      validFrom: new Date(Date.now() - HOUR_MS),
      validTo: new Date(createA.body.data.pass.validTo),
    }).token;

    const exit = await request(app)
      .post("/api/v1/gate-passes/verify/exit")
      .set(cookieHeader(security.cookie))
      .send({ code: exitToken });
    expect(exit.status).toBe(200);

    const whileOut = await request(app)
      .get("/api/v1/dashboard/admin/currently-out")
      .set(cookieHeader(security.cookie));
    expect(whileOut.status).toBe(200);
    expect(whileOut.body.data.count).toBe(1);
    expect(whileOut.body.data.students[0].studentId).toBe(String(studentA.user.id));

    const summaryWhileOut = await request(app)
      .get("/api/v1/dashboard/admin/summary")
      .set(cookieHeader(security.cookie));
    expect(summaryWhileOut.body.data).toMatchObject({
      strength: 2,
      present: 1,
      currentlyOut: 1,
    });

    const entry = await request(app)
      .post("/api/v1/gate-passes/verify/entry")
      .set(cookieHeader(security.cookie))
      .send({ code: exitToken });
    expect(entry.status).toBe(200);

    const afterEntry = await request(app)
      .get("/api/v1/dashboard/admin/currently-out")
      .set(cookieHeader(security.cookie));
    expect(afterEntry.body.data.count).toBe(0);

    const createA2 = await request(app)
      .post("/api/v1/gate-passes")
      .set("Cookie", studentA.cookie)
      .send(futurePayload());
    expect(createA2.status).toBe(201);

    const cancel = await request(app)
      .post(`/api/v1/gate-passes/${createA2.body.data.pass.id}/cancel`)
      .set("Cookie", studentA.cookie)
      .send({});
    expect(cancel.status).toBe(200);

    const afterCancel = await request(app)
      .get("/api/v1/dashboard/student/stats")
      .set(cookieHeader(studentA.cookie));
    expect(afterCancel.body.data.totals.allTime).toBe(2);
    expect(afterCancel.body.data.timeline[0]).toMatchObject({
      id: createA2.body.data.pass.id,
      status: "CANCELLED",
    });
  });

  it("buckets today's passes by IST calendar day in the admin summary", () => {
    const summary = buildDashboardSummary({
      strength: 2,
      now: new Date("2026-01-31T20:00:00.000Z"), // 2026-02-01 01:30 IST
      passes: [
        { status: "RETURNED", createdAt: new Date("2026-01-31T18:29:00.000Z") },
        { status: "RETURNED", createdAt: new Date("2026-01-31T18:30:00.000Z") },
      ],
    });

    // 18:30Z is 00:00 IST on 1 Feb, so only the second pass counts today.
    expect(summary.periods.today).toBe(1);
  });
});
