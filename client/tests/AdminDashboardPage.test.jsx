import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboardPage from "../src/pages/admin/AdminDashboardPage.jsx";
import { getStudents } from "../src/features/admin/api.js";
import { exportGatePassesCsv, getAdminSummary } from "../src/features/dashboard/api.js";

vi.mock("../src/features/admin/api.js", () => ({
  getStudents: vi.fn(),
  getStudentById: vi.fn(),
  verifyStudentProfile: vi.fn(),
}));

vi.mock("../src/features/dashboard/api.js", () => ({
  getDashboardStats: vi.fn(),
  getAdminSummary: vi.fn(),
  getCurrentlyOut: vi.fn(),
  exportGatePassesCsv: vi.fn(),
}));

const SUMMARY = {
  strength: 240,
  present: 232,
  currentlyOut: 8,
  periods: { today: 12, thisWeek: 40, thisMonth: 110, thisYear: 850 },
  generatedAt: "2026-01-15T06:30:00.000Z",
};

function renderAdminPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AdminDashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getStudents.mockResolvedValue({
      students: [],
      pagination: { page: 1, totalPages: 1, total: 0 },
    });
  });

  it("shows strength/present/outside cards, period counts and trend chart", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);

    const { container } = renderAdminPage();

    expect(await screen.findByText("Total strength")).toBeInTheDocument();
    expect(screen.getByText("Present")).toBeInTheDocument();
    expect(screen.getByText("Currently outside")).toBeInTheDocument();
    expect(screen.getAllByText("240").length).toBeGreaterThan(0);
    expect(screen.getAllByText("232").length).toBeGreaterThan(0);
    expect(screen.getAllByText("8").length).toBeGreaterThan(0);

    expect(screen.getAllByText("Today").length).toBeGreaterThan(0);
    expect(screen.getAllByText("This week").length).toBeGreaterThan(0);
    expect(screen.getAllByText("This month").length).toBeGreaterThan(0);
    expect(screen.getAllByText("This year").length).toBeGreaterThan(0);
    expect(screen.getAllByText("850").length).toBeGreaterThan(0);

    expect(screen.getByRole("img", { name: /pass counts by period chart/i })).toBeInTheDocument();
    expect(container.querySelectorAll(".series-bar")).toHaveLength(4);
  });

  it("shows a loader while the summary is loading", () => {
    getAdminSummary.mockReturnValue(new Promise(() => {}));

    renderAdminPage();

    expect(screen.getByText(/loading dashboard/i)).toBeInTheDocument();
    expect(screen.queryByText("Total strength")).not.toBeInTheDocument();
  });

  it("shows the server error and retries successfully", async () => {
    getAdminSummary
      .mockRejectedValueOnce({
        response: {
          status: 500,
          data: { success: false, error: { message: "Summary unavailable" } },
        },
      })
      .mockResolvedValue(SUMMARY);

    renderAdminPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(/summary unavailable/i);

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByText("Total strength")).toBeInTheDocument();
  });

  it("triggers CSV export when Export CSV is clicked", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    exportGatePassesCsv.mockResolvedValue({
      blob: new Blob(["passNumber\nGP-2612-0001\n"], { type: "text/csv" }),
      filename: "gate-passes-all-all.csv",
    });
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:csv");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    renderAdminPage();

    fireEvent.click(await screen.findByRole("button", { name: /export csv/i }));

    await waitFor(() => {
      expect(exportGatePassesCsv).toHaveBeenCalledTimes(1);
    });
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:csv");

    createObjectURL.mockRestore();
    revokeObjectURL.mockRestore();
  });

  it("renders pending profile verifications section", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    getStudents.mockResolvedValue({
      students: [
        {
          id: "stu-1",
          fullName: "Asha Rao",
          username: "asha.rao",
          hostelBlock: "A",
          roomNumber: "204",
          isComplete: true,
          verificationStatus: "PENDING",
        },
      ],
      pagination: { page: 1, totalPages: 1, total: 1 },
    });

    renderAdminPage();

    expect(await screen.findByText("Pending Profile Verifications")).toBeInTheDocument();
    expect((await screen.findAllByText("Asha Rao")).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /view profile/i })).toBeInTheDocument();
  });
});
