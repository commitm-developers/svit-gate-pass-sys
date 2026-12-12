import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SecurityProfileForm from "../src/features/profile/components/SecurityProfileForm.jsx";
import * as profileApi from "../src/features/profile/api.js";

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: () => ({
    user: {
      id: "sec-1",
      name: "Ramesh Kumar",
      username: "guard_01",
      email: "guard01@svit.edu.in",
      role: "security",
    },
  }),
}));

vi.mock("../src/features/profile/api.js", () => ({
  getStaffProfile: vi.fn(),
  updateStaffProfile: vi.fn(),
  uploadStaffIdCardPhoto: vi.fn(),
}));

const STAFF_PROFILE = {
  id: "sp-1",
  user: "sec-1",
  name: "Ramesh Kumar",
  username: "guard_01",
  email: "guard01@svit.edu.in",
  role: "security",
  phone: "9876543210",
  securityIdNumber: "SEC-01",
  idCardPhoto: { url: "", publicId: "", format: "", uploadedAt: null },
};

function renderSecurityProfile() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SecurityProfileForm />
    </QueryClientProvider>,
  );
}

describe("SecurityProfileForm", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:http://localhost/id-card");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("loads and updates security phone and ID number", async () => {
    profileApi.getStaffProfile.mockResolvedValueOnce({ profile: STAFF_PROFILE });
    profileApi.updateStaffProfile.mockResolvedValueOnce({
      profile: { ...STAFF_PROFILE, phone: "9123456789", securityIdNumber: "SEC-09" },
    });

    renderSecurityProfile();

    expect(await screen.findByLabelText(/phone number/i)).toHaveValue("9876543210");
    expect(screen.getByLabelText(/username/i)).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/phone number/i), {
      target: { value: "9123456789" },
    });
    fireEvent.change(screen.getByLabelText(/security id number/i), {
      target: { value: "sec-09" },
    });

    fireEvent.click(screen.getByRole("button", { name: /save profile/i }));

    await waitFor(() => {
      expect(profileApi.updateStaffProfile).toHaveBeenCalledWith({
        phone: "9123456789",
        securityIdNumber: "SEC-09",
      });
    });
  });

  it("rejects invalid ID card photo type and uploads valid image", async () => {
    profileApi.getStaffProfile.mockResolvedValueOnce({ profile: STAFF_PROFILE });
    profileApi.uploadStaffIdCardPhoto.mockResolvedValueOnce({
      profile: {
        ...STAFF_PROFILE,
        idCardPhoto: { url: "https://example.com/id.png", publicId: "id1" },
      },
    });

    renderSecurityProfile();
    const input = await screen.findByLabelText(/id card photo/i);

    const pdfFile = new File(["%PDF"], "id.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [pdfFile] } });
    expect(screen.getByText(/must be a jpg, png, or webp image/i)).toBeInTheDocument();
    expect(profileApi.uploadStaffIdCardPhoto).not.toHaveBeenCalled();

    const pngFile = new File(["img"], "id.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [pngFile] } });

    await waitFor(() => {
      expect(profileApi.uploadStaffIdCardPhoto).toHaveBeenCalledWith(pngFile, expect.any(Function));
    });
    expect(await screen.findByAltText(/security id card photo/i)).toBeInTheDocument();
  });
});
