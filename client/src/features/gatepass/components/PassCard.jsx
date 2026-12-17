import { useState } from "react";
import { toast } from "sonner";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import Button from "../../../components/ui/Button.jsx";
import Logo from "../../../components/ui/Logo.jsx";
import { formatDate } from "../../../utils/formatDate.js";
import { downloadPassAsImage } from "../downloadPass.js";
import QrView from "./QrView.jsx";
import StatusProgress from "./StatusProgress.jsx";

const DISABLED_STATUSES = new Set(["EXPIRED", "CANCELLED"]);

function getInitials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function PassCard({ pass, qrToken, student, onCancel, cancelDisabled }) {
  const displayName = student?.fullName || student?.name || "";
  const photoUrl = student?.photoUrl || student?.livePhoto?.url || "";
  const isDisabled = DISABLED_STATUSES.has(String(pass.status || "").toUpperCase());
  const initials = getInitials(displayName);
  const [isDownloading, setIsDownloading] = useState(false);

  async function handleDownload() {
    setIsDownloading(true);
    try {
      await downloadPassAsImage({ pass, student, qrToken });
      toast.success("Pass image downloaded.");
    } catch {
      toast.error("Could not download the pass image. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <article
      className={`card-tint-lavender pass-card${isDisabled ? " pass-card--disabled" : ""}`}
      aria-disabled={isDisabled || undefined}
    >
      <div className="pass-card-brand">
        <Logo variant="mark" size="md" surface="light" decorative />
        <span className="pass-card-brand-label">SGPS · SVIT Gate Pass System</span>
      </div>
      <div className="pass-card-main">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={`${displayName || "Student"} photo`}
            className="pass-photo"
            width={64}
            height={64}
            decoding="async"
          />
        ) : (
          <div className="pass-photo-placeholder" aria-hidden="true">
            {initials || "?"}
          </div>
        )}
        <div>
          <h3>{pass.purpose || pass.reason || "Gate pass"}</h3>
          {displayName && <p>{displayName}</p>}
          <p>Pass number: {pass.passNumber || "—"}</p>
          <p>Out: {formatDate(pass.validFrom)}</p>
          <p>Expected return: {formatDate(pass.expectedReturnAt)}</p>
          <p>Valid until: {formatDate(pass.validTo)}</p>
          <p>Requested {formatDate(pass.createdAt)}</p>
        </div>
      </div>
      <StatusBadge status={pass.status} />
      <StatusProgress status={pass.status} />
      {qrToken && <QrView value={qrToken} />}
      {qrToken && (
        <p className="muted qr-caption">
          QR is valid from {formatDate(pass.validFrom)} until {formatDate(pass.validTo)}.
        </p>
      )}
      {qrToken && (
        <Button variant="secondary" onClick={handleDownload} disabled={isDownloading}>
          {isDownloading ? "Preparing download..." : "Download pass"}
        </Button>
      )}
      {onCancel && String(pass.status || "").toUpperCase() === "GENERATED" && (
        <Button variant="secondary" onClick={() => onCancel(pass)} disabled={cancelDisabled}>
          Cancel pass
        </Button>
      )}
    </article>
  );
}
