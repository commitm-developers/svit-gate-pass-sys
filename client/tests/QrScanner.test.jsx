import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QrScanner from "../src/features/scanner/components/QrScanner.jsx";

const mockStart = vi.fn();
const mockStop = vi.fn();
const mockClear = vi.fn();

vi.mock("html5-qrcode", () => ({
  Html5QrcodeSupportedFormats: { QR_CODE: 0 },
  Html5Qrcode: vi.fn(function MockHtml5Qrcode() {
    this.start = mockStart;
    this.stop = mockStop;
    this.clear = mockClear;
  }),
}));

describe("QrScanner", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalSecureContext = window.isSecureContext;

  beforeEach(() => {
    mockStart.mockReset().mockResolvedValue();
    mockStop.mockReset().mockResolvedValue();
    mockClear.mockReset();

    Object.defineProperty(window, "isSecureContext", {
      value: true,
      configurable: true,
    });
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn() },
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: originalMediaDevices,
      configurable: true,
    });
    Object.defineProperty(window, "isSecureContext", {
      value: originalSecureContext,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it("submits a manually entered pass code", () => {
    const onScan = vi.fn();
    render(<QrScanner onScan={onScan} />);

    fireEvent.change(screen.getByLabelText(/pass code/i), {
      target: { value: "  GP-2612-0001  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify pass/i }));

    expect(onScan).toHaveBeenCalledWith("GP-2612-0001");
  });

  it("shows an HTTPS error when not in a secure context", () => {
    Object.defineProperty(window, "isSecureContext", {
      value: false,
      configurable: true,
    });

    render(<QrScanner />);
    fireEvent.click(screen.getByRole("button", { name: /scan qr with camera/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/HTTPS/i);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("starts rear-camera QR scan, debounces duplicate frames, and stops cleanly", async () => {
    let onDecodeCallback;
    mockStart.mockImplementation(async (_camera, _config, onDecode) => {
      onDecodeCallback = onDecode;
    });

    const onScan = vi.fn();
    const { unmount } = render(<QrScanner onScan={onScan} />);

    fireEvent.click(screen.getByRole("button", { name: /scan qr with camera/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /stop camera/i })).toBeInTheDocument();
    });

    expect(mockStart).toHaveBeenCalledWith(
      { facingMode: "environment" },
      expect.objectContaining({ fps: 10, aspectRatio: 1 }),
      expect.any(Function),
      expect.any(Function),
    );

    await act(async () => {
      onDecodeCallback("TOKEN-123");
      onDecodeCallback("TOKEN-123");
    });

    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith("TOKEN-123");
    expect(mockStop).toHaveBeenCalled();

    unmount();
    await waitFor(() => {
      expect(mockClear).toHaveBeenCalled();
    });
  });
});
