import { z } from "zod";

// The scanner posts the decoded QR token text as `code`. Manual entry
// in the scanner UI sends the same field (GP-BE-05 covers pass-number
// search separately).
export const verifyPassSchema = z.object({
  code: z.string({ error: "Pass code is required" }).trim().min(1, "Pass code is required"),
});

export const searchPassSchema = z.object({
  query: z
    .string({ error: "Search query is required" })
    .trim()
    .min(1, "Search query is required")
    .max(100, "Search query must be at most 100 characters"),
});
