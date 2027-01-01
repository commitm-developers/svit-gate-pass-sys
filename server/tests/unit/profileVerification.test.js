import { describe, it, expect, vi, beforeEach } from "vitest";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";

const mockStudentFindOne = vi.fn();
const mockUploadPrivateFile = vi.fn();
const mockGatePassFindOne = vi.fn();

vi.mock("../../src/config/env.js", () => ({
  env: {
    requireProfileVerification: true,
    passOverdueGraceMs: 1_800_000,
    qrSecret: "test-qr-secret-test-qr-secret-12345",
  },
}));

vi.mock("../../src/modules/students/studentProfile.model.js", () => ({
  StudentProfile: {
    findOne: (...args) => mockStudentFindOne(...args),
  },
}));

vi.mock("../../src/services/upload.service.js", () => ({
  uploadPrivateFile: (...args) => mockUploadPrivateFile(...args),
  getSignedFileUrl: vi.fn((k) => `https://signed/${k}`),
}));

vi.mock("../../src/modules/gate-passes/gatePass.model.js", () => ({
  GatePass: {
    findOne: (...args) => mockGatePassFindOne(...args),
    create: vi.fn(async (doc) => ({ ...doc, id: "gp-1", toJSON: () => ({ ...doc, id: "gp-1" }) })),
  },
}));

vi.mock("../../src/modules/gate-passes/passCounter.model.js", () => ({
  PassCounter: {
    findOneAndUpdate: vi.fn(async () => ({ sequence: 1 })),
  },
}));

describe("Profile verification enforcement (AUTH-8 / STU-4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks gate pass creation with PROFILE_NOT_VERIFIED when verification is required and status is PENDING", async () => {
    const { createPassForStudent } =
      await import("../../src/modules/gate-passes/gatePass.service.js");

    mockStudentFindOne.mockResolvedValue({
      toJSON: () => ({
        id: "prof-1",
        user: "stu-1",
        fullName: "Asha Rao",
        phone: "9876543210",
        parentPhone: "9876543211",
        permanentAddress: "12 MG Road",
        enrollmentNumber: "SVIT2024CS001",
        department: "CS",
        year: 3,
        hostelBlock: "A",
        roomNumber: "204",
        parentName: "Ramesh Rao",
        livePhoto: { url: "https://img/p.png" },
        hostelCertificate: { url: "https://img/c.pdf" },
        verificationStatus: "PENDING",
      }),
    });

    await expect(
      createPassForStudent({
        studentId: "stu-1",
        purpose: "Home visit",
        outTime: new Date(Date.now() + 3_600_000).toISOString(),
        inTime: new Date(Date.now() + 7_200_000).toISOString(),
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: ERROR_CODES.PROFILE_NOT_VERIFIED,
    });
  });

  it("resets verificationStatus to PENDING when live photo is re-uploaded with verification enabled", async () => {
    const { updateLivePhoto } = await import("../../src/modules/students/student.service.js");

    const save = vi.fn().mockResolvedValue();
    const profileDoc = {
      user: "stu-1",
      verificationStatus: "VERIFIED",
      verificationRemarks: "Looks good",
      verifiedBy: "admin-1",
      verifiedAt: new Date(),
      livePhoto: {},
      hostelCertificate: {},
      save,
      toJSON() {
        return { ...this };
      },
    };
    mockStudentFindOne.mockResolvedValue(profileDoc);
    mockUploadPrivateFile.mockResolvedValue({
      url: "https://signed/new-photo",
      key: "new-photo",
      format: "png",
    });

    const updated = await updateLivePhoto(
      { id: "stu-1", username: "asha", email: "asha@svit.edu" },
      { buffer: Buffer.from("img") },
    );

    expect(save).toHaveBeenCalled();
    expect(profileDoc.verificationStatus).toBe("PENDING");
    expect(profileDoc.verificationRemarks).toBe("");
    expect(profileDoc.verifiedBy).toBeNull();
    expect(updated.verificationStatus).toBe("PENDING");
  });

  it("resets REJECTED profile to PENDING when saved at 100% completion and clears remarks", async () => {
    const { upsertOwnProfile } = await import("../../src/modules/students/student.service.js");

    const save = vi.fn().mockResolvedValue();
    const profileDoc = {
      user: "stu-1",
      fullName: "Asha Rao",
      phone: "9876543210",
      parentPhone: "9876543211",
      permanentAddress: "12 MG Road",
      department: "Engineering",
      year: 3,
      roomNumber: "204",
      parentName: "Ramesh Rao",
      livePhoto: { url: "https://img/p.png" },
      hostelCertificate: { url: "https://img/c.pdf" },
      verificationStatus: "REJECTED",
      verificationRemarks: "Blurry photo",
      verifiedBy: "admin-1",
      verifiedAt: new Date(),
      save,
      toJSON() {
        return { ...this };
      },
    };
    mockStudentFindOne.mockResolvedValue(profileDoc);

    const updated = await upsertOwnProfile(
      { id: "stu-1", username: "asha", email: "asha@svit.edu" },
      { fullName: "Asha Rao" },
    );

    expect(save).toHaveBeenCalled();
    expect(profileDoc.verificationStatus).toBe("PENDING");
    expect(profileDoc.verificationRemarks).toBe("");
    expect(profileDoc.verifiedBy).toBeNull();
    expect(profileDoc.verifiedAt).toBeNull();
    expect(updated.verificationStatus).toBe("PENDING");
  });

  it("blocks gate pass creation with PROFILE_NOT_VERIFIED when status is REJECTED", async () => {
    const { createPassForStudent } =
      await import("../../src/modules/gate-passes/gatePass.service.js");

    mockStudentFindOne.mockResolvedValue({
      toJSON: () => ({
        id: "prof-1",
        user: "stu-1",
        fullName: "Asha Rao",
        phone: "9876543210",
        parentPhone: "9876543211",
        permanentAddress: "12 MG Road",
        department: "Engineering",
        year: 3,
        roomNumber: "204",
        parentName: "Ramesh Rao",
        livePhoto: { url: "https://img/p.png" },
        hostelCertificate: { url: "https://img/c.pdf" },
        verificationStatus: "REJECTED",
      }),
    });

    await expect(
      createPassForStudent({
        studentId: "stu-1",
        purpose: "Home visit",
        outTime: new Date(Date.now() + 3_600_000).toISOString(),
        inTime: new Date(Date.now() + 7_200_000).toISOString(),
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: ERROR_CODES.PROFILE_NOT_VERIFIED,
    });
  });

  it("submitForVerification rejects incomplete profile with 400 and sets verificationRequestedAt when complete", async () => {
    const { submitForVerification } = await import("../../src/modules/students/student.service.js");

    mockStudentFindOne.mockResolvedValue({
      user: "stu-1",
      fullName: "Asha Rao",
      save: vi.fn(),
      toJSON() {
        return { ...this };
      },
    });
    await expect(
      submitForVerification({ id: "stu-1", username: "asha", email: "asha@svit.edu" }),
    ).rejects.toMatchObject({
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });

    const save = vi.fn().mockResolvedValue();
    const completeDoc = {
      user: "stu-1",
      fullName: "Asha Rao",
      phone: "9876543210",
      parentPhone: "9876543211",
      permanentAddress: "12 MG Road",
      department: "Engineering",
      year: 3,
      roomNumber: "204",
      parentName: "Ramesh Rao",
      livePhoto: { url: "https://img/p.png" },
      hostelCertificate: { url: "https://img/c.pdf" },
      verificationStatus: "PENDING",
      verificationRemarks: "",
      verificationRequestedAt: null,
      verifiedBy: null,
      verifiedAt: null,
      save,
      toJSON() {
        return { ...this };
      },
    };
    mockStudentFindOne.mockResolvedValue(completeDoc);

    const updated = await submitForVerification({
      id: "stu-1",
      username: "asha",
      email: "asha@svit.edu",
    });

    expect(save).toHaveBeenCalled();
    expect(completeDoc.verificationStatus).toBe("PENDING");
    expect(completeDoc.verificationRequestedAt).toBeInstanceOf(Date);
    expect(updated.verificationRequestedAt).toBeInstanceOf(Date);
  });
});
