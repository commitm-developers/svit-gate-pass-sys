import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ROUTES } from "../../../constants/routes.js";
import { register as registerUser } from "../api.js";
import { useAuth } from "../hooks/useAuth.js";
import { isValidEmail } from "../../../utils/validators.js";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";

const USERNAME_PATTERN = /^[a-z0-9_]+$/;
const PASSWORD_LETTER_PATTERN = /[A-Za-z]/;
const PASSWORD_NUMBER_PATTERN = /[0-9]/;

function validateRegisterForm(values) {
  const errors = {};
  const name = values.name.trim();
  const username = values.username.trim().toLowerCase();
  const email = values.email.trim().toLowerCase();
  const { password, confirmPassword } = values;

  if (!name) {
    errors.name = "Full name is required";
  } else if (name.length > 100) {
    errors.name = "Full name must be at most 100 characters";
  }

  if (!username) {
    errors.username = "Username is required";
  } else if (username.length < 8 || username.length > 15) {
    errors.username = "Username must be 8–15 characters";
  } else if (!USERNAME_PATTERN.test(username)) {
    errors.username = "Username may only contain letters, numbers, and underscores";
  }

  if (!email) {
    errors.email = "Email is required";
  } else if (!isValidEmail(email)) {
    errors.email = "Please enter a valid email address";
  }

  if (!password) {
    errors.password = "Password is required";
  } else if (password.length < 8 || password.length > 15) {
    errors.password = "Password must be 8–15 characters";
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

function extractServerErrors(error) {
  const status = error?.response?.status;
  if (status >= 500) {
    return {
      message: "Unable to create your account. Please try again.",
      fieldErrors: {},
    };
  }

  const apiError = error?.response?.data?.error;
  const fieldErrors = {};
  if (Array.isArray(apiError?.details)) {
    for (const detail of apiError.details) {
      if (detail?.path && detail?.message && !fieldErrors[detail.path]) {
        fieldErrors[detail.path] = detail.message;
      }
    }
  }

  if (apiError?.message) {
    return { message: apiError.message, fieldErrors };
  }

  if (status === 409) {
    return {
      message: "An account with that email or username already exists.",
      fieldErrors,
    };
  }
  if (status === 429) {
    return {
      message: "Too many registration attempts. Please try again later.",
      fieldErrors,
    };
  }

  return {
    message: "Unable to create your account. Please try again.",
    fieldErrors,
  };
}

export default function RegisterForm({ onSigningUpChange } = {}) {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
    if (serverError) {
      setServerError("");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = validateRegisterForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setServerError("");
      return;
    }

    setFieldErrors({});
    setServerError("");
    setIsSubmitting(true);
    onSigningUpChange?.(true);
    try {
      const payload = {
        name: form.name.trim(),
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      };
      if (import.meta.env.VITE_ENABLE_EMAIL_OTP !== "false") {
        const result = await registerUser(payload);
        if (result?.requiresEmailVerification) {
          onSigningUpChange?.(false);
          navigate(ROUTES.VERIFY_EMAIL, {
            replace: true,
            state: { email: result.email || payload.email, fromRegister: true },
          });
          return;
        }
        onSigningUpChange?.(false);
        navigate(ROUTES.LOGIN, {
          replace: true,
          state: { message: "Account created. Please sign in." },
        });
        return;
      }
      await signUp(payload);
      navigate(ROUTES.PROFILE, { replace: true });
    } catch (error) {
      onSigningUpChange?.(false);
      const { message, fieldErrors: serverFieldErrors } = extractServerErrors(error);
      if (Object.keys(serverFieldErrors).length > 0) {
        setFieldErrors(serverFieldErrors);
      }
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
        label="Full name"
        required
        autoComplete="name"
        value={form.name}
        error={fieldErrors.name}
        onChange={(event) => updateField("name", event.target.value)}
      />
      <Input
        label="Username"
        required
        minLength={8}
        maxLength={15}
        autoComplete="username"
        value={form.username}
        error={fieldErrors.username}
        onChange={(event) => updateField("username", event.target.value)}
      />
      <Input
        label="Email address"
        type="email"
        required
        autoComplete="email"
        value={form.email}
        error={fieldErrors.email}
        onChange={(event) => updateField("email", event.target.value)}
      />
      <Input
        label="Password"
        type="password"
        required
        minLength={8}
        maxLength={15}
        autoComplete="new-password"
        value={form.password}
        error={fieldErrors.password}
        onChange={(event) => updateField("password", event.target.value)}
      />
      <Input
        label="Confirm password"
        type="password"
        required
        autoComplete="new-password"
        value={form.confirmPassword}
        error={fieldErrors.confirmPassword}
        onChange={(event) => updateField("confirmPassword", event.target.value)}
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creating account..." : "Create account"}
      </Button>
      <p className="form-note">
        Already registered? <Link to={ROUTES.LOGIN}>Sign in</Link>
      </p>
    </form>
  );
}
