import { LogOut, QrCode, UserRoundCheck, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import ErrorState from "../../components/common/ErrorState.jsx";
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

export default function StaffDashboardPage() {
  const summaryQuery = useAdminSummary();
  const currentlyOutQuery = useCurrentlyOut();
  const summary = summaryQuery.data;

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
        <h2>Students currently out</h2>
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
          <OutNowTable rows={currentlyOutQuery.data?.students || []} />
        )}
      </section>
    </>
  );
}
