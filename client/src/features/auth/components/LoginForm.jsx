import { useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "../hooks/useAuth.js";
import { ROUTES } from "../../../constants/routes.js";
import { getHomeRoute } from "../../../utils/routeForRole.js";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";

function getLoginErrorMessage(error) {
  const status = error?.response?.status;
  if (status >= 500) {
    return "Unable to sign in. Please try again.";
  }

  const serverMessage = error?.response?.data?.error?.message;
  if (serverMessage) {
    return serverMessage;
  }

  if (status === 401) {
    return "Incorrect username/email or password. Please try again.";
  }
  if (status === 403) {
    return "Your account is inactive. Please contact an administrator.";
  }
  if (status === 429) {
    return "Too many login attempts. Please try again later.";
  }

  return "Unable to sign in. Please try again.";
}

export default function LoginForm() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ identifier: "", password: "" });
  const [errorMessage, setErrorMessage] = useState("");
  const [showVerifyLink, setShowVerifyLink] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const statusMessage = location.state?.message || "";

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setShowVerifyLink(false);
    setIsSubmitting(true);
    try {
      const user = await signIn(form);
      navigate(getHomeRoute(user.role), { replace: true });
    } catch (error) {
      const message = getLoginErrorMessage(error);
      const isEmailNotVerified =
        import.meta.env.VITE_ENABLE_EMAIL_OTP !== "false" &&
        error?.response?.data?.error?.code === "EMAIL_NOT_VERIFIED";
      setErrorMessage(message);
      setShowVerifyLink(isEmailNotVerified);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit}>
      {statusMessage && !errorMessage ? (
        <div className="status-banner success-banner" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      ) : null}
      {errorMessage ? (
        <div className="error-state error-banner" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>
            {errorMessage}
            {showVerifyLink ? (
              <>
                {" "}
                <Link
                  to={ROUTES.VERIFY_EMAIL}
                  state={
                    form.identifier.includes("@")
                      ? { email: form.identifier.trim().toLowerCase() }
                      : undefined
                  }
                >
                  Verify your email
                </Link>
              </>
            ) : null}
          </span>
        </div>
      ) : null}
      <Input
        label="Username or email"
        type="text"
        autoComplete="username"
        required
        value={form.identifier}
        onChange={(event) => setForm({ ...form, identifier: event.target.value })}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={form.password}
        onChange={(event) => setForm({ ...form, password: event.target.value })}
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>
      <p className="form-note">
        <Link to={ROUTES.FORGOT_PASSWORD}>Forgot password?</Link>
      </p>
      <p className="form-note">
        New to SGPS? <Link to="/register">Create an account</Link>
      </p>
    </form>
  );
}
