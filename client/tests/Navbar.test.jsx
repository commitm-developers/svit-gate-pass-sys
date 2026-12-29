import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Navbar from "../src/components/layout/Navbar.jsx";
import { ROLES } from "../src/constants/roles.js";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";
import * as profileApi from "../src/features/profile/api.js";

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../src/features/profile/api.js", () => ({
  getProfile: vi.fn(),
}));

function renderNavbar() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Navbar profile avatar and hover card", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows student profile photo, name, verified badge, email, room number, and triggers logout", async () => {
    const logout = vi.fn();
    useAuth.mockReturnValue({
      user: {
        id: "stu-1",
        name: "Aarav Patel",
        email: "aarav@svit.edu.in",
        role: ROLES.STUDENT,
        isEmailVerified: true,
      },
      logout,
    });
    profileApi.getProfile.mockResolvedValue({
      profile: {
        fullName: "Aarav Patel",
        email: "aarav@svit.edu.in",
        roomNumber: "A-101",
        verificationStatus: "VERIFIED",
        livePhoto: { url: "https://example.com/aarav.jpg" },
      },
    });

    renderNavbar();

    const trigger = await screen.findByRole("button", { name: /aarav patel/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await waitFor(() => {
      expect(profileApi.getProfile).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText(/verified profile/i)).toBeInTheDocument();
    expect(screen.getByText("aarav@svit.edu.in")).toBeInTheDocument();
    expect(screen.getByText("Room: A-101")).toBeInTheDocument();
    expect(screen.getByAltText("Aarav Patel")).toHaveAttribute(
      "src",
      "https://example.com/aarav.jpg",
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    fireEvent.mouseDown(document.body);
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: /^logout$/i }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("shows initials fallback and hides room number for non-student roles without calling getProfile", () => {
    useAuth.mockReturnValue({
      user: {
        id: "admin-1",
        name: "System Admin",
        email: "admin@svit.edu.in",
        role: ROLES.ADMIN,
        isEmailVerified: true,
      },
      logout: vi.fn(),
    });

    renderNavbar();

    expect(profileApi.getProfile).not.toHaveBeenCalled();
    expect(screen.getAllByText("SA").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Room:/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/verified profile/i)).not.toBeInTheDocument();
  });

  it("hides verified badge for students whose profile is not yet verified by admin", async () => {
    useAuth.mockReturnValue({
      user: {
        id: "stu-2",
        name: "Priya Shah",
        email: "priya@svit.edu.in",
        role: ROLES.STUDENT,
        isEmailVerified: true,
      },
      logout: vi.fn(),
    });
    profileApi.getProfile.mockResolvedValue({
      profile: {
        fullName: "Priya Shah",
        email: "priya@svit.edu.in",
        roomNumber: "B-202",
        verificationStatus: "PENDING",
      },
    });

    renderNavbar();
    const trigger = await screen.findByRole("button", { name: /priya shah/i });
    await waitFor(() => expect(profileApi.getProfile).toHaveBeenCalledTimes(1));

    fireEvent.click(trigger);
    expect(screen.queryByLabelText(/verified profile/i)).not.toBeInTheDocument();
  });
});
