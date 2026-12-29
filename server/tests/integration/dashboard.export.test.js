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

describe("GET /api/v1/dashboard/admin/export.csv", () => {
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
      passNumber: `GP-2601-${String(4000 + sequence)}`,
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

  function getExport(cookie, query = "") {
    const req = request(app).get(`/api/v1/dashboard/admin/export.csv${query}`);
    if (cookie) req.set("Cookie", cookie);
    return req;
  }

  it("is admin-only: students and security get 403, unauthenticated gets 401", async () => {
    const unauth = await getExport(null);
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const student = await createUserCookie();
    const studentRes = await getExport(student.cookie);
    expect(studentRes.status).toBe(403);
    expect(studentRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

    const security = await createUserCookie({ role: ROLES.SECURITY });
    const securityRes = await getExport(security.cookie);
    expect(securityRes.status).toBe(403);
  });

  it("streams CSV with header, escaping and status/date filters applied", async () => {
    const student = await createUserCookie();
    const admin = await createUserCookie({ role: ROLES.ADMIN });

    const inRangeOut = await createPassDirect(
      student.user.id,
      { status: PASS_STATUSES.OUT, purpose: 'Home, "urgent" visit' },
      new Date("2026-01-15T00:30:00+05:30"),
    );
    await createPassDirect(
      student.user.id,
      { status: PASS_STATUSES.RETURNED },
      new Date("2026-01-15T10:00:00+05:30"),
    );
    const outOfRange = await createPassDirect(
      student.user.id,
      { status: PASS_STATUSES.OUT },
      new Date("2026-01-20T10:00:00+05:30"),
    );

    const res = await getExport(admin.cookie, "?from=2026-01-15&to=2026-01-15&status=OUT");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toContain("gate-passes-2026-01-15-2026-01-15.csv");

    const lines = res.text.trim().split("\r\n");
    expect(lines[0]).toContain("passNumber,student,purpose,status");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(inRangeOut.passNumber);
    expect(lines[1]).toContain('"Home, ""urgent"" visit"');
    expect(lines[1]).not.toContain(outOfRange.passNumber);
  });

  it("exports all passes when no filters are given", async () => {
    const student = await createUserCookie();
    const admin = await createUserCookie({ role: ROLES.ADMIN });
    await createPassDirect(student.user.id, { status: PASS_STATUSES.OUT });
    await createPassDirect(student.user.id, { status: PASS_STATUSES.CANCELLED });

    const res = await getExport(admin.cookie);

    expect(res.status).toBe(200);
    expect(res.text.trim().split("\r\n")).toHaveLength(3);
    expect(res.headers["content-disposition"]).toContain("gate-passes-all-all.csv");
  });

  it("rejects invalid dates and statuses with 400 INVALID_VALUE", async () => {
    const admin = await createUserCookie({ role: ROLES.ADMIN });

    const badFrom = await getExport(admin.cookie, "?from=2026-13-01");
    expect(badFrom.status).toBe(400);
    expect(badFrom.body.error.code).toBe(ERROR_CODES.INVALID_VALUE);

    const reversed = await getExport(admin.cookie, "?from=2026-01-20&to=2026-01-10");
    expect(reversed.status).toBe(400);
    expect(reversed.body.error.code).toBe(ERROR_CODES.INVALID_VALUE);

    const badStatus = await getExport(admin.cookie, "?status=BOGUS");
    expect(badStatus.status).toBe(400);
    expect(badStatus.body.error.code).toBe(ERROR_CODES.INVALID_VALUE);
  });
});
