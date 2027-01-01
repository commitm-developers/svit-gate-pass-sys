import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "../src/app/providers.jsx";
import { ROLES } from "../src/constants/roles.js";
import { ROUTES } from "../src/constants/routes.js";
import * as authApi from "../src/features/auth/api.js";
import RegisterPage from "../src/pages/public/RegisterPage.jsx";
import ProtectedRoute from "../src/routes/ProtectedRoute.jsx";
import RoleRoute from "../src/routes/RoleRoute.jsx";

vi.mock("../src/features/auth/api.js", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
}));

const REGISTERED_STUDENT = {
  id: "student-1",
  name: "Aarav Patel",
  username: "aarav_01",
  email: "aarav@svit.edu.in",
  role: ROLES.STUDENT,
  isActive: true,
};

function renderAuthFlow(initialEntries = [ROUTES.REGISTER]) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path={ROUTES.LOGIN} element={<div>login page</div>} />
          <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
          <Route path={ROUTES.VERIFY_EMAIL} element={<div>verify email page</div>} />
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleRoute allowedRoles={[ROLES.STUDENT]} />}>
              <Route path={ROUTES.STUDENT} element={<div>student dashboard page</div>} />
              <Route path={ROUTES.PROFILE} element={<div>student profile page</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

describe("Authentication routing & registration flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects newly registered student to /verify-email instead of opening the dashboard", async () => {
    authApi.me.mockRejectedValue({
      response: { status: 401, data: { error: { message: "Authentication required" } } },
    });
    authApi.register.mockResolvedValue({
      requiresEmailVerification: true,
      email: REGISTERED_STUDENT.email,
    });

    renderAuthFlow([ROUTES.REGISTER]);

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "Aarav Patel" } });
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: "aarav_01" } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "aarav@svit.edu.in" },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "Password123" } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "Password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByText("verify email page")).toBeInTheDocument();
    expect(screen.queryByText("student profile page")).not.toBeInTheDocument();
    expect(screen.queryByText("student dashboard page")).not.toBeInTheDocument();
    expect(authApi.logout).not.toHaveBeenCalled();
  });

  it("blocks unverified users from accessing protected dashboard routes", async () => {
    authApi.me.mockResolvedValue({
      user: { ...REGISTERED_STUDENT, isEmailVerified: false },
    });

    renderAuthFlow([ROUTES.STUDENT]);

    expect(await screen.findByText("verify email page")).toBeInTheDocument();
    expect(screen.queryByText("student dashboard page")).not.toBeInTheDocument();
  });

  it("preserves authenticated student session on /student/profile after refresh", async () => {
    authApi.me.mockResolvedValue({ user: REGISTERED_STUDENT });

    renderAuthFlow([ROUTES.PROFILE]);

    expect(await screen.findByText("student profile page")).toBeInTheDocument();
    expect(screen.queryByText("login page")).not.toBeInTheDocument();
  });

  it("redirects unauthorized users visiting /student/profile to /login", async () => {
    authApi.me.mockRejectedValue({
      response: { status: 401, data: { error: { message: "Authentication required" } } },
    });

    renderAuthFlow([ROUTES.PROFILE]);

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(authApi.logout).not.toHaveBeenCalled();
  });

  it("clears user and redirects to /login once when an active session expires", async () => {
    authApi.me.mockResolvedValue({ user: REGISTERED_STUDENT });
    authApi.logout.mockResolvedValue({});

    renderAuthFlow([ROUTES.PROFILE]);
    expect(await screen.findByText("student profile page")).toBeInTheDocument();

    window.dispatchEvent(new Event("auth:expired"));
    window.dispatchEvent(new Event("auth:expired"));

    expect(await screen.findByText("login page")).toBeInTheDocument();
    await waitFor(() => expect(authApi.logout).toHaveBeenCalledTimes(1));
  });
});
