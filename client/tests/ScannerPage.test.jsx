import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ScannerPage from "../src/pages/security/ScannerPage.jsx";
import { confirmEntry, confirmExit, searchPass, verifyPass } from "../src/features/scanner/api.js";

vi.mock("../src/features/scanner/components/QrScanner.jsx", () => ({
  default: ({ onScan }) => (
    <button type="button" onClick={() => onScan("TOKEN-123")}>
      simulate scan
    </button>
  ),
}));

vi.mock("../src/features/scanner/api.js", () => ({
  verifyPass: vi.fn(),
  confirmExit: vi.fn(),
  confirmEntry: vi.fn(),
  searchPass: vi.fn(),
  searchStudent: vi.fn(),
}));

function renderScannerPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ScannerPage />
    </QueryClientProvider>,
  );
}

const VERIFY_PAYLOAD = {
  pass: {
    id: "pass-1",
    passNumber: "GP-2601-0001",
    purpose: "Home visit",
    status: "GENERATED",
    validFrom: "2026-01-15T04:30:00.000Z",
    expectedReturnAt: "2026-01-15T10:30:00.000Z",
  },
  student: {
    name: "Aarav Patel",
    studentId: "22CS001",
    photoUrl: "https://example.com/photo.jpg",
    roomNo: "214",
    hostelName: "Boys Hostel A",
    enrollmentNo: "22CS001",
    branch: "Computer Science",
  },
  status: "GENERATED",
  reason: "Home visit",
  destination: "Home visit",
  allowedAction: "exit",
};

describe("ScannerPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls the verify API with the scanned code and shows the student card", async () => {
    verifyPass.mockResolvedValue(VERIFY_PAYLOAD);

    renderScannerPage();
    fireEvent.click(screen.getByRole("button", { name: /simulate scan/i }));

    expect(await screen.findByText(/aarav patel/i)).toBeInTheDocument();
    expect(screen.getByText(/22CS001/)).toBeInTheDocument();
    // React Query passes (variables, context) to the mutation fn.
    expect(verifyPass.mock.calls[0][0]).toBe("TOKEN-123");
  });

  it("shows a loader while verification is pending", async () => {
    let resolveVerify;
    verifyPass.mockReturnValue(
      new Promise((resolve) => {
        resolveVerify = resolve;
      }),
    );

    renderScannerPage();
    fireEvent.click(screen.getByRole("button", { name: /simulate scan/i }));

    expect(await screen.findByText(/verifying pass/i)).toBeInTheDocument();

    resolveVerify(VERIFY_PAYLOAD);
    expect(await screen.findByText(/aarav patel/i)).toBeInTheDocument();
  });

  it("shows the server's error message for a rejected QR code", async () => {
    verifyPass.mockRejectedValue({
      response: {
        status: 401,
        data: {
          success: false,
          error: { code: "QR_INVALID", message: "Invalid QR code" },
        },
      },
    });

    renderScannerPage();
    fireEvent.click(screen.getByRole("button", { name: /simulate scan/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid qr code/i);
    expect(screen.queryByText(/aarav patel/i)).not.toBeInTheDocument();
  });

  it("confirms exit with Done, then offers Student In for the updated card", async () => {
    verifyPass.mockResolvedValue(VERIFY_PAYLOAD);
    confirmExit.mockResolvedValue({
      ...VERIFY_PAYLOAD,
      pass: { ...VERIFY_PAYLOAD.pass, status: "OUT" },
      status: "OUT",
      allowedAction: "entry",
    });

    renderScannerPage();
    fireEvent.click(screen.getByRole("button", { name: /simulate scan/i }));

    const doneButton = await screen.findByRole("button", { name: "Done" });
    expect(screen.queryByRole("button", { name: /student in/i })).not.toBeInTheDocument();

    fireEvent.click(doneButton);

    expect(await screen.findByRole("button", { name: /student in/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    expect(confirmExit.mock.calls[0][0]).toBe("TOKEN-123");
  });

  it("confirms entry with Student In and then shows no action button", async () => {
    verifyPass.mockResolvedValue({ ...VERIFY_PAYLOAD, allowedAction: "entry", status: "OUT" });
    confirmEntry.mockResolvedValue({
      ...VERIFY_PAYLOAD,
      pass: { ...VERIFY_PAYLOAD.pass, status: "RETURNED" },
      status: "RETURNED",
      allowedAction: null,
    });

    renderScannerPage();
    fireEvent.click(screen.getByRole("button", { name: /simulate scan/i }));

    const entryButton = await screen.findByRole("button", { name: /student in/i });
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();

    fireEvent.click(entryButton);

    await screen.findByText(/aarav patel/i);
    expect(confirmEntry.mock.calls[0][0]).toBe("TOKEN-123");
    expect(screen.queryByRole("button", { name: /student in/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
  });

  it("shows the server error when confirming exit fails and keeps the card for retry", async () => {
    verifyPass.mockResolvedValue(VERIFY_PAYLOAD);
    confirmExit.mockRejectedValue({
      response: {
        status: 409,
        data: {
          success: false,
          error: {
            code: "PASS_ALREADY_USED",
            message: "This gate pass has already been used to exit campus",
          },
        },
      },
    });

    renderScannerPage();
    fireEvent.click(screen.getByRole("button", { name: /simulate scan/i }));

    fireEvent.click(await screen.findByRole("button", { name: "Done" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already been used to exit campus/i);
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    expect(screen.getByText(/aarav patel/i)).toBeInTheDocument();
  });

  it("manual search by pass number shows the card without confirm buttons", async () => {
    searchPass.mockResolvedValue(VERIFY_PAYLOAD);

    renderScannerPage();
    fireEvent.change(screen.getByLabelText(/pass number or student username/i), {
      target: { value: "  GP-2601-0001  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText(/aarav patel/i)).toBeInTheDocument();
    expect(searchPass.mock.calls[0][0]).toBe("GP-2601-0001");
    // No scanned QR token, so no confirm action is offered.
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /student in/i })).not.toBeInTheDocument();
  });

  it("shows the pass-expired error screen and returns to scanning in one tap", async () => {
    verifyPass.mockRejectedValue({
      response: {
        status: 409,
        data: {
          success: false,
          error: { code: "PASS_EXPIRED", message: "This gate pass has expired" },
        },
      },
    });

    renderScannerPage();
    fireEvent.click(screen.getByRole("button", { name: /simulate scan/i }));

    expect(await screen.findByText(/pass expired/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to scanning/i }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /simulate scan/i })).toBeInTheDocument();
  });

  it("shows the not-found screen for an unmatched manual search", async () => {
    searchPass.mockRejectedValue({
      response: {
        status: 404,
        data: {
          success: false,
          error: { code: "NOT_FOUND", message: "No gate pass found for this search" },
        },
      },
    });

    renderScannerPage();
    fireEvent.change(screen.getByLabelText(/pass number or student username/i), {
      target: { value: "GP-9999-9999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText(/pass not found/i)).toBeInTheDocument();
    expect(screen.queryByText(/aarav patel/i)).not.toBeInTheDocument();
  });
});
