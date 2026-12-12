import { describe, it, expect } from "vitest";
import { createPassSchema } from "../../src/modules/gate-passes/gatePass.validator.js";

const HOUR_MS = 60 * 60 * 1000;

function futureIso(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * HOUR_MS).toISOString();
}

function issueFor(result, path) {
  return result.error?.issues.find((issue) => issue.path.join(".") === path);
}

describe("createPassSchema", () => {
  it("accepts a valid request and parses the times to Dates", () => {
    const outTime = futureIso(1);
    const inTime = futureIso(5);

    const result = createPassSchema.safeParse({
      purpose: "  Home visit  ",
      outTime,
      inTime,
    });

    expect(result.success).toBe(true);
    expect(result.data.purpose).toBe("Home visit");
    expect(result.data.outTime).toBeInstanceOf(Date);
    expect(result.data.inTime.getTime()).toBe(new Date(inTime).getTime());
  });

  it("accepts a missing or empty purpose", () => {
    expect(
      createPassSchema.safeParse({ outTime: futureIso(1), inTime: futureIso(2) }).success,
    ).toBe(true);
    const emptyPurpose = createPassSchema.safeParse({
      purpose: "",
      outTime: futureIso(1),
      inTime: futureIso(2),
    });
    expect(emptyPurpose.success).toBe(true);
    expect(emptyPurpose.data.purpose).toBeUndefined();
  });

  it("rejects a past out time", () => {
    const result = createPassSchema.safeParse({
      outTime: futureIso(-1),
      inTime: futureIso(2),
    });

    expect(result.success).toBe(false);
    expect(issueFor(result, "outTime")?.message).toContain("future");
  });

  it("rejects an in time that is not after the out time", () => {
    const outTime = futureIso(2);

    const equal = createPassSchema.safeParse({ outTime, inTime: outTime });
    expect(equal.success).toBe(false);
    expect(issueFor(equal, "inTime")?.message).toContain("after out time");

    const before = createPassSchema.safeParse({ outTime, inTime: futureIso(1) });
    expect(before.success).toBe(false);
    expect(issueFor(before, "inTime")?.message).toContain("after out time");
  });

  it("rejects missing or invalid times and over-long purposes", () => {
    expect(createPassSchema.safeParse({ inTime: futureIso(2) }).success).toBe(false);
    expect(createPassSchema.safeParse({ outTime: futureIso(1) }).success).toBe(false);
    expect(
      createPassSchema.safeParse({ outTime: "not-a-date", inTime: futureIso(2) }).success,
    ).toBe(false);
    expect(
      createPassSchema.safeParse({
        purpose: "x".repeat(501),
        outTime: futureIso(1),
        inTime: futureIso(2),
      }).success,
    ).toBe(false);
    expect(
      createPassSchema.safeParse({
        destination: "x".repeat(201),
        outTime: futureIso(1),
        inTime: futureIso(2),
      }).success,
    ).toBe(false);
  });

  it("trims destination and treats empty destination as undefined", () => {
    const valid = createPassSchema.safeParse({
      destination: "  City Center  ",
      outTime: futureIso(1),
      inTime: futureIso(2),
    });
    expect(valid.success).toBe(true);
    expect(valid.data.destination).toBe("City Center");

    const empty = createPassSchema.safeParse({
      destination: "",
      outTime: futureIso(1),
      inTime: futureIso(2),
    });
    expect(empty.success).toBe(true);
    expect(empty.data.destination).toBeUndefined();
  });
});
