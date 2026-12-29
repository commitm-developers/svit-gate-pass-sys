import { describe, it, expect } from "vitest";
import { createSecuritySchema } from "../../src/modules/admin/admin.validator.js";
import {
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "../../src/modules/auth/auth.validator.js";

describe("registerSchema", () => {
  const validPayload = {
    username: "  John_Doe_24 ",
    email: "  John.Doe@SVIT.edu.in ",
    password: "Password123",
    name: "  John Doe ",
  };

  it("accepts a valid payload and normalizes username, email, and name", () => {
    const result = registerSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      username: "john_doe_24",
      email: "john.doe@svit.edu.in",
      password: "Password123",
      name: "John Doe",
    });
  });

  it("allows name to be omitted", () => {
    const { name: _name, ...withoutName } = validPayload;
    const result = registerSchema.safeParse(withoutName);
    expect(result.success).toBe(true);
    expect(result.data.name).toBeUndefined();
  });

  it("rejects missing required fields with field paths", () => {
    const result = registerSchema.safeParse({});
    expect(result.success).toBe(false);
    const paths = result.error.issues.map((issue) => issue.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["username", "email", "password"]));
  });

  it("rejects invalid usernames", () => {
    for (const username of ["short_7", "a".repeat(16), "john doe", "john@doe", "john.doe1"]) {
      const result = registerSchema.safeParse({ ...validPayload, username });
      expect(result.success, `Expected invalid for username=${username}`).toBe(false);
      expect(result.error.issues[0].path).toEqual(["username"]);
    }
    expect(registerSchema.safeParse({ ...validPayload, username: "user_123" }).success).toBe(true);
    expect(registerSchema.safeParse({ ...validPayload, username: "user_1234567890" }).success).toBe(
      true,
    );
  });

  it("rejects invalid email addresses", () => {
    for (const email of [
      "not-an-email",
      "abc",
      "abc@",
      "abc@domain",
      "abc@domain.",
      "a b@c.com",
      "test@@gmail.com",
    ]) {
      const result = registerSchema.safeParse({ ...validPayload, email });
      expect(result.success, `Expected invalid for email=${email}`).toBe(false);
      expect(result.error.issues[0].path).toEqual(["email"]);
    }
  });

  it("rejects weak or out-of-range passwords (must be 8-15 chars)", () => {
    for (const password of ["short1", "Pass123", "Pass123456789012", "onlyletters", "12345678"]) {
      const result = registerSchema.safeParse({ ...validPayload, password });
      expect(result.success, `Expected invalid for password=${password}`).toBe(false);
      expect(result.error.issues[0].path).toEqual(["password"]);
    }
    expect(registerSchema.safeParse({ ...validPayload, password: "Password" + "1" }).success).toBe(
      true,
    );
    expect(
      registerSchema.safeParse({ ...validPayload, password: "Pass12345678901" }).success,
    ).toBe(true);
  });

  it("enforces password length cap (15 chars) on registration, reset, and security creation", () => {
    const over15Ascii = "Password12345678";
    expect(over15Ascii.length).toBe(16);
    const asciiRes = registerSchema.safeParse({ ...validPayload, password: over15Ascii });
    expect(asciiRes.success).toBe(false);
    expect(asciiRes.error.issues[0].path).toEqual(["password"]);

    expect(
      resetPasswordSchema.safeParse({ token: "reset-token", password: over15Ascii }).success,
    ).toBe(false);
    expect(
      createSecuritySchema.safeParse({
        username: "guard_01",
        email: "guard01@svit.edu.in",
        password: over15Ascii,
      }).success,
    ).toBe(false);
  });

  it("rejects an empty name when provided", () => {
    const result = registerSchema.safeParse({ ...validPayload, name: "   " });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(["name"]);
  });
});

describe("loginSchema", () => {
  it("accepts identifier and normalizes whitespace and casing", () => {
    const result = loginSchema.safeParse({
      identifier: "  Student_01 ",
      password: "Password123",
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      identifier: "student_01",
      password: "Password123",
    });
  });

  it("accepts email or username as aliases for identifier", () => {
    const emailResult = loginSchema.safeParse({
      email: "  Student01@SVIT.edu.in ",
      password: "Password123",
    });
    expect(emailResult.success).toBe(true);
    expect(emailResult.data.identifier).toBe("student01@svit.edu.in");

    const usernameResult = loginSchema.safeParse({
      username: "  Student_01 ",
      password: "Password123",
    });
    expect(usernameResult.success).toBe(true);
    expect(usernameResult.data.identifier).toBe("student_01");
  });

  it("rejects missing login identifier", () => {
    const result = loginSchema.safeParse({ password: "Password123" });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(["identifier"]);
  });

  it("rejects missing password", () => {
    const result = loginSchema.safeParse({ identifier: "student_01" });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(["password"]);
  });

  it("still accepts >72-byte passwords on login for existing accounts", () => {
    const result = loginSchema.safeParse({
      identifier: "student_01",
      password: `a1${"b".repeat(80)}`,
    });
    expect(result.success).toBe(true);
  });
});
