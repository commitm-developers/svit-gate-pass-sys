import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseEnv, ENV_KEYS } from "../../src/config/env.js";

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
    expect(result.data.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS).toBe(900_000);
    expect(result.data.AUTH_LOGIN_RATE_LIMIT_MAX).toBe(10);
    expect(result.data.AUTH_REGISTER_RATE_LIMIT_WINDOW_MS).toBe(3_600_000);
    expect(result.data.AUTH_REGISTER_RATE_LIMIT_MAX).toBe(5);
    expect(result.data.PASS_EXPIRY_INTERVAL_MS).toBe(60_000);
    expect(result.data.PASS_OVERDUE_GRACE_MS).toBe(1_800_000);
  });

  it("parses custom auth rate-limit configuration values", () => {
    const result = parseEnv({
      ...valid,
      AUTH_LOGIN_RATE_LIMIT_WINDOW_MS: "60000",
      AUTH_LOGIN_RATE_LIMIT_MAX: "20",
      AUTH_REGISTER_RATE_LIMIT_WINDOW_MS: "120000",
      AUTH_REGISTER_RATE_LIMIT_MAX: "3",
    });
    expect(result.ok).toBe(true);
    expect(result.data.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS).toBe(60_000);
    expect(result.data.AUTH_LOGIN_RATE_LIMIT_MAX).toBe(20);
    expect(result.data.AUTH_REGISTER_RATE_LIMIT_WINDOW_MS).toBe(120_000);
    expect(result.data.AUTH_REGISTER_RATE_LIMIT_MAX).toBe(3);
  });

  it("parses custom pass expiry settings and treats empty values as defaults", () => {
    const custom = parseEnv({
      ...valid,
      PASS_EXPIRY_INTERVAL_MS: "5000",
      PASS_OVERDUE_GRACE_MS: "0",
    });
    expect(custom.ok).toBe(true);
    expect(custom.data.PASS_EXPIRY_INTERVAL_MS).toBe(5000);
    expect(custom.data.PASS_OVERDUE_GRACE_MS).toBe(0);

    const empty = parseEnv({ ...valid, PASS_EXPIRY_INTERVAL_MS: "", PASS_OVERDUE_GRACE_MS: "" });
    expect(empty.ok).toBe(true);
    expect(empty.data.PASS_EXPIRY_INTERVAL_MS).toBe(60_000);
    expect(empty.data.PASS_OVERDUE_GRACE_MS).toBe(1_800_000);
  });

  it("converts PORT to a number", () => {
    expect(parseEnv({ ...valid, PORT: "8080" }).data.PORT).toBe(8080);
  });

  it("accepts an Atlas mongodb+srv URI", () => {
    const uri = "mongodb+srv://user:pass@cluster0.abc.mongodb.net/svit?retryWrites=true";
    expect(parseEnv({ ...valid, MONGODB_URI: uri }).ok).toBe(true);
  });

  it("says clearly that a missing MONGODB_URI is required", () => {
    const rest = { ...valid };
    delete rest.MONGODB_URI;
    const result = parseEnv(rest);
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("MONGODB_URI: is required but missing");
  });

  it("rejects a MONGODB_URI that is not a mongodb URL", () => {
    const result = parseEnv({ ...valid, MONGODB_URI: "http://localhost:27017" });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("mongodb://");
  });

  it("rejects an empty MONGODB_URI", () => {
    expect(parseEnv({ ...valid, MONGODB_URI: "" }).ok).toBe(false);
  });

  it("rejects a short JWT_SECRET", () => {
    const result = parseEnv({ ...valid, JWT_SECRET: "short" });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("JWT_SECRET");
  });

  it("rejects a short QR_SECRET", () => {
    expect(parseEnv({ ...valid, QR_SECRET: "short" }).ok).toBe(false);
  });

  it("rejects identical JWT_SECRET and QR_SECRET", () => {
    const same = "x".repeat(32);
    const result = parseEnv({ ...valid, JWT_SECRET: same, QR_SECRET: same });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("QR_SECRET");
  });

  it("rejects non-HTTPS remote CLIENT_URL in production", () => {
    const result = parseEnv({
      ...valid,
      NODE_ENV: "production",
      CLIENT_URL: "http://sgps-staging.pages.dev",
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("CLIENT_URL");
  });

  it("accepts HTTPS CLIENT_URL and localhost in production", () => {
    expect(
      parseEnv({
        ...valid,
        NODE_ENV: "production",
        CLIENT_URL: "https://sgps-staging.pages.dev",
      }).ok,
    ).toBe(true);

    expect(
      parseEnv({
        ...valid,
        NODE_ENV: "production",
        CLIENT_URL: "http://localhost:5173",
      }).ok,
    ).toBe(true);
  });

  it("rejects invalid CLIENT_URL origins and accepts comma-separated http(s) origins", () => {
    expect(parseEnv({ ...valid, CLIENT_URL: "javascript:alert(1)" }).ok).toBe(false);
    expect(parseEnv({ ...valid, CLIENT_URL: "   " }).ok).toBe(false);
    expect(
      parseEnv({ ...valid, CLIENT_URL: "https://app.example.com, http://localhost:5173" }).ok,
    ).toBe(true);
  });
});

describe(".env.example", () => {
  const text = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
  const keys = [...text.matchAll(/^([A-Z0-9_]+)=/gm)].map((match) => match[1]);

  it("lists every variable the app reads", () => {
    for (const key of ENV_KEYS) {
      expect(keys, `${key} is missing from .env.example`).toContain(key);
    }
  });

  it("does not contain real secrets", () => {
    for (const key of ["MONGODB_URI", "JWT_SECRET", "QR_SECRET"]) {
      const line = text.split("\n").find((l) => l.startsWith(`${key}=`));
      expect(line.trim(), `${key} must be empty in .env.example`).toBe(`${key}=`);
    }
  });
});
