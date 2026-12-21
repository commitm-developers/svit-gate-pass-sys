import { describe, it, expect } from "vitest";
import jwt from "jsonwebtoken";
import { env } from "../../src/config/env.js";
import {
  JWT_ALGORITHM,
  getAuthCookieOptions,
  issueSession,
  parseExpiresInMs,
} from "../../src/modules/auth/auth.service.js";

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

describe("issueSession", () => {
  it("signs an HS256 JWT with sub, role, and tokenVersion and returns sanitized user", () => {
    const fakeUser = {
      id: "user-123",
      role: "student",
      tokenVersion: 2,
      toJSON: () => ({
        id: "user-123",
        username: "student_1",
        email: "student1@svit.edu.in",
        role: "student",
        isActive: true,
      }),
    };

    const { user, token } = issueSession(fakeUser);
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: [JWT_ALGORITHM] });

    expect(decoded).toMatchObject({
      sub: "user-123",
      role: "student",
      tokenVersion: 2,
    });
    expect(user).toEqual({
      id: "user-123",
      username: "student_1",
      email: "student1@svit.edu.in",
      role: "student",
      isActive: true,
    });
  });
});
