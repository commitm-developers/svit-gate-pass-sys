import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StudentDashboardPage from "../src/pages/student/StudentDashboardPage.jsx";
import { getDashboardStats } from "../src/features/dashboard/api.js";
import { useProfile } from "../src/features/profile/hooks/useProfile.js";

vi.mock("../src/features/dashboard/api.js", () => ({
  getDashboardStats: vi.fn(),
}));

vi.mock("../src/features/profile/hooks/useProfile.js", () => ({
  useProfile: vi.fn(),
}));

vi.mock("../src/features/gatepass/components/PassHistory.jsx", () => ({
  default: () => <div>Recent passes list</div>,
}));

function buildStats(overrides = {}) {
  const weeklySeries = [
    { date: "2026-01-09", count: 1 },
    { date: "2026-01-10", count: 0 },
    { date: "2026-01-11", count: 0 },
    { date: "2026-01-12", count: 2 },
    { date: "2026-01-13", count: 0 },
    { date: "2026-01-14", count: 0 },
    { date: "2026-01-15", count: 1 },
  ];
  const monthlySeries = Array.from({ length: 30 }, (_, index) => ({
    date: `2025-12-${String(index + 1).padStart(2, "0")}`,
    count: index === 29 ? 1 : 0,
  }));

  return {
    totals: { allTime: 6, thisWeek: 4, thisMonth: 5, lateReturns: 1 },
    weeklySeries,
    monthlySeries,
    timeline: [
      {
        id: "pass-returned",
        passNumber: "GP-2601-0005",
        status: "RETURNED",
        purpose: "Home visit",
        plannedOutAt: "2026-01-12T09:00:00.000Z",
        actualOutAt: "2026-01-12T09:05:00.000Z",
        expectedReturnAt: "2026-01-12T10:00:00.000Z",
        actualInAt: "2026-01-12T10:29:00.000Z",
      },
      {
        id: "pass-out",
        passNumber: "GP-2601-0006",
        status: "OUT",
        purpose: "City trip",
        plannedOutAt: "2026-01-15T09:00:00.000Z",
        actualOutAt: "2026-01-15T09:05:00.000Z",
        expectedReturnAt: "2026-01-15T18:00:00.000Z",
        actualInAt: null,
      },
    ],
    ...overrides,
  };
}

function renderDashboardPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <StudentDashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("StudentDashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProfile.mockReturnValue({
      data: { profile: { isComplete: true, verificationStatus: "VERIFIED" } },
      isLoading: false,
      isError: false,
    });
  });

  it("shows summary cards, current pass tracker and charts on success", async () => {
    getDashboardStats.mockResolvedValue(buildStats());

    renderDashboardPage();

    expect(await screen.findByText("Total passes")).toBeInTheDocument();
    expect(screen.getAllByText("6").length).toBeGreaterThan(0);
    expect(screen.getByText("This week")).toBeInTheDocument();
    expect(screen.getByText("This month")).toBeInTheDocument();
    expect(screen.getByText("Late returns")).toBeInTheDocument();

    // Tracker skips the RETURNED entry and shows the active OUT pass
    // (the timeline section below also lists its pass number).
    expect(screen.getAllByText("GP-2601-0006").length).toBeGreaterThan(0);
    expect(screen.getByText("City trip")).toBeInTheDocument();
    expect(screen.getByLabelText(/gate pass status: out/i)).toBeInTheDocument();

    expect(
      screen.getByRole("img", { name: /weekly gate pass activity chart/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /monthly gate pass activity chart/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Recent passes list")).toBeInTheDocument();
  });

  it("shows a loader while stats are loading", () => {
    getDashboardStats.mockReturnValue(new Promise(() => {}));

    renderDashboardPage();

    expect(screen.getByText(/loading dashboard/i)).toBeInTheDocument();
    expect(screen.queryByText("Total passes")).not.toBeInTheDocument();
  });

  it("shows the server error and retries successfully", async () => {
    getDashboardStats
      .mockRejectedValueOnce({
        response: {
          status: 500,
          data: { success: false, error: { message: "Stats unavailable" } },
        },
      })
      .mockResolvedValue(buildStats({ timeline: [] }));

    renderDashboardPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(/stats unavailable/i);

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByText("Total passes")).toBeInTheDocument();
    expect(screen.getByText(/no active pass right now/i)).toBeInTheDocument();
  });

  it("renders zeroed cards and empty states for a student with no passes", async () => {
    getDashboardStats.mockResolvedValue(
      buildStats({
        totals: { allTime: 0, thisWeek: 0, thisMonth: 0, lateReturns: 0 },
        weeklySeries: [],
        monthlySeries: [],
        timeline: [],
      }),
    );

    renderDashboardPage();

    expect(await screen.findByText("Total passes")).toBeInTheDocument();
    expect(screen.getAllByText("0")).toHaveLength(4);
    expect(screen.getAllByText(/no activity in this period yet/i)).toHaveLength(2);
    expect(screen.getByText(/no active pass right now/i)).toBeInTheDocument();
  });

  it("shows pending verification banner and disables Request a pass when profile is PENDING", async () => {
    getDashboardStats.mockResolvedValue(buildStats({ timeline: [] }));
    useProfile.mockReturnValue({
      data: {
        profile: {
          isComplete: true,
          verificationStatus: "PENDING",
          verificationRequestedAt: "2027-01-01T00:00:00.000Z",
        },
      },
      isLoading: false,
      isError: false,
    });

    renderDashboardPage();

    expect(
      await screen.findByText(
        /your profile has been sent to the admin for verification\. you can request a gate pass once it is verified\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /request a pass/i })).toBeDisabled();
  });

  it("shows rejection reason and resubmit link when profile is REJECTED", async () => {
    getDashboardStats.mockResolvedValue(buildStats({ timeline: [] }));
    useProfile.mockReturnValue({
      data: {
        profile: {
          isComplete: true,
          verificationStatus: "REJECTED",
          verificationRemarks: "Invalid photo",
        },
      },
      isLoading: false,
      isError: false,
    });

    renderDashboardPage();

    expect(await screen.findByText(/invalid photo/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /resubmit profile/i })).toHaveAttribute(
      "href",
      "/student/profile",
    );
  });
});
