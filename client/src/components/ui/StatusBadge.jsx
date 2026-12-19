import { PASS_STATUS } from "../../constants/passStatus.js";

/**
 * Status pill badge with a colored dot indicator and text label for gate pass states.
 *
 * @param {object} props
 * @param {string} [props.status=PASS_STATUS.GENERATED] - Pass status value.
 */
export default function StatusBadge({ status = PASS_STATUS.GENERATED }) {
  const normalized = String(status).toLowerCase().replaceAll(" ", "-");
  const label = normalized.replaceAll("-", " ").replace(/^./, (char) => char.toUpperCase());
  return (
    <span className={`status-badge status-${normalized}`}>
      <span className="status-badge-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
