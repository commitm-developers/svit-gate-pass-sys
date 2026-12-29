import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CameraCapture from "../src/features/profile/components/CameraCapture.jsx";

describe("CameraCapture", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalSecureContext = window.isSecureContext;

  beforeEach(() => {
    Object.defineProperty(window, "isSecureContext", {
      value: true,
      configurable: true,
    });
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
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

  it("opens camera, captures a photo, and allows retaking", async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] };
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) },
      configurable: true,
    });

    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage });
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,abc");

    const onCapture = vi.fn();
    render(<CameraCapture onCapture={onCapture} />);

    fireEvent.click(screen.getByRole("button", { name: /open camera/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /capture photo/i })).toBeInTheDocument();
    });

    const video = screen.getByLabelText(/camera preview/i);
    Object.defineProperty(video, "videoWidth", { value: 640, configurable: true });
    Object.defineProperty(video, "videoHeight", { value: 480, configurable: true });

    fireEvent.click(screen.getByRole("button", { name: /capture photo/i }));

    expect(drawImage).toHaveBeenCalledWith(video, 0, 0);
    expect(onCapture).toHaveBeenCalledWith("data:image/png;base64,abc");
    expect(stopTrack).toHaveBeenCalled();
    expect(screen.getByAltText(/captured student photo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /retake photo/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /capture photo/i })).toBeInTheDocument();
    });
  });

  it("displays an error alert when camera permission is denied", async () => {
    const denied = Object.assign(new Error("Denied"), { name: "NotAllowedError" });
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(denied) },
      configurable: true,
    });

    render(<CameraCapture />);
    fireEvent.click(screen.getByRole("button", { name: /open camera/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/permission was denied/i);
    });
  });

  it("shows feedback instead of silently doing nothing when the camera is not ready", async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] };
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) },
      configurable: true,
    });

    const onCapture = vi.fn();
    render(<CameraCapture onCapture={onCapture} />);

    fireEvent.click(screen.getByRole("button", { name: /open camera/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /capture photo/i })).toBeInTheDocument();
    });

    // jsdom videos report 0 dimensions until metadata loads: the
    // camera is streaming but not ready to capture yet.
    fireEvent.click(screen.getByRole("button", { name: /capture photo/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/still starting/i);
    expect(onCapture).not.toHaveBeenCalled();
  });

  it("attaches stream to video element when retaking an existing saved photo", async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] };
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) },
      configurable: true,
    });

    render(<CameraCapture existingPhotoUrl="https://example.com/saved-photo.png" />);
    expect(screen.getByAltText(/saved student photo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /retake live photo/i }));

    await waitFor(() => {
      const video = screen.getByLabelText(/camera preview/i);
      expect(video.srcObject).toBe(fakeStream);
    });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });
});
