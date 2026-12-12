import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StaffDashboardPage, {
  filterStudentsOut,
} from "../src/pages/security/StaffDashboardPage.jsx";
import { getAdminSummary, getCurrentlyOut } from "../src/features/dashboard/api.js";

vi.mock("../src/features/dashboard/api.js", () => ({
  getDashboardStats: vi.fn(),
  getAdminSummary: vi.fn(),
  getCurrentlyOut: vi.fn(),
}));

const SUMMARY = {
  strength: 240,
  present: 232,
  currentlyOut: 8,
  periods: { today: 12, thisWeek: 40, thisMonth: 110, thisYear: 850 },
};

const CURRENTLY_OUT = {
  count: 2,
  overdueCount: 1,
  outCount: 1,
  students: [
    {
      id: "pass-1",
      passNumber: "GP-2601-0001",
      status: "OVERDUE",
      studentName: "Aarav Patel",
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      expectedReturnAt: "2026-01-15T18:00:00.000Z",
    },
    {
      id: "pass-2",
      passNumber: "GP-2601-0002",
      status: "OUT",
      studentName: "Meera Shah",
      hostelBlock: "Girls Hostel B",
      roomNumber: "315",
      expectedReturnAt: "2026-01-16T10:00:00.000Z",
    },
  ],
};

function renderStaffPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <StaffDashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("filterStudentsOut", () => {
  it("matches name, room and hostel case-insensitively, and passes through on empty query", () => {
    expect(filterStudentsOut(CURRENTLY_OUT.students, "")).toHaveLength(2);
    expect(filterStudentsOut(CURRENTLY_OUT.students, "AARAV")).toHaveLength(1);
    expect(filterStudentsOut(CURRENTLY_OUT.students, "315")[0].studentName).toBe("Meera Shah");
    expect(filterStudentsOut(CURRENTLY_OUT.students, "girls hostel")).toHaveLength(1);
    expect(filterStudentsOut(CURRENTLY_OUT.students, "zzz")).toEqual([]);
  });
});

describe("StaffDashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a prominent Scan QR button linking to the scanner", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    getCurrentlyOut.mockResolvedValue(CURRENTLY_OUT);

    renderStaffPage();

    const scanLink = await screen.findByRole("link", { name: /scan qr/i });
    expect(scanLink).toHaveAttribute("href", "/security/scanner");
    expect(scanLink).toHaveClass("scan-cta");
  });

  it("shows headline cards and the currently-out table", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    getCurrentlyOut.mockResolvedValue(CURRENTLY_OUT);

    renderStaffPage();

    expect(await screen.findByText("Aarav Patel")).toBeInTheDocument();
    expect(screen.getByText("Meera Shah")).toBeInTheDocument();
    expect(screen.getByText("GP-2601-0001")).toBeInTheDocument();
    expect(screen.getAllByText(/15 Jan 2026/).length).toBeGreaterThan(0);

    expect(screen.getByText("Total strength")).toBeInTheDocument();
    expect(screen.getByText("Present")).toBeInTheDocument();
    expect(screen.getByText("Currently outside")).toBeInTheDocument();
  });

  it("shows the empty state when no students are out", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    getCurrentlyOut.mockResolvedValue({ count: 0, overdueCount: 0, outCount: 0, students: [] });

    renderStaffPage();

    expect(await screen.findByText(/no students currently out/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /scan qr/i })).toBeInTheDocument();
  });

  it("highlights overdue rows", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    getCurrentlyOut.mockResolvedValue(CURRENTLY_OUT);

    renderStaffPage();

    const overdueCell = await screen.findByText("Aarav Patel");
    expect(overdueCell.closest("tr")).toHaveClass("row-overdue");

    const outCell = screen.getByText("Meera Shah");
    expect(outCell.closest("tr")).not.toHaveClass("row-overdue");
  });

  it("filters the out list by name and by room", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    getCurrentlyOut.mockResolvedValue(CURRENTLY_OUT);

    renderStaffPage();
    await screen.findByText("Aarav Patel");

    const searchInput = screen.getByLabelText(/search by name or room/i);

    fireEvent.change(searchInput, { target: { value: "meera" } });
    expect(screen.queryByText("Aarav Patel")).not.toBeInTheDocument();
    expect(screen.getByText("Meera Shah")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "214" } });
    expect(screen.getByText("Aarav Patel")).toBeInTheDocument();
    expect(screen.queryByText("Meera Shah")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "no-such-student" } });
    expect(screen.getByText(/no students match your search/i)).toBeInTheDocument();
  });

  it("keeps the Scan QR button visible when the out list fails to load", async () => {
    getAdminSummary.mockResolvedValue(SUMMARY);
    getCurrentlyOut.mockRejectedValue({
      response: {
        status: 500,
        data: { success: false, error: { message: "Out list unavailable" } },
      },
    });

    renderStaffPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(/out list unavailable/i);
    expect(screen.getByRole("link", { name: /scan qr/i })).toBeInTheDocument();
    expect(screen.getByText("Students currently out")).toBeInTheDocument();
  });
});
