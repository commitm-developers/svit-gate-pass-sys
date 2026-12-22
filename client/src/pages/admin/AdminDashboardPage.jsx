import { useState } from "react";
import { Download, LogOut, UserRoundCheck, UsersRound } from "lucide-react";
import { toast } from "sonner";
import ErrorState from "../../components/common/ErrorState.jsx";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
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
    </>
  );
}
