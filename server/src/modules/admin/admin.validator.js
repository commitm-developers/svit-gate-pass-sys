import { z } from "zod";

const USERNAME_PATTERN = /^[a-z0-9_.-]+$/;
const PASSWORD_LETTER_PATTERN = /[A-Za-z]/;
const PASSWORD_NUMBER_PATTERN = /[0-9]/;
const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

export const createSecuritySchema = z.object({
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

export const listSecurityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export const securityIdParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_PATTERN, "Invalid security account ID"),
});

export const listStudentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  verificationStatus: z.enum(["PENDING", "VERIFIED", "REJECTED"]).optional(),
});

export const studentIdParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_PATTERN, "Invalid student ID"),
});

export const verifyStudentSchema = z
  .object({
    status: z.enum(["VERIFIED", "REJECTED"]),
    remarks: z.string().trim().max(500).optional().default(""),
  })
  .refine((data) => data.status !== "REJECTED" || data.remarks.length > 0, {
    path: ["remarks"],
    message: "Remarks are required when rejecting a profile",
  });
