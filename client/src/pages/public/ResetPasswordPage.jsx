import { Navigate } from "react-router-dom";
import ResetPasswordForm from "../../features/auth/components/ResetPasswordForm.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";

export default function ResetPasswordPage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;
  return (
    <main className="auth-page">
      <section className="auth-card card">
        <h1>Reset your password</h1>
        <p>Choose a new password for your SGPS (SVIT Gate Pass System) account.</p>
        <ResetPasswordForm />
      </section>
    </main>
  );
}
