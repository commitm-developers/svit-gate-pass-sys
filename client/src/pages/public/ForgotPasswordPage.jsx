import { Link } from "react-router-dom";
import Logo from "../../components/ui/Logo.jsx";
import ForgotPasswordForm from "../../features/auth/components/ForgotPasswordForm.jsx";

export default function ForgotPasswordPage() {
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
