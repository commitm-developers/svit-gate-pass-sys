import { describe, it, expect } from "vitest";
import { getAuthCookieOptions, parseExpiresInMs } from "../../src/modules/auth/auth.service.js";

describe("parseExpiresInMs", () => {
  it("parses s, m, h, d durations into milliseconds", () => {
    expect(parseExpiresInMs("30s")).toBe(30_000);
    expect(parseExpiresInMs("15m")).toBe(900_000);
    expect(parseExpiresInMs("2h")).toBe(7_200_000);
    expect(parseExpiresInMs("1d")).toBe(86_400_000);
  });

  it("handles numeric seconds and falls back on unrecognized formats", () => {
    expect(parseExpiresInMs(60)).toBe(60_000);
    expect(parseExpiresInMs("invalid")).toBe(86_400_000);
  });
});

describe("getAuthCookieOptions", () => {
  it("enforces httpOnly, secure, and sameSite=none in production", () => {
    expect(getAuthCookieOptions({ isProduction: true, maxAge: 86_400_000 })).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/",
      maxAge: 86_400_000,
    });
  });

  it("uses httpOnly, secure=false, and sameSite=lax outside production", () => {
    expect(getAuthCookieOptions({ isProduction: false, maxAge: 86_400_000 })).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: 86_400_000,
    });
  });
});
