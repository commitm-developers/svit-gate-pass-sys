import { describe, it, expect, vi } from "vitest";
import { PASS_STATUSES } from "../../src/constants/passStatus.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import {
  assertCanTransition,
  canTransition,
  transitionPassStatus,
} from "../../src/modules/gate-passes/passStateMachine.service.js";

const { GENERATED, OUT, OVERDUE, RETURNED, EXPIRED, CANCELLED } = PASS_STATUSES;

describe("canTransition", () => {
  it("allows the lifecycle transitions", () => {
    expect(canTransition(GENERATED, OUT)).toBe(true);
    expect(canTransition(GENERATED, EXPIRED)).toBe(true);
    expect(canTransition(GENERATED, CANCELLED)).toBe(true);
    expect(canTransition(OUT, RETURNED)).toBe(true);
    expect(canTransition(OUT, OVERDUE)).toBe(true);
    expect(canTransition(OVERDUE, RETURNED)).toBe(true);
  });

  it("rejects skipping or reversing steps", () => {
    expect(canTransition(GENERATED, RETURNED)).toBe(false);
    expect(canTransition(GENERATED, OVERDUE)).toBe(false);
    expect(canTransition(OUT, GENERATED)).toBe(false);
    expect(canTransition(OUT, EXPIRED)).toBe(false);
    expect(canTransition(OUT, CANCELLED)).toBe(false);
    expect(canTransition(OVERDUE, OUT)).toBe(false);
    expect(canTransition(OVERDUE, EXPIRED)).toBe(false);
    expect(canTransition(RETURNED, OUT)).toBe(false);
  });

  it("rejects same-status moves, terminal exits, and unknown statuses", () => {
    for (const status of Object.values(PASS_STATUSES)) {
      expect(canTransition(status, status), status).toBe(false);
    }
    for (const terminal of [RETURNED, EXPIRED, CANCELLED]) {
      for (const target of Object.values(PASS_STATUSES)) {
        expect(canTransition(terminal, target), `${terminal}->${target}`).toBe(false);
      }
    }
    expect(canTransition("NOPE", OUT)).toBe(false);
    expect(canTransition(GENERATED, "NOPE")).toBe(false);
    expect(canTransition(undefined, OUT)).toBe(false);
  });
});

describe("assertCanTransition", () => {
  it("throws a 409 INVALID_STATUS_TRANSITION for illegal moves", () => {
    expect(() => assertCanTransition(RETURNED, OUT)).toThrowError(
      expect.objectContaining({ status: 409, code: ERROR_CODES.INVALID_STATUS_TRANSITION }),
    );
    expect(() => assertCanTransition(GENERATED, OUT)).not.toThrow();
  });
});

describe("transitionPassStatus", () => {
  const now = new Date(2026, 0, 15, 10, 30, 0);

  function fakePass(status) {
    return { status, save: vi.fn().mockResolvedValue(undefined) };
  }

  it("moves the pass, stamps the transition time, and saves", async () => {
    const pass = fakePass(GENERATED);

    const result = await transitionPassStatus(pass, OUT, { now });

    expect(result).toBe(pass);
    expect(pass.status).toBe(OUT);
    expect(pass.outAt).toEqual(now);
    expect(pass.save).toHaveBeenCalledTimes(1);
  });

  it("stamps each destination status with its own timestamp field", async () => {
    const outPass = fakePass(OUT);
    await transitionPassStatus(outPass, OVERDUE, { now });
    expect(outPass.overdueAt).toEqual(now);

    const overduePass = fakePass(OVERDUE);
    await transitionPassStatus(overduePass, RETURNED, { now });
    expect(overduePass.returnedAt).toEqual(now);

    const generatedPass = fakePass(GENERATED);
    await transitionPassStatus(generatedPass, CANCELLED, { now });
    expect(generatedPass.cancelledAt).toEqual(now);

    const expiringPass = fakePass(GENERATED);
    await transitionPassStatus(expiringPass, EXPIRED, { now });
    expect(expiringPass.expiredAt).toEqual(now);
  });

  it("rejects an illegal move without saving", async () => {
    const pass = fakePass(RETURNED);

    await expect(transitionPassStatus(pass, OUT, { now })).rejects.toThrowError(
      expect.objectContaining({ status: 409, code: ERROR_CODES.INVALID_STATUS_TRANSITION }),
    );
    expect(pass.status).toBe(RETURNED);
    expect(pass.save).not.toHaveBeenCalled();
  });
});
