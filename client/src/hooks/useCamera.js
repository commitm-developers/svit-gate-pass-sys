import { useCallback, useEffect, useRef, useState } from "react";

export function getCameraErrorMessage(error) {
  switch (error?.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Camera permission was denied. Allow camera access in your browser settings.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was found on this device.";
    case "NotReadableError":
    case "TrackStartError":
      return "Camera is already in use by another app.";
    default:
      return "Camera access is unavailable. Check your browser permissions.";
  }
}

function stopMediaStream(mediaStream, videoEl) {
  mediaStream?.getTracks().forEach((track) => track.stop());
  if (videoEl && videoEl.srcObject === mediaStream) {
    videoEl.srcObject = null;
  }
}

export function useCamera({ facingMode = "user" } = {}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const mountedRef = useRef(false);
  const [error, setError] = useState("");
  const [stream, setStream] = useState(null);
  const [isStarting, setIsStarting] = useState(false);

  const stop = useCallback(() => {
    stopMediaStream(streamRef.current, videoRef.current);
    streamRef.current = null;
    setStream(null);
  }, []);

  const start = useCallback(async () => {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setError("Camera requires an HTTPS connection (or localhost).");
      return null;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser.");
      return null;
    }

    setIsStarting(true);
    setError("");
    stopMediaStream(streamRef.current, videoRef.current);

    try {
      let nextStream;
      try {
        nextStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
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
        // Unmounted while getUserMedia was pending: stop the late
        // stream right away instead of leaking a live camera.
        stopMediaStream(nextStream, null);
        return null;
      }

      streamRef.current = nextStream;
      setStream(nextStream);

      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.playsInline = true;
        videoEl.muted = true;
        videoEl.srcObject = nextStream;
        await videoEl.play?.().catch(() => {});
      }

      return nextStream;
    } catch (err) {
      setError(getCameraErrorMessage(err));
      return null;
    } finally {
      setIsStarting(false);
    }
  }, [facingMode]);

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
      stop();
    };
  }, [stop]);

  return { videoRef, stream, error, isStarting, start, stop };
}
