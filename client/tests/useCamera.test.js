import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCameraErrorMessage, useCamera } from "../src/hooks/useCamera.js";

describe("getCameraErrorMessage", () => {
  it("maps known DOMException error names to actionable messages", () => {
    expect(getCameraErrorMessage({ name: "NotAllowedError" })).toMatch(/permission/i);
    expect(getCameraErrorMessage({ name: "NotFoundError" })).toMatch(/no camera/i);
    expect(getCameraErrorMessage({ name: "NotReadableError" })).toMatch(/another app/i);
    expect(getCameraErrorMessage({ name: "UnknownError" })).toMatch(/unavailable/i);
  });
});

describe("useCamera", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalSecureContext = window.isSecureContext;

  beforeEach(() => {
    Object.defineProperty(window, "isSecureContext", {
      value: true,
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

  it("sets an HTTPS error when not in a secure context", async () => {
    Object.defineProperty(window, "isSecureContext", {
      value: false,
      configurable: true,
    });

    const { result } = renderHook(() => useCamera());
    await act(async () => {
      await result.current.start();
    });

    expect(result.current.error).toMatch(/HTTPS/i);
    expect(result.current.stream).toBeNull();
  });

  it("sets an unsupported error when mediaDevices is unavailable", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: undefined,
      configurable: true,
    });

    const { result } = renderHook(() => useCamera());
    await act(async () => {
      await result.current.start();
    });

    expect(result.current.error).toMatch(/not supported/i);
  });

  it("starts camera stream and stops tracks on stop and unmount", async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] };
    const getUserMedia = vi.fn().mockResolvedValue(fakeStream);

    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });

    const { result, unmount } = renderHook(() => useCamera({ facingMode: "user" }));

    await act(async () => {
      await result.current.start();
    });

    expect(getUserMedia).toHaveBeenCalledWith({
      video: { facingMode: { ideal: "user" } },
      audio: false,
    });
    expect(result.current.stream).toBe(fakeStream);
    expect(result.current.error).toBe("");

    act(() => {
      result.current.stop();
    });
    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(result.current.stream).toBeNull();

    await act(async () => {
      await result.current.start();
    });
    unmount();
    expect(stopTrack).toHaveBeenCalledTimes(2);
  });

  it("falls back to generic video constraint on OverconstrainedError", async () => {
    const fakeStream = { getTracks: () => [{ stop: vi.fn() }] };
    const overconstrained = Object.assign(new Error("Overconstrained"), {
      name: "OverconstrainedError",
    });
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(overconstrained)
      .mockResolvedValueOnce(fakeStream);

    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });

    const { result } = renderHook(() => useCamera({ facingMode: "environment" }));
    await act(async () => {
      await result.current.start();
    });

    expect(getUserMedia).toHaveBeenNthCalledWith(2, { video: true, audio: false });
    expect(result.current.stream).toBe(fakeStream);
    expect(result.current.error).toBe("");
  });

  it("reports permission denied errors", async () => {
    const denied = Object.assign(new Error("Denied"), { name: "NotAllowedError" });
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(denied) },
      configurable: true,
    });

    const { result } = renderHook(() => useCamera());
    await act(async () => {
      await result.current.start();
    });

    expect(result.current.error).toMatch(/permission was denied/i);
  });

  it("stops a stream that resolves after unmount instead of leaking it", async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] };
    let resolveMedia;
    const getUserMedia = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveMedia = resolve;
        }),
    );

    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });

    const { result, unmount } = renderHook(() => useCamera());

    let startPromise;
    act(() => {
      startPromise = result.current.start();
    });
    unmount();

    await act(async () => {
      resolveMedia(fakeStream);
      await startPromise;
    });

    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(result.current.stream).toBeNull();
  });
});
