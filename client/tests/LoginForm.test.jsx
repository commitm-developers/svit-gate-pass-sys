import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginForm from "../src/features/auth/components/LoginForm.jsx";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<LoginForm />} />
        <Route path="/student" element={<div>student dashboard</div>} />
        <Route path="/security" element={<div>staff dashboard</div>} />
        <Route path="/admin" element={<div>admin dashboard</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fillAndSubmit(identifier = "student@svit.edu.in", password = "Password123") {
  fireEvent.change(screen.getByLabelText(/username or email/i), {
    target: { value: identifier },
  });
  fireEvent.change(screen.getByLabelText(/password/i), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
}

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends { identifier, password } when logging in with email", async () => {
    const signIn = vi.fn().mockResolvedValue({ id: "1", role: "student" });
    useAuth.mockReturnValue({ signIn });

    renderLogin();
    fillAndSubmit("student@svit.edu.in", "Password123");

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith({
        identifier: "student@svit.edu.in",
        password: "Password123",
      });
    });
  });

  it("sends { identifier, password } when logging in with username", async () => {
    const signIn = vi.fn().mockResolvedValue({ id: "1", role: "student" });
    useAuth.mockReturnValue({ signIn });

    renderLogin();
    fillAndSubmit("student_01", "Password123");

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith({
        identifier: "student_01",
        password: "Password123",
      });
    });
  });

  it("redirects student users to /student after sign-in", async () => {
    useAuth.mockReturnValue({
      signIn: vi.fn().mockResolvedValue({ id: "1", role: "student" }),
    });

    renderLogin();
    fillAndSubmit("student_01");

    expect(await screen.findByText("student dashboard")).toBeInTheDocument();
  });

  it("redirects security users to /security after sign-in", async () => {
    useAuth.mockReturnValue({
      signIn: vi.fn().mockResolvedValue({ id: "2", role: "security" }),
    });

    renderLogin();
    fillAndSubmit("guard_01");

    expect(await screen.findByText("staff dashboard")).toBeInTheDocument();
  });

  it("redirects admin users to /admin after sign-in", async () => {
    useAuth.mockReturnValue({
      signIn: vi.fn().mockResolvedValue({ id: "3", role: "admin" }),
    });

    renderLogin();
    fillAndSubmit("admin_01");

    expect(await screen.findByText("admin dashboard")).toBeInTheDocument();
  });

  it("shows the backend error message in an inline alert and toast on 401", async () => {
    useAuth.mockReturnValue({
      signIn: vi.fn().mockRejectedValue({
        response: {
          status: 401,
          data: { success: false, error: { code: "UNAUTHORIZED", message: "Invalid credentials" } },
        },
      }),
    });

    renderLogin();
    fillAndSubmit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid credentials");
    expect(toast.error).toHaveBeenCalledWith("Invalid credentials");
  });

  it("falls back to username/email wording for a bare 401 without a server message", async () => {
    useAuth.mockReturnValue({
      signIn: vi.fn().mockRejectedValue({ response: { status: 401, data: {} } }),
    });

    renderLogin();
    fillAndSubmit();

    const expected = "Incorrect username/email or password. Please try again.";
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(expected);
    expect(toast.error).toHaveBeenCalledWith(expected);
  });

  it("displays 403 inactive-account errors", async () => {
    const inactiveMessage = "Account is inactive. Please contact an administrator.";
    useAuth.mockReturnValue({
      signIn: vi.fn().mockRejectedValue({
        response: {
          status: 403,
          data: { success: false, error: { code: "FORBIDDEN", message: inactiveMessage } },
        },
      }),
    });

    renderLogin();
    fillAndSubmit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(inactiveMessage);
    expect(toast.error).toHaveBeenCalledWith(inactiveMessage);
  });

  it("displays 429 rate-limit errors", async () => {
    const rateLimitMessage = "Too many login attempts. Please try again later.";
    useAuth.mockReturnValue({
      signIn: vi.fn().mockRejectedValue({
        response: {
          status: 429,
          data: { success: false, error: { code: "RATE_LIMITED", message: rateLimitMessage } },
        },
      }),
    });

    renderLogin();
    fillAndSubmit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(rateLimitMessage);
    expect(toast.error).toHaveBeenCalledWith(rateLimitMessage);
  });

  it("disables the submit button and shows loading text while sign-in is pending", async () => {
    let resolveSignIn;
    const signIn = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveSignIn = resolve;
        }),
    );
    useAuth.mockReturnValue({ signIn });

    renderLogin();
    fillAndSubmit();

    const loadingButton = screen.getByRole("button", { name: /signing in/i });
    expect(loadingButton).toBeDisabled();

    resolveSignIn({ id: "1", role: "student" });
    expect(await screen.findByText("student dashboard")).toBeInTheDocument();
  });

  it("clears the previous error when a new submission starts", async () => {
    let resolveSecondAttempt;
    const signIn = vi
      .fn()
      .mockRejectedValueOnce({
        response: {
          status: 401,
          data: { success: false, error: { code: "UNAUTHORIZED", message: "Invalid credentials" } },
        },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecondAttempt = resolve;
          }),
      );
    useAuth.mockReturnValue({ signIn });

    renderLogin();
    fillAndSubmit();

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials");

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    resolveSecondAttempt({ id: "1", role: "student" });
    expect(await screen.findByText("student dashboard")).toBeInTheDocument();
  });
});
