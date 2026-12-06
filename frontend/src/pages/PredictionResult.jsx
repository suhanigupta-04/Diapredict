import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CalendarDays,
  Download,
  Fingerprint,
  Info,
  Printer,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import StateBanner from "../components/StateBanner.jsx";
import { fetchAssessment } from "../services/assessmentApi.js";
import { ContributionChart, ProbabilityGauge } from "../components/ResultVisuals.jsx";
import { Button, Card, Pill, SectionHeader } from "../components/ui.jsx";

const INPUT_LABELS = {
  pregnancies: "Pregnancies",
  glucose: "Glucose",
  blood_pressure: "Blood pressure",
  skin_thickness: "Skin thickness",
  insulin: "Insulin",
  bmi: "BMI",
  diabetes_pedigree_function: "Diabetes pedigree function",
  age: "Age",
};

const INPUT_UNITS = {
  pregnancies: "",
  glucose: "mg/dL",
  blood_pressure: "mm Hg",
  skin_thickness: "mm",
  insulin: "µU/mL",
  bmi: "",
  diabetes_pedigree_function: "",
  age: "years",
};

function formatNumber(key, value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const decimals = key === "diabetes_pedigree_function" ? 3 : 1;
  const num = Number(value).toLocaleString(undefined, {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  });
  const unit = INPUT_UNITS[key] ?? "";
  return unit ? `${num} ${unit}` : num;
}

function formatDate(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function loadCachedSubmission() {
  try {
    const raw = sessionStorage.getItem("dypredict.lastAssessment");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Re-fetches a stored assessment by id, falling back to the most recent
 * submission cached in this tab so the result page is useful immediately and
 * after a refresh.
 */
export default function PredictionResult() {
  const [params] = useSearchParams();
  const id = Number(params.get("id"));
  const [state, setState] = useState("loading");
  const [entry, setEntry] = useState(null);
  const [inputs, setInputs] = useState(null);
  const [failure, setFailure] = useState(null);
  const [stale, setStale] = useState(false);

  const hasId = Number.isFinite(id) && id > 0;

  useEffect(() => {
    if (!hasId) {
      setState("error");
      setFailure({
        kind: "validation",
        title: "No assessment selected",
        message: "This page needs an assessment ID in the URL. Run an assessment to generate one.",
        detail: null,
      });
      return;
    }

    let cancelled = false;
    setStale(false);

    fetchAssessment(id).then((response) => {
      if (cancelled) return;
      if (response.ok) {
        setEntry(response.data);
        const cached = loadCachedSubmission();
        if (cached && cached.id === id && cached.values) {
          setInputs(cached.values);
        } else {
          setInputs(response.data.inputs ?? null);
        }
        setState("ready");
        return;
      }
      // 404 means the record is gone; fall back to the tab cache if we have it.
      const cached = loadCachedSubmission();
      if (cached && cached.id === id && cached.values) {
        setInputs(cached.values);
        setStale(true);
        setState("ready");
        return;
      }
      setFailure(response.error);
      setState("error");
    });

    return () => {
      cancelled = true;
    };
  }, [id, hasId]);

  const explanations = useMemo(
    () => entry?.explanations ?? [],
    [entry]
  );

  const handlePrint = () => window.print();

  if (state === "loading") {
    return (
      <div className="mx-auto flex w-full max-w-[1000px] flex-col items-center justify-center px-5 py-24 text-center sm:px-8">
        <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />
        <p className="mt-4 text-sm font-medium text-muted">Loading your assessment…</p>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="mx-auto w-full max-w-[1000px] px-5 py-14 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Result</p>
        <h1 className="mt-2 text-2xl font-bold text-navy sm:text-3xl">
          We couldn&apos;t load this assessment
        </h1>
        <div className="mt-5">
          <StateBanner
            kind={failure?.kind ?? "error"}
            title={failure?.title ?? "Result unavailable"}
            message={failure?.message ?? "No result was produced."}
            detail={failure?.detail}
            onRetry={() => window.location.reload()}
          />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button as="link" to="/assessment" icon={RotateCcw}>
            Run a new assessment
          </Button>
          <Button as="link" to="/dashboard" variant="secondary">
            View dashboard
          </Button>
        </div>
      </div>
    );
  }

  const positive = entry.predicted_class === 1;
  const probability = Number(entry.predicted_probability);
  const threshold = 0.5;

  return (
    <div className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8 lg:py-14">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav aria-label="Breadcrumb" className="text-xs font-medium text-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link to="/" className="hover:text-primary">
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link to="/assessment" className="hover:text-primary">
                Assessment
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="text-navy">Result</li>
          </ol>
        </nav>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={Printer} onClick={handlePrint}>
            Print
          </Button>
          <Button variant="secondary" size="sm" icon={Download} onClick={handleDownload}>
            Download
          </Button>
          <Button as="link" to="/assessment" size="sm" icon={RotateCcw}>
            New assessment
          </Button>
        </div>
      </div>

      <header className="mb-6 print:mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
            Assessment result
          </p>
          <Pill tone="primary">
            <Fingerprint size={13} aria-hidden="true" /> ID #{entry.id}
          </Pill>
          <Pill tone="neutral">
            <CalendarDays size={13} aria-hidden="true" /> {formatDate(entry.created_at)}
          </Pill>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-navy sm:text-3xl">
          Your model-based risk estimate
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Generated by the DiaPredict model from the eight measurements you
          entered. The numbers below come directly from the model API.
        </p>
      </header>

      {stale && (
        <div className="mb-5">
          <StateBanner
            kind="info"
            title="Showing a cached copy"
            message="The backend could not return this record right now, so we are showing the values from this tab. They were produced by the model when you ran the assessment."
          />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
                  Model outcome
                </p>
                <p className="mt-1 text-xl font-bold text-navy">
                  {positive ? "Diabetes recorded" : "No diabetes recorded"}
                </p>
              </div>
              <Pill tone={positive ? "warn" : "primary"}>
                {positive ? "Above threshold" : "Below threshold"}
              </Pill>
            </div>

            <div className="mt-5 border-t border-border pt-5">
              <ProbabilityGauge
                probability={probability}
                threshold={0.5}
              />
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                  Model
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-text">
                  {entry.model_name ?? "Logistic regression pipeline"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                  Version
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-text">
                  {entry.model_version ?? "1.0.0"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                  Assessed
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-text">
                  {formatDate(entry.created_at)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-6">
            <SectionHeader
              eyebrow="Explanation"
              title="What influenced this result"
              description="Each value is moved to the model's learned reference to measure its effect. Positive = this profile raised the estimate relative to that reference."
            />
            <ContributionChart explanations={explanations} />
          </Card>

          <Card className="p-6">
            <SectionHeader
              eyebrow="Inputs"
              title="Measurements used"
              description="The exact values submitted with this assessment."
            />
            <dl className="grid grid-cols-1 gap-x-8 gap-y-1 sm:grid-cols-2">
              {Object.entries(INPUT_LABELS).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-baseline justify-between gap-4 border-b border-border py-2 last:border-0 sm:border-b-0"
                >
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-right text-sm font-semibold tabular-nums text-text">
                    {formatNumber(key, inputs?.[key])}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          <div className="space-y-4">
            <Card className="border-accent/30 bg-accent-soft p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  size={18}
                  className="mt-0.5 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-navy">Not a medical device</p>
                  <p className="mt-1 text-sm leading-relaxed text-text/90">
                    This is an educational prototype. It does not diagnose diabetes,
                    does not give medical advice, and must not be used to decide
                    whether to seek care. Only qualified healthcare professionals,
                    using laboratory testing, can diagnose diabetes.
                  </p>
                </div>
              </div>
            </Card>

            {entry.limitations?.length > 0 && (
              <Card className="p-5">
                <div className="flex items-center gap-2">
                  <Info size={16} className="text-primary" aria-hidden="true" />
                  <p className="text-sm font-bold text-navy">Model limitations</p>
                </div>
                <ul className="mt-3 space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                  {entry.limitations.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </Card>
            )}

            {entry.disclaimer && (
              <p className="text-xs leading-relaxed text-muted">{entry.disclaimer}</p>
            )}
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Summary</p>
            <dl className="mt-2">
              <MetaRow label="Assessment ID" value={`#${entry.id}`} />
              <MetaRow label="Assessed" value={formatDate(entry.created_at)} />
              <MetaRow label="Model version" value={entry.model_version ?? "1.0.0"} />
              <MetaRow label="Threshold" value="0.50 (model default)" />
              <MetaRow label="Probability" value={`${(probability * 100).toFixed(1)}%`} />
              <MetaRow
                label="Outcome"
                value={positive ? "Diabetes recorded" : "No diabetes recorded"}
              />
            </dl>
            <Button
              as="link"
              to="/assessment"
              variant="secondary"
              className="mt-4 w-full"
              icon={RotateCcw}
            >
              Run another
            </Button>
            <Button
              as="a"
              href="#top"
              variant="ghost"
              className="mt-1 w-full"
              icon={Download}
              onClick={handlePrint}
            >
              Print this result
            </Button>
          </Card>

          <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4 text-xs leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-semibold text-navy">
              <ShieldCheck size={14} className="text-primary" aria-hidden="true" />
              How to read this
            </p>
            <p className="mt-2">
              The probability is the model&apos;s output for your inputs. The
              0.5 threshold is the model&apos;s default, not a validated clinical
              cut-off. Small changes to an input can move the estimate.
            </p>
          </div>
        </aside>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6 print:hidden">
        <p className="text-xs text-muted">
          Saved to this backend&apos;s SQLite database as assessment #{entry.id}.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button as="link" to="/dashboard" variant="secondary">
            View dashboard
          </Button>
          <Button as="link" to="/" variant="ghost">
            Back to home
          </Button>
        </div>
      </div>

      <div id="top" className="print:hidden" />
    </div>
  );
}

function handleDownload() {
  // A self-contained text/HTML snapshot the user can keep and print later.
  const title = document.title;
  const html = document.documentElement.outerHTML;
  const blob = new Blob([`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${html}</body></html>`], {
    type: "text/html",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "diapredict-result.html";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
