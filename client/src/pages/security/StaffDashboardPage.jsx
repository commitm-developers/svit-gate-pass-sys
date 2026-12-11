import { useState } from "react";
import { LogOut, QrCode, UserRoundCheck, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import ErrorState from "../../components/common/ErrorState.jsx";
import Input from "../../components/ui/Input.jsx";
import Loader from "../../components/ui/Loader.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import { ROUTES } from "../../constants/routes.js";
import OutNowTable from "../../features/dashboard/components/OutNowTable.jsx";
import StatCard from "../../features/dashboard/components/StatCard.jsx";
import {
  useAdminSummary,
  useCurrentlyOut,
} from "../../features/dashboard/hooks/useDashboardStats.js";

function getServerErrorMessage(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
}

export function filterStudentsOut(students = [], query = "") {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return students;

  return students.filter((student) =>
    [student.studentName, student.username, student.hostelBlock, student.roomNumber]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(normalized)),
  );
}

export default function StaffDashboardPage() {
  const summaryQuery = useAdminSummary();
  const currentlyOutQuery = useCurrentlyOut();
  const summary = summaryQuery.data;
  const [search, setSearch] = useState("");

  const students = currentlyOutQuery.data?.students || [];
  const visibleStudents = filterStudentsOut(students, search);
  const isRefreshing = currentlyOutQuery.isFetching && !currentlyOutQuery.isPending;

  return (
    <>
      <PageHeader
        title="Security dashboard"
        description="Monitor active gate passes and student movement."
      />
      <Link to={ROUTES.SCANNER} className="button button-primary scan-cta">
        <QrCode size={22} aria-hidden="true" /> Scan QR
      </Link>

      {summaryQuery.isPending && <Loader label="Loading dashboard..." />}
      {summaryQuery.isError && (
        <ErrorState
          message={getServerErrorMessage(summaryQuery.error, "Dashboard could not be loaded.")}
          onRetry={() => summaryQuery.refetch()}
        />
      )}
      {!summaryQuery.isPending && !summaryQuery.isError && summary && (
        <div className="stats-grid">
          <StatCard label="Total strength" value={summary.strength} icon={UsersRound} />
          <StatCard label="Present" value={summary.present} icon={UserRoundCheck} />
          <StatCard label="Currently outside" value={summary.currentlyOut} icon={LogOut} />
        </div>
      )}

      <section className="content-section">
        <div className="row-between">
          <h2>Students currently out</h2>
          {isRefreshing && (
            <span className="refresh-note" role="status">
              Refreshing…
            </span>
          )}
        </div>
        <div className="out-search">
          <Input
            label="Search by name or room"
            placeholder="e.g. Meera or 315"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {currentlyOutQuery.isPending && <Loader label="Loading students out..." />}
        {currentlyOutQuery.isError && (
          <ErrorState
            message={getServerErrorMessage(
              currentlyOutQuery.error,
              "Students currently out could not be loaded.",
            )}
            onRetry={() => currentlyOutQuery.refetch()}
          />
        )}
        {!currentlyOutQuery.isPending && !currentlyOutQuery.isError && (
          <OutNowTable
            rows={visibleStudents}
            emptyTitle={
              search.trim() ? "No students match your search" : "No students currently out"
            }
          />
        )}
      </section>
    </>
  );
}
