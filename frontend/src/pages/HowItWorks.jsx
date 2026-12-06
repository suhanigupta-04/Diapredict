import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  FileJson,
  GitBranch,
  Layers,
  MessageSquareQuote,
  Scale,
  Server,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";
import {
  Button,
  Card,
  Callout,
  Pill,
  Section,
  SectionHeader,
  Stat,
} from "../components/ui.jsx";

const STEPS = [
  {
    id: "collect",
    icon: Database,
    title: "Dataset collection",
    text: "The project uses the Pima Indians Diabetes Database from UCI: 768 records and eight predictors, plus a binary recorded-outcome label. The local CSV mirrors the UCI distribution.",
  },
  {
    id: "preprocess",
    icon: Layers,
    title: "Data preprocessing",
    text: "Sentinel zeros in five fields are converted to missing and imputed with training medians, with missing indicators. Features are standardized. Preprocessing is fitted inside the pipeline on the training split only.",
  },
  {
    id: "train",
    icon: Cpu,
    title: "Model training",
    text: "Five classifiers (logistic regression, decision tree, random forest, SVM, XGBoost) are trained and compared with stratified 5-fold cross-validation on a 614-record training split.",
  },
  {
    id: "evaluate",
    icon: Scale,
    title: "Model evaluation",
    text: "The selected configuration is scored once on a 154-record held-out test split. Metrics include accuracy, precision, recall, F1, ROC-AUC and Brier score, with a confusion matrix and a threshold sweep.",
  },
  {
    id: "predict",
    icon: Brain,
    title: "Prediction generation",
    text: "At request time the eight raw form values are passed unchanged to the saved fitted pipeline. It returns the probability of a recorded outcome; the class is probability ≥ 0.5, the model's default threshold.",
  },
  {
    id: "explain",
    icon: MessageSquareQuote,
    title: "Feature contribution calculation",
    text: "Each feature is moved one at a time from its submitted value to the imputer's learned reference while the others stay fixed. The change in the model's log-odds is that feature's contribution. Contributions sum to the total log-odds shift.",
  },
];

const ARCHITECTURE = [
  { label: "React + Vite", detail: "Pages, forms, charts and styling", icon: FileJson },
  { label: "FastAPI", detail: "Validation, prediction and storage", icon: Server },
  { label: "scikit-learn / XGBoost", detail: "The fitted pipeline and model", icon: Brain },
  { label: "SQLite", detail: "Assessment history and dashboard aggregates", icon: Database },
];

export default function HowItWorks() {
  return (
    <div className="bg-surface">
      <section className="border-b border-border bg-white">
        <div className="mx-auto w-full max-w-[1250px] px-5 py-12 sm:px-8 lg:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
            How it works
          </p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
            From dataset to explanation
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
            A walkthrough of the actual pipeline: how data is collected, prepared,
            trained, evaluated, used to produce a prediction, and explained. Every
            step below reflects this project&apos;s code.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Pill tone="primary">
              <Database size={13} aria-hidden="true" /> 768 records · 8 features
            </Pill>
            <Pill tone="neutral">
              <Brain size={13} aria-hidden="true" /> Logistic regression
            </Pill>
            <Pill tone="neutral">
              <Server size={13} aria-hidden="true" /> FastAPI + SQLite
            </Pill>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1250px] space-y-8 px-5 py-12 sm:px-8 lg:py-16">
        <Section id="workflow" className="py-0">
          <SectionHeader
            eyebrow="Workflow"
            title="The six stages"
            description="The same flow the backend uses at runtime for every request."
          />
          <ol className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {STEPS.map(({ id, icon: Icon, title, text }, index) => (
              <li key={id}>
                <Card className="flex h-full gap-4 p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <Icon size={19} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold tabular-nums text-muted">
                        0{index + 1}
                      </span>
                      <h2 className="text-base font-bold text-navy">{title}</h2>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="architecture" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Architecture"
            title="How frontend and backend communicate"
            description="The browser never computes a prediction. It sends the eight values to the API and renders what the API returns."
          />
          <Card className="overflow-hidden">
            <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-y-0">
              {ARCHITECTURE.map(({ label, detail, icon: Icon }) => (
                <div key={label} className="flex items-start gap-3 p-5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-primary">
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-navy">{label}</p>
                    <p className="mt-0.5 text-sm text-muted">{detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="mt-5 rounded-[var(--radius-md)] border border-border bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">
              Request flow
            </p>
            <div className="mt-3 flex flex-col gap-2 text-sm text-muted lg:flex-row lg:flex-wrap lg:items-center">
              <span className="rounded-[var(--radius-sm)] bg-surface px-3 py-2 font-mono text-xs">
                POST /api/predict
              </span>
              <ArrowRight size={14} className="hidden lg:inline" aria-hidden="true" />
              <span className="rounded-[var(--radius-sm)] bg-surface px-3 py-2 font-mono text-xs">
                validate input
              </span>
              <ArrowRight size={14} className="hidden lg:inline" aria-hidden="true" />
              <span className="rounded-[var(--radius-sm)] bg-surface px-3 py-2 font-mono text-xs">
                run fitted pipeline
              </span>
              <ArrowRight size={14} className="hidden lg:inline" aria-hidden="true" />
              <span className="rounded-[var(--radius-sm)] bg-surface px-3 py-2 font-mono text-xs">
                store assessment (SQLite)
              </span>
              <ArrowRight size={14} className="hidden lg:inline" aria-hidden="true" />
              <span className="rounded-[var(--radius-sm)] bg-surface px-3 py-2 font-mono text-xs">
                return probability + contributions
              </span>
            </div>
          </div>
        </Section>

        <Section id="explainability" className="py-0">
          <SectionHeader
            eyebrow="Explainability"
            title="Why the contributions are trustworthy"
            description="The explanation is a computation over the same fitted model, not a separate heuristic."
          />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card className="p-5">
              <h3 className="text-sm font-bold text-navy">Baseline = learned medians</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                The reference values are the medians the fitted imputer learned on the
                training split, so "average" matches what the model itself treats as
                typical.
              </p>
            </Card>
            <Card className="p-5">
              <h3 className="text-sm font-bold text-navy">Additive in log-odds</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                For this logistic model, the per-feature contributions plus the
                baseline sum to the total change in log-odds for the submitted profile.
              </p>
            </Card>
            <Card className="p-5">
              <h3 className="text-sm font-bold text-navy">Same model, same pipeline</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                The explanation uses the exact loaded pipeline and preprocessing that
                produced the prediction — no separate approximation.
              </p>
            </Card>
          </div>
          <div className="mt-5">
            <Callout tone="info" title="Causation is not claimed" icon={ShieldCheck}>
              Contributions describe what this model learned for this profile. A
              positive contribution does not mean the measurement caused the recorded
              outcome.
            </Callout>
          </div>
        </Section>

        <Section id="cta" className="pb-0">
          <Card className="bg-navy p-8 text-center text-white">
            <h2 className="text-xl font-bold sm:text-2xl">
              See the whole pipeline in action
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-blue-100">
              Run an assessment to generate a prediction with contributions, then
              open the dashboard to see the stored record and aggregates.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button as="link" to="/assessment" size="lg" icon={ArrowRight}>
                Start an assessment
              </Button>
              <Button as="link" to="/model-info" variant="secondary" size="lg">
                Model information
              </Button>
            </div>
          </Card>
        </Section>
      </div>
    </div>
  );
}
