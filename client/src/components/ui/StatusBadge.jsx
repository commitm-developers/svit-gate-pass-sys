import { PASS_STATUS } from "../../constants/passStatus.js";

export default function StatusBadge({ status = PASS_STATUS.GENERATED }) {
  const normalized = String(status).toLowerCase().replaceAll(" ", "-");
  const label = normalized.replaceAll("-", " ").replace(/^./, (char) => char.toUpperCase());
  return <span className={`status-badge status-${normalized}`}>{label}</span>;
}
