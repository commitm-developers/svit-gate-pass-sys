import { useEffect, useState } from "react";
import QRCode from "qrcode";

// Renders a scannable QR image for a gate-pass token. The token
// itself is never put in text/aria labels.
export default function QrView({
  value,
  emptyMessage = "QR code will appear after creating the pass",
  inactive = false,
}) {
  const [qrDataUrl, setQrDataUrl] = useState("");

  useEffect(() => {
    if (!value) {
      setQrDataUrl("");
      return undefined;
    }

    let cancelled = false;
    QRCode.toDataURL(value, { width: 512, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });

    return () => {
      cancelled = true;
    };
  }, [value]);

  if (!value) {
    return (
      <div className="qr-view" role="img" aria-label="QR code not available">
        <span>{emptyMessage}</span>
      </div>
    );
  }

  return (
    <div className={`qr-view${inactive ? " qr-view--inactive" : ""}`}>
      <div className="qr-solid-tile">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt="Gate pass QR code"
            className="qr-view-image"
            width={220}
            height={220}
            decoding="async"
          />
        ) : (
          <span role="status">Preparing QR code...</span>
        )}
      </div>
    </div>
  );
}
