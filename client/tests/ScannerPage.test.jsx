import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ScannerPage from "../src/pages/security/ScannerPage.jsx";
import { verifyPass } from "../src/features/scanner/api.js";

vi.mock("../src/features/scanner/components/QrScanner.jsx", () => ({
  default: ({ onScan }) => (
    <button type="button" onClick={() => onScan("TOKEN-123")}>
      simulate scan
    </button>
  ),
}));

vi.mock("../src/features/scanner/api.js", () => ({
  verifyPass: vi.fn(),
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
  student: { name: "Aarav Patel", studentId: "22CS001" },
  status: "GENERATED",
  reason: "Home visit",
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
});
