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

describe("GET /api/v1/dashboard/student/stats", () => {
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
      passNumber: `GP-2601-${String(1000 + sequence)}`,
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

  function getStats(cookie) {
    const req = request(app).get("/api/v1/dashboard/student/stats");
    if (cookie) req.set("Cookie", cookie);
    return req;
  }

  it("returns 401 unauthenticated and 403 for non-students", async () => {
    const unauth = await getStats(null);
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const security = await createUserCookie({ role: ROLES.SECURITY });
    const forbidden = await getStats(security.cookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("returns zeroed totals and full-length series for a student with no passes", async () => {
    const student = await createUserCookie();

    const res = await getStats(student.cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.totals).toEqual({
      allTime: 0,
      thisWeek: 0,
      thisMonth: 0,
      lateReturns: 0,
    });
    expect(res.body.data.weeklySeries).toHaveLength(7);
    expect(res.body.data.monthlySeries).toHaveLength(30);
    expect(res.body.data.timeline).toEqual([]);
  });

  it("counts only the caller passes and computes week/month totals, series and late returns", async () => {
    const student = await createUserCookie();
    const other = await createUserCookie();
    const now = Date.now();

    await createPassDirect(student.user.id, {}, new Date(now));
    await createPassDirect(student.user.id, {}, new Date(now - 40 * DAY_MS));
    const lateReturnedPass = await createPassDirect(
      student.user.id,
      {
        status: PASS_STATUSES.RETURNED,
        expectedReturnAt: new Date(now - 2 * DAY_MS),
        outAt: new Date(now - 2 * DAY_MS - HOUR_MS),
        returnedAt: new Date(now - DAY_MS),
      },
      new Date(now - DAY_MS),
    );
    await createPassDirect(other.user.id, {}, new Date(now));

    const res = await getStats(student.cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.totals).toEqual({
      allTime: 3,
      thisWeek: 2,
      thisMonth: 2,
      lateReturns: 1,
    });
    expect(res.body.data.weeklySeries.at(-1).count).toBe(1);
    expect(res.body.data.weeklySeries.at(-2).count).toBe(1);
    expect(res.body.data.monthlySeries.reduce((sum, d) => sum + d.count, 0)).toBe(2);

    const lateEntry = res.body.data.timeline.find((e) => e.id === lateReturnedPass.id);
    expect(lateEntry).toMatchObject({ status: PASS_STATUSES.RETURNED, purpose: "Home visit" });
    expect(new Date(lateEntry.actualInAt).getTime()).toBe(now - DAY_MS);
    expect(new Date(lateEntry.plannedInAt).getTime()).toBe(now - 2 * DAY_MS);
    expect(res.body.data.timeline).toHaveLength(3);
  });
});
