import { useEffect, useState } from "react";
import { toast } from "sonner";
import logoMarkUrl from "../../../assets/brand/logo-mark.png";
import EmptyState from "../../../components/common/EmptyState.jsx";
import ErrorState from "../../../components/common/ErrorState.jsx";
import Button from "../../../components/ui/Button.jsx";
import Loader from "../../../components/ui/Loader.jsx";
import Modal from "../../../components/ui/Modal.jsx";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import { PASS_STATUS } from "../../../constants/passStatus.js";
import { formatDate } from "../../../utils/formatDate.js";
import { downloadPassAsImage } from "../downloadPass.js";
import { usePassDetail } from "../hooks/usePasses.js";
import { getInitials } from "./PassCard.jsx";
import QrView from "./QrView.jsx";

const INACTIVE_STATUSES = new Set([
  PASS_STATUS.RETURNED,
  PASS_STATUS.EXPIRED,
  PASS_STATUS.CANCELLED,
]);

function getQrCaption(pass, status) {
  if (status === PASS_STATUS.RETURNED) {
    return "Historical QR code. This pass has been returned and can no longer be scanned.";
  }
  if (status === PASS_STATUS.EXPIRED) {
    return "Historical QR code. This pass has expired and cannot be scanned.";
  }
  if (status === PASS_STATUS.CANCELLED) {
    return "Historical QR code. This pass was cancelled and cannot be scanned.";
  }
  return `Show this pass at the campus gate. Valid from ${formatDate(pass.validFrom)} until ${formatDate(pass.validTo)}.`;
}

export default function ViewPassModal({
  passId,
  fallbackPass = null,
  fallbackStudent = null,
  onClose,
}) {
  const { data, isLoading, isError, error, refetch } = usePassDetail(passId);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    setIsDownloading(false);
  }, [passId]);

  const pass = data?.pass || fallbackPass;
  const student = data?.student || fallbackStudent;
  const qrToken = data?.qrToken || "";
  const verification = data?.verification || null;

  const status = String(pass?.status || "").toUpperCase();
  const isInactive = INACTIVE_STATUSES.has(status);
  const displayName = student?.fullName || student?.name || "";
  const photoUrl = student?.photoUrl || student?.livePhoto?.url || "";
  const studentIdentifier =
    student?.enrollmentNumber || student?.studentId || student?.username || "—";
  const yearLabel = student?.year ? `Year ${student.year}` : "—";
  const roomLabel = [
    student?.hostelBlock || student?.hostelName,
    student?.roomNumber || student?.roomNo,
  ]
    .filter(Boolean)
    .join(" · ");
  const actualExit = pass?.actualOutAt || pass?.outAt;
  const actualEntry = pass?.actualInAt || pass?.returnedAt;

  const showAdditionalInfo = Boolean(
    verification?.exitedBy?.name ||
      verification?.enteredBy?.name ||
      pass?.isLate ||
      status === PASS_STATUS.RETURNED ||
      pass?.cancelledAt ||
      pass?.expiredAt ||
      verification?.profileVerificationStatus,
  );

  const errorMessage =
    error?.response?.data?.error?.message || "Could not load gate pass details.";

  async function handleDownload() {
    if (!pass || !qrToken) return;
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
    <Modal
      open={Boolean(passId)}
      title={pass?.passNumber ? `Gate pass · ${pass.passNumber}` : "Gate pass"}
      onClose={onClose}
      className="modal--wide view-pass-modal"
      preventBackdropClose={isLoading}
    >
      {isLoading ? (
        <div className="view-pass-state">
          <Loader label="Loading gate pass details..." />
          <div className="dialog-actions">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : isError ? (
        <div className="view-pass-state">
          <ErrorState message={errorMessage} onRetry={refetch} />
          <div className="dialog-actions">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : !pass ? (
        <div className="view-pass-state">
          <EmptyState
            title="Gate pass not found"
            description="Details for this gate pass are unavailable."
          />
          <div className="dialog-actions">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : (
        <div className="view-pass-content">
          <article className="pass-slip" aria-label="Gate pass slip">
            <header className="pass-slip-header">
              <div className="pass-slip-brand">
                <img
                  src={logoMarkUrl}
                  alt=""
                  className="pass-slip-logo"
                  width={44}
                  height={44}
                  aria-hidden="true"
                />
                <div>
                  <p className="pass-slip-title">SGPS — SVIT Gate Pass System</p>
                  <p className="pass-slip-number">{pass.passNumber || "Gate pass"}</p>
                </div>
              </div>
              <div className="view-pass-status-row">
                <StatusBadge status={pass.status} />
                {pass.isLate && <span className="view-pass-late-tag">Late return</span>}
              </div>
            </header>

            <div className="pass-slip-body">
              <div className="pass-slip-photo-wrap">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={`${displayName || "Student"} photo`}
                    className="pass-slip-photo"
                    width={120}
                    height={120}
                    decoding="async"
                  />
                ) : (
                  <div className="pass-slip-photo-placeholder" aria-hidden="true">
                    {getInitials(displayName) || "?"}
                  </div>
                )}
              </div>

              <dl className="pass-slip-details">
                <div className="pass-slip-row">
                  <dt>Name:</dt>
                  <dd>{displayName || "—"}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>PRN / ID:</dt>
                  <dd>{studentIdentifier}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Department:</dt>
                  <dd>{student?.department || "—"}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Class / Year:</dt>
                  <dd>{yearLabel}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Room:</dt>
                  <dd>{roomLabel || "—"}</dd>
                </div>
                {student?.phone && (
                  <div className="pass-slip-row">
                    <dt>Mobile:</dt>
                    <dd>{student.phone}</dd>
                  </div>
                )}
                <div className="pass-slip-row">
                  <dt>Destination:</dt>
                  <dd>{pass.destination || "—"}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Purpose:</dt>
                  <dd>{pass.purpose || pass.reason || "—"}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Status:</dt>
                  <dd>{pass.status || "—"}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Out:</dt>
                  <dd>{formatDate(pass.validFrom)}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Expected return:</dt>
                  <dd>{formatDate(pass.expectedReturnAt)}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Actual exit:</dt>
                  <dd>{formatDate(actualExit)}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Actual return:</dt>
                  <dd>{formatDate(actualEntry)}</dd>
                </div>
                <div className="pass-slip-row">
                  <dt>Valid until:</dt>
                  <dd>{formatDate(pass.validTo)}</dd>
                </div>
              </dl>
            </div>

            <div className="pass-slip-qr" aria-label="QR code">
              {qrToken ? (
                <>
                  <QrView value={qrToken} inactive={isInactive} />
                  <p className="muted qr-caption">{getQrCaption(pass, status)}</p>
                </>
              ) : (
                <QrView
                  value=""
                  emptyMessage="Original QR code is not available for this pass."
                />
              )}
            </div>

            {showAdditionalInfo && (
              <section
                className="pass-slip-verification"
                aria-label="Verification and status details"
              >
                <dl className="pass-details-grid">
                  {verification?.exitedBy?.name && (
                    <div className="pass-detail-item">
                      <dt>Exit confirmed by</dt>
                      <dd>{verification.exitedBy.name}</dd>
                    </div>
                  )}
                  {verification?.enteredBy?.name && (
                    <div className="pass-detail-item">
                      <dt>Entry confirmed by</dt>
                      <dd>{verification.enteredBy.name}</dd>
                    </div>
                  )}
                  {(pass.isLate || status === PASS_STATUS.RETURNED) && (
                    <div className="pass-detail-item">
                      <dt>Return timing</dt>
                      <dd>{pass.isLate ? "Late return" : "On time"}</dd>
                    </div>
                  )}
                  {pass.cancelledAt && (
                    <div className="pass-detail-item">
                      <dt>Cancelled at</dt>
                      <dd>{formatDate(pass.cancelledAt)}</dd>
                    </div>
                  )}
                  {pass.expiredAt && (
                    <div className="pass-detail-item">
                      <dt>Expired at</dt>
                      <dd>{formatDate(pass.expiredAt)}</dd>
                    </div>
                  )}
                  {verification?.profileVerificationStatus && (
                    <div className="pass-detail-item">
                      <dt>Profile verification</dt>
                      <dd>{verification.profileVerificationStatus}</dd>
                    </div>
                  )}
                </dl>
              </section>
            )}
          </article>

          <div className="dialog-actions">
            {qrToken && !isInactive && (
              <Button
                type="button"
                variant="secondary"
                onClick={handleDownload}
                disabled={isDownloading}
              >
                {isDownloading ? "Preparing download..." : "Download pass"}
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
