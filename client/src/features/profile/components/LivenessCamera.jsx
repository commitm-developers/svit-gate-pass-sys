import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, Check, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import Button from "../../../components/ui/Button.jsx";

const WASM_CDN_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const FACE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const BLINK_CLOSE_THRESHOLD = 0.5;
const BLINK_OPEN_THRESHOLD = 0.2;
const JPEG_QUALITY = 0.92;

const FRAME_STATUS_COPY = Object.freeze({
  loading: "Initializing camera & face detector...",
  idle: "Open your camera to complete a quick blink liveness check.",
  noFace: "No face detected. Look at the camera.",
  multipleFaces: "Multiple faces detected. Only one person allowed.",
  moveCloser: "Move closer",
  moveBack: "Move slightly back",
  center: "Center your face in the oval",
  ready: "Hold still and blink your eyes",
  captured: "Liveness verified. Review your photo below.",
  confirmed: "Photo ready. Click Save & continue to store it.",
});

function stopMediaStream(mediaStream, videoEl) {
  mediaStream?.getTracks().forEach((track) => track.stop());
  if (videoEl && videoEl.srcObject === mediaStream) {
    videoEl.srcObject = null;
  }
}

function getCameraErrorMessage(error) {
  switch (error?.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Camera permission was denied. Allow camera access in your browser settings and try again.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was found on this device. Connect a camera and try again.";
    case "NotReadableError":
    case "TrackStartError":
      return "Camera is already in use by another application. Close it and try again.";
    default:
      return "Unable to access your camera. Please check browser permissions and try again.";
  }
}

/**
 * Evaluates MediaPipe face landmarks to determine whether a single face
 * is properly centered and sized inside the oval guide.
 */
export function evaluateFaceFraming(faceLandmarks = []) {
  if (!Array.isArray(faceLandmarks) || faceLandmarks.length === 0) {
    return { status: "noFace", tone: "error", message: FRAME_STATUS_COPY.noFace };
  }

  if (faceLandmarks.length > 1) {
    return {
      status: "multipleFaces",
      tone: "error",
      message: FRAME_STATUS_COPY.multipleFaces,
    };
  }

  const landmarks = faceLandmarks[0];
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;

  for (const point of landmarks) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  if (width < 0.22 || height < 0.26) {
    return { status: "moveCloser", tone: "warning", message: FRAME_STATUS_COPY.moveCloser };
  }

  if (width > 0.68 || height > 0.78) {
    return { status: "moveBack", tone: "warning", message: FRAME_STATUS_COPY.moveBack };
  }

  if (Math.abs(centerX - 0.5) > 0.16 || Math.abs(centerY - 0.48) > 0.18) {
    return { status: "center", tone: "warning", message: FRAME_STATUS_COPY.center };
  }

  return { status: "ready", tone: "ready", message: FRAME_STATUS_COPY.ready };
}

/**
 * Extracts left and right eye blink blendshape scores from MediaPipe output.
 */
export function getBlinkScores(faceBlendshapes = []) {
  const categories = faceBlendshapes?.[0]?.categories;
  if (!Array.isArray(categories)) {
    return { left: 0, right: 0 };
  }

  let left = 0;
  let right = 0;
  for (const category of categories) {
    if (category.categoryName === "eyeBlinkLeft") left = category.score ?? 0;
    if (category.categoryName === "eyeBlinkRight") right = category.score ?? 0;
  }
  return { left, right };
}

async function createFaceLandmarkerWithFallback() {
  const vision = await FilesetResolver.forVisionTasks(WASM_CDN_URL);

  try {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: FACE_LANDMARKER_MODEL_URL,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      outputFaceBlendshapes: true,
      numFaces: 2,
    });
  } catch {
    return FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: FACE_LANDMARKER_MODEL_URL,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      outputFaceBlendshapes: true,
      numFaces: 2,
    });
  }
}

export default function LivenessCamera({
  onCapture,
  onRetake,
  existingPhotoUrl = "",
  isUploading = false,
  uploadError = "",
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);
  const blinkStateRef = useRef("open");
  const capturingRef = useRef(false);
  const mountedRef = useRef(false);
  const previewUrlRef = useRef("");

  const [stream, setStream] = useState(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [tone, setTone] = useState("neutral");
  const [statusMessage, setStatusMessage] = useState(FRAME_STATUS_COPY.idle);
  const [error, setError] = useState("");
  const [capturedFile, setCapturedFile] = useState(null);
  const [capturedUrl, setCapturedUrl] = useState("");
  const [isConfirmed, setIsConfirmed] = useState(false);

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      if (typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = "";
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastVideoTimeRef.current = -1;
    blinkStateRef.current = "open";
  }, []);

  const stopCamera = useCallback(() => {
    stopLoop();
    stopMediaStream(streamRef.current, videoRef.current);
    streamRef.current = null;
    setStream(null);
    setIsActive(false);
  }, [stopLoop]);

  const closeLandmarker = useCallback(() => {
    if (landmarkerRef.current) {
      try {
        landmarkerRef.current.close();
      } catch {
        // Ignore close errors during teardown.
      }
      landmarkerRef.current = null;
    }
  }, []);

  const captureUnmirroredFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight || capturingRef.current) {
      return;
    }

    capturingRef.current = true;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    if (!context) {
      capturingRef.current = false;
      setError("Could not capture the photo. Please try again.");
      return;
    }

    // Draw directly without horizontal flip so the saved photo matches reality.
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        capturingRef.current = false;
        if (!mountedRef.current) return;
        if (!blob) {
          setError("Could not encode the captured photo. Please try again.");
          return;
        }

        const file = new File([blob], "liveness-capture.jpg", { type: "image/jpeg" });
        revokePreviewUrl();
        const objectUrl =
          typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : "";
        previewUrlRef.current = objectUrl;

        stopCamera();
        setCapturedFile(file);
        setCapturedUrl(objectUrl);
        setIsConfirmed(false);
        setTone("ready");
        setStatusMessage(FRAME_STATUS_COPY.captured);
      },
      "image/jpeg",
      JPEG_QUALITY,
    );
  }, [revokePreviewUrl, stopCamera]);

  const runDetectionLoop = useCallback(() => {
    const tick = () => {
      if (!mountedRef.current) return;

      const video = videoRef.current;
      const landmarker = landmarkerRef.current;

      if (!video || !landmarker || !streamRef.current) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      if (video.readyState >= 2 && video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        const results = landmarker.detectForVideo(video, performance.now());
        const framing = evaluateFaceFraming(results?.faceLandmarks);

        setTone(framing.tone);
        setStatusMessage(framing.message);

        if (framing.status !== "ready") {
          blinkStateRef.current = "open";
        } else {
          const { left, right } = getBlinkScores(results?.faceBlendshapes);
          if (left > BLINK_CLOSE_THRESHOLD && right > BLINK_CLOSE_THRESHOLD) {
            blinkStateRef.current = "closed";
          } else if (
            blinkStateRef.current === "closed" &&
            left < BLINK_OPEN_THRESHOLD &&
            right < BLINK_OPEN_THRESHOLD
          ) {
            blinkStateRef.current = "open";
            captureUnmirroredFrame();
            return;
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [captureUnmirroredFrame]);

  const startCameraAndModel = useCallback(async () => {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setError("Camera requires an HTTPS connection (or localhost).");
      return;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser.");
      return;
    }

    stopCamera();
    setError("");
    setIsInitializing(true);
    setTone("neutral");
    setStatusMessage(FRAME_STATUS_COPY.loading);

    try {
      let nextStream;
      try {
        nextStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
      } catch (err) {
        if (err?.name === "OverconstrainedError" || err?.name === "ConstraintNotSatisfiedError") {
          nextStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw err;
        }
      }

      if (!mountedRef.current) {
        stopMediaStream(nextStream, null);
        return;
      }

      streamRef.current = nextStream;
      setStream(nextStream);
      setIsActive(true);

      if (!landmarkerRef.current) {
        try {
          landmarkerRef.current = await createFaceLandmarkerWithFallback();
        } catch {
          if (!mountedRef.current) return;
          stopCamera();
          setError("Could not load face liveness detector. Check your connection and retry.");
          return;
        }
      }

      if (!mountedRef.current) {
        stopCamera();
        closeLandmarker();
        return;
      }

      setStatusMessage(FRAME_STATUS_COPY.noFace);
      setTone("neutral");
      runDetectionLoop();
    } catch (err) {
      if (!mountedRef.current) return;
      stopCamera();
      setError(getCameraErrorMessage(err));
    } finally {
      if (mountedRef.current) {
        setIsInitializing(false);
      }
    }
  }, [closeLandmarker, runDetectionLoop, stopCamera]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !stream) return;
    if (videoEl.srcObject !== stream) {
      videoEl.playsInline = true;
      videoEl.muted = true;
      videoEl.srcObject = stream;
      videoEl.play?.().catch(() => {});
    }
  }, [stream]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
      closeLandmarker();
      revokePreviewUrl();
    };
  }, [closeLandmarker, revokePreviewUrl, stopCamera]);

  function handleRetake() {
    revokePreviewUrl();
    setCapturedFile(null);
    setCapturedUrl("");
    setIsConfirmed(false);
    setError("");
    onRetake?.();
    startCameraAndModel();
  }

  function handleUsePhoto() {
    if (!capturedFile) return;
    setIsConfirmed(true);
    setStatusMessage(FRAME_STATUS_COPY.confirmed);
    onCapture?.(capturedFile, capturedUrl);
  }

  const displayError = error || uploadError;
  const showSavedPhoto = !isActive && !capturedUrl && Boolean(existingPhotoUrl);
  const showVideo = isActive && !capturedUrl;

  return (
    <div className="liveness-camera">
      <div className="liveness-header">
        <p className="field-label">Live photo</p>
        <span className={`liveness-badge liveness-badge-${capturedUrl ? "ready" : "neutral"}`}>
          {capturedUrl ? (
            <>
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>Verified</span>
            </>
          ) : (
            <span>Blink check</span>
          )}
        </span>
      </div>

      <div className={`liveness-viewport liveness-tone-${tone}`}>
        {capturedUrl ? (
          <img
            src={capturedUrl}
            alt="Captured student photo"
            className="liveness-media"
            width={640}
            height={480}
            decoding="async"
          />
        ) : showSavedPhoto ? (
          <img
            src={existingPhotoUrl}
            alt="Saved student photo"
            className="liveness-media"
            width={640}
            height={480}
            decoding="async"
          />
        ) : showVideo ? (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              aria-label="Liveness camera preview"
              className="liveness-media liveness-video-mirrored"
            />
            <div className="liveness-oval-overlay" aria-hidden="true">
              <div className={`liveness-oval liveness-oval-${tone}`}>
                <div className="liveness-oval-inner" />
              </div>
            </div>
            {!isInitializing && !displayError ? (
              <div className={`liveness-floating-pill liveness-pill-${tone}`} aria-hidden="true">
                <span className={`liveness-dot liveness-dot-${tone}`} />
                <span>{statusMessage}</span>
              </div>
            ) : null}
          </>
        ) : (
          <div className="liveness-placeholder">
            <div className="liveness-placeholder-ring">
              <Camera size={28} aria-hidden="true" />
            </div>
            <p className="liveness-placeholder-title">Face liveness check</p>
            <span className="liveness-placeholder-sub">
              Center your face inside the oval and blink once to capture
            </span>
          </div>
        )}

        {isInitializing ? (
          <div className="liveness-loading" role="status">
            <Loader2 size={24} className="liveness-spinner" aria-hidden="true" />
            <span>{FRAME_STATUS_COPY.loading}</span>
          </div>
        ) : null}
      </div>

      <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />

      {!displayError ? (
        <p className={`liveness-status liveness-status-${tone}`} role="status" aria-live="polite">
          {capturedUrl ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <span className={`liveness-dot liveness-dot-${tone}`} aria-hidden="true" />
          )}
          <span>{isUploading ? "Uploading live photo..." : statusMessage}</span>
        </p>
      ) : (
        <p className="field-error liveness-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{displayError}</span>
        </p>
      )}

      <div className="camera-actions liveness-actions">
        {capturedUrl ? (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={handleRetake}
              disabled={isUploading}
            >
              <RefreshCw size={16} aria-hidden="true" />
              <span>Retake</span>
            </Button>
            {!isConfirmed ? (
              <Button type="button" onClick={handleUsePhoto} disabled={isUploading}>
                <Check size={16} aria-hidden="true" />
                <span>Use Photo</span>
              </Button>
            ) : null}
          </>
        ) : isActive ? (
          <Button type="button" variant="secondary" onClick={stopCamera} disabled={isUploading}>
            Cancel
          </Button>
        ) : error ? (
          <Button
            type="button"
            variant="secondary"
            onClick={startCameraAndModel}
            disabled={isInitializing || isUploading}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Retry</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={existingPhotoUrl ? handleRetake : startCameraAndModel}
            disabled={isInitializing || isUploading}
          >
            {existingPhotoUrl ? (
              <RefreshCw size={16} aria-hidden="true" />
            ) : (
              <Camera size={16} aria-hidden="true" />
            )}
            <span>
              {isInitializing
                ? "Opening camera..."
                : existingPhotoUrl
                  ? "Retake live photo"
                  : "Open camera"}
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}
