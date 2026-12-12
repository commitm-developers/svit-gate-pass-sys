import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import { useCamera } from "../../../hooks/useCamera.js";

export default function CameraCapture({ onCapture }) {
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
    start();
  }

  return (
    <div className="camera-capture">
      {capturedUrl ? (
        <img src={capturedUrl} alt="Captured student photo" className="camera-preview" />
      ) : (
        <video ref={videoRef} playsInline muted autoPlay aria-label="Camera preview" />
      )}
      {(error || captureError) && (
        <p className="field-error" role="alert">
          {error || captureError}
        </p>
      )}
      <div className="camera-actions">
        {capturedUrl ? (
          <Button variant="secondary" onClick={retake}>
            Retake photo
          </Button>
        ) : stream ? (
          <>
            <Button onClick={capture}>Capture photo</Button>
            <Button variant="secondary" onClick={stop}>
              Cancel
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={start} disabled={isStarting}>
            {isStarting ? "Opening camera..." : "Open camera"}
          </Button>
        )}
      </div>
    </div>
  );
}
