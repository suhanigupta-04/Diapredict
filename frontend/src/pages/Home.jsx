import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  FlaskConical,
  HeartPulse,
  Scale,
  Users,
} from "lucide-react";
import {
  Button,
  Card,
  Callout,
  Pill,
  Section,
  SectionHeader,
} from "../components/ui.jsx";
import { fetchModelInfo } from "../services/assessmentApi.js";

const STEPS = [
  {
    id: "enter",
    icon: HeartPulse,
    title: "Enter health information",
    text: "Provide the eight measurements the model was trained on, including two routine lab values.",
  },
  {
    id: "analyze",
    icon: Cpu,
    title: "Machine learning analysis",
    text: "A fitted scikit-learn pipeline imputes missing values and scores your profile with logistic regression.",
  },
  {
    id: "view",
    icon: BarChart3,
    title: "View your assessment",
    text: "See the predicted probability, the threshold used, and a per-feature breakdown of what moved the estimate.",
  },
];

const INDICATORS = [
  { key: "glucose", label: "Glucose", note: "2-hour plasma glucose (mg/dL)", icon: Activity },
  { key: "bmi", label: "BMI", note: "Body mass index (kg/m²)", icon: Scale },
  { key: "blood_pressure", label: "Blood pressure", note: "Diastolic reading (mm Hg)", icon: HeartPulse },
  { key: "insulin", label: "Insulin", note: "2-hour serum insulin (µU/mL)", icon: FlaskConical },
  { key: "age", label: "Age", note: "Age in years", icon: Users },
];

const ALGORITHMS = [
  { name: "Logistic Regression", role: "Final model" },
  { name: "Decision Tree", role: "Compared" },
  { name: "Random Forest", role: "Compared" },
  { name: "SVM", role: "Compared" },
  { name: "XGBoost", role: "Compared" },
];

function HeroImage() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[2rem] bg-primary-soft/60" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[1.75rem] border border-border bg-white shadow-card">
        <img
          src="/analysis/correlation-heatmap.png"
          alt="Heatmap of correlations between the eight Pima diabetes features and the outcome"
          className="aspect-[4/3] w-full object-cover"
          loading="eager"
        />
        <div className="flex items-center justify-between gap-3 border-t border-border bg-white/95 px-5 py-3">
          <div>
            <p className="text-sm font-semibold text-navy">What the data shows</p>
            <p className="text-xs text-muted">Feature relationships in the training data</p>
          </div>
          <Pill tone="primary">
            <Database size={13} aria-hidden="true" /> 768 records
          </Pill>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-3 hidden rounded-[var(--radius-md)] border border-border bg-white px-4 py-3 shadow-card sm:block">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Selected model</p>
        <p className="mt-0.5 text-sm font-bold text-navy">Logistic Regression</p>
      </div>
    </div>
  );
}

export default function Home() {
  const [modelInfo, setModelInfo] = useState(null);
  const [modelStatus, setModelStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;
    fetchModelInfo().then((response) => {
      if (cancelled) return;
      if (response.ok) {
        setModelInfo(response.data);
        setModelStatus("ready");
      } else {
        setModelStatus("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = modelInfo?.test_metrics ?? null;

  return (
    <div className="bg-surface">
      {/* ---------------- Hero ---------------- */}
      <section className="relative overflow-hidden border-b border-border bg-white">
        <div className="mx-auto grid w-full max-w-[1250px] items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-24">
          <div>
            <Pill tone="primary" className="mb-5">
              <Activity size={14} aria-hidden="true" />
              Health risk assessment
            </Pill>
            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-navy sm:text-5xl">
              Understand your diabetes risk. Take control of your health.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              An educational machine-learning platform that analyzes selected
              health parameters to help users understand potential diabetes risk
              — and learn how risk models actually work.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button as="link" to="/assessment" size="lg" icon={ArrowRight}>
                Start risk assessment
              </Button>
              <Button as="link" to="/how-it-works" variant="secondary" size="lg">
                Explore how it works
              </Button>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-primary" aria-hidden="true" />
                Machine learning based
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-primary" aria-hidden="true" />
                Research dataset
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-primary" aria-hidden="true" />
                Educational screening tool
              </span>
            </div>
          </div>

          <div className="lg:pl-4">
            <HeroImage />
          </div>
        </div>
      </section>

      {/* ---------------- Healthcare information ---------------- */}
      <Section>
        <SectionHeader
          eyebrow="Awareness"
          title="Your health deserves attention"
          description="Diabetes often develops without obvious early symptoms. Understanding common measurements — and how they are used in risk models — is a useful first step. This site explains one model; it is not a screening service or a diagnosis."
        />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {INDICATORS.map(({ key, label, note, icon: Icon }) => (
            <Card key={key} className="flex items-start gap-4 p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-primary-soft text-primary">
                <Icon size={20} strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-bold text-navy">{label}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{note}</p>
              </div>
            </Card>
          ))}
        </div>
        <div className="mt-6">
          <Callout tone="info" title="About the dataset" icon={Database}>
            The model was trained on the Pima Indians Diabetes Database:{" "}
            <span className="font-semibold">768 records</span> and eight
            predictors. It reflects a single historical population and is not
            intended to generalize to other groups.
          </Callout>
        </div>
      </Section>

      {/* ---------------- How it works ---------------- */}
      <Section className="bg-white">
        <div className="mx-auto w-full max-w-[1250px] px-5 sm:px-8">
          <SectionHeader
            eyebrow="Process"
            title="How it works"
            description="Three simple steps from form submission to an explainable, model-generated result."
            align="center"
          />
          <ol className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {STEPS.map(({ id, icon: Icon, title, text }, index) => (
              <li key={id} className="relative">
                <Card className="h-full p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white">
                      <Icon size={22} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className="text-4xl font-bold leading-none text-border" aria-hidden="true">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-navy">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      {/* ---------------- Machine learning / actual metrics ---------------- */}
      <Section>
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-2">
          <div>
            <SectionHeader
              eyebrow="Model"
              title="Machine learning behind the result"
              description="Five classifiers were trained and compared with cross-validation. The selected model is a logistic regression inside a fitted preprocessing pipeline. The metrics below come from the model's own metadata — never hardcoded."
            />
            <ul className="mt-2 flex flex-wrap gap-2">
              {ALGORITHMS.map((algo) => (
                <li key={algo.name}>
                  <Pill tone={algo.role === "Final model" ? "primary" : "neutral"}>
                    {algo.name} · {algo.role}
                  </Pill>
                </li>
              ))}
            </ul>

            <div className="mt-6">
              <Callout tone="info" title="Selected for a reason" icon={Brain}>
                The selection rule maximized cross-validated recall after
                penalizing a large recall–precision gap, then broke ties on F1 and
                ROC-AUC. Logistic regression was chosen for its balanced trade-off
                and interpretability on a small dataset.
              </Callout>
            </div>
          </div>

          <Card className="p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-navy">Held-out test metrics</h2>
              <Pill tone="neutral">measured once</Pill>
            </div>

            {modelStatus === "loading" && (
              <div className="mt-5 space-y-3" aria-label="Loading model metrics">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-9 animate-pulse rounded-[var(--radius-sm)] bg-surface" />
                ))}
              </div>
            )}

            {modelStatus === "error" && (
              <div className="mt-5">
                <Callout tone="warn" title="Metrics unavailable">
                  The model metadata could not be loaded, so no figures are shown.
                  This is not a low-risk result.
                </Callout>
              </div>
            )}

            {modelStatus === "ready" && metrics && (
              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4">
                {[
                  ["Accuracy", metrics.accuracy],
                  ["Precision", metrics.precision],
                  ["Recall", metrics.recall],
                  ["F1 score", metrics.f1],
                  ["ROC-AUC", metrics.roc_auc],
                  ["Brier score", metrics.brier],
                ].map(([label, value]) => (
                  <div key={label} className="border-b border-border pb-2">
                    <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                      {label}
                    </dt>
                    <dd className="mt-0.5 text-lg font-bold tabular-nums text-navy">
                      {value == null ? "—" : Number(value).toFixed(3)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            {modelStatus === "ready" && !metrics && (
              <p className="mt-5 text-sm text-muted">
                Test metrics were not available in the model metadata.
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted">
              <span>
                Test split:{" "}
                {modelInfo?.split
                  ? `${modelInfo.split.n_train} train / ${modelInfo.split.n_test} test`
                  : "see model info"}
              </span>
              <Button as="link" to="/model-info" variant="ghost" size="sm">
                Full model information
              </Button>
            </div>
          </Card>
        </div>
      </Section>

      {/* ---------------- Final CTA ---------------- */}
      <Section className="pb-20">
        <div className="overflow-hidden rounded-[var(--radius-lg)] bg-navy px-6 py-12 text-center sm:px-12">
          <h2 className="mx-auto max-w-2xl text-2xl font-bold leading-tight text-white sm:text-3xl">
            Ready to see how a model turns measurements into a probability?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-blue-100">
            Run an assessment with your own values, or explore the model information
            and dashboard first. Every result is generated live by the trained model.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button as="link" to="/assessment" size="lg" icon={ArrowRight}>
              Start risk assessment
            </Button>
            <Button as="link" to="/dashboard" variant="secondary" size="lg">
              View dashboard
            </Button>
          </div>
          <p className="mt-6 text-xs text-blue-200">
            Educational prototype. Not a diagnostic device. Not medical advice.
          </p>
        </div>
      </Section>
    </div>
  );
}
