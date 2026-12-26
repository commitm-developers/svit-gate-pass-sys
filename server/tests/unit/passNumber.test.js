import { describe, it, expect } from "vitest";
import { formatPassNumber, passNumberMonthKey } from "../../src/utils/passNumber.js";

describe("passNumberMonthKey", () => {
  it("formats the 2-digit year and zero-padded month", () => {
    expect(passNumberMonthKey(new Date(2026, 0, 15))).toBe("2601");
    expect(passNumberMonthKey(new Date(2026, 8, 5))).toBe("2609");
    expect(passNumberMonthKey(new Date(2031, 11, 31))).toBe("3112");
  });

  it("uses the IST calendar month regardless of the server timezone", () => {
    // 2026-01-31T18:29:59Z is 23:59:59 IST on 31 Jan; one second later is Feb.
    expect(passNumberMonthKey(new Date("2026-01-31T18:29:59.000Z"))).toBe("2601");
    expect(passNumberMonthKey(new Date("2026-01-31T18:30:00.000Z"))).toBe("2602");
  });
});

describe("formatPassNumber", () => {
  it("formats GP-YYMM-#### with a zero-padded sequence", () => {
    expect(formatPassNumber(new Date(2026, 0, 15), 1)).toBe("GP-2601-0001");
    expect(formatPassNumber(new Date(2026, 11, 2), 42)).toBe("GP-2612-0042");
    expect(formatPassNumber(new Date(2026, 0, 15), 999)).toBe("GP-2601-0999");
  });

  it("lets sequences above 9999 grow longer instead of truncating", () => {
    expect(formatPassNumber(new Date(2026, 0, 15), 10000)).toBe("GP-2601-10000");
  });

  it("rejects invalid dates instead of formatting garbage", () => {
    expect(() => passNumberMonthKey(new Date("not-a-date"))).toThrow(RangeError);
    expect(() => passNumberMonthKey("2026-01-15")).toThrow(RangeError);
    expect(() => formatPassNumber(new Date("not-a-date"), 1)).toThrow(RangeError);
  });

  it("rejects sequences that are not positive integers", () => {
    const date = new Date(2026, 0, 15);
    expect(() => formatPassNumber(date, 0)).toThrow(RangeError);
    expect(() => formatPassNumber(date, -3)).toThrow(RangeError);
    expect(() => formatPassNumber(date, 1.5)).toThrow(RangeError);
    expect(() => formatPassNumber(date, Number.NaN)).toThrow(RangeError);
  });
});
