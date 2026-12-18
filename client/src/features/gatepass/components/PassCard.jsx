import { useState } from "react";
import { toast } from "sonner";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import Button from "../../../components/ui/Button.jsx";
import { formatDate } from "../../../utils/formatDate.js";
import { downloadPassAsImage } from "../downloadPass.js";
import QrView from "./QrView.jsx";
import StatusProgress from "./StatusProgress.jsx";

const DISABLED_STATUSES = new Set(["EXPIRED", "CANCELLED"]);

export function getInitials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function PassCard({ pass, qrToken, student, onView, onCancel, cancelDisabled }) {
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
      <div className="pass-card-header">
        <span className="pass-card-brand-label">SVIT Gate Pass System</span>
        <StatusBadge status={pass.status} />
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
        <div className="pass-card-identity">
          <h3>{pass.purpose || pass.reason || "Gate pass"}</h3>
          {displayName && <p className="pass-student-name">{displayName}</p>}
        </div>
      </div>

      <dl className="pass-details-grid">
        <div className="pass-detail-item">
          <dt>Pass number</dt>
          <dd>{pass.passNumber || "—"}</dd>
        </div>
        <div className="pass-detail-item">
          <dt>Out time</dt>
          <dd>{formatDate(pass.validFrom)}</dd>
        </div>
        <div className="pass-detail-item">
          <dt>Expected return</dt>
          <dd>{formatDate(pass.expectedReturnAt)}</dd>
        </div>
        <div className="pass-detail-item">
          <dt>Valid until</dt>
          <dd>{formatDate(pass.validTo)}</dd>
        </div>
        <div className="pass-detail-item">
          <dt>Requested</dt>
          <dd>{formatDate(pass.createdAt)}</dd>
        </div>
      </dl>

      <StatusProgress status={pass.status} />

      {qrToken && <QrView value={qrToken} />}
      {qrToken && (
        <p className="muted qr-caption">
          QR is valid from {formatDate(pass.validFrom)} until {formatDate(pass.validTo)}.
        </p>
      )}
      {(qrToken ||
        onView ||
        (onCancel && String(pass.status || "").toUpperCase() === "GENERATED")) && (
        <div className="pass-card-actions">
          {qrToken && (
            <Button variant="secondary" onClick={handleDownload} disabled={isDownloading}>
              {isDownloading ? "Preparing download..." : "Download pass"}
            </Button>
          )}
          {onView && (
            <Button variant="secondary" onClick={() => onView(pass)}>
              View pass
            </Button>
          )}
          {onCancel && String(pass.status || "").toUpperCase() === "GENERATED" && (
            <Button variant="secondary" onClick={() => onCancel(pass)} disabled={cancelDisabled}>
              Cancel pass
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
