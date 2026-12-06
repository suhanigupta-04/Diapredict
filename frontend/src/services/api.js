/**
 * Backend API client.
 *
 * Every request goes through `apiFetch`, which never swallows errors: callers
 * get a discriminated result so the UI can show a real failure (including
 * "model unavailable") instead of a fabricated answer.
 *
 * The base URL is read at build time from VITE_API_BASE_URL and defaults to the
 * same-origin `/api` path, which the Vite dev proxy forwards to the backend.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api";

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
 * Turn a failed ApiError into a safe, human-readable summary.
 *
 * The backend returns either a string `detail` or an array of Pydantic error
 * objects (`loc`, `msg`). Only values the API reported are ever shown; we
 * never invent an explanation for a failure.
 */
export function describeApiError(error) {
  if (!(error instanceof ApiError)) {
    return {
      kind: "unknown",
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

export async function apiFetch(path, options = {}) {
  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
  } catch (error) {
    // Network failure: backend not running, or unreachable.
    throw new ApiError(
      "Cannot reach the DiaPredict server. Is the backend running on port 8000?",
      0,
      null,
      error,
    );
  }

  const isJson = (response.headers.get("content-type") || "").includes("application/json");
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const detail =
      payload?.detail ??
      (Array.isArray(payload?.detail)
        ? payload.detail.map((d) => d.msg ?? "Invalid input").join("; ")
        : null) ??
      `Request failed with status ${response.status}`;
    const error = new ApiError(detail, response.status, payload);
    error.detail = detail;
    throw error;
  }

  return payload;
}

/** True when the backend reports the model is missing or corrupt. */
export function isModelUnavailable(error) {
  return error instanceof ApiError && error.status === 503;
}

/** True when the request could not reach the server at all. */
export function isNetworkError(error) {
  return error instanceof ApiError && error.status === 0;
}

export const api = {
  health: () => apiFetch("/health"),
  modelInfo: () => apiFetch("/model-info"),
  predict: (input) => apiFetch("/predict", { method: "POST", body: JSON.stringify(input) }),
  history: (limit = 50) => apiFetch(`/history?limit=${encodeURIComponent(limit)}`),
  assessment: (id) => apiFetch(`/history/${encodeURIComponent(id)}`),
  dashboard: () => apiFetch("/dashboard"),
  dataset: () => apiFetch("/dataset"),
  datasetRows: (limit = 100, offset = 0) => apiFetch(`/dataset/rows?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`),
  datasetCompare: (input) => apiFetch("/dataset/compare", { method: "POST", body: JSON.stringify(input) }),
};
