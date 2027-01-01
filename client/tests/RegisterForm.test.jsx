import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { register as registerUser } from "../src/features/auth/api.js";
import RegisterForm from "../src/features/auth/components/RegisterForm.jsx";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../src/features/auth/api.js", () => ({
  register: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

function VerifyEmailStub() {
  const location = useLocation();
  return <div>verify email page: {location.state?.email}</div>;
}

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={["/register"]}>
      <Routes>
        <Route path="/register" element={<RegisterForm />} />
        <Route path="/verify-email" element={<VerifyEmailStub />} />
        <Route path="/login" element={<div>login page</div>} />
        <Route path="/student/profile" element={<div>profile completion page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fillForm({
  name = "Aarav Patel",
  username = "aarav_01",
  email = "aarav@svit.edu.in",
  password = "Password123",
  confirmPassword = "Password123",
} = {}) {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: name } });
  fireEvent.change(screen.getByLabelText(/username/i), { target: { value: username } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/confirm password/i), {
    target: { value: confirmPassword },
  });
}

describe("RegisterForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders full name, username, email, password, and confirm password fields", () => {
    useAuth.mockReturnValue({ signUp: vi.fn() });
    renderRegister();

    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
  });

  it("shows inline validation errors when submitted empty and skips signUp", () => {
    const signUp = vi.fn();
    useAuth.mockReturnValue({ signUp });

    renderRegister();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByText("Full name is required")).toBeInTheDocument();
    expect(screen.getByText("Username is required")).toBeInTheDocument();
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(screen.getByText("Please confirm your password")).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("validates username format, email format, password strength, and password match", () => {
    const signUp = vi.fn();
    useAuth.mockReturnValue({ signUp });

    renderRegister();
    fillForm({
      name: "Aarav Patel",
      username: "bad user!",
      email: "not-an-email",
      password: "onlyletters",
      confirmPassword: "differentPassword1",
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      screen.getByText("Username may only contain letters, numbers, and underscores"),
    ).toBeInTheDocument();
    expect(screen.getByText("Please enter a valid email address")).toBeInTheDocument();
    expect(
      screen.getByText("Password must contain at least one letter and one number"),
    ).toBeInTheDocument();
    expect(screen.getByText("Passwords do not match")).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "onlyletters" },
    });
    expect(screen.queryByText("Passwords do not match")).not.toBeInTheDocument();
  });

  it("shows exact range errors for username and password outside 8-15 characters", () => {
    useAuth.mockReturnValue({ signUp: vi.fn() });

    renderRegister();
    fillForm({
      username: "short_7",
      email: "abc@domain.",
      password: "Pass123",
      confirmPassword: "Pass123",
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByText("Username must be 8–15 characters")).toBeInTheDocument();
    expect(screen.getByText("Please enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Password must be 8–15 characters")).toBeInTheDocument();
    expect(registerUser).not.toHaveBeenCalled();
  });

  it("submits normalized registration fields and redirects to /verify-email on success", async () => {
    const signUp = vi.fn();
    useAuth.mockReturnValue({ signUp });
    registerUser.mockResolvedValue({
      requiresEmailVerification: true,
      email: "aarav@svit.edu.in",
    });

    renderRegister();
    fillForm({
      name: "  Aarav Patel  ",
      username: "  Aarav_01  ",
      email: "  AARAV@SVIT.EDU.IN ",
      password: "Password123",
      confirmPassword: "Password123",
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(registerUser).toHaveBeenCalledWith({
        name: "Aarav Patel",
        username: "aarav_01",
        email: "aarav@svit.edu.in",
        password: "Password123",
      });
    });

    expect(signUp).not.toHaveBeenCalled();
    expect(await screen.findByText("verify email page: aarav@svit.edu.in")).toBeInTheDocument();
  });

  it("displays server error message and field details from the backend error envelope", async () => {
    useAuth.mockReturnValue({ signUp: vi.fn() });
    registerUser.mockRejectedValue({
      response: {
        status: 400,
        data: {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid input",
            details: [{ path: "username", message: "Username is already taken" }],
          },
        },
      },
    });

    renderRegister();
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid input");
    expect(screen.getByText("Username is already taken")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Invalid input");
  });

  it("falls back to safe messages for 409, 429, and 500 responses without details", async () => {
    useAuth.mockReturnValue({ signUp: vi.fn() });
    registerUser
      .mockRejectedValueOnce({ response: { status: 409, data: {} } })
      .mockRejectedValueOnce({ response: { status: 429, data: {} } })
      .mockRejectedValueOnce({ response: { status: 500, data: { error: { message: "Secret" } } } });

    renderRegister();
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account with that email or username already exists.",
    );

    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many registration attempts. Please try again later.",
    );

    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to create your account. Please try again.",
    );
  });
});
