import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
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
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";

const HOUR_MS = 60 * 60 * 1000;

describe("Gate pass list / detail / cancel APIs", () => {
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

  async function createPassDirect(studentId, overrides = {}) {
    sequence += 1;
    const now = Date.now();
    return GatePass.create({
      passNumber: `GP-2601-${String(sequence).padStart(4, "0")}`,
      student: studentId,
      purpose: "Home visit",
      validFrom: new Date(now - HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
      expectedReturnAt: new Date(now + HOUR_MS),
      ...overrides,
    });
  }

  async function setCreatedAt(pass, date) {
    await GatePass.collection.updateOne({ _id: pass._id }, { $set: { createdAt: date } });
  }

  function listPasses(cookie, query = "") {
    const req = request(app).get(`/api/v1/gate-passes${query}`);
    if (cookie) req.set("Cookie", cookie);
    return req;
  }

  it("returns 401 without a session", async () => {
    const res = await listPasses(null);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("student lists only their own passes; staff lists all and can filter by student", async () => {
    const studentA = await createUserCookie();
    const studentB = await createUserCookie();
    await createPassDirect(studentA.user.id);
    await createPassDirect(studentA.user.id);
    await createPassDirect(studentB.user.id);

    const ownRes = await listPasses(studentA.cookie);
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.data.pagination).toMatchObject({ total: 2, page: 1, limit: 20 });
    expect(ownRes.body.data.passes.every((pass) => pass.student === studentA.user.id)).toBe(true);

    const security = await createUserCookie({ role: ROLES.SECURITY });
    const staffRes = await listPasses(security.cookie);
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.data.pagination.total).toBe(3);

    const filteredRes = await listPasses(security.cookie, `?student=${studentB.user.id}`);
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data.pagination.total).toBe(1);
    expect(filteredRes.body.data.passes[0].student).toBe(studentB.user.id);
  });

  it("filters by status", async () => {
    const student = await createUserCookie();
    await createPassDirect(student.user.id, { status: PASS_STATUSES.GENERATED });
    await createPassDirect(student.user.id, { status: PASS_STATUSES.CANCELLED });

    const res = await listPasses(student.cookie, `?status=${PASS_STATUSES.CANCELLED}`);

    expect(res.status).toBe(200);
    expect(res.body.data.pagination.total).toBe(1);
    expect(res.body.data.passes[0].status).toBe(PASS_STATUSES.CANCELLED);
  });

  it("filters by created-date range and rejects an inverted range", async () => {
    const student = await createUserCookie();
    const jan1 = await createPassDirect(student.user.id);
    const jan10 = await createPassDirect(student.user.id);
    await setCreatedAt(jan1, new Date(2026, 0, 1, 10));
    await setCreatedAt(jan10, new Date(2026, 0, 10, 10));

    const from = new Date(2026, 0, 5).toISOString();
    const to = new Date(2026, 0, 15).toISOString();
    const res = await listPasses(student.cookie, `?from=${from}&to=${to}`);
    expect(res.status).toBe(200);
    expect(res.body.data.passes).toHaveLength(1);
    expect(res.body.data.passes[0].id).toBe(jan10.id);

    const inverted = await listPasses(student.cookie, `?from=${to}&to=${from}`);
    expect(inverted.status).toBe(400);
    expect(inverted.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("paginates newest-first", async () => {
    const student = await createUserCookie();
    const first = await createPassDirect(student.user.id);
    const second = await createPassDirect(student.user.id);
    const third = await createPassDirect(student.user.id);
    await setCreatedAt(first, new Date(2026, 0, 1, 10));
    await setCreatedAt(second, new Date(2026, 0, 2, 10));
    await setCreatedAt(third, new Date(2026, 0, 3, 10));

    const page1 = await listPasses(student.cookie, "?limit=2&page=1");
    expect(page1.status).toBe(200);
    expect(page1.body.data.passes).toHaveLength(2);
    expect(page1.body.data.pagination).toMatchObject({ total: 3, totalPages: 2 });
    expect(page1.body.data.passes[0].id).toBe(third.id);

    const page2 = await listPasses(student.cookie, "?limit=2&page=2");
    expect(page2.body.data.passes).toHaveLength(1);
    expect(
      new Set([...page1.body.data.passes, ...page2.body.data.passes].map((p) => p.id)).size,
    ).toBe(3);
  });

  it("detail: owner and staff can view, other students get 404, invalid id is 400", async () => {
    const studentA = await createUserCookie();
    const studentB = await createUserCookie();
    const pass = await createPassDirect(studentA.user.id);

    const ownRes = await request(app)
      .get(`/api/v1/gate-passes/${pass.id}`)
      .set("Cookie", studentA.cookie);
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.data.pass).toMatchObject({ id: pass.id, status: PASS_STATUSES.GENERATED });

    const otherRes = await request(app)
      .get(`/api/v1/gate-passes/${pass.id}`)
      .set("Cookie", studentB.cookie);
    expect(otherRes.status).toBe(404);
    expect(otherRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);

    const security = await createUserCookie({ role: ROLES.SECURITY });
    const staffRes = await request(app)
      .get(`/api/v1/gate-passes/${pass.id}`)
      .set("Cookie", security.cookie);
    expect(staffRes.status).toBe(200);

    const invalidRes = await request(app)
      .get("/api/v1/gate-passes/not-an-id")
      .set("Cookie", studentA.cookie);
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingRes = await request(app)
      .get(`/api/v1/gate-passes/${missingId}`)
      .set("Cookie", studentA.cookie);
    expect(missingRes.status).toBe(404);
  });

  it("cancel: owning student cancels a GENERATED pass, stamping cancelledAt", async () => {
    const student = await createUserCookie();
    const pass = await createPassDirect(student.user.id);

    const res = await request(app)
      .post(`/api/v1/gate-passes/${pass.id}/cancel`)
      .set("Cookie", student.cookie)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.pass.status).toBe(PASS_STATUSES.CANCELLED);
    expect(new Date(res.body.data.pass.cancelledAt).getTime()).not.toBeNaN();

    const stored = await GatePass.findById(pass.id).lean();
    expect(stored.status).toBe(PASS_STATUSES.CANCELLED);
    expect(stored.cancelledAt).toBeInstanceOf(Date);
  });

  it("cancel: rejects non-GENERATED passes with INVALID_STATUS_TRANSITION", async () => {
    const student = await createUserCookie();
    const pass = await createPassDirect(student.user.id);
    await transitionPassStatus(pass, PASS_STATUSES.OUT);

    const res = await request(app)
      .post(`/api/v1/gate-passes/${pass.id}/cancel`)
      .set("Cookie", student.cookie)
      .send({});

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.INVALID_STATUS_TRANSITION);

    const cancelledPass = await createPassDirect(student.user.id);
    await transitionPassStatus(cancelledPass, PASS_STATUSES.CANCELLED);
    const againRes = await request(app)
      .post(`/api/v1/gate-passes/${cancelledPass.id}/cancel`)
      .set("Cookie", student.cookie)
      .send({});
    expect(againRes.status).toBe(409);
    expect(againRes.body.error.code).toBe(ERROR_CODES.INVALID_STATUS_TRANSITION);
  });

  it("cancel: other students get 404, security gets 403, admin may cancel", async () => {
    const studentA = await createUserCookie();
    const studentB = await createUserCookie();
    const pass = await createPassDirect(studentA.user.id);

    const otherRes = await request(app)
      .post(`/api/v1/gate-passes/${pass.id}/cancel`)
      .set("Cookie", studentB.cookie)
      .send({});
    expect(otherRes.status).toBe(404);
    expect(otherRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);

    const security = await createUserCookie({ role: ROLES.SECURITY });
    const securityRes = await request(app)
      .post(`/api/v1/gate-passes/${pass.id}/cancel`)
      .set("Cookie", security.cookie)
      .send({});
    expect(securityRes.status).toBe(403);
    expect(securityRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const adminRes = await request(app)
      .post(`/api/v1/gate-passes/${pass.id}/cancel`)
      .set("Cookie", admin.cookie)
      .send({});
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.pass.status).toBe(PASS_STATUSES.CANCELLED);
  });
});
