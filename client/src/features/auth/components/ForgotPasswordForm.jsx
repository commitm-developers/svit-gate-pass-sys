import { useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ROUTES } from "../../../constants/routes.js";
import { isValidEmail } from "../../../utils/validators.js";
import * as authApi from "../api.js";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setFieldError("Email is required");
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      setFieldError("Please provide a valid email address");
      return;
    }

    setFieldError("");
    setServerError("");
    setSuccessMessage("");
    setIsSubmitting(true);
    try {
      const data = await authApi.forgotPassword(normalizedEmail);
      const message =
        data?.message ||
        "If an account with that email exists, a password reset link has been sent.";
      setSuccessMessage(message);
    } catch (error) {
      const status = error?.response?.status;
      const message =
        status >= 500
          ? "Unable to process your request. Please try again."
          : error?.response?.data?.error?.message ||
            "Unable to process your request. Please try again.";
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
      {successMessage ? (
        <div className="success-banner" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      ) : null}
      <Input
        label="Email address"
        type="email"
        autoComplete="email"
        required
        value={email}
        error={fieldError}
        onChange={(event) => {
          setEmail(event.target.value);
          if (fieldError) setFieldError("");
          if (serverError) setServerError("");
        }}
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Sending reset link..." : "Send reset link"}
      </Button>
      <p className="form-note">
        Remembered your password? <Link to={ROUTES.LOGIN}>Back to sign in</Link>
      </p>
    </form>
  );
}
