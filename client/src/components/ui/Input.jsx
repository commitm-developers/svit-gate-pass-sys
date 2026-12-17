import { useId } from "react";
import { AlertCircle } from "lucide-react";

/**
 * Accessible form input with label, optional helper text, and inline error banner.
 *
 * @param {object} props
 * @param {string} [props.label] - Visible label rendered above the input.
 * @param {string} [props.id] - Optional explicit id for the input element.
 * @param {string} [props.error] - Validation error message shown with an alert icon.
 * @param {string} [props.helperText] - Muted helper text rendered below the input when no error is present.
 * @param {string} [props.className=""] - Optional extra CSS classes for the field wrapper.
 */
export default function Input({ label, id, error, helperText, className = "", ...props }) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;

  return (
    <div className={`field ${className}`.trim()}>
      {label && <label htmlFor={inputId}>{label}</label>}
      <input
        id={inputId}
        className={`input ${error ? "input-error" : ""}`.trim()}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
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
