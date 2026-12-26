import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import Logo from "../../components/ui/Logo.jsx";
import RegisterForm from "../../features/auth/components/RegisterForm.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { getHomeRoute } from "../../utils/routeForRole.js";

export default function RegisterPage() {
  const { user } = useAuth();
  const [isSigningUp, setIsSigningUp] = useState(false);

  if (user && !isSigningUp) return <Navigate to={getHomeRoute(user.role)} replace />;
  return (
    <main className="auth-page">
      <section className="auth-card glass page-enter">
        <div className="auth-brand">
          <Link to="/" aria-label="SGPS - SVIT Gate Pass System">
            <Logo variant="full" size="md" surface="light" />
          </Link>
        </div>
        <h1>Create your account</h1>
        <p>Register as a student to request and track gate passes.</p>
        <RegisterForm onSigningUpChange={setIsSigningUp} />
      </section>
    </main>
  );
}
