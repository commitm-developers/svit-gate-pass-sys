import { ArrowUpRight, CalendarDays, CalendarRange, Clock3, FileCheck2 } from "lucide-react";
import { Link } from "react-router-dom";
import ErrorState from "../../components/common/ErrorState.jsx";
import Loader from "../../components/ui/Loader.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import { ROUTES } from "../../constants/routes.js";
import CurrentPassTracker, {
  findCurrentPass,
} from "../../features/dashboard/components/CurrentPassTracker.jsx";
import MonthlyChart from "../../features/dashboard/components/MonthlyChart.jsx";
import StatCard from "../../features/dashboard/components/StatCard.jsx";
import TimelineChart from "../../features/dashboard/components/TimelineChart.jsx";
import WeeklyChart from "../../features/dashboard/components/WeeklyChart.jsx";
import { useDashboardStats } from "../../features/dashboard/hooks/useDashboardStats.js";
import PassHistory from "../../features/gatepass/components/PassHistory.jsx";

function getServerErrorMessage(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
}

export default function StudentDashboardPage() {
  const { data, isPending, isError, error, refetch } = useDashboardStats();

  const totals = data?.totals;
  const currentPass = findCurrentPass(data?.timeline);

  return (
    <>
      <PageHeader
        title="Student dashboard"
        description="Manage your gate pass requests and profile."
      />
      {isPending && <Loader label="Loading dashboard..." />}
      {isError && (
        <ErrorState
          message={getServerErrorMessage(error, "Dashboard could not be loaded.")}
          onRetry={() => refetch()}
        />
      )}
      {!isPending && !isError && totals && (
        <>
          <div className="stats-grid">
            <StatCard label="Total passes" value={totals.allTime} icon={FileCheck2} />
            <StatCard label="This week" value={totals.thisWeek} icon={CalendarDays} />
            <StatCard label="This month" value={totals.thisMonth} icon={CalendarRange} />
            <StatCard label="Late returns" value={totals.lateReturns} icon={Clock3} />
          </div>

          <section className="content-section">
            <h2>Current pass tracker</h2>
            <CurrentPassTracker entry={currentPass} />
          </section>

          <section className="content-section card">
            <h2>Weekly activity</h2>
            <WeeklyChart series={data.weeklySeries} />
          </section>

          <section className="content-section card">
            <h2>Monthly activity</h2>
            <MonthlyChart series={data.monthlySeries} />
          </section>

          <section className="content-section card">
            <h2>Outing timeline</h2>
            <TimelineChart timeline={data.timeline} />
          </section>
        </>
      )}
      <section className="content-section">
        <div className="row-between">
          <h2>Recent passes</h2>
          <Link to={ROUTES.HISTORY}>
            View history <ArrowUpRight size={15} />
          </Link>
        </div>
        <PassHistory />
      </section>
    </>
  );
}
