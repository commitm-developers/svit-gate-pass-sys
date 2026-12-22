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

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe("GET /api/v1/dashboard/admin/summary", () => {
  let mongoServer;
  let sequence = 0;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await GatePass.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await GatePass.deleteMany({});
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

  async function createPassDirect(studentId, overrides = {}, createdAt) {
    sequence += 1;
    const now = Date.now();
    const pass = await GatePass.create({
      passNumber: `GP-2601-${String(2000 + sequence)}`,
      student: studentId,
      purpose: "Home visit",
      validFrom: new Date(now - HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
      expectedReturnAt: new Date(now + HOUR_MS),
      ...overrides,
    });

    if (createdAt) {
      await GatePass.collection.updateOne({ _id: pass._id }, { $set: { createdAt } });
    }
    return pass;
  }

  function getSummary(cookie) {
    const req = request(app).get("/api/v1/dashboard/admin/summary");
    if (cookie) req.set("Cookie", cookie);
    return req;
  }

  it("returns 401 unauthenticated and 403 for students", async () => {
    const unauth = await getSummary(null);
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const student = await createUserCookie();
    const forbidden = await getSummary(student.cookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("computes strength from active students and present as strength minus currently out", async () => {
    const studentA = await createUserCookie();
    const studentB = await createUserCookie();
    await createUserCookie({ isActive: false });
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const now = Date.now();
    await createPassDirect(studentA.user.id, { status: PASS_STATUSES.OUT }, new Date(now));
    await createPassDirect(
      studentB.user.id,
      { status: PASS_STATUSES.OVERDUE },
      new Date(now - DAY_MS),
    );
    await createPassDirect(
      studentA.user.id,
      { status: PASS_STATUSES.RETURNED },
      new Date(now - 400 * DAY_MS),
    );

    const res = await getSummary(security.cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.strength).toBe(2);
    expect(res.body.data.currentlyOut).toBe(2);
    expect(res.body.data.present).toBe(0);
    expect(res.body.data.periods.today).toBe(1);
    expect(res.body.data.periods.thisMonth).toBeGreaterThanOrEqual(1);
    expect(res.body.data.periods.thisYear).toBeGreaterThanOrEqual(res.body.data.periods.thisMonth);
    expect(res.body.data.periods.thisWeek).toBeGreaterThanOrEqual(res.body.data.periods.today);
  });

  it("is also accessible to admins", async () => {
    await createUserCookie();
    const admin = await createUserCookie({ role: ROLES.ADMIN });

    const res = await getSummary(admin.cookie);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ strength: 1, present: 1, currentlyOut: 0 });
    expect(res.body.data.periods).toEqual({ today: 0, thisWeek: 0, thisMonth: 0, thisYear: 0 });
  });
});
