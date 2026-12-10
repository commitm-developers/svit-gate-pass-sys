import { z } from "zod";

const USERNAME_PATTERN = /^[a-z0-9_.-]+$/;
const PASSWORD_LETTER_PATTERN = /[A-Za-z]/;
const PASSWORD_NUMBER_PATTERN = /[0-9]/;

export const registerSchema = z.object({
  username: z
    .string({ error: "Username is required" })
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must be at most 30 characters")
    .regex(
      USERNAME_PATTERN,
      "Username may only contain letters, numbers, dots, underscores, and hyphens",
    ),
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .max(254, "Email must be at most 254 characters")
    .email("Please provide a valid email address"),
  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters")
    .regex(PASSWORD_LETTER_PATTERN, "Password must contain at least one letter")
    .regex(PASSWORD_NUMBER_PATTERN, "Password must contain at least one number"),
  name: z
    .string()
    .trim()
    .min(1, "Name cannot be empty")
    .max(100, "Name must be at most 100 characters")
    .optional(),
});
