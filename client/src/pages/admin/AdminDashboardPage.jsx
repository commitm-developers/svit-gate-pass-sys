import { LogOut, UserRoundCheck, UsersRound } from "lucide-react";
import ErrorState from "../../components/common/ErrorState.jsx";
import Loader from "../../components/ui/Loader.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import PeriodTrendChart from "../../features/dashboard/components/PeriodTrendChart.jsx";
import StatCard from "../../features/dashboard/components/StatCard.jsx";
import { useAdminSummary } from "../../features/dashboard/hooks/useDashboardStats.js";

function getServerErrorMessage(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
}

export default function AdminDashboardPage() {
  const { data, isPending, isError, error, refetch } = useAdminSummary();

  return (
    <>
      <PageHeader
        title="Admin dashboard"
        description="Overview of students, staff, and campus pass activity."
      />
      {isPending && <Loader label="Loading dashboard..." />}
      {isError && (
        <ErrorState
          message={getServerErrorMessage(error, "Dashboard could not be loaded.")}
          onRetry={() => refetch()}
        />
      )}
      {!isPending && !isError && data && (
        <>
          <div className="stats-grid">
            <StatCard label="Total strength" value={data.strength} icon={UsersRound} />
            <StatCard label="Present" value={data.present} icon={UserRoundCheck} />
            <StatCard label="Currently outside" value={data.currentlyOut} icon={LogOut} />
          </div>

          <section className="content-section">
            <h2>Passes by period</h2>
            <div className="stats-grid">
              <StatCard label="Today" value={data.periods.today} />
              <StatCard label="This week" value={data.periods.thisWeek} />
              <StatCard label="This month" value={data.periods.thisMonth} />
              <StatCard label="This year" value={data.periods.thisYear} />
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
