import { useState } from "react";
import { toast } from "sonner";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import Button from "../../../components/ui/Button.jsx";
import { formatDate } from "../../../utils/formatDate.js";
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

  return (
    <article
      className={`card pass-card${isDisabled ? " pass-card--disabled" : ""}`}
      aria-disabled={isDisabled || undefined}
    >
      <div className="pass-card-main">
        {photoUrl ? (
          <img src={photoUrl} alt={`${displayName || "Student"} photo`} className="pass-photo" />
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
      {onCancel && String(pass.status || "").toUpperCase() === "GENERATED" && (
        <Button variant="secondary" onClick={() => onCancel(pass)} disabled={cancelDisabled}>
          Cancel pass
        </Button>
      )}
    </article>
  );
}
