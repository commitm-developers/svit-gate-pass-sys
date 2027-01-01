import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StudentProfileForm from "../src/features/profile/components/StudentProfileForm.jsx";
import * as profileApi from "../src/features/profile/api.js";
import {
  buildStepPayload,
  extractProfileApiError,
  getProfileCompletion,
  validateCertificateFile,
  validateProfileStep,
} from "../src/features/profile/utils/profileValidation.js";

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: () => ({
    user: {
      id: "stu-1",
      name: "Asha Rao",
      username: "asha.rao",
      email: "asha@svit.edu",
      role: "student",
    },
  }),
}));

vi.mock("../src/features/profile/api.js", () => ({
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  submitProfileVerification: vi.fn(),
  uploadLivePhoto: vi.fn(),
  uploadHostelCertificate: vi.fn(),
  uploadFeeReceipt: vi.fn(),
}));

const INCOMPLETE_PROFILE = {
  id: "prof-1",
  user: "stu-1",
  username: "asha.rao",
  email: "asha@svit.edu",
  fullName: "Asha Rao",
  enrollmentNumber: null,
  department: "",
  year: null,
  phone: "",
  parentName: "",
  parentPhone: "",
  permanentAddress: "",
  hostelBlock: "",
  roomNumber: "",
  livePhoto: { url: "", publicId: "", capturedAt: null },
  hostelCertificate: { url: "", publicId: "", mimeType: "", uploadedAt: null },
  isComplete: false,
  missingFields: [
    "phone",
    "parentPhone",
    "permanentAddress",
    "department",
    "roomNumber",
    "parentName",
    "year",
    "livePhoto",
    "hostelCertificate",
  ],
};

const COMPLETE_PROFILE = {
  ...INCOMPLETE_PROFILE,
  enrollmentNumber: "SVIT2024CS001",
  department: "Computer Engineering",
  year: 3,
  phone: "9876543210",
  parentName: "Ramesh Rao",
  parentPhone: "9876543211",
  permanentAddress: "12 MG Road, Nashik, Maharashtra",
  hostelBlock: "Block A",
  roomNumber: "204",
  livePhoto: {
    url: "https://example.com/photo.png",
    publicId: "p1",
    capturedAt: "2026-01-01T00:00:00Z",
  },
  hostelCertificate: {
    url: "https://example.com/cert.pdf",
    publicId: "c1",
    mimeType: "application/pdf",
    uploadedAt: "2026-01-01T00:00:00Z",
  },
  isComplete: true,
  missingFields: [],
};

function renderForm() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <StudentProfileForm />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("profileValidation utilities", () => {
  it("computes completion percentage from missingFields", () => {
    expect(getProfileCompletion(null)).toEqual({
      percentage: 0,
      completedCount: 0,
      totalCount: 10,
      isComplete: false,
      missingFields: expect.any(Array),
    });

    expect(
      getProfileCompletion({
        isComplete: false,
        missingFields: ["livePhoto", "hostelCertificate", "phone", "year", "department"],
      }).percentage,
    ).toBe(50);

    expect(getProfileCompletion(COMPLETE_PROFILE)).toMatchObject({
      percentage: 100,
      completedCount: 10,
      isComplete: true,
    });
  });

  it("validates each step and builds normalized payloads", () => {
    expect(
      validateProfileStep("personal", {
        fullName: "A",
        department: "InvalidDept",
        year: "9",
        roomNumber: "",
      }),
    ).toEqual({
      fullName: expect.any(String),
      department: expect.any(String),
      year: expect.any(String),
      roomNumber: expect.any(String),
    });

    expect(
      validateProfileStep("contact", {
        phone: "9876543210",
        parentName: "Ramesh Rao",
        parentPhone: "9876543210",
        permanentAddress: "12 MG Road, Nashik",
      }),
    ).toEqual({
      parentPhone: "Parent phone must be different from student phone.",
    });

    for (const invalidPhone of ["123456789", "12345678901", "+919876543210", "98765abcde"]) {
      expect(
        validateProfileStep("contact", {
          phone: invalidPhone,
          parentName: "Ramesh Rao",
          parentPhone: "9876543211",
          permanentAddress: "12 MG Road, Nashik",
        }),
      ).toEqual({
        phone: "Phone number must be exactly 10 digits.",
      });
    }

    expect(
      buildStepPayload("personal", {
        fullName: " Asha Rao ",
        department: "Engineering",
        year: "3",
        roomNumber: " 204 ",
      }),
    ).toEqual({
      fullName: "Asha Rao",
      department: "Engineering",
      year: 3,
      roomNumber: "204",
    });
  });

  it("maps server error codes and validates certificate files", () => {
    const parsed = extractProfileApiError({
      response: {
        data: {
          error: {
            code: "CONFLICT",
            message: "Duplicate",
            details: [{ path: "enrollmentNumber", message: "Already taken" }],
          },
        },
      },
    });
    expect(parsed.message).toMatch(/already linked/i);
    expect(parsed.fieldErrors.enrollmentNumber).toBe("Already taken");

    expect(validateCertificateFile({ type: "text/plain", size: 100 })).toMatch(/PDF, JPG, or PNG/i);
    expect(validateCertificateFile({ type: "application/pdf", size: 6 * 1024 * 1024 })).toMatch(
      /5 MB/i,
    );
    expect(validateCertificateFile({ type: "application/pdf", size: 1024 })).toBe("");
  });
});

describe("StudentProfileForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows loading state and handles fetch error with retry", async () => {
    profileApi.getProfile.mockRejectedValueOnce(new Error("Network error"));
    renderForm();

    expect(screen.getByRole("status")).toHaveTextContent(/loading your profile/i);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load your profile/i);

    profileApi.getProfile.mockResolvedValueOnce({ profile: INCOMPLETE_PROFILE });
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByLabelText(/full name/i)).toHaveValue("Asha Rao");
  });

  it("renders all 3 steps, department dropdown, read-only username/email, and completion percentage", async () => {
    profileApi.getProfile.mockResolvedValue({ profile: INCOMPLETE_PROFILE });
    renderForm();

    await screen.findByLabelText(/full name/i);

    expect(screen.getByRole("button", { name: /1.*personal/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2.*contact & address/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /3.*documents/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/enrollment number/i)).not.toBeInTheDocument();

    const deptSelect = screen.getByLabelText(/department/i);
    expect(deptSelect.tagName).toBe("SELECT");
    expect(screen.getByRole("option", { name: "Engineering" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Nursing" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Agriculture" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Pharmacy" })).toBeInTheDocument();

    const progress = screen.getByRole("progressbar", { name: /profile completion percentage/i });
    expect(progress).toHaveAttribute("aria-valuenow", "10");

    const usernameInput = screen.getByLabelText(/username/i);
    expect(usernameInput).toHaveValue("asha.rao");
    expect(usernameInput).toBeDisabled();

    expect(screen.getByLabelText(/room number/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /2.*contact & address/i }));
    const emailInput = screen.getByLabelText(/email/i);
    expect(emailInput).toHaveValue("asha@svit.edu");
    expect(emailInput).toBeDisabled();
    expect(screen.getByLabelText(/permanent address/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/room number/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/hostel block/i)).not.toBeInTheDocument();
  });

  it("saves step edits, updates completion, and reloads saved values", async () => {
    const afterStep1 = {
      ...INCOMPLETE_PROFILE,
      department: "Engineering",
      year: 3,
      roomNumber: "204",
      missingFields: [
        "phone",
        "parentPhone",
        "permanentAddress",
        "parentName",
        "livePhoto",
        "hostelCertificate",
      ],
    };

    profileApi.getProfile.mockResolvedValueOnce({ profile: INCOMPLETE_PROFILE });
    profileApi.updateProfile.mockResolvedValueOnce({ profile: afterStep1 });

    const { unmount } = renderForm();
    await screen.findByLabelText(/full name/i);

    fireEvent.change(screen.getByLabelText(/department/i), {
      target: { value: "Engineering" },
    });
    fireEvent.change(screen.getByLabelText(/year/i), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText(/room number/i), {
      target: { value: "204" },
    });

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() => {
      expect(profileApi.updateProfile).toHaveBeenCalledWith({
        fullName: "Asha Rao",
        department: "Engineering",
        year: 3,
        roomNumber: "204",
      });
    });

    // Advances to step 2 (Contact & address) and updates progress to 40%
    expect(await screen.findByLabelText(/parent name/i)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");

    // Simulate page reload: remount with updated server profile
    unmount();
    profileApi.getProfile.mockResolvedValueOnce({ profile: afterStep1 });
    renderForm();

    expect(await screen.findByLabelText(/department/i)).toHaveValue("Engineering");
    expect(screen.getByLabelText(/year/i)).toHaveValue(3);
    expect(screen.getByLabelText(/room number/i)).toHaveValue("204");
  });

  it("shows inline field errors on validation failure and server error code", async () => {
    profileApi.getProfile.mockResolvedValue({ profile: INCOMPLETE_PROFILE });
    profileApi.updateProfile.mockRejectedValueOnce({
      response: {
        data: {
          error: {
            code: "CONFLICT",
            message: "Duplicate",
            details: [{ path: "department", message: "Invalid department" }],
          },
        },
      },
    });

    renderForm();
    await screen.findByLabelText(/full name/i);

    fireEvent.change(screen.getByLabelText(/department/i), {
      target: { value: "Engineering" },
    });
    fireEvent.change(screen.getByLabelText(/year/i), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText(/room number/i), {
      target: { value: "204" },
    });

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already linked/i);
    expect(screen.getByText(/invalid department/i)).toBeInTheDocument();
  });

  it("uploads hostel certificate on step 3 and shows 100% completion banner", async () => {
    const almostComplete = {
      ...COMPLETE_PROFILE,
      hostelCertificate: { url: "", publicId: "", mimeType: "", uploadedAt: null },
      isComplete: false,
      missingFields: ["hostelCertificate"],
    };

    profileApi.getProfile.mockResolvedValue({ profile: almostComplete });
    profileApi.uploadHostelCertificate.mockResolvedValueOnce({ profile: COMPLETE_PROFILE });

    renderForm();
    await screen.findByLabelText(/full name/i);

    fireEvent.click(screen.getByRole("button", { name: /3.*documents/i }));

    const fileInput = await screen.findByLabelText(/hostel certificate/i);
    const pdfFile = new File(["%PDF-1.4"], "hostel.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    // Not uploaded until the user clicks Save & continue.
    expect(profileApi.uploadHostelCertificate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() => {
      expect(profileApi.uploadHostelCertificate).toHaveBeenCalledWith(
        pdfFile,
        expect.any(Function),
      );
    });

    expect(
      await screen.findByText(
        /your profile is 100% complete\. once the admin verifies your profile, you will be able to request a gate pass\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/fee receipt/i)).toBeInTheDocument();
    expect(screen.queryByText(/fee receipt verification/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/ai will extract/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /request a gate pass/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save & continue/i })).not.toBeInTheDocument();

    profileApi.submitProfileVerification.mockResolvedValueOnce({
      profile: {
        ...COMPLETE_PROFILE,
        verificationStatus: "PENDING",
        verificationRequestedAt: "2027-01-01T00:00:00.000Z",
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /^verify$/i }));

    await waitFor(() => {
      expect(profileApi.submitProfileVerification).toHaveBeenCalledTimes(1);
    });

    expect(
      await screen.findByText(
        /your profile has been sent to the admin for verification\. you can request a gate pass once it is verified\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^sent$/i })).toBeDisabled();
  });

  it("uploads fee receipt in its own separate section without AI verification", async () => {
    const withReceipt = {
      ...COMPLETE_PROFILE,
      feeReceipt: {
        url: "https://example.com/receipt.pdf",
        publicId: "r1",
        mimeType: "application/pdf",
        uploadedAt: "2026-01-01T00:00:00Z",
      },
    };

    profileApi.getProfile.mockResolvedValue({ profile: COMPLETE_PROFILE });
    profileApi.uploadFeeReceipt.mockResolvedValueOnce({ profile: withReceipt });

    renderForm();
    await screen.findByLabelText(/full name/i);

    fireEvent.click(screen.getByRole("button", { name: /3.*documents/i }));

    const receiptInput = await screen.findByLabelText(/fee receipt/i);
    const receiptFile = new File(["%PDF-1.4"], "fee-receipt.pdf", { type: "application/pdf" });
    fireEvent.change(receiptInput, { target: { files: [receiptFile] } });

    expect(profileApi.uploadFeeReceipt).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() => {
      expect(profileApi.uploadFeeReceipt).toHaveBeenCalledWith(receiptFile, expect.any(Function));
    });
    expect(profileApi.uploadHostelCertificate).not.toHaveBeenCalled();
  });

  it("clears old live photo on retake and requires a photo before saving documents", async () => {
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }),
      },
      configurable: true,
    });
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();

    profileApi.getProfile.mockResolvedValue({ profile: COMPLETE_PROFILE });
    renderForm();
    await screen.findByLabelText(/full name/i);

    fireEvent.click(screen.getByRole("button", { name: /3.*documents/i }));
    expect(await screen.findByAltText(/saved student photo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /retake live photo/i }));

    await waitFor(() => {
      expect(screen.queryByAltText(/saved student photo/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));
    expect(
      await screen.findByText(/please capture a live photo before saving/i),
    ).toBeInTheDocument();
    expect(profileApi.uploadLivePhoto).not.toHaveBeenCalled();
  });
});
