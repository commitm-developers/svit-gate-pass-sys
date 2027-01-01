import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PassForm from "../src/features/gatepass/components/PassForm.jsx";
import { toIstDateTimeInputValue } from "../src/utils/ist.js";
import { createPass } from "../src/features/gatepass/api.js";
import { useProfile } from "../src/features/profile/hooks/useProfile.js";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";

vi.mock("../src/features/gatepass/api.js", () => ({
  createPass: vi.fn(),
  getPasses: vi.fn(),
  getPassById: vi.fn(),
}));

vi.mock("../src/features/profile/hooks/useProfile.js", () => ({
  useProfile: vi.fn(),
}));

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

const COMPLETE_PROFILE = {
  fullName: "Aarav Patel",
  hostelName: "Boys Hostel A",
  roomNo: "214",
  phone: "9876543210",
  isComplete: true,
};

function toInputValue(date) {
  return toIstDateTimeInputValue(date);
}

function renderForm({ onSuccess } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/student/passes/new"]}>
        <Routes>
          <Route path="/student/passes/new" element={<PassForm onSuccess={onSuccess} />} />
          <Route path="/student/passes" element={<div>pass history</div>} />
          <Route path="/student/profile" element={<div>profile page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function setProfile(profile) {
  useProfile.mockReturnValue({
    data: { profile },
    isLoading: false,
    isError: false,
  });
}

function fillTimes(outDate, inDate) {
  fireEvent.change(screen.getByLabelText(/out time/i), {
    target: { value: toInputValue(outDate) },
  });
  fireEvent.change(screen.getByLabelText(/in time/i), {
    target: { value: toInputValue(inDate) },
  });
}

const HOUR_MS = 60 * 60 * 1000;

describe("PassForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ user: { name: "Auth Fallback Name" } });
    setProfile(COMPLETE_PROFILE);
  });

  it("prefills name, room and phone from the profile and shows today's date automatically", () => {
    renderForm();

    expect(screen.getByText(/aarav patel/i)).toBeInTheDocument();
    expect(screen.getByText(/boys hostel a/i)).toHaveTextContent(/214/);
    expect(screen.getByText(/9876543210/)).toBeInTheDocument();
    expect(screen.getByText(/today:/i)).toHaveTextContent(
      /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/,
    );
  });

  it("rejects a past out time without calling the API", async () => {
    renderForm();

    fillTimes(new Date(Date.now() - HOUR_MS), new Date(Date.now() + 2 * HOUR_MS));
    fireEvent.click(screen.getByRole("button", { name: /create gate pass/i }));

    expect(await screen.findByText(/out time must be in the future/i)).toBeInTheDocument();
    expect(createPass).not.toHaveBeenCalled();
  });

  it("rejects an in time that is not after the out time without calling the API", async () => {
    renderForm();

    fillTimes(new Date(Date.now() + 2 * HOUR_MS), new Date(Date.now() + HOUR_MS));
    fireEvent.click(screen.getByRole("button", { name: /create gate pass/i }));

    expect(await screen.findByText(/in time must be after out time/i)).toBeInTheDocument();
    expect(createPass).not.toHaveBeenCalled();
  });

  it("submits valid times and navigates to pass history on success", async () => {
    createPass.mockResolvedValue({
      pass: { id: "pass-1", passNumber: "GP-2601-0001", status: "GENERATED" },
      qrToken: "token-123",
    });
    renderForm();

    fireEvent.change(screen.getByLabelText(/reason for leaving/i), {
      target: { value: "Home visit" },
    });
    const outDate = new Date(Date.now() + HOUR_MS);
    const inDate = new Date(Date.now() + 5 * HOUR_MS);
    fillTimes(outDate, inDate);
    fireEvent.click(screen.getByRole("button", { name: /create gate pass/i }));

    expect(await screen.findByText("pass history")).toBeInTheDocument();
    expect(createPass.mock.calls).toHaveLength(1);
    const payload = createPass.mock.calls[0][0];
    expect(payload.purpose).toBe("Home visit");
    // datetime-local inputs carry minute precision only.
    const floorToMinute = (date) => {
      const copy = new Date(date);
      copy.setSeconds(0, 0);
      return copy.getTime();
    };
    expect(new Date(payload.outTime).getTime()).toBe(floorToMinute(outDate));
    expect(new Date(payload.inTime).getTime()).toBe(floorToMinute(inDate));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("shows the server message when creation is rejected (e.g. active pass exists)", async () => {
    createPass.mockRejectedValue({
      response: {
        status: 409,
        data: {
          success: false,
          error: { code: "ACTIVE_PASS_EXISTS", message: "You already have an active gate pass" },
        },
      },
    });
    renderForm();

    fillTimes(new Date(Date.now() + HOUR_MS), new Date(Date.now() + 5 * HOUR_MS));
    fireEvent.click(screen.getByRole("button", { name: /create gate pass/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("You already have an active gate pass");
    });
  });

  it("warns and disables submit when the profile is incomplete", () => {
    setProfile({ ...COMPLETE_PROFILE, isComplete: false });
    renderForm();

    expect(screen.getByText(/profile is incomplete/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /complete your profile/i })).toHaveAttribute(
      "href",
      "/student/profile",
    );
    expect(screen.getByRole("button", { name: /create gate pass/i })).toBeDisabled();
  });

  it("blocks submit and shows pending verification banner when profile is complete but PENDING", () => {
    setProfile({ ...COMPLETE_PROFILE, isComplete: true, verificationStatus: "PENDING" });
    renderForm();

    expect(
      screen.getByText(
        /your profile is 100% complete\. once the admin verifies your profile, you will be able to request a gate pass\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /submit for verification/i })).toHaveAttribute(
      "href",
      "/student/profile",
    );
    expect(screen.getByRole("button", { name: /create gate pass/i })).toBeDisabled();
  });

  it("blocks submit and shows sent-for-verification banner when verificationRequestedAt is set", () => {
    setProfile({
      ...COMPLETE_PROFILE,
      isComplete: true,
      verificationStatus: "PENDING",
      verificationRequestedAt: "2027-01-01T00:00:00.000Z",
    });
    renderForm();

    expect(
      screen.getByText(
        /your profile has been sent to the admin for verification\. you can request a gate pass once it is verified\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create gate pass/i })).toBeDisabled();
  });

  it("blocks submit and shows rejection reason with resubmit link when profile is REJECTED", () => {
    setProfile({
      ...COMPLETE_PROFILE,
      isComplete: true,
      verificationStatus: "REJECTED",
      verificationRemarks: "Blurry hostel certificate",
    });
    renderForm();

    expect(screen.getByText(/rejected by an admin/i)).toBeInTheDocument();
    expect(screen.getByText(/blurry hostel certificate/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /edit and resubmit your profile/i })).toHaveAttribute(
      "href",
      "/student/profile",
    );
    expect(screen.getByRole("button", { name: /create gate pass/i })).toBeDisabled();
  });

  it("includes destination in the createPass payload when filled", async () => {
    createPass.mockResolvedValue({ pass: { id: "p1", passNumber: "GP-2612-0001" } });
    renderForm({ onSuccess: vi.fn() });

    fireEvent.change(screen.getByLabelText(/destination/i), {
      target: { value: "  College Bus Stand  " },
    });
    fillTimes(new Date(Date.now() + HOUR_MS), new Date(Date.now() + 3 * HOUR_MS));
    fireEvent.click(screen.getByRole("button", { name: /create gate pass/i }));

    await waitFor(() => {
      expect(createPass).toHaveBeenCalled();
    });
    expect(createPass.mock.calls[0][0]).toEqual(
      expect.objectContaining({ destination: "College Bus Stand" }),
    );
  });
});
