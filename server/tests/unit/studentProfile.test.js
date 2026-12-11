import { describe, it, expect } from "vitest";
import { updateProfileSchema } from "../../src/modules/profile/profile.validator.js";
import {
  computeIsComplete,
  PROFILE_REQUIRED_FIELDS,
} from "../../src/modules/profile/profile.service.js";

const completeProfile = {
  fullName: "Aarav Patel",
  dateOfBirth: new Date("2004-05-17"),
  phone: "9876543210",
  enrollmentNo: "22CS001",
  branch: "Computer Science",
  hostelName: "Boys Hostel A",
  roomNo: "214",
  photoUrl: "https://example.com/photo.jpg",
  certificateUrl: "https://example.com/certificate.pdf",
};

describe("computeIsComplete", () => {
  it("is false for a missing or empty profile", () => {
    expect(computeIsComplete(null)).toBe(false);
    expect(computeIsComplete({})).toBe(false);
    expect(computeIsComplete({ fullName: "Aarav Patel" })).toBe(false);
  });

  it("is true when every required field has a value", () => {
    expect(computeIsComplete(completeProfile)).toBe(true);
  });

  it("is false when any required field is blank or invalid", () => {
    for (const field of PROFILE_REQUIRED_FIELDS) {
      const broken = { ...completeProfile, [field]: "" };
      expect(computeIsComplete(broken), field).toBe(false);
    }
    expect(computeIsComplete({ ...completeProfile, fullName: "   " })).toBe(false);
    expect(computeIsComplete({ ...completeProfile, dateOfBirth: new Date("not-a-date") })).toBe(
      false,
    );
  });

  it("does not require the optional fields", () => {
    expect(
      computeIsComplete({
        ...completeProfile,
        city: "",
        permanentAddress: "",
        semester: undefined,
      }),
    ).toBe(true);
  });
});

describe("updateProfileSchema", () => {
  it("accepts a partial update", () => {
    const result = updateProfileSchema.safeParse({ fullName: "Aarav Patel", semester: "3" });
    expect(result.success).toBe(true);
    expect(result.data.fullName).toBe("Aarav Patel");
    expect(result.data.semester).toBe(3);
  });

  it("treats empty strings as unset (untouched form fields)", () => {
    const result = updateProfileSchema.safeParse({ fullName: "", phone: "", semester: "" });
    expect(result.success).toBe(true);
    expect(result.data.fullName).toBeUndefined();
    expect(result.data.phone).toBeUndefined();
    expect(result.data.semester).toBeUndefined();
  });

  it("rejects an invalid phone number and pincode", () => {
    expect(updateProfileSchema.safeParse({ phone: "123" }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ phone: "abcdefghij" }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ pincode: "1234" }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ pincode: "380015" }).success).toBe(true);
  });

  it("rejects a future date of birth and out-of-range semester", () => {
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    expect(updateProfileSchema.safeParse({ dateOfBirth: future }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ dateOfBirth: "2004-05-17" }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ semester: 0 }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ semester: 9 }).success).toBe(false);
  });

  it("normalizes gender case and rejects unknown values", () => {
    const result = updateProfileSchema.safeParse({ gender: "Female" });
    expect(result.success).toBe(true);
    expect(result.data.gender).toBe("female");
    expect(updateProfileSchema.safeParse({ gender: "unknown" }).success).toBe(false);
  });

  it("strips server-owned fields so clients cannot set them", () => {
    const result = updateProfileSchema.safeParse({
      fullName: "Aarav Patel",
      isComplete: true,
      user: "507f1f77bcf86cd799439011",
      _id: "507f1f77bcf86cd799439011",
    });
    expect(result.success).toBe(true);
    expect(result.data.isComplete).toBeUndefined();
    expect(result.data.user).toBeUndefined();
    expect(result.data._id).toBeUndefined();
  });
});
