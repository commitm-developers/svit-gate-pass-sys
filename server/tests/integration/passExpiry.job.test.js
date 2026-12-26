import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { PASS_STATUSES } from "../../src/constants/passStatus.js";
import { expireAndOverduePasses } from "../../src/jobs/passExpiry.job.js";
import { GatePass } from "../../src/modules/gate-passes/gatePass.model.js";

const { GENERATED, OUT, OVERDUE, RETURNED, EXPIRED, CANCELLED } = PASS_STATUSES;

describe("pass expiry cron job", () => {
  let mongoServer;
  const studentId = new mongoose.Types.ObjectId();
  let sequence = 0;

  const NOW = new Date(2026, 0, 15, 12, 0, 0);
  const HOUR_MS = 60 * 60 * 1000;
  const MINUTE_MS = 60 * 1000;
  const ago = (ms) => new Date(NOW.getTime() - ms);
  const ahead = (ms) => new Date(NOW.getTime() + ms);

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await GatePass.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await GatePass.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createPass(overrides = {}) {
    sequence += 1;
    return GatePass.create({
      passNumber: `GP-2601-${String(sequence).padStart(4, "0")}`,
      student: studentId,
      ...overrides,
    });
  }

  async function storedStatus(pass) {
    const stored = await GatePass.findById(pass.id).lean();
    return stored;
  }

  it("expires GENERATED passes past validTo and flags OUT passes past return time plus grace", async () => {
    const expiredGen = await createPass({
      status: GENERATED,
      validTo: ago(HOUR_MS),
      expectedReturnAt: ahead(HOUR_MS),
    });
    const futureGen = await createPass({
      status: GENERATED,
      validTo: ahead(HOUR_MS),
    });
    const noWindowGen = await createPass({ status: GENERATED, validTo: null });

    const overdueOut = await createPass({
      status: OUT,
      outAt: ago(3 * HOUR_MS),
      validTo: ahead(2 * HOUR_MS),
      expectedReturnAt: ago(HOUR_MS),
    });
    const withinGraceOut = await createPass({
      status: OUT,
      outAt: ago(HOUR_MS),
      expectedReturnAt: ago(10 * MINUTE_MS),
    });
    const futureOut = await createPass({
      status: OUT,
      outAt: ago(HOUR_MS),
      expectedReturnAt: ahead(HOUR_MS),
    });
    const noReturnTimeOut = await createPass({
      status: OUT,
      outAt: ago(3 * HOUR_MS),
      validTo: ago(HOUR_MS),
      expectedReturnAt: null,
    });

    const alreadyExpiredAt = ago(5 * HOUR_MS);
    const returnedPass = await createPass({
      status: RETURNED,
      validTo: ago(HOUR_MS),
      expectedReturnAt: ago(2 * HOUR_MS),
      returnedAt: ago(2 * HOUR_MS),
    });
    const cancelledPass = await createPass({
      status: CANCELLED,
      validTo: ago(HOUR_MS),
      cancelledAt: ago(HOUR_MS),
    });
    const alreadyExpired = await createPass({
      status: EXPIRED,
      validTo: ago(HOUR_MS),
      expiredAt: alreadyExpiredAt,
    });

    const summary = await expireAndOverduePasses({ now: NOW, graceMs: 30 * MINUTE_MS });

    expect(summary).toEqual({ expired: 1, overdue: 1, skipped: 0 });

    expect(await storedStatus(expiredGen)).toMatchObject({
      status: EXPIRED,
      expiredAt: NOW,
    });
    expect((await storedStatus(futureGen)).status).toBe(GENERATED);
    expect((await storedStatus(noWindowGen)).status).toBe(GENERATED);

    expect(await storedStatus(overdueOut)).toMatchObject({
      status: OVERDUE,
      overdueAt: NOW,
    });
    expect((await storedStatus(withinGraceOut)).status).toBe(OUT);
    expect((await storedStatus(futureOut)).status).toBe(OUT);
    expect((await storedStatus(noReturnTimeOut)).status).toBe(OUT);

    expect((await storedStatus(returnedPass)).status).toBe(RETURNED);
    expect((await storedStatus(cancelledPass)).status).toBe(CANCELLED);
    const expiredAgain = await storedStatus(alreadyExpired);
    expect(expiredAgain.status).toBe(EXPIRED);
    expect(expiredAgain.expiredAt.getTime()).toBe(alreadyExpiredAt.getTime());
  });

  it("is idempotent: a second run at the same time moves nothing", async () => {
    await createPass({ status: GENERATED, validTo: ago(HOUR_MS) });
    await createPass({
      status: OUT,
      outAt: ago(2 * HOUR_MS),
      expectedReturnAt: ago(HOUR_MS),
    });

    const first = await expireAndOverduePasses({ now: NOW, graceMs: 30 * MINUTE_MS });
    expect(first).toEqual({ expired: 1, overdue: 1, skipped: 0 });

    const second = await expireAndOverduePasses({ now: NOW, graceMs: 30 * MINUTE_MS });
    expect(second).toEqual({ expired: 0, overdue: 0, skipped: 0 });
  });

  it("uses the configured grace period by default (30 minutes)", async () => {
    // No graceMs passed: env default is 30 minutes in the test setup.
    const justOverdue = await createPass({
      status: OUT,
      outAt: ago(2 * HOUR_MS),
      expectedReturnAt: ago(31 * MINUTE_MS),
    });
    const stillInGrace = await createPass({
      status: OUT,
      outAt: ago(2 * HOUR_MS),
      expectedReturnAt: ago(29 * MINUTE_MS),
    });

    const summary = await expireAndOverduePasses({ now: NOW });

    expect(summary.overdue).toBe(1);
    expect((await storedStatus(justOverdue)).status).toBe(OVERDUE);
    expect((await storedStatus(stillInGrace)).status).toBe(OUT);
  });

  it("processes a large backlog in bounded batches without missing any candidate", async () => {
    const total = 105;
    await GatePass.insertMany(
      Array.from({ length: total }, (_, index) => ({
        passNumber: `GP-2601-${String(1000 + index).padStart(4, "0")}`,
        student: studentId,
        status: GENERATED,
        validTo: ago(HOUR_MS),
      })),
    );

    const summary = await expireAndOverduePasses({
      now: NOW,
      graceMs: 30 * MINUTE_MS,
      batchSize: 10,
    });

    expect(summary).toEqual({ expired: total, overdue: 0, skipped: 0 });
    expect(await GatePass.countDocuments({ status: EXPIRED })).toBe(total);
    expect(await GatePass.countDocuments({ status: GENERATED })).toBe(0);
  });
});
