import {
  AlertTriangle,
  WifiOff,
  ServerOff,
  RefreshCw,
  FileQuestion,
  Info,
  CheckCircle2,
} from "lucide-react";

export class ApiError extends Error {
  constructor(message, status, payload = null, cause = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
    this.cause = cause;
  }
}

/**
 * Turn a failed API call into a safe, human-readable summary.
 *
 * The backend returns either a string `detail` or a Pydantic error array
 * (`loc`, `msg`). Only values the API reported are ever shown; we never
 * invent an explanation for a failure.
 */
export function describeApiError(error) {
  if (!(error instanceof ApiError)) {
    return {
      kind: "error",
      title: "Something went wrong",
      message: "An unexpected error occurred. Please try again.",
      detail: null,
    };
  }

  if (error.status === 0) {
    return {
      kind: "network",
      title: "Cannot reach the DiaPredict server",
      message:
        "The app could not reach the API. Check that the backend is running on port 8000 (or that the API base URL is correct) and try again.",
      detail: null,
    };
  }

  if (error.status === 503) {
    return {
      kind: "model-unavailable",
      title: "The prediction model is unavailable",
      message:
        "The backend could not load the trained model, so no result was produced. This is not a low-risk result.",
      detail: error.detail,
    };
  }

  if (error.status === 422) {
    return {
      kind: "validation",
      title: "The request was rejected",
      message:
        "The API rejected one or more values. Check the highlighted fields and submit again.",
      detail: error.detail,
    };
  }

  return {
    kind: "server",
    title: "The server could not complete the request",
    message:
      "No prediction was produced and nothing was saved. Do not interpret this as a risk estimate.",
    detail: error.detail,
  };
}

function formatDetail(detail) {
  if (!detail) return null;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((entry) => {
        if (!entry) return null;
        const loc = Array.isArray(entry.loc) ? entry.loc.slice(1).join(".") : null;
        const msg = entry.msg ?? "Invalid value";
        return loc ? `${loc}: ${msg}` : msg;
      })
      .filter(Boolean)
      .join("; ");
  }
  return String(detail);
}

const TONES = {
  network: "border-accent/40 bg-accent-soft text-[#7c4a0d]",
  "model-unavailable": "border-accent/40 bg-accent-soft text-[#7c4a0d]",
  validation: "border-danger/30 bg-danger-soft text-danger",
  server: "border-danger/30 bg-danger-soft text-danger",
  error: "border-danger/30 bg-danger-soft text-danger",
  info: "border-primary/25 bg-primary-soft text-primary",
  success: "border-success/30 bg-[#f0fdf4] text-success",
};

const ICONS = {
  network: WifiOff,
  "model-unavailable": ServerOff,
  validation: FileQuestion,
  server: AlertTriangle,
  error: AlertTriangle,
  info: Info,
  success: CheckCircle2,
};

/**
 * One banner for an error, info or success state.
 *
 * `onRetry` renders a retry button when supplied. The banner never hides the
 * underlying cause: `detail` is always rendered when present.
 */
export default function StateBanner({ kind = "error", title, message, detail, onRetry, retryLabel = "Try again" }) {
  const Icon = ICONS[kind] ?? AlertTriangle;
  const isError = kind === "error" || kind === "network" || kind === "server" || kind === "validation" || kind === "model-unavailable";
  const detailText = formatDetail(detail);

  return (
    <div
      role={isError ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-[var(--radius-md)] border p-4 text-sm ${TONES[kind] ?? TONES.info}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {message && <p className="mt-1 leading-relaxed opacity-90">{message}</p>}
        {detailText && <p className="mt-2 break-words text-xs opacity-90">{detailText}</p>}
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-current px-3 py-1.5 text-xs font-semibold opacity-80 transition-opacity hover:opacity-100"
        >
          <RefreshCw size={13} aria-hidden="true" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}
