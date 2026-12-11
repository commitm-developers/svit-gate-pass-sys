import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { PASS_STATUSES } from "../../src/constants/passStatus.js";
import { User } from "../../src/modules/auth/user.model.js";
import { GatePass } from "../../src/modules/gate-passes/gatePass.model.js";
import { PassCounter } from "../../src/modules/gate-passes/passCounter.model.js";
import {
  createGatePass,
  generatePassNumber,
} from "../../src/modules/gate-passes/gatePass.service.js";
import {
  transitionPassStatus,
  transitionPassStatusAtomically,
} from "../../src/modules/gate-passes/passStateMachine.service.js";

describe("GatePass model, pass numbers, and state machine", () => {
  let mongoServer;
  const studentId = new mongoose.Types.ObjectId();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await GatePass.syncIndexes();
    await PassCounter.syncIndexes();
    await User.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await GatePass.deleteMany({});
    await PassCounter.deleteMany({});
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  describe("pass number generation", () => {
    it("allocates sequential numbers within a month", async () => {
      const date = new Date(2026, 0, 15);
      expect(await generatePassNumber(date)).toBe("GP-2601-0001");
      expect(await generatePassNumber(date)).toBe("GP-2601-0002");
      expect(await generatePassNumber(date)).toBe("GP-2601-0003");
    });

    it("restarts the sequence for a new month", async () => {
      expect(await generatePassNumber(new Date(2026, 0, 31))).toBe("GP-2601-0001");
      expect(await generatePassNumber(new Date(2026, 1, 1))).toBe("GP-2602-0001");
    });

    it("never repeats a number under concurrent allocation", async () => {
      const date = new Date(2026, 0, 15);
      const numbers = await Promise.all(Array.from({ length: 10 }, () => generatePassNumber(date)));
      expect(new Set(numbers).size).toBe(10);
      expect(numbers).toContain("GP-2601-0001");
      expect(numbers).toContain("GP-2601-0010");
    });
  });

  describe("GatePass model", () => {
    it("defaults to GENERATED with lifecycle timestamps unset", async () => {
      const pass = await createGatePass({ student: studentId, purpose: "Home visit" });

      expect(pass.passNumber).toMatch(/^GP-\d{4}-\d{4}$/);
      expect(pass.status).toBe(PASS_STATUSES.GENERATED);
      expect(pass.outAt).toBeNull();
      expect(pass.returnedAt).toBeNull();
      expect(pass.createdAt).toBeInstanceOf(Date);

      const json = pass.toJSON();
      expect(json.id).toBeDefined();
      expect(json._id).toBeUndefined();
      expect(json.student).toBe(String(studentId));
    });

    it("serializes a populated student as an object, not a string", async () => {
      const student = await User.create({
        username: "populated_student",
        email: "populated@svit.edu.in",
        passwordHash: "test-hash-not-a-real-hash",
      });
      const pass = await GatePass.create({ passNumber: "GP-2601-0099", student: student.id });

      const populated = await GatePass.findById(pass.id).populate("student");

      const json = populated.toJSON();
      expect(json.student).toMatchObject({ id: student.id, username: "populated_student" });
      expect(json.student.passwordHash).toBeUndefined();
    });

    it("rejects a duplicate pass number", async () => {
      await GatePass.create({ passNumber: "GP-2601-0042", student: studentId });

      await expect(
        GatePass.create({ passNumber: "GP-2601-0042", student: studentId }),
      ).rejects.toThrowError(expect.objectContaining({ code: 11000 }));
    });

    it("rejects a status outside the lifecycle enum", async () => {
      await expect(
        GatePass.create({ passNumber: "GP-2601-0043", student: studentId, status: "FOO" }),
      ).rejects.toThrow();
    });

    it("requires a pass number and a student", async () => {
      await expect(GatePass.create({ student: studentId })).rejects.toThrow();
      await expect(GatePass.create({ passNumber: "GP-2601-0044" })).rejects.toThrow();
    });
  });

  describe("state machine transitions", () => {
    it("walks GENERATED -> OUT -> RETURNED stamping each step", async () => {
      const pass = await createGatePass({ student: studentId });

      await transitionPassStatus(pass, PASS_STATUSES.OUT);
      expect(pass.status).toBe(PASS_STATUSES.OUT);
      expect(pass.outAt).toBeInstanceOf(Date);

      await transitionPassStatus(pass, PASS_STATUSES.RETURNED);
      expect(pass.status).toBe(PASS_STATUSES.RETURNED);
      expect(pass.returnedAt).toBeInstanceOf(Date);
    });

    it("rejects illegal moves on a saved pass", async () => {
      const pass = await createGatePass({ student: studentId });
      await transitionPassStatus(pass, PASS_STATUSES.OUT);

      await expect(transitionPassStatus(pass, PASS_STATUSES.GENERATED)).rejects.toThrowError(
        expect.objectContaining({ status: 409, code: ERROR_CODES.INVALID_STATUS_TRANSITION }),
      );
      expect(pass.status).toBe(PASS_STATUSES.OUT);
    });

    it("atomic transition succeeds once and then rejects the same move", async () => {
      const pass = await createGatePass({ student: studentId });

      const updated = await transitionPassStatusAtomically(
        pass.id,
        PASS_STATUSES.GENERATED,
        PASS_STATUSES.OUT,
      );
      expect(updated.status).toBe(PASS_STATUSES.OUT);
      expect(updated.outAt).toBeInstanceOf(Date);

      await expect(
        transitionPassStatusAtomically(pass.id, PASS_STATUSES.GENERATED, PASS_STATUSES.OUT),
      ).rejects.toThrowError(
        expect.objectContaining({ status: 409, code: ERROR_CODES.INVALID_STATUS_TRANSITION }),
      );
    });

    it("allows exactly one of two concurrent atomic transitions", async () => {
      const pass = await createGatePass({ student: studentId });
      await transitionPassStatusAtomically(pass.id, PASS_STATUSES.GENERATED, PASS_STATUSES.OUT);
      await transitionPassStatusAtomically(pass.id, PASS_STATUSES.OUT, PASS_STATUSES.OVERDUE);

      const results = await Promise.allSettled([
        transitionPassStatusAtomically(pass.id, PASS_STATUSES.OVERDUE, PASS_STATUSES.RETURNED),
        transitionPassStatusAtomically(pass.id, PASS_STATUSES.OVERDUE, PASS_STATUSES.RETURNED),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toMatchObject({
        status: 409,
        code: ERROR_CODES.INVALID_STATUS_TRANSITION,
      });

      const stored = await GatePass.findById(pass.id);
      expect(stored.status).toBe(PASS_STATUSES.RETURNED);
    });
  });
});
