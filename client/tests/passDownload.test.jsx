import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PassCard from "../src/features/gatepass/components/PassCard.jsx";
import {
  downloadPassAsImage,
  getPassDownloadFilename,
} from "../src/features/gatepass/downloadPass.js";

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,QRDATA"),
  },
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

const PASS = {
  id: "pass-1",
  passNumber: "GP-2601-0001",
  purpose: "Home visit",
  status: "GENERATED",
  validFrom: "2026-01-15T04:30:00.000Z",
  expectedReturnAt: "2026-01-15T10:30:00.000Z",
  validTo: "2026-01-15T11:00:00.000Z",
  createdAt: "2026-01-15T03:00:00.000Z",
};

const STUDENT = {
  fullName: "Aarav Patel",
  hostelName: "Boys Hostel A",
  roomNo: "214",
  photoUrl: "https://example.com/photo.jpg",
};

let failPhotoLoad = false;
let downloadedName = "";

class MockImage {
  width = 200;

  height = 200;

  crossOrigin = "";

  set src(value) {
    this._src = value;
    queueMicrotask(() => {
      if (failPhotoLoad && String(value).includes("bad-photo")) {
        this.onerror?.();
      } else {
        this.onload?.();
      }
    });
  }

  get src() {
    return this._src;
  }
}

describe("downloadPassAsImage", () => {
  const fillText = vi.fn();
  const drawImage = vi.fn();
  const fillRect = vi.fn();
  const fakeContext = {
    fillStyle: "",
    font: "",
    textAlign: "",
    textBaseline: "",
    fillText,
    drawImage,
    fillRect,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    failPhotoLoad = false;
    downloadedName = "";

    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(fakeContext);
    HTMLCanvasElement.prototype.toBlob = vi.fn(function mockToBlob(callback) {
      callback(new Blob(["png"], { type: "image/png" }));
    });
    URL.createObjectURL = vi.fn().mockReturnValue("blob:pass-image");
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal("Image", MockImage);
    HTMLAnchorElement.prototype.click = vi.fn(function captureDownload() {
      downloadedName = this.download;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("downloads a PNG named by pass number containing photo, details, and QR", async () => {
    const filename = await downloadPassAsImage({
      pass: PASS,
      student: STUDENT,
      qrToken: "token-123",
    });

    expect(filename).toBe("GP-2601-0001.png");
    expect(downloadedName).toBe("GP-2601-0001.png");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    // Photo + QR are both drawn onto the canvas.
    expect(drawImage.mock.calls.length).toBeGreaterThanOrEqual(2);

    const drawnText = fillText.mock.calls.map(([text]) => String(text)).join("\n");
    expect(drawnText).toContain("GP-2601-0001");
    expect(drawnText).toContain("Home visit");
    expect(drawnText).toContain("Aarav Patel");
  });

  it("still downloads (with initials placeholder) when the photo fails to load", async () => {
    failPhotoLoad = true;

    const filename = await downloadPassAsImage({
      pass: PASS,
      student: { ...STUDENT, photoUrl: "https://example.com/bad-photo.jpg" },
      qrToken: "token-123",
    });

    expect(filename).toBe("GP-2601-0001.png");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    // Brand mark + QR image drawn; photo fell back to the placeholder.
    expect(drawImage).toHaveBeenCalledTimes(2);
    const drawnText = fillText.mock.calls.map(([text]) => String(text)).join("\n");
    expect(drawnText).toContain("AP");
  });

  it("builds a safe fallback filename without a pass number", () => {
    expect(getPassDownloadFilename({})).toBe("gate-pass.png");
    expect(getPassDownloadFilename({ passNumber: "GP 2601/0001" })).toBe("GP-2601-0001.png");
  });

  it("PassCard download button triggers the download and confirms with a toast", async () => {
    render(<PassCard pass={PASS} qrToken="token-123" student={STUDENT} />);

    fireEvent.click(screen.getByRole("button", { name: /download pass/i }));

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    expect(downloadedName).toBe("GP-2601-0001.png");
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });
});
