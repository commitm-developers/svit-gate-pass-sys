import { describe, it, expect } from "vitest";
import {
  computeProfileCompletion,
  getMissingProfileFields,
} from "../../src/modules/students/student.service.js";
import { updateProfileSchema } from "../../src/modules/students/student.validator.js";

const completeProfileData = {
  fullName: "Aarav Patel",
  phone: "9876543210",
  parentPhone: "9876543211",
  permanentAddress: "12 MG Road, Vadodara, Gujarat",
  enrollmentNumber: "SVIT2024CS001",
  department: "Computer Engineering",
  year: 3,
  hostelBlock: "B",
  roomNumber: "204",
  parentName: "Rajesh Patel",
  livePhoto: { url: "https://cdn.example.com/photo.jpg", publicId: "p1", capturedAt: new Date() },
  hostelCertificate: {
    url: "https://cdn.example.com/cert.pdf",
    publicId: "c1",
    mimeType: "application/pdf",
    uploadedAt: new Date(),
  },
};

describe("computeProfileCompletion", () => {
  it("returns isComplete=false with all required fields missing for null profile", () => {
    const result = computeProfileCompletion(null);
    expect(result.isComplete).toBe(false);
    expect(result.missingFields).toEqual(
      expect.arrayContaining([
        "fullName",
        "phone",
        "parentPhone",
        "permanentAddress",
        "enrollmentNumber",
        "department",
        "hostelBlock",
        "roomNumber",
        "parentName",
        "year",
        "livePhoto",
        "hostelCertificate",
      ]),
    );
  });

  it("returns isComplete=false when documents (livePhoto / hostelCertificate) are missing", () => {
    const partial = {
      ...completeProfileData,
      livePhoto: { url: "", publicId: "", capturedAt: null },
      hostelCertificate: { url: "", publicId: "", mimeType: "", uploadedAt: null },
    };
    const result = computeProfileCompletion(partial);
    expect(result.isComplete).toBe(false);
    expect(result.missingFields).toEqual(["livePhoto", "hostelCertificate"]);
  });

  it("returns isComplete=false when any required text or year field is blank", () => {
    const missingRoom = { ...completeProfileData, roomNumber: "   ", year: null };
    const missing = getMissingProfileFields(missingRoom);
    expect(missing).toEqual(["roomNumber", "year"]);
  });

  it("returns isComplete=true when all PRD text fields and documents are present", () => {
    const result = computeProfileCompletion(completeProfileData);
    expect(result.isComplete).toBe(true);
    expect(result.missingFields).toEqual([]);
  });
});

describe("updateProfileSchema", () => {
  it("normalizes enrollmentNumber to uppercase and trims strings", () => {
    const parsed = updateProfileSchema.parse({
      fullName: "  Aarav Patel  ",
      enrollmentNumber: "  svit2024cs001 ",
      year: "3",
    });

    expect(parsed).toEqual({
      fullName: "Aarav Patel",
      enrollmentNumber: "SVIT2024CS001",
      year: 3,
    });
  });

  it("strips server-controlled and read-only fields", () => {
    const parsed = updateProfileSchema.parse({
      fullName: "Aarav Patel",
      isComplete: true,
      username: "hacked_user",
      email: "hacked@svit.edu.in",
      user: "507f1f77bcf86cd799439011",
    });

    expect(parsed).toEqual({ fullName: "Aarav Patel" });
  });

  it("rejects invalid phone numbers and identical phone/parentPhone", () => {
    for (const invalid of ["12345", "123456789", "12345678901", "+919876543210", "98765abcde"]) {
      expect(updateProfileSchema.safeParse({ phone: invalid }).success).toBe(false);
    }

    expect(updateProfileSchema.safeParse({ phone: "9876543210" }).success).toBe(true);

    const samePhones = updateProfileSchema.safeParse({
      phone: "9876543210",
      parentPhone: "9876543210",
    });
    expect(samePhones.success).toBe(false);
  });
});
