import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import { getCameraErrorMessage } from "../../../hooks/useCamera.js";

const SCANNER_FPS = 10;
const SCAN_DEBOUNCE_MS = 2000;
const QR_BOX_RATIO = 0.7;
const MIN_QR_BOX_PX = 180;
const MAX_QR_BOX_PX = 280;

function computeQrBox(viewfinderWidth, viewfinderHeight) {
  const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
  const size = Math.max(MIN_QR_BOX_PX, Math.min(MAX_QR_BOX_PX, Math.floor(minEdge * QR_BOX_RATIO)));
  return { width: size, height: size };
}

export default function QrScanner({ onScan }) {
  const rawId = useId();
  const readerId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const scannerRef = useRef(null);
  const startingRef = useRef(false);
  const lastScanRef = useRef({ value: "", time: 0 });
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const [code, setCode] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setIsScanning(false);

    if (!instance) return;
    try {
      await instance.stop();
    } catch {
      // Ignore if scanner was already stopped or never started
    }
    try {
      instance.clear();
    } catch {
      // Ignore cleanup errors when DOM node is already unmounted
    }
  }, []);

  const startScanner = useCallback(async () => {
    if (startingRef.current) return;
    startingRef.current = true;

    try {
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        setCameraError("Camera scanner requires an HTTPS connection (or localhost).");
        return;
      }

      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraError("Camera scanning is not supported in this browser.");
        return;
      }

      setIsStarting(true);
      setCameraError("");
      await stopScanner();

      try {
        const formats = Html5QrcodeSupportedFormats?.QR_CODE
          ? [Html5QrcodeSupportedFormats.QR_CODE]
          : undefined;
        const instance = new Html5Qrcode(readerId, {
          formatsToSupport: formats,
          verbose: false,
        });
        scannerRef.current = instance;

        await instance.start(
          { facingMode: "environment" },
          {
            fps: SCANNER_FPS,
            qrbox: computeQrBox,
            aspectRatio: 1,
            disableFlip: false,
          },
          (decodedText) => {
            const trimmed = decodedText?.trim();
            if (!trimmed) return;

            const now = Date.now();
            if (
              lastScanRef.current.value === trimmed &&
              now - lastScanRef.current.time < SCAN_DEBOUNCE_MS
            ) {
              return;
            }

            lastScanRef.current = { value: trimmed, time: now };
            void stopScanner();
            onScanRef.current?.(trimmed);
          },
          () => {},
        );

        setIsScanning(true);
      } catch (err) {
        await stopScanner();
        setCameraError(getCameraErrorMessage(err));
      }
    } finally {
      startingRef.current = false;
      setIsStarting(false);
    }
  }, [readerId, stopScanner]);

  // Open the rear camera as soon as the scanner page appears, so a
  // guard only has to grant permission once and then scan hands-free.
  useEffect(() => {
    void startScanner();
  }, [startScanner]);

  useEffect(() => () => void stopScanner(), [stopScanner]);

  function handleManualSubmit(event) {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    onScan?.(trimmed);
  }

  return (
    <div className="form-stack glass scanner-panel-card">
      <div className="qr-scanner-panel">
        <p className="scanner-instruction">
          Hold the student&apos;s QR code inside the frame to verify instantly.
        </p>
        <div className="qr-frame-wrap">
          <div
            id={readerId}
            className={`qr-reader-box${isScanning ? " qr-reader-active" : ""}`}
            aria-label="QR camera viewfinder"
          />
          <span className="qr-corner qr-corner-tl" aria-hidden="true" />
          <span className="qr-corner qr-corner-tr" aria-hidden="true" />
          <span className="qr-corner qr-corner-bl" aria-hidden="true" />
          <span className="qr-corner qr-corner-br" aria-hidden="true" />
        </div>
        {cameraError && (
          <p className="field-error" role="alert">
            {cameraError}
          </p>
        )}
        <div className="camera-actions">
          {isScanning ? (
            <Button type="button" variant="secondary" onClick={() => void stopScanner()}>
              Stop camera
            </Button>
          ) : (
            <Button type="button" onClick={startScanner} disabled={isStarting}>
              {isStarting ? "Starting scanner..." : "Scan QR with camera"}
            </Button>
          )}
        </div>
      </div>

      <form className="form-stack" onSubmit={handleManualSubmit}>
        <p className="field-helper">
          Or enter the pass code manually to verify a student gate pass.
        </p>
        <Input
          label="Pass code"
          placeholder="e.g. GP-2612-0001 or QR token"
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Verify pass
        </Button>
      </form>
    </div>
  );
}
