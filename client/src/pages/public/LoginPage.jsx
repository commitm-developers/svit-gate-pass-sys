import { Link, Navigate } from "react-router-dom";
import Logo from "../../components/ui/Logo.jsx";
import LoginForm from "../../features/auth/components/LoginForm.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { getHomeRoute } from "../../utils/routeForRole.js";

export default function LoginPage() {
  const { user } = useAuth();
  if (user) return <Navigate to={getHomeRoute(user.role)} replace />;
  return (
    <main className="auth-page">
      <section className="auth-card glass page-enter">
        <div className="auth-brand">
          <Link to="/" aria-label="SGPS - SVIT Gate Pass System">
            <Logo variant="full" size="md" surface="light" />
          </Link>
        </div>
        <h1>Welcome back</h1>
        <p>Sign in to manage your campus gate passes.</p>
        <LoginForm />
      </section>
    </main>
  );
}
