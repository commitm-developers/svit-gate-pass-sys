import { Navigate } from "react-router-dom";
import ForgotPasswordForm from "../../features/auth/components/ForgotPasswordForm.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";

export default function ForgotPasswordPage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;
  return (
    <main className="auth-page">
      <section className="auth-card card">
        <a className="brand brand-auth" href="/">
          SVIT <span>Gate Pass</span>
        </a>
        <h1>Forgot your password?</h1>
        <p>Enter your email address and we will send you a password reset link.</p>
        <ForgotPasswordForm />
      </section>
    </main>
  );
}
