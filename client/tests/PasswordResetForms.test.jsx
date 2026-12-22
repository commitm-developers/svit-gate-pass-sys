import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPasswordForm from "../src/features/auth/components/ForgotPasswordForm.jsx";
import ResetPasswordForm from "../src/features/auth/components/ResetPasswordForm.jsx";
import ResetPasswordPage from "../src/pages/public/ResetPasswordPage.jsx";
import { AuthContext } from "../src/features/auth/AuthContext.jsx";
import * as authApi from "../src/features/auth/api.js";

vi.mock("../src/features/auth/api.js", () => ({
  forgotPassword: vi.fn(),
  resetPassword: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

describe("ForgotPasswordForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates email inline and submits normalized email", async () => {
    authApi.forgotPassword.mockResolvedValue({
      message: "If an account with that email exists, a password reset link has been sent.",
    });

    render(
      <MemoryRouter initialEntries={["/forgot-password"]}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordForm />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(authApi.forgotPassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "  STUDENT01@SVIT.EDU.IN  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(authApi.forgotPassword).toHaveBeenCalledWith("student01@svit.edu.in");
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "If an account with that email exists, a password reset link has been sent.",
    );
  });
});

describe("ResetPasswordForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows an error alert when reset token is missing from URL", () => {
    render(
      <MemoryRouter initialEntries={["/reset-password"]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordForm />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/missing a token/i);
  });

  it("validates password fields, resets password, and redirects to /login", async () => {
    authApi.resetPassword.mockResolvedValue({
      message: "Password has been reset successfully.",
    });

    render(
      <MemoryRouter initialEntries={["/reset-password?token=valid-token-123"]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordForm />} />
          <Route path="/login" element={<div>login page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/new password/i), {
      target: { value: "Password123" },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "Mismatch123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /reset password/i }));

    expect(screen.getByText("Passwords do not match")).toBeInTheDocument();
    expect(authApi.resetPassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /reset password/i }));

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith({
        token: "valid-token-123",
        password: "Password123",
      });
    });

    expect(toast.success).toHaveBeenCalledWith("Password has been reset successfully.");
    expect(await screen.findByText("login page")).toBeInTheDocument();
  });

  it("displays server error when reset token is invalid or expired", async () => {
    authApi.resetPassword.mockRejectedValue({
      response: {
        status: 400,
        data: {
          success: false,
          error: { code: "INVALID_VALUE", message: "Invalid or expired password reset token" },
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/reset-password?token=expired-token"]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordForm />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/new password/i), {
      target: { value: "Password123" },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /reset password/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid or expired password reset token");
    expect(toast.error).toHaveBeenCalledWith("Invalid or expired password reset token");
  });

  it("renders ResetPasswordPage even when a security user is logged in and logs out on reset", async () => {
    authApi.resetPassword.mockResolvedValue({
      message: "Password has been reset successfully.",
    });
    const logout = vi.fn().mockResolvedValue(undefined);

    render(
      <AuthContext.Provider
        value={{
          user: { id: "sec-1", role: "security" },
          isLoading: false,
          signIn: vi.fn(),
          signUp: vi.fn(),
          logout,
        }}
      >
        <MemoryRouter initialEntries={["/reset-password?token=valid-token-456"]}>
          <Routes>
            <Route path="/" element={<div>security dashboard</div>} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/login" element={<div>login page</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByRole("heading", { name: /reset your password/i })).toBeInTheDocument();
    expect(screen.queryByText("security dashboard")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/new password/i), {
      target: { value: "Password123" },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /reset password/i }));

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith({
        token: "valid-token-456",
        password: "Password123",
      });
    });
    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("login page")).toBeInTheDocument();
  });
});
