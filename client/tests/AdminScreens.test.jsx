import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SecurityStaffPage from "../src/pages/admin/SecurityStaffPage.jsx";
import StudentsPage from "../src/pages/admin/StudentsPage.jsx";
import * as adminApi from "../src/features/admin/api.js";

vi.mock("../src/features/admin/api.js", () => ({
  getSecurityStaff: vi.fn(),
  getSecurityById: vi.fn(),
  createSecurityStaff: vi.fn(),
  deactivateSecurityStaff: vi.fn(),
  resetSecurityPassword: vi.fn(),
  getStudents: vi.fn(),
  getStudentById: vi.fn(),
  verifyStudentProfile: vi.fn(),
}));

function renderWithQuery(ui) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe("Admin SecurityStaffPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates and deactivates security staff accounts", async () => {
    adminApi.getSecurityStaff.mockResolvedValue({
      accounts: [
        {
          id: "sec-1",
          name: "Ramesh Kumar",
          username: "guard_01",
          email: "guard01@svit.edu.in",
          isActive: true,
        },
        {
          id: "sec-2",
          name: "Old Guard",
          username: "guard_02",
          email: "guard02@svit.edu.in",
          isActive: false,
        },
      ],
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });
    adminApi.createSecurityStaff.mockResolvedValueOnce({
      user: {
        id: "sec-3",
        name: "Suresh Patil",
        username: "guard_03",
        email: "guard03@svit.edu.in",
        isActive: true,
      },
    });
    adminApi.deactivateSecurityStaff.mockResolvedValueOnce({
      user: { id: "sec-1", isActive: false },
    });

    renderWithQuery(<SecurityStaffPage />);

    expect(await screen.findByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("Deactivated")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Suresh Patil" },
    });
    fireEvent.change(screen.getByLabelText(/username/i), {
      target: { value: "guard_03" },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "guard03@svit.edu.in" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "GuardPass123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /add staff/i }));

    await waitFor(() => {
      expect(adminApi.createSecurityStaff).toHaveBeenCalledWith({
        name: "Suresh Patil",
        username: "guard_03",
        email: "guard03@svit.edu.in",
        password: "GuardPass123",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: /^deactivate$/i }));
    await waitFor(() => {
      expect(adminApi.deactivateSecurityStaff).toHaveBeenCalledWith("sec-1");
    });
  });
});

describe("Admin StudentsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("searches students, opens profile modal, and verifies or rejects", async () => {
    adminApi.getStudents.mockResolvedValue({
      students: [
        {
          id: "stu-1",
          fullName: "Asha Rao",
          username: "asha.rao",
          hostelBlock: "Block A",
          roomNumber: "204",
          isComplete: true,
          verificationStatus: "PENDING",
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    adminApi.getStudentById.mockResolvedValue({
      student: {
        id: "prof-1",
        user: "stu-1",
        fullName: "Asha Rao",
        username: "asha.rao",
        email: "asha@svit.edu",
        phone: "9876543210",
        enrollmentNumber: "SVIT2024CS001",
        department: "CS",
        year: 3,
        hostelBlock: "Block A",
        roomNumber: "204",
        parentName: "Ramesh Rao",
        parentPhone: "9876543211",
        permanentAddress: "12 MG Road, Nashik",
        livePhoto: { url: "https://example.com/photo.png" },
        hostelCertificate: { url: "https://example.com/cert.pdf" },
        verificationStatus: "PENDING",
        verificationRemarks: "",
      },
    });
    adminApi.verifyStudentProfile.mockResolvedValueOnce({
      student: {
        id: "prof-1",
        user: "stu-1",
        fullName: "Asha Rao",
        username: "asha.rao",
        email: "asha@svit.edu",
        verificationStatus: "VERIFIED",
        verificationRemarks: "All documents verified",
      },
    });

    renderWithQuery(<StudentsPage />);

    expect((await screen.findAllByText("Asha Rao")).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/search students/i), {
      target: { value: "204" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^search$/i }));

    await waitFor(() => {
      expect(adminApi.getStudents).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        search: "204",
        verificationStatus: "PENDING",
      });
    });

    fireEvent.click(await screen.findByRole("button", { name: /view profile/i }));

    expect(await screen.findByText(/12 MG Road, Nashik/i)).toBeInTheDocument();

    // Reject without remarks shows inline validation error
    fireEvent.click(screen.getByRole("button", { name: /reject profile/i }));
    expect(screen.getByText(/remarks are required when rejecting/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/verification remarks/i), {
      target: { value: "All documents verified" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify profile/i }));

    await waitFor(() => {
      expect(adminApi.verifyStudentProfile).toHaveBeenCalledWith("stu-1", {
        status: "VERIFIED",
        remarks: "All documents verified",
      });
    });
  });

  it("opens a security staff profile modal and resets password", async () => {
    adminApi.getSecurityStaff.mockResolvedValue({
      accounts: [
        {
          id: "sec-1",
          name: "Ramesh Kumar",
          username: "guard_01",
          email: "guard01@svit.edu.in",
          isActive: true,
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    adminApi.getSecurityById.mockResolvedValue({
      security: {
        user: {
          id: "sec-1",
          name: "Ramesh Kumar",
          username: "guard_01",
          email: "guard01@svit.edu.in",
          isActive: true,
        },
        profile: { phone: "9876543210", securityIdNumber: "SEC-001" },
      },
    });
    adminApi.resetSecurityPassword.mockResolvedValue({
      user: { id: "sec-1" },
    });

    renderWithQuery(<SecurityStaffPage />);

    const viewButtons = await screen.findAllByRole("button", { name: /view profile/i });
    fireEvent.click(viewButtons[0]);

    expect(await screen.findByText(/SEC-001/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/new password/i), {
      target: { value: "NewGuardPass1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /reset password/i }));

    await waitFor(() => {
      expect(adminApi.resetSecurityPassword).toHaveBeenCalledWith("sec-1", {
        password: "NewGuardPass1",
      });
    });
  });
});
