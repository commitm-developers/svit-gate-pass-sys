import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ErrorState from "../../components/common/ErrorState.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import Input from "../../components/ui/Input.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import { getStudents } from "../../features/admin/api.js";
import StudentList from "../../features/admin/components/StudentList.jsx";
import StudentProfileModal from "../../features/admin/components/StudentProfileModal.jsx";

export default function StudentsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [selectedStudentId, setSelectedStudentId] = useState(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "students", { page, search, verificationStatus }],
    queryFn: () => getStudents({ page, limit: 20, search, verificationStatus }),
  });

  function handleSearchSubmit(event) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  const students = data?.students || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <>
      <PageHeader
        title="Students"
        description="Search students by name, username, or room and review their profiles."
      />

      <div
        className="admin-filter-tabs content-section"
        role="tablist"
        aria-label="Filter students by status"
      >
        {[
          { label: "Pending", value: "PENDING" },
          { label: "Approved", value: "VERIFIED" },
          { label: "Rejected", value: "REJECTED" },
          { label: "All", value: "" },
        ].map((tab) => (
          <Button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={verificationStatus === tab.value}
            variant={verificationStatus === tab.value ? "primary" : "secondary"}
            onClick={() => {
              setVerificationStatus(tab.value);
              setPage(1);
            }}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <form
        className="inline-form glass filter-panel content-section"
        onSubmit={handleSearchSubmit}
      >
        <Input
          label="Search students"
          name="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Name, username, or room number"
        />
        <Button type="submit">Search</Button>
      </form>

      {isLoading ? (
        <div className="stack content-section" role="status">
          <span className="sr-only">Loading students...</span>
          <Skeleton variant="card" height="180px" />
        </div>
      ) : isError ? (
        <ErrorState message="Student list could not be loaded." onRetry={refetch} />
      ) : (
        <>
          <StudentList students={students} onSelect={setSelectedStudentId} />
          {pagination.totalPages > 1 && (
            <div className="pagination-row">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} students)
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <StudentProfileModal
        studentId={selectedStudentId}
        onClose={() => setSelectedStudentId(null)}
      />
    </>
  );
}
