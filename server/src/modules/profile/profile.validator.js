import { z } from "zod";

// Profile forms submit "" for untouched optional fields. Treat that as
// "leave unchanged" instead of failing validation (same rule as env.js).
const emptyToUndefined = (value) => (value === "" ? undefined : value);

function normalizeLowercase(value) {
  if (value === "" || value === null || value === undefined) {
    return undefined;
  }
  return typeof value === "string" ? value.trim().toLowerCase() : value;
}

function optionalText(maxLength) {
  return z.preprocess(
    emptyToUndefined,
    z.string().trim().max(maxLength, `Must be at most ${maxLength} characters`).optional(),
  );
}

export const updateProfileSchema = z.object({
  // Personal details
  fullName: optionalText(100),
  dateOfBirth: z.preprocess(
    emptyToUndefined,
    z.coerce
      .date({ error: "Date of birth must be a valid date" })
      .max(new Date(), "Date of birth cannot be in the future")
      .optional(),
  ),
  gender: z.preprocess(
    normalizeLowercase,
    z
      .enum(["male", "female", "other"], { error: "Gender must be male, female, or other" })
      .optional(),
  ),
  phone: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, "Phone must be a valid 10-digit mobile number")
      .optional(),
  ),
  permanentAddress: optionalText(300),
  city: optionalText(100),
  state: optionalText(100),
  pincode: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Pincode must be exactly 6 digits")
      .optional(),
  ),
  // Student information
  enrollmentNo: optionalText(30),
  branch: optionalText(100),
  academicYear: optionalText(20),
  semester: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({ error: "Semester must be a number" })
      .int("Semester must be a whole number")
      .min(1, "Semester must be at least 1")
      .max(8, "Semester must be at most 8")
      .optional(),
  ),
  hostelName: optionalText(100),
  roomNo: optionalText(20),
  // Documents (set properly by the PROF-BE-02 upload endpoints)
  photoUrl: optionalText(2048),
  certificateUrl: optionalText(2048),
});
