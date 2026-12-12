import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ScanErrors, {
  getScanErrorPresentation,
} from "../src/features/scanner/components/ScanErrors.jsx";

function backendError(code, message = "server message") {
  return { response: { status: 409, data: { success: false, error: { code, message } } } };
}

describe("getScanErrorPresentation", () => {
  it("maps each scan error code to its own clear title", () => {
    expect(getScanErrorPresentation(backendError("QR_INVALID")).title).toBe("Invalid QR code");
    expect(getScanErrorPresentation(backendError("QR_EXPIRED")).title).toBe("QR code expired");
    expect(getScanErrorPresentation(backendError("QR_NOT_YET_VALID")).title).toBe(
      "QR code not yet valid",
    );
    expect(getScanErrorPresentation(backendError("PASS_EXPIRED")).title).toBe("Pass expired");
    expect(getScanErrorPresentation(backendError("PASS_ALREADY_USED")).title).toBe(
      "Pass already used",
    );
    expect(getScanErrorPresentation(backendError("PASS_CANCELLED")).title).toBe("Pass cancelled");
    expect(getScanErrorPresentation(backendError("NOT_FOUND")).title).toBe("Pass not found");
  });

  it("falls back to the server message for unknown codes and a generic message when absent", () => {
    expect(
      getScanErrorPresentation(backendError("SOMETHING_ELSE", "Custom server text")),
    ).toMatchObject({ title: "Verification failed", message: "Custom server text" });

    expect(getScanErrorPresentation(new Error("boom"))).toMatchObject({
      title: "Verification failed",
      message: "Pass verification failed. Please try again.",
    });
    expect(getScanErrorPresentation(null).title).toBe("Verification failed");
  });
});

describe("ScanErrors", () => {
  it("renders the coded title/message and calls back on Back to scanning", () => {
    const onReturnToScanning = vi.fn();

    render(
      <ScanErrors
        error={backendError("PASS_CANCELLED", "This gate pass was cancelled")}
        onReturnToScanning={onReturnToScanning}
      />,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/pass cancelled/i)).toBeInTheDocument();
    expect(screen.getByText(/was cancelled/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to scanning/i }));
    expect(onReturnToScanning).toHaveBeenCalledTimes(1);
  });

  it("renders nothing without an error", () => {
    const { container } = render(<ScanErrors error={null} onReturnToScanning={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });
});
