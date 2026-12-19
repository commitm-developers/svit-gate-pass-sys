import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "../src/pages/public/LandingPage.jsx";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

function installBrowserStubs() {
  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function renderLanding() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <LandingPage />
    </MemoryRouter>,
  );
}

describe("LandingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installBrowserStubs();
  });

  it("renders centered hero, value highlights, stepper, and auth links for signed-out visitors", () => {
    useAuth.mockReturnValue({ user: null });

    renderLanding();

    expect(
      screen.getByRole("heading", { name: /campus gate passes, made simple\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /paperless qr passes/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /fast gate verification/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /clear live records/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /how it works/i })).toBeInTheDocument();

    const signInLinks = screen.getAllByRole("link", { name: /sign in/i });
    expect(signInLinks.every((link) => link.getAttribute("href") === "/login")).toBe(true);

    expect(screen.getByRole("link", { name: /get started/i })).toHaveAttribute("href", "/register");
    expect(screen.getByRole("link", { name: /register as a student/i })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.queryByRole("link", { name: /forgot password/i })).not.toBeInTheDocument();
  });

  it("shows Go to Dashboard linking to the authenticated user's role route", () => {
    useAuth.mockReturnValue({ user: { id: "1", role: "security" } });

    renderLanding();

    const dashboardLinks = screen.getAllByRole("link", { name: /go to dashboard/i });
    expect(dashboardLinks.length).toBeGreaterThan(0);
    for (const link of dashboardLinks) {
      expect(link).toHaveAttribute("href", "/security");
    }
  });

  it("switches underline Role Portal tabs with matching dashboard previews", async () => {
    useAuth.mockReturnValue({ user: null });

    renderLanding();

    expect(
      screen.getByText(/request and manage passes from your phone/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /security staff/i }));
    expect(
      await screen.findByText(/verify students quickly at the campus gate/i),
    ).toBeInTheDocument();
    expect(screen.getByAltText(/security portal dashboard preview/i)).toHaveAttribute(
      "src",
      "/images/landing/security-dashboard.png",
    );

    fireEvent.click(screen.getByRole("tab", { name: /administrators/i }));
    expect(await screen.findByText(/clear oversight for the hostel office/i)).toBeInTheDocument();
    expect(screen.getByAltText(/administrator portal dashboard preview/i)).toHaveAttribute(
      "src",
      "/images/landing/admin-dashboard.png",
    );

    const verifyStep = screen.getByRole("button", { name: /^verify\b/i });
    fireEvent.click(verifyStep);
    expect(verifyStep).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles mobile navigation menu cleanly", () => {
    useAuth.mockReturnValue({ user: null });

    renderLanding();

    const toggle = screen.getByRole("button", { name: /open navigation menu/i });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /close navigation menu/i })).toBeInTheDocument();
  });

  it("falls back cleanly to the dashboard preview when the hero video fails to load", () => {
    useAuth.mockReturnValue({ user: null });

    const { container } = renderLanding();
    const video = container.querySelector("video");
    expect(video).not.toBeNull();

    fireEvent.error(video);
    expect(container.querySelector("video")).toBeNull();
    expect(
      screen.getByAltText(/svit gate pass system student dashboard preview/i),
    ).toBeInTheDocument();
  });
});
