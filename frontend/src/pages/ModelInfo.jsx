import { useEffect, useState } from "react";
import {
  BarChart3,
  Brain,
  CheckCircle2,
  Database,
  GitBranch,
  Info,
  Layers,
  Scale,
  ShieldCheck,
  Sparkles,
  Target,
  Workflow,
} from "lucide-react";
import {
  Button,
  Card,
  Callout,
  EmptyState,
  Pill,
  Section,
  SectionHeader,
  Stat,
  formatDate,
} from "../components/ui.jsx";
import { fetchModelInfo } from "../services/assessmentApi.js";

const METRIC_ROWS = [
  ["Accuracy", "accuracy"],
  ["Precision", "precision"],
  ["Recall", "recall"],
  ["F1 score", "f1"],
  ["ROC-AUC", "roc_auc"],
  ["Brier score", "brier"],
];

function MetricTable({ metrics, labels = METRIC_ROWS }) {
  if (!metrics) {
    return <p className="text-sm text-muted">No test metrics were exported with this model.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
            <th scope="col" className="py-2.5 pr-4 font-semibold">Metric</th>
            <th scope="col" className="py-2.5 text-right font-semibold">Value</th>
          </tr>
        </thead>
        <tbody>
          {labels.map(([label, key]) => {
            const value = metrics[key];
            return (
              <tr key={key} className="border-b border-border/70 last:border-0">
                <td className="py-2.5 pr-4 text-text">{label}</td>
                <td className="py-2.5 text-right font-semibold tabular-nums text-navy">
                  {value == null ? "—" : Number(value).toFixed(4)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FeatureTable({ features, labels }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
            <th scope="col" className="py-2.5 pr-4 font-semibold">Column</th>
            <th scope="col" className="py-2.5 pr-4 font-semibold">Description</th>
            <th scope="col" className="py-2.5 font-semibold">Used as input</th>
          </tr>
        </thead>
        <tbody>
          {features.map((feature) => (
            <tr key={feature} className="border-b border-border/70 last:border-0">
              <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy">{feature}</td>
              <td className="py-2.5 pr-4 text-muted">
                {labels?.[feature] ?? "—"}
              </td>
              <td className="py-2.5">
                <Pill tone="primary">
                  <CheckCircle2 size={12} aria-hidden="true" /> Yes
                </Pill>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ModelInfo() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchModelInfo().then((response) => {
      if (cancelled) return;
      if (response.ok) {
        setData(response.data);
      } else {
        setError(response.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-[1250px] flex-col items-center justify-center px-5 py-24 text-center sm:px-8">
        <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />
        <p className="mt-4 text-sm font-medium text-muted">Loading model information…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-[1000px] px-5 py-14 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Model information</p>
        <h1 className="mt-2 text-2xl font-bold text-navy sm:text-3xl">Model information unavailable</h1>
        <div className="mt-5">
          <Callout
            tone="warn"
            title="The model metadata could not be loaded"
            icon={Info}
          >
            {error.message}
          </Callout>
        </div>
        <div className="mt-6">
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const dataset = data.dataset ?? {};
  const metrics = data.test_metrics ?? null;
  const selection = data.selection ?? {};
  const split = data.split ?? {};
  const tuning = selection.tuning ?? {};

  return (
    <div className="bg-surface">
      {/* Header */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto w-full max-w-[1250px] px-5 py-12 sm:px-8 lg:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
            Model information
          </p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
            {data.model_name ?? "DiaPredict model"}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
            {data.task ?? "Educational binary risk screening. This is not a diagnostic device."}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Pill tone="primary">
              <Database size={13} aria-hidden="true" /> v{data.model_version ?? "—"}
            </Pill>
            <Pill tone="neutral">
              <Layers size={13} aria-hidden="true" /> {dataset.n_features ?? 8} features
            </Pill>
            <Pill tone="neutral">
              <Scale size={13} aria-hidden="true" />{" "}
              {split.n_train ?? "—"} train / {split.n_test ?? "—"} test
            </Pill>
            <Pill tone="neutral">
              <Brain size={13} aria-hidden="true" /> scikit-learn pipeline
            </Pill>
          </div>
          <p className="mt-4 text-xs text-muted">
            {data.trained_at_utc
              ? `Trained (UTC): ${formatDate(data.trained_at_utc)} · `
              : ""}
            Model version {data.model_version ?? "—"} ·{" "}
            {data.disclaimer ?? "Educational prototype; not a medical device."}
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1250px] space-y-8 px-5 py-12 sm:px-8 lg:py-16">
        {/* Dataset + target */}
        <Section id="dataset" className="py-0">
          <SectionHeader
            eyebrow="Dataset"
            title="What the model learned from"
            description="The dataset, its size, and the target the model was trained to predict."
          />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Records" value={dataset.n_rows ?? dataset.n_records ?? "—"} detail="Rows in the dataset" icon={Database} />
            <Stat label="Predictors" value={dataset.n_features ?? "—"} detail="Input features" icon={Layers} />
            <Stat
              label="Class balance"
              value={`${dataset.class_distribution?.["0"] ?? (dataset.target_distribution?.["0"] ?? "—")} / ${dataset.class_distribution?.["1"] ?? (dataset.target_distribution?.["1"] ?? "—")}`}
              detail="No diabetes / diabetes recorded"
              tone="accent"
            />
            <Stat label="Target" value="Outcome" detail="Binary label; 1 = diabetes recorded" />
          </div>

          <div className="mt-6">
            <FeatureTable features={data.features ?? []} labels={data.feature_labels} />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Source: {dataset.source ?? "UCI Machine Learning Repository"}. The target
            is the recorded outcome in the dataset, not an adjudicated clinical
            diagnosis.
          </p>
        </Section>

        {/* Preprocessing */}
        <Section id="preprocessing" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Preprocessing"
            title="How raw values become model input"
            description="The preprocessing is fitted inside the training pipeline and saved with the model. The backend does not re-derive it."
          />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <Scale size={17} className="text-primary" aria-hidden="true" /> Sentinel zeros
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Zero in glucose, blood pressure, skin thickness, insulin or BMI is
                treated as missing (a true zero is not physiologically plausible).{" "}
                <span className="font-semibold text-text">Pregnancies = 0 is kept</span> —
                it is a real value.
              </p>
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <Brain size={17} className="text-accent" aria-hidden="true" /> Imputation
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Missing values are filled with the median learned on the training
                split, with missing-value indicators so the model can see that a
                value was absent.
              </p>
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <Scale size={17} className="text-success" aria-hidden="true" /> Scaling
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Features are standardized with a fitted standardizer so each input
                contributes comparably to the linear model.
              </p>
            </Card>
          </div>
        </Section>

        {/* Selection + comparison */}
        <Section id="selection" className="py-0">
          <SectionHeader
            eyebrow="Model selection"
            title="How the algorithms were compared"
            description="Five classifiers were trained and compared with stratified 5-fold cross-validation on the training split. The selection rule is recorded in the model metadata."
          />
          <Card className="overflow-hidden">
            <div className="border-b border-border bg-surface px-5 py-4">
              <p className="text-sm font-semibold text-navy">Selection rule</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                {selection.rule ??
                  "Maximum cross-validated recall with a recall–precision gap penalty."}
              </p>
              {Object.keys(selection.selected_params ?? {}).length > 0 && (
                <p className="mt-2 font-mono text-xs text-muted">
                  Selected parameters:{" "}
                  {Object.entries(selection.selected_params)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(", ")}
                </p>
              )}
            </div>
            <div className="p-5">
              <MetricTable metrics={tuning} labels={[
                ["CV recall (mean)", "cv_recall_mean"],
                ["CV precision (mean)", "cv_precision_mean"],
                ["CV F1 (mean)", "cv_f1_mean"],
                ["CV ROC-AUC (mean)", "cv_roc_auc_mean"],
                ["CV Brier (mean)", "cv_brier_mean"],
                ["CV recall (std)", "cv_recall_std"],
              ]} />
              <p className="mt-4 text-xs leading-relaxed text-muted">
                These are cross-validation figures on the training split. The held-out
                test metrics below come from the 154-record test split that was scored
                once after selection.
              </p>
            </div>
          </Card>
        </Section>

        {/* Test metrics */}
        <Section id="metrics" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Evaluation"
            title="Held-out test metrics"
            description="Metrics from the 20% test split that was not used to select the model. They describe this dataset and this population only."
          />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card className="p-6 lg:col-span-2">
              <h3 className="text-sm font-bold text-navy">Classification metrics at 0.5</h3>
              <div className="mt-3">
                <MetricTable metrics={metrics} />
              </div>
              {metrics?.confusion_matrix && (
                <div className="mt-5 rounded-[var(--radius-sm)] border border-border p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">
                    Confusion matrix (test split)
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-[var(--radius-sm)] bg-surface p-3">
                      <p className="text-xs text-muted">True negative</p>
                      <p className="text-lg font-bold tabular-nums text-navy">
                        {metrics.confusion_matrix.tn ?? "—"}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] bg-accent-soft p-3">
                      <p className="text-xs text-muted">False positive</p>
                      <p className="text-lg font-bold tabular-nums text-accent">
                        {metrics.confusion_matrix.fp ?? "—"}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] bg-accent-soft p-3">
                      <p className="text-xs text-muted">False negative</p>
                      <p className="text-lg font-bold tabular-nums text-accent">
                        {metrics.confusion_matrix.fn ?? "—"}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] bg-[#f0fdf4] p-3">
                      <p className="text-xs text-muted">True positive</p>
                      <p className="text-lg font-bold tabular-nums text-success">
                        {metrics.confusion_matrix.tp ?? "—"}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            <div className="space-y-5">
              <Card className="p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-navy">
                  <BarChart3 size={17} className="text-primary" aria-hidden="true" /> Calibration
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Brier score {metrics?.brier != null ? Number(metrics.brier).toFixed(3) : "—"} ·
                  expected calibration error (10 bins){" "}
                  {data.calibration?.expected_calibration_error_ece_10bin != null
                    ? Number(data.calibration.expected_calibration_error_ece_10bin).toFixed(3)
                    : "—"}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  Lower is better. These scores describe the model on this test set and
                  are not a guarantee of calibration for any individual.
                </p>
              </Card>
              <Card className="p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-navy">
                  <Target size={17} className="text-accent" aria-hidden="true" /> Threshold
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  The model&apos;s default classification threshold is{" "}
                  {metrics?.threshold != null ? Number(metrics.threshold).toFixed(2) : "0.50"}.
                  This is a modeling default, not a clinically validated cut-off.
                </p>
              </Card>
            </div>
          </div>
        </Section>

        {/* Explainability */}
        <Section id="explainability" className="py-0">
          <SectionHeader
            eyebrow="Explainability"
            title="How a prediction is explained"
            description="The backend computes a per-feature contribution by moving each input to the model's learned reference and measuring the change in log-odds. The figure shown in a result is for that specific profile."
          />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <Workflow size={17} className="text-primary" aria-hidden="true" /> What it means
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                A positive contribution means the submitted value raised the
                model&apos;s estimated risk relative to the reference. A negative
                contribution means it lowered it.
              </p>
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <GitBranch size={17} className="text-accent" aria-hidden="true" /> What it is not
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Contributions describe the model&apos;s calculation for this input
                profile. They are not medical causation and do not say which factor
                is more important in real life.
              </p>
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <Sparkles size={17} className="text-success" aria-hidden="true" /> Global view
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Across the dataset, permutation importance and mean absolute SHAP
                values rank the features. The top driver is usually glucose, followed
                by BMI and pregnancies — but these are associations, not causes.
              </p>
            </Card>
          </div>
          <div className="mt-5">
            <Callout tone="warn" title="Limitations" icon={ShieldCheck}>
              <ul className="list-disc space-y-1 pl-5">
                {(data.limitations ?? []).map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </Callout>
          </div>
        </Section>

        {/* CTA */}
        <Section className="pb-0">
          <Card className="bg-navy text-white">
            <div className="flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
              <div>
                <h2 className="text-xl font-bold">See the model on real data</h2>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-blue-100">
                  Run an assessment to see the probability, threshold and per-feature
                  contributions for your own inputs.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button as="link" to="/assessment" icon={Sparkles}>
                  Start assessment
                </Button>
                <Button as="link" to="/how-it-works" variant="secondary">
                  How it works
                </Button>
              </div>
            </div>
          </Card>
        </Section>
      </div>
    </div>
  );
}
