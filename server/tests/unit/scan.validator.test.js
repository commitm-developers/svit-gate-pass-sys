import { describe, it, expect } from "vitest";
import { verifyPassSchema } from "../../src/modules/gate-passes/scan.validator.js";

describe("verifyPassSchema", () => {
  it("accepts a scanned code and trims surrounding whitespace", () => {
    const result = verifyPassSchema.safeParse({ code: "  TOKEN-123  " });
    expect(result.success).toBe(true);
    expect(result.data.code).toBe("TOKEN-123");
  });

  it("rejects missing, empty, and non-string codes", () => {
    expect(verifyPassSchema.safeParse({}).success).toBe(false);
    expect(verifyPassSchema.safeParse({ code: "" }).success).toBe(false);
    expect(verifyPassSchema.safeParse({ code: "   " }).success).toBe(false);
    expect(verifyPassSchema.safeParse({ code: 42 }).success).toBe(false);
    expect(verifyPassSchema.safeParse({ code: null }).success).toBe(false);
  });
});
