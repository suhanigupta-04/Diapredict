import { api, ApiError, describeApiError } from "./api.js";

/** Normalize any API failure into a stable, UI-friendly shape. */
export function toApiFailure(error) {
  const summary = describeApiError(error);
  return {
    ok: false,
    kind: summary.kind,
    title: summary.title,
    message: summary.message,
    detail: summary.detail,
    status: error instanceof ApiError ? error.status : 0,
  };
}

/** Fetch backend health; never throws. */
export async function fetchHealth() {
  try {
    const data = await api.health();
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toApiFailure(error) };
  }
}

/** Fetch model metadata; never throws. */
export async function fetchModelInfo() {
  try {
    const data = await api.modelInfo();
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toApiFailure(error) };
  }
}

/**
 * Submit an assessment and return the normalized prediction payload.
 *
 * The frontend performs no arithmetic: the returned class, probability,
 * threshold and explanations come verbatim from the model API.
 */
export async function submitAssessment(input) {
  try {
    const data = await api.predict(input);
    return {
      ok: true,
      data: {
        id: data.id,
        prediction: data.prediction,
        probability: data.probability,
        thresholdUsed: data.threshold_used,
        modelName: data.model_name,
        modelVersion: data.model_version,
        inputSummary: data.input_summary ?? input,
        explanations: data.explanations ?? [],
        limitations: data.limitations ?? [],
        disclaimer: data.disclaimer,
        createdAt: data.created_at ?? null,
      },
    };
  } catch (error) {
    return { ok: false, error: toApiFailure(error) };
  }
}

export async function fetchHistory(limit = 50) {
  try {
    const data = await api.history(limit);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toApiFailure(error) };
  }
}

export async function fetchAssessment(id) {
  try {
    const data = await api.assessment(id);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toApiFailure(error) };
  }
}

export async function fetchDashboard() {
  try {
    const data = await api.dashboard();
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toApiFailure(error) };
  }
}
