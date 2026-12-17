import { AlertTriangle } from "lucide-react";
import Button from "../../../components/ui/Button.jsx";

const ERROR_PRESENTATIONS = Object.freeze({
  QR_INVALID: {
    title: "Invalid QR code",
    message:
      "This QR code could not be verified. Ask the student to show the QR from their pass again.",
  },
  QR_EXPIRED: {
    title: "QR code expired",
    message:
      "This QR code is past its validity window. Ask the student to open their current pass.",
  },
  QR_NOT_YET_VALID: {
    title: "QR code not yet valid",
    message: "This pass cannot be used yet. Check the pass times on the student's phone.",
  },
  PASS_EXPIRED: {
    title: "Pass expired",
    message: "This gate pass has expired and cannot be used for entry or exit.",
  },
  PASS_ALREADY_USED: {
    title: "Pass already used",
    message: "This gate pass has already been used. It cannot be used again.",
  },
  PASS_CANCELLED: {
    title: "Pass cancelled",
    message: "This gate pass was cancelled and cannot be used.",
  },
  NOT_FOUND: {
    title: "Pass not found",
    message:
      "No gate pass matches this code or search. Check the pass number or student username and try again.",
  },
});

export function getScanErrorPresentation(error) {
  const code = error?.response?.data?.error?.code || error?.code || "";
  const serverMessage =
    error?.response?.data?.error?.message || error?.response?.data?.message || "";
  const known = ERROR_PRESENTATIONS[code];

  if (known) {
    // Keep the coded title, but prefer the server's specific message
    // (e.g. "already used to exit campus") when one was sent.
    return { code, title: known.title, message: serverMessage || known.message };
  }

  return {
    code,
    title: "Verification failed",
    message: serverMessage || "Pass verification failed. Please try again.",
  };
}

export default function ScanErrors({ error, onReturnToScanning }) {
  if (!error) return null;

  const { title, message } = getScanErrorPresentation(error);

  return (
    <section className="error-state scan-error-banner" role="alert">
      <div className="scan-error-head">
        <AlertTriangle size={20} aria-hidden="true" />
        <h2>{title}</h2>
      </div>
      <p>{message}</p>
      {onReturnToScanning && (
        <Button variant="secondary" onClick={onReturnToScanning}>
          Back to scanning
        </Button>
      )}
    </section>
  );
}
