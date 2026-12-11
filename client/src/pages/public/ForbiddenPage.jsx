import { Link } from "react-router-dom";
import PageHeader from "../../components/layout/PageHeader.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { getHomeRoute } from "../../utils/routeForRole.js";

export default function ForbiddenPage() {
  const { user } = useAuth();

  return (
    <main>
      <PageHeader title="Access denied" description="403 — your role cannot access this page." />
      <p>
        <Link className="button button-primary" to={getHomeRoute(user?.role)}>
          Go to your dashboard
        </Link>
      </p>
    </main>
  );
}
