import { inputClass, errorTextClass, labelClass, helperClass } from "./ui.jsx";

/**
 * A labelled numeric input with optional client-side validation.
 *
 * `min`/`max` are the API's sanity bounds (mirrored from the backend for
 * better inline feedback). The backend re-validates everything it receives,
 * so the browser bounds are a convenience, not a security boundary.
 */
export default function Field({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  min,
  max,
  step = "any",
  placeholder = "e.g. 0",
  required = true,
  suffix,
  description,
}) {
  const describedBy =
    error ? `${id}-error` : hint ? `${id}-hint` : description ? `${id}-desc` : undefined;

  return (
    <div>
      <label htmlFor={id} className={labelClass(!!error)}>
        {label}
        {required && <span className="text-primary"> *</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          required={required}
          placeholder={placeholder}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClass(!!error)} ${suffix ? "pr-16" : ""}`}
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted">
            {suffix}
          </span>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className={errorTextClass()} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={helperClass()}>
          {hint}
        </p>
      ) : null}
      {description && !error && !hint && (
        <p id={`${id}-desc`} className={helperClass()}>
          {description}
        </p>
      )}
    </div>
  );
}
