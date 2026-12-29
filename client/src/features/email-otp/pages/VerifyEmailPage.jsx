import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Logo from "../../../components/ui/Logo.jsx";
import { ROUTES } from "../../../constants/routes.js";
import { isValidEmail } from "../../../utils/validators.js";
import { sendOtp, verifyOtp } from "../api.js";

export const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_PATTERN = /^\d{6}$/;

export function maskEmail(value) {
  const email = String(value || "").trim();
  const atIndex = email.indexOf("@");
  if (atIndex <= 0) return email;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex);

  if (local.length <= 3) {
    return `${local[0]}***${domain}`;
  }
  if (local.length <= 7) {
    return `${local.slice(0, 2)}${"*".repeat(local.length - 3)}${local.slice(-1)}${domain}`;
  }
  return `${local.slice(0, 4)}${"*".repeat(local.length - 7)}${local.slice(-3)}${domain}`;
}

function extractErrorMessage(error, fallback) {
  const apiMessage = error?.response?.data?.error?.message;
  if (apiMessage) return apiMessage;
  if (error?.response?.status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return fallback;
}

export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialEmail = (location.state?.email || searchParams.get("email") || "")
    .trim()
    .toLowerCase();
  const startWithCooldown = Boolean(location.state?.fromRegister && initialEmail);

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [emailError, setEmailError] = useState("");
  const [otpError, setOtpError] = useState("");
  const [serverError, setServerError] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(startWithCooldown ? OTP_RESEND_COOLDOWN_SECONDS : 0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleVerify(event) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedOtp = otp.trim();

    let hasError = false;
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      setEmailError("Please provide a valid email address");
      hasError = true;
    } else {
      setEmailError("");
    }

    if (!OTP_PATTERN.test(normalizedOtp)) {
      setOtpError("Please enter the 6-digit verification code");
      hasError = true;
    } else {
      setOtpError("");
    }

    if (hasError) {
      setServerError("");
      return;
    }

    setServerError("");
    setResendMessage("");
    setIsVerifying(true);
    try {
      const data = await verifyOtp({ email: normalizedEmail, otp: normalizedOtp });
      const successMessage = data?.message || "Email verified! You can now log in.";
      toast.success(successMessage);
      navigate(ROUTES.LOGIN, { replace: true, state: { message: successMessage } });
    } catch (error) {
      const message = extractErrorMessage(
        error,
        "Unable to verify your email. Please check the code and try again.",
      );
      setServerError(message);
      toast.error(message);
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleResend() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      setEmailError("Please provide a valid email address");
      return;
    }

    setEmailError("");
    setServerError("");
    setResendMessage("");
    setIsResending(true);
    try {
      const data = await sendOtp(normalizedEmail);
      const message = data?.message || "A new verification code has been sent to your email.";
      setResendMessage(message);
      setCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      toast.success(message);
    } catch (error) {
      const message = extractErrorMessage(error, "Unable to resend OTP. Please try again.");
      setServerError(message);
      toast.error(message);
    } finally {
      setIsResending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card glass page-enter">
        <div className="auth-brand">
          <Link to="/" aria-label="SGPS - SVIT Gate Pass System">
            <Logo variant="full" size="md" surface="light" />
          </Link>
        </div>
        <h1>Verify your email</h1>
        <p>
          Enter the 6-digit verification code sent to{" "}
          {email ? <strong>{maskEmail(email)}</strong> : "your email address"}.
        </p>

        <form className="form-stack" onSubmit={handleVerify} noValidate>
          {serverError ? (
            <div className="error-state error-banner" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          ) : null}

          {resendMessage ? (
            <div className="status-banner success-banner" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{resendMessage}</span>
            </div>
          ) : null}

          {!initialEmail ? (
            <Input
              label="Email address"
              type="email"
              required
              autoComplete="email"
              value={email}
              error={emailError}
              onChange={(event) => {
                setEmail(event.target.value);
                if (emailError) setEmailError("");
                if (serverError) setServerError("");
              }}
            />
          ) : null}

          <Input
            label="Verification code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            maxLength={6}
            required
            value={otp}
            error={otpError}
            onChange={(event) => {
              setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
              if (otpError) setOtpError("");
              if (serverError) setServerError("");
            }}
          />

          <Button type="submit" disabled={isVerifying}>
            {isVerifying ? "Verifying..." : "Verify"}
          </Button>

          <Button
            type="button"
            variant="secondary"
            disabled={isResending || cooldown > 0}
            onClick={handleResend}
          >
            {isResending
              ? "Sending..."
              : cooldown > 0
                ? `Resend OTP (${cooldown}s)`
                : "Resend OTP"}
          </Button>

          <p className="form-note">
            Already verified? <Link to={ROUTES.LOGIN}>Sign in</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
