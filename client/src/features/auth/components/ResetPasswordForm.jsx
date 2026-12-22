import { useContext, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ROUTES } from "../../../constants/routes.js";
import { AuthContext } from "../AuthContext.jsx";
import * as authApi from "../api.js";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";

const PASSWORD_LETTER_PATTERN = /[A-Za-z]/;
const PASSWORD_NUMBER_PATTERN = /[0-9]/;
const MAX_BCRYPT_PASSWORD_BYTES = 72;

function validateResetFields(password, confirmPassword) {
  const errors = {};
  if (!password) {
    errors.password = "Password is required";
  } else if (password.length < 8 || password.length > 15) {
    errors.password = "Password must be 8–15 characters";
  } else if (new TextEncoder().encode(password).length > MAX_BCRYPT_PASSWORD_BYTES) {
    errors.password = `Password must be at most ${MAX_BCRYPT_PASSWORD_BYTES} bytes`;
  } else if (!PASSWORD_LETTER_PATTERN.test(password) || !PASSWORD_NUMBER_PATTERN.test(password)) {
    errors.password = "Password must contain at least one letter and one number";
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Please confirm your password";
  } else if (confirmPassword !== password) {
    errors.confirmPassword = "Passwords do not match";
  }

  return errors;
}

export default function ResetPasswordForm() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const auth = useContext(AuthContext);
  const [token] = useState(() => searchParams.get("token")?.trim() || "");

  // Strip the raw reset token from the URL bar/history after reading it into state.
  useEffect(() => {
    if (!searchParams.has("token")) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("token");
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!token) {
    return (
      <div className="form-stack">
        <div className="error-state error-banner" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>Password reset link is invalid or missing a token.</span>
        </div>
        <p className="form-note">
          <Link to={ROUTES.FORGOT_PASSWORD}>Request a new reset link</Link>
        </p>
      </div>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = validateResetFields(password, confirmPassword);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setServerError("");
      return;
    }

    setFieldErrors({});
    setServerError("");
    setIsSubmitting(true);
    try {
      const data = await authApi.resetPassword({ token, password });
      if (auth?.user) {
        await auth.logout();
      }
      toast.success(data?.message || "Password has been reset successfully.");
      navigate(ROUTES.LOGIN, { replace: true });
    } catch (error) {
      const status = error?.response?.status;
      const message =
        status >= 500
          ? "Unable to reset your password. Please try again."
          : error?.response?.data?.error?.message || "Invalid or expired password reset token.";
      setServerError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      {serverError ? (
        <div className="error-state error-banner" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={15}
        value={password}
        error={fieldErrors.password}
        onChange={(event) => {
          setPassword(event.target.value);
          if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: "" }));
          if (serverError) setServerError("");
        }}
      />
      <Input
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        required
        value={confirmPassword}
        error={fieldErrors.confirmPassword}
        onChange={(event) => {
          setConfirmPassword(event.target.value);
          if (fieldErrors.confirmPassword) {
            setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
          }
          if (serverError) setServerError("");
        }}
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Resetting password..." : "Reset password"}
      </Button>
      <p className="form-note">
        <Link to={ROUTES.FORGOT_PASSWORD}>Request a new reset link</Link>
      </p>
    </form>
  );
}
