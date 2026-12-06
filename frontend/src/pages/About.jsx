import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  CheckCircle2,
  Database,
  ExternalLink,
  HeartPulse,
  Info,
  Scale,
  Target,
  Users,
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
import { fetchModelInfo } from "../services/assessmentApi.js";

const OBJECTIVES = [
  "Build an educational, reproducible model that predicts diabetes risk from eight measurements.",
  "Compare several classifiers with cross-validation and document why the final model was chosen.",
  "Provide a transparent explanation of each prediction rather than a bare number.",
  "Store assessments so the dashboard can show real, aggregated usage.",
  "Clearly state limitations so the project is not mistaken for a clinical tool.",
];

const STACK = [
  { group: "Frontend", items: ["React 19", "Vite 7", "Tailwind CSS v4", "Recharts", "Lucide icons"] },
  { group: "Backend", items: ["FastAPI", "Uvicorn", "Pydantic", "SQLite"] },
  { group: "Machine learning", items: ["scikit-learn", "XGBoost", "Pandas", "NumPy"] },
  { group: "Analysis", items: ["SHAP", "Matplotlib", "Seaborn"] },
];

export default function About() {
  const [modelInfo, setModelInfo] = useState(null);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;
    fetchModelInfo().then((response) => {
      if (cancelled) return;
      if (response.ok) {
        setModelInfo(response.data);
        setStatus("ready");
      } else {
        setStatus("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = modelInfo?.test_metrics ?? null;
  const selection = modelInfo?.selection ?? {};

  return (
    <div className="bg-surface">
      <section className="border-b border-border bg-white">
        <div className="mx-auto w-full max-w-[1250px] px-5 py-12 sm:px-8 lg:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">About</p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
            What DiaPredict is — and what it is not
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
            An educational machine-learning project that estimates the
            probability of a recorded diabetes diagnosis from eight measurements,
            then explains the estimate. It is a learning artifact, not a medical device.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Pill tone="primary">
              <HeartPulse size={13} aria-hidden="true" /> Educational prototype
            </Pill>
            <Pill tone="neutral">
              <Database size={13} aria-hidden="true" /> Pima Indians Diabetes
            </Pill>
            <Pill tone="neutral">
              <Target size={13} aria-hidden="true" /> Logistic regression
            </Pill>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1250px] space-y-8 px-5 py-12 sm:px-8 lg:py-16">
        <Section id="problem" className="py-0">
          <SectionHeader
            eyebrow="Problem"
            title="Why a machine-learning project"
            description="Diabetes is common and often silent early on. Public research datasets let students build and evaluate a transparent model, and to see exactly how predictions are produced and where they can go wrong."
          />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <Target size={17} className="text-primary" aria-hidden="true" /> Early awareness
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Understanding common measurements and how models use them builds
                health and data literacy.
              </p>
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <Scale size={17} className="text-accent" aria-hidden="true" /> Honest comparison
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Comparing classifiers with cross-validation shows why the final
                model was chosen and why a single number is not the whole story.
              </p>
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-navy">
                <BookOpen size={17} className="text-success" aria-hidden="true" /> Explainability
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Per-feature contributions make the model&apos;s reasoning inspectable
                instead of a black box.
              </p>
            </Card>
          </div>
        </Section>

        <Section id="objectives" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Objectives"
            title="What this project set out to do"
          />
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {OBJECTIVES.map((text, index) => (
              <li
                key={index}
                className="flex items-start gap-3 rounded-[var(--radius-md)] border border-border bg-white p-4 text-sm leading-relaxed text-text"
              >
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="dataset" className="py-0">
          <SectionHeader
            eyebrow="Data"
            title="The dataset and the population"
            description="The model was trained on a single, small, historical dataset. These limits are central to interpreting any result."
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Records" value={modelInfo?.dataset?.n_records ?? "768"} detail="Rows in the dataset" icon={Database} />
            <Stat label="Predictors" value="8" detail="The model inputs" />
            <Stat
              label="Class balance"
              value={modelInfo?.dataset?.class_distribution
                ? `${modelInfo.dataset.class_distribution["0"]} / ${modelInfo.dataset.class_distribution["1"]}`
                : "500 / 268"}
              detail="No diabetes / diabetes recorded"
              tone="accent"
            />
            <Stat label="Population" value="21+" detail="Women of Pima Indian heritage, Arizona" />
          </div>

          <div className="mt-6">
            <Callout tone="warn" title="Read the provenance carefully" icon={Info}>
              The dataset reflects one historical population and labels the recorded
              outcome, not an adjudicated diagnosis. Results do not generalize to
              other groups, ages, or clinical settings.
            </Callout>
          </div>
        </Section>

        <Section id="model" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Model"
            title="Algorithm and evaluation"
            description={
              selection.rule ??
              "Logistic regression was selected by cross-validated recall with a recall–precision gap penalty."
            }
          />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Held-out test metrics</h3>
              {status === "ready" && metrics ? (
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">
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
              ) : (
                <p className="mt-3 text-sm text-muted">
                  Test metrics are not available from the model metadata.
                </p>
              )}
              <p className="mt-4 text-xs leading-relaxed text-muted">
                These are measured on a held-out split and are not a claim of
                generalisable accuracy. The 0.5 cut-off is a model default, not a
                clinical threshold.
              </p>
            </Card>
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Why this model</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Selection maximized cross-validated recall after penalizing a
                large recall–precision gap, then broke ties on F1 and ROC-AUC.
                Logistic regression offers a balanced trade-off and is
                interpretable, which matters for an educational project. The
                comparison also included decision tree, random forest, SVM and
                XGBoost.
              </p>
              <div className="mt-4">
                <Button as="link" to="/model-info" variant="secondary" size="sm">
                  Full comparison & metrics
                </Button>
              </div>
            </Card>
          </div>
        </Section>

        <Section id="stack" className="py-0">
          <SectionHeader
            eyebrow="Technology"
            title="Technology stack"
            description="The stack used to build, serve and evaluate the project."
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STACK.map(({ group, items }) => (
              <Card key={group} className="p-5">
                <h3 className="text-sm font-bold text-navy">{group}</h3>
                <ul className="mt-3 space-y-1.5">
                  {items.map((item) => (
                    <li key={item} className="flex items-center gap-2 text-sm text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </Section>

        <Section id="limitations" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Limitations"
            title="What this project cannot do"
            description="These limits are part of the result, not footnotes."
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              "Not a diagnostic device; does not replace laboratory testing or medical advice.",
              "Small, single-population, single-era dataset with no external validation.",
              "The recorded outcome may not reflect true disease status.",
              "Imputation of sentinel zeros is a modeling assumption, not a measurement.",
              "Test recall of about 0.69 means many recorded cases would be classified negative at the default threshold.",
              "Calibration is imperfect; probabilities are model scores, not personalised clinical risk.",
              "No accounts, no persistence beyond a local SQLite file, no hosting configuration.",
              "No new model inputs by design — only the eight dataset features.",
            ].map((item) => (
              <div
                key={item}
                className="flex items-start gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-4 text-sm leading-relaxed text-text"
              >
                <Info size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                {item}
              </div>
            ))}
          </div>
        </Section>

        <Section id="cta" className="pb-0">
          <Card className="bg-navy p-8 text-center text-white">
            <h2 className="text-xl font-bold sm:text-2xl">Explore the project</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-blue-100">
              Run an assessment, review the model information, or open the
              dashboard to see how stored assessments are aggregated.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button as="link" to="/assessment" size="lg" icon={HeartPulse}>
                Run an assessment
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
