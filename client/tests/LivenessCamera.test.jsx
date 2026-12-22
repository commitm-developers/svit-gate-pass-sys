import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LivenessCamera, {
  evaluateFaceFraming,
  getBlinkScores,
} from "../src/features/profile/components/LivenessCamera.jsx";

const mockClose = vi.fn();
const mockDetectForVideo = vi.fn().mockReturnValue({ faceLandmarks: [], faceBlendshapes: [] });
const mockCreateFromOptions = vi.fn().mockResolvedValue({
  detectForVideo: mockDetectForVideo,
  close: mockClose,
});
const mockForVisionTasks = vi.fn().mockResolvedValue({});

vi.mock("@mediapipe/tasks-vision", () => ({
  FilesetResolver: {
    forVisionTasks: (...args) => mockForVisionTasks(...args),
  },
  FaceLandmarker: {
    createFromOptions: (...args) => mockCreateFromOptions(...args),
  },
}));

function makeFaceBox(minX, minY, maxX, maxY) {
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: minX, y: maxY },
    { x: maxX, y: maxY },
  ];
}

describe("LivenessCamera helpers", () => {
  it("evaluates 0 faces, multiple faces, distance, centering, and ready state", () => {
    expect(evaluateFaceFraming([])).toMatchObject({
      status: "noFace",
      tone: "error",
      message: "No face detected. Look at the camera.",
    });

    expect(
      evaluateFaceFraming([makeFaceBox(0.3, 0.2, 0.7, 0.7), makeFaceBox(0.1, 0.2, 0.3, 0.5)]),
    ).toMatchObject({
      status: "multipleFaces",
      tone: "error",
      message: "Multiple faces detected. Only one person allowed.",
    });

    expect(evaluateFaceFraming([makeFaceBox(0.45, 0.4, 0.55, 0.55)])).toMatchObject({
      status: "moveCloser",
      tone: "warning",
      message: "Move closer",
    });

    expect(evaluateFaceFraming([makeFaceBox(0.05, 0.05, 0.95, 0.95)])).toMatchObject({
      status: "moveBack",
      tone: "warning",
      message: "Move slightly back",
    });

    expect(evaluateFaceFraming([makeFaceBox(0.02, 0.2, 0.35, 0.65)])).toMatchObject({
      status: "center",
      tone: "warning",
      message: "Center your face in the oval",
    });

    expect(evaluateFaceFraming([makeFaceBox(0.32, 0.22, 0.68, 0.72)])).toMatchObject({
      status: "ready",
      tone: "ready",
      message: "Hold still and blink your eyes",
    });
  });

  it("extracts eyeBlinkLeft and eyeBlinkRight blendshape scores", () => {
    expect(getBlinkScores([])).toEqual({ left: 0, right: 0 });
    expect(
      getBlinkScores([
        {
          categories: [
            { categoryName: "eyeBlinkLeft", score: 0.72 },
            { categoryName: "eyeBlinkRight", score: 0.68 },
            { categoryName: "jawOpen", score: 0.1 },
          ],
        },
      ]),
    ).toEqual({ left: 0.72, right: 0.68 });
  });
});

describe("LivenessCamera component", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalSecureContext = window.isSecureContext;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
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
  });

  it("renders saved photo, clears it on Retake, initializes camera & MediaPipe, and cleans up on unmount", async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] };
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) },
      configurable: true,
    });

    const onRetake = vi.fn();
    const { unmount } = render(
      <LivenessCamera existingPhotoUrl="https://example.com/saved.jpg" onRetake={onRetake} />,
    );

    expect(screen.getByAltText(/saved student photo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /retake live photo/i }));
    expect(onRetake).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      const video = screen.getByLabelText(/liveness camera preview/i);
      expect(video.srcObject).toBe(fakeStream);
    });
    expect(mockForVisionTasks).toHaveBeenCalled();
    expect(mockCreateFromOptions).toHaveBeenCalled();

    unmount();
    expect(stopTrack).toHaveBeenCalled();
    expect(mockClose).toHaveBeenCalled();
  });

  it("shows a friendly error and retry button when camera permission is denied", async () => {
    const denied = Object.assign(new Error("Denied"), { name: "NotAllowedError" });
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(denied) },
      configurable: true,
    });

    render(<LivenessCamera />);
    fireEvent.click(screen.getByRole("button", { name: /open camera/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/permission was denied/i);
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
