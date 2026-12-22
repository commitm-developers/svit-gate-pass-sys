import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import { useCamera } from "../../../hooks/useCamera.js";

export default function CameraCapture({
  onCapture,
  onRetake,
  existingPhotoUrl = "",
  isUploading = false,
  uploadError = "",
}) {
  const { videoRef, stream, error, isStarting, start, stop } = useCamera({ facingMode: "user" });
  const [capturedUrl, setCapturedUrl] = useState("");
  const [captureError, setCaptureError] = useState("");

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video?.videoHeight) {
      setCaptureError("Camera is still starting. Please wait a moment and try again.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    if (!context) {
      setCaptureError("Could not capture the photo. Please try again.");
      return;
    }

    context.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL("image/png");
    setCaptureError("");
    setCapturedUrl(dataUrl);
    onCapture?.(dataUrl);
    stop();
  }

  function retake() {
    setCaptureError("");
    setCapturedUrl("");
    onRetake?.();
    start();
  }

  const displayError = error || captureError || uploadError;

  return (
    <div className="camera-capture">
      <p className="field-label">Live photo (camera only)</p>
      {capturedUrl ? (
        <img
          src={capturedUrl}
          alt="Captured student photo"
          className="camera-preview"
          width={320}
          height={240}
          decoding="async"
        />
      ) : !stream && existingPhotoUrl ? (
        <img
          src={existingPhotoUrl}
          alt="Saved student photo"
          className="camera-preview"
          width={320}
          height={240}
          decoding="async"
        />
      ) : (
        <video ref={videoRef} playsInline muted autoPlay aria-label="Camera preview" />
      )}
      {displayError && (
        <p className="field-error" role="alert">
          {displayError}
        </p>
      )}
      {isUploading && <p className="field-hint">Uploading live photo...</p>}
      <div className="camera-actions">
        {capturedUrl ? (
          <Button type="button" variant="secondary" onClick={retake} disabled={isUploading}>
            Retake photo
          </Button>
        ) : stream ? (
          <>
            <Button type="button" onClick={capture} disabled={isUploading}>
              Capture photo
            </Button>
            <Button type="button" variant="secondary" onClick={stop} disabled={isUploading}>
              Cancel
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={existingPhotoUrl ? retake : start}
            disabled={isStarting || isUploading}
          >
            {isStarting
              ? "Opening camera..."
              : existingPhotoUrl
                ? "Retake live photo"
                : "Open camera"}
          </Button>
        )}
      </div>
    </div>
  );
}
