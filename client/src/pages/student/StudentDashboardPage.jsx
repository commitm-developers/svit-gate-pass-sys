import { useContext } from "react";
import { ArrowUpRight, CalendarDays, CalendarRange, Clock3, FileCheck2 } from "lucide-react";
import { Link } from "react-router-dom";
import ErrorState from "../../components/common/ErrorState.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import { ROUTES } from "../../constants/routes.js";
import { AuthContext } from "../../features/auth/AuthContext.jsx";
import CurrentPassTracker, {
  findCurrentPass,
} from "../../features/dashboard/components/CurrentPassTracker.jsx";
import MonthlyChart from "../../features/dashboard/components/MonthlyChart.jsx";
import StatCard from "../../features/dashboard/components/StatCard.jsx";
import TimelineChart from "../../features/dashboard/components/TimelineChart.jsx";
import WeeklyChart from "../../features/dashboard/components/WeeklyChart.jsx";
import { useDashboardStats } from "../../features/dashboard/hooks/useDashboardStats.js";
import PassHistory from "../../features/gatepass/components/PassHistory.jsx";
import { useProfile } from "../../features/profile/hooks/useProfile.js";

function getServerErrorMessage(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
}

function OnTimeRing({ total, late }) {
  const onTime = Math.max(total - (late || 0), 0);
  const pct = total > 0 ? Math.round((onTime / total) * 100) : 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <article className="card-tint-mint ontime-ring-card">
      <div className="ontime-ring-visual" aria-hidden="true">
        <svg width="88" height="88" viewBox="0 0 88 88">
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="rgba(108, 50, 225, 0.14)"
            strokeWidth="8"
          />
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="url(#sgpsRingGrad)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 44 44)"
          />
          <defs>
            <linearGradient id="sgpsRingGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6C32E1" />
              <stop offset="100%" stopColor="#14B8A6" />
            </linearGradient>
          </defs>
        </svg>
        <span className="ontime-ring-pct">{pct}%</span>
      </div>
      <div>
        <p className="ontime-ring-label">On-time returns</p>
        <strong className="ontime-ring-value">
          {onTime} / {total}
        </strong>
        <p className="ontime-ring-sub">Passes returned before deadline</p>
      </div>
    </article>
  );
}

export default function StudentDashboardPage() {
  const auth = useContext(AuthContext);
  const user = auth?.user;
  const { data, isPending, isError, error, refetch } = useDashboardStats();
  const { data: profileData } = useProfile();
  const profile = profileData?.profile;

  const isProfileIncomplete = Boolean(profile && !profile.isComplete);
  const isProfilePending = Boolean(
    profile && profile.isComplete && profile.verificationStatus === "PENDING",
  );
  const isProfileRejected = Boolean(profile && profile.verificationStatus === "REJECTED");
  const isPassBlocked = isProfileIncomplete || isProfilePending || isProfileRejected;

  const totals = data?.totals;
  const currentPass = findCurrentPass(data?.timeline);
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <>
      <section className="greeting-banner card-tint-lavender">
        <PageHeader
          title={firstName ? `Hi, ${firstName}` : "Student dashboard"}
          description="Manage your gate pass requests, active pass status, and outing history."
          actions={
            isPassBlocked ? (
              isProfilePending ? (
                <button type="button" className="button button-primary" disabled>
                  Request a pass
                </button>
              ) : (
                <Link className="button button-secondary" to={ROUTES.PROFILE}>
                  {isProfileRejected ? "Resubmit profile" : "Complete profile"}
                </Link>
              )
            ) : (
              <Link className="button button-primary" to={ROUTES.CREATE_PASS}>
                Request a pass
              </Link>
            )
          }
        />
      </section>
      {isProfileIncomplete && (
        <section className="card content-section" role="alert">
          <p className="field-error">
            Your profile is incomplete. <Link to={ROUTES.PROFILE}>Complete your profile</Link> to
            submit it for admin verification.
          </p>
        </section>
      )}
      {isProfilePending && (
        <section className="card content-section" role="status">
          <p className="field-error">
            {profile.verificationRequestedAt ? (
              "Your profile has been sent to the admin for verification. You can request a gate pass once it is verified."
            ) : (
              <>
                Your profile is 100% complete. Once the admin verifies your profile, you will be
                able to request a gate pass.{" "}
                <Link to={ROUTES.PROFILE}>Submit for verification</Link>.
              </>
            )}
          </p>
        </section>
      )}
      {isProfileRejected && (
        <section className="card content-section" role="alert">
          <p className="field-error">
            Your profile was rejected by an admin
            {profile.verificationRemarks ? `: ${profile.verificationRemarks}. ` : ". "}
            <Link to={ROUTES.PROFILE}>Edit and resubmit your profile</Link> for verification.
          </p>
        </section>
      )}
      {isPending && (
        <div className="stack" role="status">
          <span className="sr-only">Loading dashboard...</span>
          <div className="stats-grid">
            <Skeleton variant="card" height="104px" />
            <Skeleton variant="card" height="104px" />
            <Skeleton variant="card" height="104px" />
            <Skeleton variant="card" height="104px" />
          </div>
          <Skeleton variant="card" height="180px" />
        </div>
      )}
      {isError && (
        <ErrorState
          message={getServerErrorMessage(error, "Dashboard could not be loaded.")}
          onRetry={() => refetch()}
        />
      )}
      {!isPending && !isError && totals && (
        <>
          <div className="stats-grid">
            <StatCard label="Total passes" value={totals.allTime} icon={FileCheck2} tone="purple" />
            <StatCard label="This week" value={totals.thisWeek} icon={CalendarDays} tone="teal" />
            <StatCard label="This month" value={totals.thisMonth} icon={CalendarRange} tone="sky" />
            <StatCard label="Late returns" value={totals.lateReturns} icon={Clock3} tone="peach" />
          </div>

          <section className="content-section dashboard-highlight-grid">
            <div className="dashboard-highlight-main">
              <h2>Current pass tracker</h2>
              <CurrentPassTracker entry={currentPass} />
            </div>
            {totals.allTime > 0 && (
              <div className="dashboard-highlight-side">
                <h2>Punctuality</h2>
                <OnTimeRing total={totals.allTime} late={totals.lateReturns} />
              </div>
            )}
          </section>

          <div className="dashboard-charts-grid content-section">
            <section className="card">
              <h2>Weekly activity</h2>
              <WeeklyChart series={data.weeklySeries} />
            </section>

            <section className="card">
              <h2>Monthly activity</h2>
              <MonthlyChart series={data.monthlySeries} />
            </section>
          </div>

          <section className="content-section card">
            <h2>Outing timeline</h2>
            <TimelineChart timeline={data.timeline} />
          </section>
        </>
      )}
      <section className="content-section">
        <div className="row-between section-head">
          <h2>Recent passes</h2>
          <Link className="section-link" to={ROUTES.HISTORY}>
            View history <ArrowUpRight size={15} />
          </Link>
        </div>
        <PassHistory />
      </section>
    </>
  );
}
