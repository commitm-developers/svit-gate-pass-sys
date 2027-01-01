import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, LogOut, UserRoundCheck, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import ErrorState from "../../components/common/ErrorState.jsx";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import { ROUTES } from "../../constants/routes.js";
import { getStudents } from "../../features/admin/api.js";
import StudentList from "../../features/admin/components/StudentList.jsx";
import StudentProfileModal from "../../features/admin/components/StudentProfileModal.jsx";
import { exportGatePassesCsv } from "../../features/dashboard/api.js";
import PeriodTrendChart from "../../features/dashboard/components/PeriodTrendChart.jsx";
import StatCard from "../../features/dashboard/components/StatCard.jsx";
import { useAdminSummary } from "../../features/dashboard/hooks/useDashboardStats.js";

function getServerErrorMessage(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
}

export default function AdminDashboardPage() {
  const { data, isPending, isError, error, refetch } = useAdminSummary();
  const [isExporting, setIsExporting] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState(null);

  const {
    data: pendingData,
    isLoading: isPendingLoading,
    isError: isPendingError,
    refetch: refetchPending,
  } = useQuery({
    queryKey: ["admin", "students", { page: 1, limit: 10, verificationStatus: "PENDING" }],
    queryFn: () => getStudents({ page: 1, limit: 10, verificationStatus: "PENDING" }),
  });

  const pendingStudents = pendingData?.students || [];

  async function handleExportCsv() {
    setIsExporting(true);
    try {
      const { blob, filename } = await exportGatePassesCsv();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getServerErrorMessage(err, "Could not export gate passes CSV."));
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Admin dashboard"
        description="Overview of students, staff, and campus pass activity."
        actions={
          <Button
            type="button"
            variant="secondary"
            disabled={isExporting}
            onClick={handleExportCsv}
          >
            <Download size={16} />
            {isExporting ? "Exporting..." : "Export CSV"}
          </Button>
        }
      />
      {isPending && (
        <div className="stack" role="status">
          <span className="sr-only">Loading dashboard...</span>
          <div className="stats-grid">
            <Skeleton variant="card" height="104px" />
            <Skeleton variant="card" height="104px" />
            <Skeleton variant="card" height="104px" />
          </div>
          <Skeleton variant="card" height="200px" />
        </div>
      )}
      {isError && (
        <ErrorState
          message={getServerErrorMessage(error, "Dashboard could not be loaded.")}
          onRetry={() => refetch()}
        />
      )}
      {!isPending && !isError && data && (
        <>
          <div className="stats-grid">
            <StatCard
              label="Total strength"
              value={data.strength}
              icon={UsersRound}
              tone="purple"
            />
            <StatCard label="Present" value={data.present} icon={UserRoundCheck} tone="teal" />
            <StatCard
              label="Currently outside"
              value={data.currentlyOut}
              icon={LogOut}
              tone="peach"
            />
          </div>

          <section className="content-section">
            <h2>Passes by period</h2>
            <div className="stats-grid">
              <StatCard label="Today" value={data.periods.today} tone="purple" />
              <StatCard label="This week" value={data.periods.thisWeek} tone="teal" />
              <StatCard label="This month" value={data.periods.thisMonth} tone="sky" />
              <StatCard label="This year" value={data.periods.thisYear} tone="peach" />
            </div>
          </section>

          <section className="content-section card">
            <h2>Activity trend</h2>
            <PeriodTrendChart periods={data.periods} />
          </section>
        </>
      )}

      <section className="content-section">
        <div className="row-between section-head">
          <h2>Pending Profile Verifications</h2>
          <Link className="section-link" to={ROUTES.STUDENTS_VERIFY}>
            View all students
          </Link>
        </div>
        {isPendingLoading ? (
          <Skeleton variant="card" height="120px" />
        ) : isPendingError ? (
          <ErrorState
            message="Pending profile verifications could not be loaded."
            onRetry={refetchPending}
          />
        ) : (
          <StudentList students={pendingStudents} onSelect={setSelectedStudentId} />
        )}
      </section>

      <StudentProfileModal
        studentId={selectedStudentId}
        onClose={() => setSelectedStudentId(null)}
      />
    </>
  );
}
