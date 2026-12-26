import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import StatusProgress from "../../gatepass/components/StatusProgress.jsx";
import { formatDate } from "../../../utils/formatDate.js";

function getInitials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function StudentVerifyCard({ result, onExit, onEntry, isConfirming = false }) {
  const student = result.student || {};
  const pass = result.pass || {};
  const displayName = student.name || result.name || "Student";
  const photoUrl = student.photoUrl || student.livePhoto?.url || "";
  const [failedPhotoUrl, setFailedPhotoUrl] = useState("");
  const showPhoto = Boolean(photoUrl) && failedPhotoUrl !== photoUrl;
  const status = result.status || pass.status || "";
  const roomLabel = [student.hostelName, student.roomNo].filter(Boolean).join(" · ");
  const identifierValue = student.enrollmentNo || student.studentId;
  const identifierLabel = student.enrollmentNo ? "Enrollment" : "Student ID";
  const reason = pass.purpose || result.reason || "";

  return (
    <article className="solid student-verify-card">
      <div className="row-between verify-card-header">
        <div className="pass-card-main">
          {showPhoto ? (
            <img
              src={photoUrl}
              alt={`${displayName} photo`}
              className="pass-photo verify-photo"
              width={160}
              height={160}
              decoding="async"
              onError={() => setFailedPhotoUrl(photoUrl)}
            />
          ) : (
            <div className="pass-photo-placeholder verify-photo" aria-hidden="true">
              {getInitials(displayName) || "?"}
            </div>
          )}
          <div className="verify-details">
            <h2>{displayName}</h2>
            {identifierValue && (
              <p>
                {identifierLabel}: {identifierValue}
              </p>
            )}
            {roomLabel && <p>Room: {roomLabel}</p>}
            {pass.passNumber && <p>Pass number: {pass.passNumber}</p>}
            {reason && <p>Reason: {reason}</p>}
            {pass.validFrom && <p>Out: {formatDate(pass.validFrom)}</p>}
            {pass.expectedReturnAt && <p>Expected return: {formatDate(pass.expectedReturnAt)}</p>}
          </div>
        </div>
        <StatusBadge status={status} />
      </div>
      {status && <StatusProgress status={status} />}
      {result.allowedAction === "exit" && onExit && (
        <Button
          variant="primary"
          className="verify-action"
          onClick={onExit}
          disabled={isConfirming}
        >
          Done
        </Button>
      )}
      {result.allowedAction === "entry" && onEntry && (
        <Button
          variant="success"
          className="verify-action"
          onClick={onEntry}
          disabled={isConfirming}
        >
          Student In
        </Button>
      )}
    </article>
  );
}
