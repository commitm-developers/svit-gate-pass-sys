import { describe, it, expect } from "vitest";
import { parseEnv } from "../../src/config/env.js";

const valid = {
  MONGODB_URI: "mongodb://localhost:27017/x",
  JWT_SECRET: "a".repeat(32),
  QR_SECRET: "b".repeat(32),
};

describe("parseEnv", () => {
  it("applies defaults", () => {
    const result = parseEnv(valid);
    expect(result.ok).toBe(true);
    expect(result.data.PORT).toBe(5000);
    expect(result.data.NODE_ENV).toBe("development");
    expect(result.data.CLIENT_URL).toBe("http://localhost:5173");
  });

  it("converts PORT to a number", () => {
    expect(parseEnv({ ...valid, PORT: "8080" }).data.PORT).toBe(8080);
  });

  it("fails when MONGODB_URI is missing", () => {
    const { MONGODB_URI: _omit, ...rest } = valid;
    const result = parseEnv({ ...rest });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("MONGODB_URI");
  });
});
