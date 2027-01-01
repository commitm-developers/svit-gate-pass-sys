import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import VerifyEmailPage, {
  OTP_RESEND_COOLDOWN_SECONDS,
} from "../src/features/email-otp/pages/VerifyEmailPage.jsx";
import { sendOtp, verifyOtp } from "../src/features/email-otp/api.js";

vi.mock("../src/features/email-otp/api.js", () => ({
  sendOtp: vi.fn(),
  verifyOtp: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

function LoginStub() {
  const location = useLocation();
  return <div>{location.state?.message || "login page"}</div>;
}

function renderVerifyPage(
  initialEntry = {
    pathname: "/verify-email",
    state: { email: "student@svit.edu.in", fromRegister: true },
  },
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/login" element={<LoginStub />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("VerifyEmailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("submits a valid 6-digit OTP and redirects to /login with success message", async () => {
    verifyOtp.mockResolvedValue({
      verified: true,
      message: "Email verified! You can now log in.",
    });

    renderVerifyPage();

    expect(screen.getByText("st****t@svit.edu.in")).toBeInTheDocument();
    expect(screen.queryByText("student@svit.edu.in")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/verification code/i), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^verify$/i }));

    await waitFor(() => {
      expect(verifyOtp).toHaveBeenCalledWith({
        email: "student@svit.edu.in",
        otp: "123456",
      });
    });

    expect(toast.success).toHaveBeenCalledWith("Email verified! You can now log in.");
    expect(await screen.findByText("Email verified! You can now log in.")).toBeInTheDocument();
  });

  it("shows validation error for incomplete OTP and API error message on failure", async () => {
    renderVerifyPage();

    fireEvent.change(screen.getByLabelText(/verification code/i), {
      target: { value: "12" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^verify$/i }));

    expect(
      await screen.findByText(/please enter the 6-digit verification code/i),
    ).toBeInTheDocument();
    expect(verifyOtp).not.toHaveBeenCalled();

    verifyOtp.mockRejectedValue({
      response: {
        status: 400,
        data: { error: { message: "Invalid OTP. Please try again." } },
      },
    });

    fireEvent.change(screen.getByLabelText(/verification code/i), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^verify$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid OTP. Please try again.");
    expect(toast.error).toHaveBeenCalledWith("Invalid OTP. Please try again.");
  });

  it("enforces a 60-second resend cooldown timer and allows resending once elapsed", async () => {
    vi.useFakeTimers();
    sendOtp.mockResolvedValue({ message: "Verification code sent." });

    renderVerifyPage();

    const resendBtn = screen.getByRole("button", {
      name: new RegExp(`resend otp \\(${OTP_RESEND_COOLDOWN_SECONDS}s\\)`, "i"),
    });
    expect(resendBtn).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(OTP_RESEND_COOLDOWN_SECONDS * 1000);
    });

    const enabledBtn = screen.getByRole("button", { name: /^resend otp$/i });
    expect(enabledBtn).toBeEnabled();

    await act(async () => {
      fireEvent.click(enabledBtn);
    });

    expect(sendOtp).toHaveBeenCalledWith("student@svit.edu.in");
    expect(
      screen.getByRole("button", {
        name: new RegExp(`resend otp \\(${OTP_RESEND_COOLDOWN_SECONDS}s\\)`, "i"),
      }),
    ).toBeDisabled();
  });
});
