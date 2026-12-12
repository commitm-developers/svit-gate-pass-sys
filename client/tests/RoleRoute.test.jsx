import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RoleRoute from "../src/routes/RoleRoute.jsx";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

function renderProtected(user) {
  useAuth.mockReturnValue({ user, isLoading: false });

  return render(
    <MemoryRouter initialEntries={["/admin"]}>
      <Routes>
        <Route element={<RoleRoute allowedRoles={["admin"]} />}>
          <Route path="/admin" element={<div>admin secret content</div>} />
        </Route>
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("RoleRoute", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the protected content for an allowed role", () => {
    renderProtected({ id: "1", role: "admin", email: "admin@svit.edu.in" });

    expect(screen.getByText("admin secret content")).toBeInTheDocument();
  });

  it("shows the 403 page (not a 404 redirect) for a wrong role", () => {
    renderProtected({ id: "2", role: "student", email: "student@svit.edu.in" });

    expect(screen.getByText(/access denied/i)).toBeInTheDocument();
    expect(screen.getByText(/403/i)).toBeInTheDocument();
    expect(screen.queryByText("admin secret content")).not.toBeInTheDocument();

    const dashboardLink = screen.getByRole("link", { name: /go to your dashboard/i });
    expect(dashboardLink).toHaveAttribute("href", "/student");
  });

  it("redirects anonymous users to login", () => {
    renderProtected(null);

    expect(screen.getByText("login page")).toBeInTheDocument();
  });
});
