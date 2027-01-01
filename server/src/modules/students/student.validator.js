import { z } from "zod";

const PHONE_PATTERN = /^[0-9]{10}$/;
const ENROLLMENT_PATTERN = /^[A-Za-z0-9/_-]+$/;

export const studentDocumentParamSchema = z.object({
  docType: z.enum(["livePhoto", "hostelCertificate", "feeReceipt"]),
});

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name must be at most 100 characters")
      .optional(),
    phone: z
      .string()
      .trim()
      .regex(PHONE_PATTERN, "Phone number must be exactly 10 digits")
      .optional(),
    parentPhone: z
      .string()
      .trim()
      .regex(PHONE_PATTERN, "Parent phone number must be exactly 10 digits")
      .optional(),
    permanentAddress: z
      .string()
      .trim()
      .min(5, "Permanent address must be at least 5 characters")
      .max(500, "Permanent address must be at most 500 characters")
      .optional(),
    enrollmentNumber: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, "Enrollment number must be at least 3 characters")
      .max(30, "Enrollment number must be at most 30 characters")
      .regex(
        ENROLLMENT_PATTERN,
        "Enrollment number may only contain letters, numbers, slashes, underscores, and hyphens",
      )
      .optional(),
    department: z
      .string()
      .trim()
      .min(2, "Department must be at least 2 characters")
      .max(100, "Department must be at most 100 characters")
      .optional(),
    year: z.coerce
      .number({ error: "Year must be a number" })
      .int("Year must be an integer")
      .min(1, "Year must be between 1 and 4")
      .max(4, "Year must be between 1 and 4")
      .optional(),
    hostelBlock: z
      .string()
      .trim()
      .min(1, "Hostel block cannot be empty")
      .max(50, "Hostel block must be at most 50 characters")
      .optional(),
    roomNumber: z
      .string()
      .trim()
      .min(1, "Room number cannot be empty")
      .max(20, "Room number must be at most 20 characters")
      .optional(),
    parentName: z
      .string()
      .trim()
      .min(2, "Parent name must be at least 2 characters")
      .max(100, "Parent name must be at most 100 characters")
      .optional(),
  })
  .refine((data) => !(data.phone && data.parentPhone && data.phone === data.parentPhone), {
    path: ["parentPhone"],
    message: "Parent phone must be different from student phone",
  });
