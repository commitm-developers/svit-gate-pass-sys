import { useId, useState } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";

/**
 * Accessible form input with label, optional helper text, inline error banner,
 * and a show/hide visibility toggle when type="password".
 *
 * @param {object} props
 * @param {string} [props.label] - Visible label rendered above the input.
 * @param {string} [props.id] - Optional explicit id for the input element.
 * @param {string} [props.type="text"] - Input type.
 * @param {string} [props.error] - Validation error message shown with an alert icon.
 * @param {string} [props.helperText] - Muted helper text rendered below the input when no error is present.
 * @param {string} [props.className=""] - Optional extra CSS classes for the field wrapper.
 */
export default function Input({
  label,
  id,
  type = "text",
  error,
  helperText,
  className = "",
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;
  const isPassword = type === "password";
  const [showPassword, setShowPassword] = useState(false);
  const resolvedType = isPassword && showPassword ? "text" : type;

  const inputElement = (
    <input
      id={inputId}
      type={resolvedType}
      className={`input${isPassword ? " input-with-toggle" : ""}${error ? " input-error" : ""}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      {...props}
    />
  );

  return (
    <div className={`field ${className}`.trim()}>
      {label && <label htmlFor={inputId}>{label}</label>}
      {isPassword ? (
        <div className="input-password-wrap">
          {inputElement}
          <button
            type="button"
            className="input-password-toggle"
            aria-label={showPassword ? "Hide characters" : "Show characters"}
            title={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((prev) => !prev)}
          >
            {showPassword ? (
              <EyeOff size={18} aria-hidden="true" />
            ) : (
              <Eye size={18} aria-hidden="true" />
            )}
          </button>
        </div>
      ) : (
        inputElement
      )}
      {error ? (
        <span id={errorId} className="field-error">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </span>
      ) : helperText ? (
        <span id={helperId} className="field-helper">
          {helperText}
        </span>
      ) : null}
    </div>
  );
}
