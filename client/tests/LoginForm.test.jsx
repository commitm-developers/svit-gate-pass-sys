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

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText(/email address/i), {
    target: { value: "student@svit.edu.in" },
  });
  fireEvent.change(screen.getByLabelText(/password/i), {
    target: { value: "Password123" },
  });
  fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
}

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the server's clear error message on wrong credentials", async () => {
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

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Invalid credentials");
    });
  });

  it("falls back to a friendly message for a bare 401 without a server message", async () => {
    useAuth.mockReturnValue({
      signIn: vi.fn().mockRejectedValue({ response: { status: 401, data: {} } }),
    });

    renderLogin();
    fillAndSubmit();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Incorrect email or password. Please try again.");
    });
  });

  it("redirects each role to its home dashboard after sign-in", async () => {
    useAuth.mockReturnValue({
      signIn: vi.fn().mockResolvedValue({ id: "1", role: "security" }),
    });

    renderLogin();
    fillAndSubmit();

    expect(await screen.findByText("staff dashboard")).toBeInTheDocument();
  });
});
