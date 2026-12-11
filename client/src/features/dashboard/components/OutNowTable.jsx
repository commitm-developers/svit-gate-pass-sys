import EmptyState from "../../../components/common/EmptyState.jsx";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import Table from "../../../components/ui/Table.jsx";
import { PASS_STATUS } from "../../../constants/passStatus.js";
import { formatDate } from "../../../utils/formatDate.js";

export default function OutNowTable({ rows = [], emptyTitle = "No students currently out" }) {
  if (!rows.length) return <EmptyState title={emptyTitle} />;

  return (
    <Table
      headers={["Student", "Pass", "Status", "Expected return"]}
      rows={rows.map((row) => [
        row.studentName || row.name || "—",
        row.passNumber || row.passCode || "—",
        <StatusBadge key="status" status={row.status} />,
        row.expectedReturnAt ? formatDate(row.expectedReturnAt) : row.expectedReturn || "—",
      ])}
      rowClassNames={rows.map((row) =>
        row.status === PASS_STATUS.OVERDUE ? "row-overdue" : undefined,
      )}
    />
  );
}
