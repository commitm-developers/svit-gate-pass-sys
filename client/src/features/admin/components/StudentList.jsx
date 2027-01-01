import { useState } from "react";
import { ChevronDown } from "lucide-react";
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
  const [expandedId, setExpandedId] = useState(null);

  if (!students.length) return <EmptyState title="No students found" />;

  return (
    <>
      <div className="desktop-only-table">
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
      </div>

      <div className="mobile-accordion-list">
        {students.map((student) => {
          const isOpen = expandedId === student.id;
          const displayName = student.fullName || student.name || "—";
          const roomLabel =
            [student.hostelBlock, student.roomNumber].filter(Boolean).join(" · ") || "—";
          return (
            <div key={student.id} className="mobile-accordion-item" data-open={isOpen}>
              <button
                type="button"
                className="mobile-accordion-summary"
                aria-expanded={isOpen}
                onClick={() => setExpandedId(isOpen ? null : student.id)}
              >
                <div className="mobile-accordion-title">
                  <strong>{displayName}</strong>
                  <span>{student.username ? `@${student.username}` : "—"}</span>
                </div>
                <div className="mobile-accordion-meta">
                  {verificationBadge(student.verificationStatus)}
                  <ChevronDown size={18} className="mobile-accordion-chevron" aria-hidden="true" />
                </div>
              </button>

              {isOpen && (
                <div className="mobile-accordion-body">
                  <div className="mobile-accordion-grid">
                    <p>
                      <strong>Room:</strong> {roomLabel}
                    </p>
                    <p>
                      <strong>Profile:</strong> {student.isComplete ? "Complete" : "Incomplete"}
                    </p>
                  </div>
                  <Button type="button" variant="secondary" onClick={() => onSelect?.(student.id)}>
                    View profile
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
