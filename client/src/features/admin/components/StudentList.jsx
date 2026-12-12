import EmptyState from "../../../components/common/EmptyState.jsx";
import Button from "../../../components/ui/Button.jsx";
import Table from "../../../components/ui/Table.jsx";

function verificationBadge(status) {
  if (status === "VERIFIED") {
    return <span className="badge badge-complete">VERIFIED</span>;
  }
  if (status === "REJECTED") {
    return <span className="badge badge-rejected">REJECTED</span>;
  }
  return <span className="badge badge-incomplete">PENDING</span>;
}

export default function StudentList({ students = [], onSelect }) {
  if (!students.length) return <EmptyState title="No students found" />;
  return (
    <Table
      headers={["Name", "Username", "Room", "Profile", "Verification", "Action"]}
      rows={students.map((student) => [
        student.fullName || student.name || "—",
        student.username ? `@${student.username}` : "—",
        [student.hostelBlock, student.roomNumber].filter(Boolean).join(" · ") || "—",
        student.isComplete ? "Complete" : "Incomplete",
        verificationBadge(student.verificationStatus),
        <Button
          key={student.id}
          type="button"
          variant="secondary"
          onClick={() => onSelect?.(student.id)}
        >
          View profile
        </Button>,
      ])}
    />
  );
}
