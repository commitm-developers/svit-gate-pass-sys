import { z } from "zod";

const PHONE_PATTERN = /^\+?[0-9]{10,15}$/;
const SECURITY_ID_PATTERN = /^[A-Za-z0-9/_-]+$/;

// Both role-specific fields are accepted here; the service only
// persists the fields editable for the caller's role (security:
// securityIdNumber, admin: designation), so a security user cannot
// set a designation (or vice versa) by sending it.
export const updateStaffProfileSchema = z.object({
  phone: z.string().trim().regex(PHONE_PATTERN, "Phone number must be 10 to 15 digits").optional(),
  securityIdNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, "Security ID number must be at least 3 characters")
    .max(30, "Security ID number must be at most 30 characters")
    .regex(
      SECURITY_ID_PATTERN,
      "Security ID number may only contain letters, numbers, slashes, underscores, and hyphens",
    )
    .optional(),
  designation: z
    .string()
    .trim()
    .min(2, "Designation must be at least 2 characters")
    .max(100, "Designation must be at most 100 characters")
    .optional(),
});
