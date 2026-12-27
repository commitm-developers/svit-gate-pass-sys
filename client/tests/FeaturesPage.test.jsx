import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FeaturesPage from "../src/pages/public/FeaturesPage.jsx";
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

function renderFeaturesPage() {
  return render(
    <MemoryRouter initialEntries={["/features"]}>
      <FeaturesPage />
    </MemoryRouter>,
  );
}

describe("FeaturesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installBrowserStubs();
  });

  it("renders hero, capabilities, safeguards, and comparison for signed-out visitors", () => {
    useAuth.mockReturnValue({ user: null });

    renderFeaturesPage();

    expect(
      screen.getByRole("heading", { name: /one gate pass\. three perspectives\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /signed qr gate passes/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /zero pii in qr codes/i })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /from paper registers to sgps/i }),
    ).toBeInTheDocument();

    const signInLinks = screen.getAllByRole("link", { name: /sign in/i });
    expect(signInLinks.every((link) => link.getAttribute("href") === "/login")).toBe(true);
    expect(screen.getByRole("link", { name: /get started/i })).toHaveAttribute("href", "/register");
  });

  it("shows role-aware Go to Dashboard links when authenticated", () => {
    useAuth.mockReturnValue({ user: { id: "u-1", role: "admin" } });

    renderFeaturesPage();

    const dashboardLinks = screen.getAllByRole("link", { name: /go to dashboard/i });
    expect(dashboardLinks.length).toBeGreaterThan(0);
    for (const link of dashboardLinks) {
      expect(link).toHaveAttribute("href", "/admin");
    }
  });

  it("walks through sample gate pass states, guard scan checks, and reset", () => {
    useAuth.mockReturnValue({ user: null });

    renderFeaturesPage();

    expect(screen.getByRole("heading", { name: /pass ready for exit/i })).toBeInTheDocument();
    expect(screen.getByText(/200 OK · ALLOW_EXIT/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /confirm exit/i }));
    expect(screen.getByRole("heading", { name: /student is outside campus/i })).toBeInTheDocument();
    expect(screen.getByText(/200 OK · ALLOW_ENTRY/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /advance past grace period/i }));
    expect(screen.getByRole("heading", { name: /return overdue/i })).toBeInTheDocument();
    expect(screen.getByText(/200 OK · LATE_ENTRY/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /record late return/i }));
    expect(
      screen.getByRole("heading", { name: /return recorded — pass closed/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/409 · PASS_ALREADY_USED/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /hide guard scan check/i }));
    expect(screen.queryByLabelText(/simulated guard scan outcome/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /check guard scan/i }));
    expect(screen.getByLabelText(/simulated guard scan outcome/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /start again/i }));
    expect(screen.getByRole("heading", { name: /pass ready for exit/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /cancel pass/i }));
    expect(
      screen.getByRole("heading", { name: /cancelled before departure/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/409 · PASS_CANCELLED/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /start again/i }));
    fireEvent.click(screen.getByRole("button", { name: /let window expire/i }));
    expect(screen.getByRole("heading", { name: /expired without exit/i })).toBeInTheDocument();
    expect(screen.getByText(/409 · PASS_EXPIRED/i)).toBeInTheDocument();
  });

  it("switches portal tabs via click and keyboard and opens full preview modal", async () => {
    useAuth.mockReturnValue({ user: null });

    renderFeaturesPage();

    expect(
      screen.getByRole("heading", { name: /plan outings from your phone/i }),
    ).toBeInTheDocument();
    expect(screen.getByAltText(/student dashboard preview/i)).toHaveAttribute(
      "src",
      "/images/landing/student-dashboard.png",
    );

    const studentTab = screen.getByRole("tab", { name: /student/i });
    fireEvent.keyDown(studentTab, { key: "ArrowRight" });
    expect(
      await screen.findByRole("heading", { name: /check each pass quickly at the gate/i }),
    ).toBeInTheDocument();
    expect(screen.getByAltText(/security dashboard preview/i)).toHaveAttribute(
      "src",
      "/images/landing/security-dashboard.png",
    );

    fireEvent.click(screen.getByRole("tab", { name: /admin/i }));
    expect(
      await screen.findByRole("heading", { name: /full visibility for the hostel office/i }),
    ).toBeInTheDocument();
    expect(screen.getByAltText(/admin dashboard preview/i)).toHaveAttribute(
      "src",
      "/images/landing/admin-dashboard.png",
    );

    fireEvent.click(screen.getByRole("button", { name: /inspect full preview/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByAltText(/admin dashboard full-size preview/i)).toHaveAttribute(
      "src",
      "/images/landing/admin-dashboard.png",
    );

    fireEvent.click(screen.getByRole("button", { name: /^done$/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
