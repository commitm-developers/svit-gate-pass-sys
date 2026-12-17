import { Link, Navigate } from "react-router-dom";
import Logo from "../../components/ui/Logo.jsx";
import ForgotPasswordForm from "../../features/auth/components/ForgotPasswordForm.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";

export default function ForgotPasswordPage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;
  return (
    <main className="auth-page">
      <section className="auth-card glass page-enter">
        <div className="auth-brand">
          <Link to="/" aria-label="SGPS - SVIT Gate Pass System">
            <Logo variant="full" size="md" surface="light" />
          </Link>
        </div>
        <h1>Forgot your password?</h1>
        <p>Enter your email address and we will send you a password reset link.</p>
        <ForgotPasswordForm />
      </section>
    </main>
  );
}
