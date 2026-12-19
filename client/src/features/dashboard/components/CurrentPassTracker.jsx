import { Link } from "react-router-dom";
import EmptyState from "../../../components/common/EmptyState.jsx";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import { PASS_STATUS } from "../../../constants/passStatus.js";
import { ROUTES } from "../../../constants/routes.js";
import StatusProgress from "../../gatepass/components/StatusProgress.jsx";
import { formatDate } from "../../../utils/formatDate.js";

const ACTIVE_STATUSES = new Set([PASS_STATUS.GENERATED, PASS_STATUS.OUT, PASS_STATUS.OVERDUE]);

export function findCurrentPass(timeline = []) {
  return timeline.find((entry) => ACTIVE_STATUSES.has(entry.status)) || null;
}

export default function CurrentPassTracker({ entry }) {
  if (!entry) {
    return (
      <EmptyState
        title="No active pass right now"
        description="When you create a pass, its progress will show up here."
      />
    );
  }

  return (
    <article className="card-tint-lavender current-pass-tracker">
      <div className="row-between">
        <h3>{entry.passNumber || "Current pass"}</h3>
        <StatusBadge status={entry.status} />
      </div>
      <StatusProgress status={entry.status} />
      <dl className="tracker-meta-grid">
        {entry.purpose && (
          <div className="tracker-meta-item">
            <dt>Purpose</dt>
            <dd>{entry.purpose}</dd>
          </div>
        )}
        <div className="tracker-meta-item">
          <dt>Planned out</dt>
          <dd>{formatDate(entry.plannedOutAt)}</dd>
        </div>
        {entry.actualOutAt && (
          <div className="tracker-meta-item">
            <dt>Actual out</dt>
            <dd>{formatDate(entry.actualOutAt)}</dd>
          </div>
        )}
        <div className="tracker-meta-item">
          <dt>Expected return</dt>
          <dd>{formatDate(entry.expectedReturnAt)}</dd>
        </div>
        {entry.actualInAt && (
          <div className="tracker-meta-item">
            <dt>Actual in</dt>
            <dd>{formatDate(entry.actualInAt)}</dd>
          </div>
        )}
      </dl>
      <div className="tracker-footer">
        <Link className="button button-secondary" to={ROUTES.HISTORY}>
          View pass
        </Link>
      </div>
    </article>
  );
}
