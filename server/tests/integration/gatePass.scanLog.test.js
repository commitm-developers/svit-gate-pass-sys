import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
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
import { ScanLog } from "../../src/modules/gate-passes/scanLog.model.js";
import {
  flushPendingScanLogs,
  getPendingScanLogCount,
} from "../../src/modules/gate-passes/scanLog.service.js";
import { transitionPassStatus } from "../../src/modules/gate-passes/passStateMachine.service.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

const HOUR_MS = 60 * 60 * 1000;

describe("ScanLog audit logging", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StudentProfile.syncIndexes();
    await GatePass.syncIndexes();
    await PassCounter.syncIndexes();
    await ScanLog.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    vi.restoreAllMocks();
    await ScanLog.deleteMany({});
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
      livePhoto: { url: "https://example.com/photo.jpg" },
    });
    return student;
  }

  async function createPassFor(studentId) {
    const now = Date.now();
    return createGatePass({
      student: studentId,
      purpose: "Home visit",
      validFrom: new Date(now - HOUR_MS),
      validTo: new Date(now + 2 * HOUR_MS),
      expectedReturnAt: new Date(now + HOUR_MS),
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

  function postScan(pathname, cookie, code) {
    const req = request(app).post(`/api/v1/gate-passes${pathname}`);
    if (cookie) req.set("Cookie", cookie);
    return req.send({ code });
  }

  async function logsFor(action) {
    return ScanLog.find({ action }).sort({ createdAt: 1 }).lean();
  }

  it("logs a successful verify with actor, pass, result and pass status", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await postScan("/verify", security.cookie, signFor(pass));
    expect(res.status).toBe(200);

    const logs = await logsFor("verify");
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actor: security.user._id,
      pass: pass._id,
      action: "verify",
      result: "success",
      reason: "",
      passStatus: PASS_STATUSES.GENERATED,
    });
    expect(String(logs[0].ipAddress)).toMatch(/127\.0\.0\.1|::1/);
    expect(logs[0].createdAt).toBeInstanceOf(Date);
  });

  it("logs rejected verify attempts (invalid token with no pass, terminal pass with its id)", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const wrongSecret = jwt.sign({ sub: pass.id }, "a-completely-different-secret-32chars", {
      expiresIn: 3600,
      jwtid: "nonce-1",
    });
    const invalidRes = await postScan("/verify", security.cookie, wrongSecret);
    expect(invalidRes.status).toBe(401);

    let logs = await logsFor("verify");
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actor: security.user._id,
      pass: null,
      result: "rejected",
      reason: ERROR_CODES.QR_INVALID,
    });

    await transitionPassStatus(pass, PASS_STATUSES.OUT);
    await transitionPassStatus(pass, PASS_STATUSES.RETURNED);
    const terminalRes = await postScan("/verify", security.cookie, signFor(pass));
    expect(terminalRes.status).toBe(409);

    logs = await logsFor("verify");
    expect(logs).toHaveLength(2);
    expect(logs[1]).toMatchObject({
      pass: pass._id,
      result: "rejected",
      reason: ERROR_CODES.PASS_ALREADY_USED,
      passStatus: PASS_STATUSES.RETURNED,
    });
  });

  it("logs exit success and the rejected second exit", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });
    const token = signFor(pass);

    expect((await postScan("/verify/exit", security.cookie, token)).status).toBe(200);
    const second = await postScan("/verify/exit", security.cookie, token);
    expect(second.status).toBe(409);

    const logs = await logsFor("exit");
    expect(logs.map((l) => [l.result, l.reason])).toEqual([
      ["success", ""],
      ["rejected", ERROR_CODES.PASS_ALREADY_USED],
    ]);
    expect(logs[0]).toMatchObject({ pass: pass._id, passStatus: PASS_STATUSES.OUT });
  });

  it("logs entry success and the rejected GENERATED entry attempt", async () => {
    const student = await createStudentWithProfile();
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const outPass = await createPassFor(student.user.id);
    await transitionPassStatus(outPass, PASS_STATUSES.OUT);
    const entryRes = await postScan("/verify/entry", security.cookie, signFor(outPass));
    expect(entryRes.status).toBe(200);

    const generatedPass = await createPassFor(student.user.id);
    const earlyRes = await postScan("/verify/entry", security.cookie, signFor(generatedPass));
    expect(earlyRes.status).toBe(409);
    expect(earlyRes.body.error.code).toBe(ERROR_CODES.INVALID_STATUS_TRANSITION);

    const logs = await logsFor("entry");
    expect(logs.map((l) => [l.result, l.reason])).toEqual([
      ["success", ""],
      ["rejected", ERROR_CODES.INVALID_STATUS_TRANSITION],
    ]);
    expect(logs[0]).toMatchObject({ pass: outPass._id, passStatus: PASS_STATUSES.RETURNED });
    expect(logs[1]).toMatchObject({ pass: generatedPass._id, passStatus: PASS_STATUSES.GENERATED });
  });

  it("does not log role-rejected attempts (student 403 never reaches the scan service)", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);

    const res = await postScan("/verify", student.cookie, signFor(pass));

    expect(res.status).toBe(403);
    expect(await ScanLog.countDocuments()).toBe(0);
  });

  it("is append-only: log documents carry createdAt and no updatedAt", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    await postScan("/verify", security.cookie, signFor(pass));

    const [log] = await logsFor("verify");
    expect(log.createdAt).toBeInstanceOf(Date);
    expect(log.updatedAt).toBeUndefined();
  });

  it("never breaks the scan response when writing the log fails transiently and retries it", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    vi.spyOn(ScanLog, "create").mockRejectedValueOnce(new Error("log write failed"));

    const res = await postScan("/verify", security.cookie, signFor(pass));

    expect(res.status).toBe(200);
    expect(res.body.data.pass.id).toBe(pass.id);
    expect(await ScanLog.countDocuments({ action: "verify", result: "success" })).toBe(1);
  });

  it("queues a scan log when the database stays down, then flushes it on recovery", async () => {
    const student = await createStudentWithProfile();
    const pass = await createPassFor(student.user.id);
    const security = await createUserCookie({ role: ROLES.SECURITY });

    vi.spyOn(ScanLog, "create").mockRejectedValue(new Error("database unavailable"));

    const res = await postScan("/verify/exit", security.cookie, signFor(pass));

    expect(res.status).toBe(200);
    expect(await ScanLog.countDocuments()).toBe(0);
    expect(getPendingScanLogCount()).toBeGreaterThanOrEqual(1);

    vi.restoreAllMocks();
    await flushPendingScanLogs();

    expect(getPendingScanLogCount()).toBe(0);
    const logs = await logsFor("exit");
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      pass: pass._id,
      actor: security.user._id,
      result: "success",
      passStatus: PASS_STATUSES.OUT,
    });
  });
});
