import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AssessmentForm, {
  EMPTY_VALUES,
  FIELD_MAP,
  payloadFromValues,
  validate,
} from "../components/AssessmentForm.jsx";
import StateBanner from "../components/StateBanner.jsx";
import { submitAssessment } from "../services/assessmentApi.js";
import { ClipboardList, Info } from "lucide-react";

function last4(value) {
  return typeof value === "string" ? value : String(value ?? "");
}

export default function RiskAssessment() {
  const navigate = useNavigate();
  const [values, setValues] = useState(EMPTY_VALUES);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | submitting | error
  const [failure, setFailure] = useState(null);

  const handleChange = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validate(values);
    setErrors(validationErrors);

    const hasErrors = Object.keys(validationErrors).length > 0;
    if (hasErrors) {
      setStatus("idle");
      setFailure(null);
      return;
    }

    setStatus("submitting");
    setFailure(null);

    const payload = payloadFromValues(values);
    const response = await submitAssessment(payload);

    if (response.ok) {
      const id = response.data.id;
      // Preserve the entered values so the result page can render the exact input summary.
      sessionStorage.setItem(
        "dypredict.lastAssessment",
        JSON.stringify({ values: payload, id, at: new Date().toISOString() })
      );
      navigate(`/result?id=${id}`, { replace: true });
      return;
    }

    setStatus("error");
    setFailure(response.error);
  };

  const handleClear = () => {
    setValues(EMPTY_VALUES);
    setErrors({});
    setStatus("idle");
    setFailure(null);
  };

  const retry = () => {
    setStatus("idle");
    setFailure(null);
  };

  return (
    <div className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8 lg:py-14">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 text-xs font-medium text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <a href="/" className="hover:text-primary">
              Home
            </a>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-navy">Risk assessment</li>
        </ol>
      </nav>

      <header className="mb-8 max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Risk assessment</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
          Understand your diabetes risk
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Enter the eight measurements the model was trained on. You will receive
          the model&apos;s estimated probability, the threshold it used, and an
          explanation of which inputs influenced the result.
        </p>
        <div className="mt-4 rounded-[var(--radius-md)] border border-primary/20 bg-primary-soft p-4 text-sm leading-relaxed text-navy">
          <p className="flex items-start gap-2">
            <Info size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <span className="font-semibold">Educational screening only.</span> This is
              not a diagnosis and does not replace laboratory testing or medical
              advice. A model output is not a clinical finding.
            </span>
          </p>
        </div>
      </header>

      {status === "error" && (
        <div className="mb-6">
          <StateBanner
            kind={failure.kind}
            title={failure.title}
            message={failure.message}
            detail={failure.detail}
            onRetry={retry}
          />
        </div>
      )}

      <div className="rounded-[var(--radius-lg)] border border-border bg-white p-5 shadow-card sm:p-8">
        <AssessmentForm
          values={values}
          errors={errors}
          onChange={handleChange}
          onSubmit={handleSubmit}
          onClear={handleClear}
          submitting={status === "submitting"}
        />
        <noscript>
          <p className="mt-4 text-sm text-danger">This form requires JavaScript.</p>
        </noscript>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-muted">
        <ClipboardList size={14} className="mr-1 inline-block align-[-0.1em]" aria-hidden="true" />
        The form validates the eight fields client-side; the API re-validates each one.
        A zero is a valid, distinct value — see the note on the page for how the model
        treats it. Only the eight values are sent; nothing identifying is collected.
      </p>
    </div>
  );
}
