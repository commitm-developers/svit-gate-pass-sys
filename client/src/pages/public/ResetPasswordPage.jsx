import { Link } from "react-router-dom";
import Logo from "../../components/ui/Logo.jsx";
import ResetPasswordForm from "../../features/auth/components/ResetPasswordForm.jsx";

export default function ResetPasswordPage() {
  return (
    <main className="auth-page">
      <section className="auth-card glass page-enter">
        <div className="auth-brand">
          <Link to="/" aria-label="SGPS - SVIT Gate Pass System">
            <Logo variant="full" size="md" surface="light" />
          </Link>
        </div>
        <h1>Reset your password</h1>
        <p>Choose a new password for your SGPS (SVIT Gate Pass System) account.</p>
        <ResetPasswordForm />
      </section>
    </main>
  );
}
