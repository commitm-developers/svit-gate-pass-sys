import { z } from "zod";

const USERNAME_PATTERN = /^[a-z0-9_]+$/;
const STRICT_EMAIL_PATTERN = /^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]{2,}$/;
const PASSWORD_LETTER_PATTERN = /[A-Za-z]/;
const PASSWORD_NUMBER_PATTERN = /[0-9]/;
export const MAX_BCRYPT_PASSWORD_BYTES = 72;

// bcrypt consumes at most 72 UTF-8 bytes; cap new passwords at 15 chars (and 72 bytes)
// so trailing characters are never silently ignored during hashing.
export const passwordPolicySchema = z
  .string({ error: "Password is required" })
  .min(8, "Password must be 8–15 characters")
  .max(15, "Password must be 8–15 characters")
  .refine(
    (password) => Buffer.byteLength(password, "utf8") <= MAX_BCRYPT_PASSWORD_BYTES,
    `Password must be at most ${MAX_BCRYPT_PASSWORD_BYTES} bytes`,
  )
  .regex(PASSWORD_LETTER_PATTERN, "Password must contain at least one letter")
  .regex(PASSWORD_NUMBER_PATTERN, "Password must contain at least one number");

export const registerSchema = z.object({
  username: z
    .string({ error: "Username is required" })
    .trim()
    .toLowerCase()
    .min(8, "Username must be 8–15 characters")
    .max(15, "Username must be 8–15 characters")
    .regex(USERNAME_PATTERN, "Username may only contain letters, numbers, and underscores"),
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .max(254, "Email must be at most 254 characters")
    .email("Please enter a valid email address")
    .regex(STRICT_EMAIL_PATTERN, "Please enter a valid email address"),
  password: passwordPolicySchema,
  name: z
    .string()
    .trim()
    .min(1, "Name cannot be empty")
    .max(100, "Name must be at most 100 characters")
    .optional(),
});

export const loginSchema = z
  .object({
    identifier: z.string().trim().toLowerCase().min(1, "Username or email is required").optional(),
    email: z.string().trim().toLowerCase().min(1, "Email is required").optional(),
    username: z.string().trim().toLowerCase().min(1, "Username is required").optional(),
    password: z.string({ error: "Password is required" }).min(1, "Password is required"),
  })
  .refine((data) => Boolean(data.identifier || data.email || data.username), {
    message: "Username or email is required",
    path: ["identifier"],
  })
  .transform((data) => ({
    identifier: data.identifier ?? data.email ?? data.username,
    password: data.password,
  }));

export const forgotPasswordSchema = z.object({
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .max(254, "Email must be at most 254 characters")
    .email("Please provide a valid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string({ error: "Reset token is required" }).trim().min(1, "Reset token is required"),
  password: passwordPolicySchema,
});
