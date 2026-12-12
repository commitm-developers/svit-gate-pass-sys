import { describe, it, expect } from "vitest";
import { loginSchema, registerSchema } from "../../src/modules/auth/auth.validator.js";

describe("registerSchema", () => {
  const validPayload = {
    username: "  John_Doe.24 ",
    email: "  John.Doe@SVIT.edu.in ",
    password: "Password123",
    name: "  John Doe ",
  };

  it("accepts a valid payload and normalizes username, email, and name", () => {
    const result = registerSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      username: "john_doe.24",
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
    for (const username of ["ab", "a".repeat(31), "john doe", "john@doe"]) {
      const result = registerSchema.safeParse({ ...validPayload, username });
      expect(result.success).toBe(false);
      expect(result.error.issues[0].path).toEqual(["username"]);
    }
  });

  it("rejects invalid email addresses", () => {
    const result = registerSchema.safeParse({ ...validPayload, email: "not-an-email" });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(["email"]);
  });

  it("rejects weak passwords", () => {
    for (const password of ["short1", "onlyletters", "12345678"]) {
      const result = registerSchema.safeParse({ ...validPayload, password });
      expect(result.success).toBe(false);
      expect(result.error.issues[0].path).toEqual(["password"]);
    }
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
});
