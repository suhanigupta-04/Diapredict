import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Database,
  ExternalLink,
  Info,
  Layers,
  Scale,
  ShieldCheck,
  TrendingUp,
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
import { api } from "../services/api.js";
import { formatNumber } from "../lib/format.js";

export default function Dataset() {
  const [dataset, setDataset] = useState(null);
  const [stats, setStats] = useState(null);
  const [byOutcome, setByOutcome] = useState(null);
  const [correlationPairs, setCorrelationPairs] = useState(null);
  const [labels, setLabels] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.dataset()
      .then((r) => {
        if (!r.ok) return null;
        const info = r.data?.info;
        if (!info) return null;
        return {
          dataset: {
            n_rows: info.n_rows,
            n_columns: info.n_columns,
            columns: info.columns,
            source_file: info.source_file,
            url: info.url,
            target_distribution: info.target_distribution,
            class_balance: info.class_balance,
            features: info.features,
            feature_labels: info.feature_labels,
          },
          stats: info.statistics,
          byOutcome: info.by_outcome,
          correlationPairs: info.correlation_pairs,
          labels: info.feature_labels,
        };
      })
      .then((payload) => {
        if (cancelled) return;
        if (payload) {
          setDataset(payload.dataset);
          setStats(payload.stats);
          setByOutcome(payload.byOutcome);
          setCorrelationPairs(payload.correlationPairs);
          setLabels(payload.labels);
          setStatus("ready");
        } else {
          setError("The dataset could not be loaded from the server.");
          setStatus("error");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("The dataset request failed unexpectedly.");
          setStatus("error");
        }
      });
    return () => { cancelled = true; };
  }, []);

  if (status === "loading") {
    return (
      <div className="mx-auto flex w-full max-w-[1250px] flex-col items-center justify-center px-5 py-24 text-center sm:px-8">
        <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />
        <p className="mt-4 text-sm font-medium text-muted">Loading dataset...</p>
      </div>
    );
  }

  if (status === "error" || !dataset) {
    return (
      <div className="mx-auto w-full max-w-[1000px] px-5 py-14 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Dataset</p>
        <h1 className="mt-2 text-2xl font-bold text-navy sm:text-3xl">Dataset unavailable</h1>
        <div className="mt-5">
          <Callout tone="warn" title="The dataset could not be loaded" icon={Info}>
            {error}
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

  const columns = dataset.columns ?? [];
  const features = dataset.features ?? [];
  const targetDistribution = dataset.target_distribution ?? {};
  const nNoDiabetes = targetDistribution["0"] ?? 0;
  const nDiabetes = targetDistribution["1"] ?? 0;
  const totalRows = nNoDiabetes + nDiabetes;
  const noShare = totalRows > 0 ? (100 * nNoDiabetes) / totalRows : 0;
  const diabetesShare = totalRows > 0 ? (100 * nDiabetes) / totalRows : 0;

  const statColumns = columns.filter((c) => c !== "Outcome");
  const missingHeavyFields = ["SkinThickness", "Insulin", "BloodPressure", "BMI", "Glucose"];

  return (
    <div className="bg-surface">
      <section className="border-b border-border bg-white">
        <div className="mx-auto w-full max-w-[1250px] px-5 py-12 sm:px-8 lg:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Dataset</p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
            The data behind the model
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
            This model learned from a public research dataset, not from live clinical data.
            The figures below come directly from the dataset file on the server.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Pill tone="primary">
              <Database size={13} aria-hidden="true" /> {dataset.n_rows ?? "768"} records
            </Pill>
            <Pill tone="neutral">
              <Layers size={13} aria-hidden="true" /> {dataset.n_columns ?? "9"} fields
            </Pill>
            <Pill tone="neutral">
              <Scale size={13} aria-hidden="true" /> {columns.length ?? "9"} columns
            </Pill>
          </div>
          <p className="mt-4 text-xs text-muted">
            Source file: {dataset.source_file ?? "pima-indians-diabetes.data.csv"}
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1250px] space-y-8 px-5 py-12 sm:px-8 lg:py-16">
        <Section id="overview" className="py-0">
          <SectionHeader
            eyebrow="Overview"
            title="What is in the dataset"
            description="A public diabetes research dataset: 768 records, nine columns, and a binary outcome."
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Records" value={dataset.n_rows ?? "—"} detail="Rows in the dataset" icon={Database} />
            <Stat label="Fields" value={dataset.n_columns ?? "—"} detail="Columns in the file" icon={Layers} />
            <Stat
              label="Class balance"
              value={dataset.class_balance ? `${dataset.class_balance[0]} / ${dataset.class_balance[1]}` : `${nNoDiabetes} / ${nDiabetes}`}
              detail="No diabetes / diabetes recorded"
              tone="accent"
            />
            <Stat label="Outcome" value="Outcome" detail="Binary label; 1 = diabetes recorded" />
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button as="link" to="/dataset/explore" variant="secondary" size="sm" icon={ArrowRight}>
              Explore the raw records
            </Button>
            <Button as="link" to="/compare" variant="secondary" size="sm" icon={ArrowRight}>
              Compare your measurements
            </Button>
            <Button as="link" to="/model-info" variant="secondary" size="sm" icon={ArrowRight}>
              See what the model learned
            </Button>
          </div>
        </Section>

        <Section id="target" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Outcome"
            title="What the model was trained to predict"
            description="The outcome is the recorded result in the dataset, not an adjudicated clinical diagnosis."
          />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Class distribution</h3>
              <div className="mt-4 flex items-baseline gap-3">
                <div className="flex-1 rounded-[var(--radius-sm)] bg-accent-soft p-4 text-center">
                  <p className="text-3xl font-bold tabular-nums text-accent">{nNoDiabetes}</p>
                  <p className="text-xs text-muted">No diabetes recorded</p>
                  <p className="mt-1 text-xs font-semibold text-muted">{noShare.toFixed(1)}%</p>
                </div>
                <div className="flex-1 rounded-[var(--radius-sm)] bg-[#f0fdf4] p-4 text-center">
                  <p className="text-3xl font-bold tabular-nums text-success">{nDiabetes}</p>
                  <p className="text-xs text-muted">Diabetes recorded</p>
                  <p className="mt-1 text-xs font-semibold text-muted">{diabetesShare.toFixed(1)}%</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-muted">
                The classes are imbalanced. Accuracy alone is a weak signal here; recall of
                the positive class and precision–recall behavior matter more for a screening tool.
              </p>
            </Card>
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Feature means by outcome</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                      <th scope="col" className="py-2 pr-3 font-semibold">Feature</th>
                      <th scope="col" className="py-2 pr-3 font-semibold text-accent">No diabetes</th>
                      <th scope="col" className="py-2 pr-3 font-semibold text-success">Diabetes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statColumns.length === 0 ? (
                      <tr>
                        <td className="py-3 pr-3 text-muted">Feature breakdown not available in this dataset view.</td>
                      </tr>
                    ) : (
                      statColumns.map((col) => {
                        const row = byOutcome?.[col];
                        const noMean = row?.no_diabetes_mean;
                        const diabMean = row?.diabetes_mean;
                        return (
                          <tr key={col} className="border-b border-border/70 last:border-0">
                            <td className="py-2 pr-3 font-mono text-xs font-semibold text-navy">{col}</td>
                            <td className="py-2 pr-3 font-mono tabular-nums text-accent">
                              {noMean == null ? "—" : formatNumber(noMean)}
                            </td>
                            <td className="py-2 pr-3 font-mono tabular-nums text-success">
                              {diabMean == null ? "—" : formatNumber(diabMean)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-sm text-muted">
                Average feature values split by the two outcome groups in the dataset.
                This reproduces the kind of comparison usually shown in the dataset’s exploratory
                analysis, without running the model.
              </p>
            </Card>
          </div>
        </Section>

        <Section id="fields" className="py-0">
          <SectionHeader
            eyebrow="Fields"
            title="The nine fields"
            description="Eight predictors and one binary target."
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">Field</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">Description</th>
                  <th scope="col" className="py-2.5 font-semibold">Used as input</th>
                </tr>
              </thead>
              <tbody>
                {columns.map((col) => (
                  <tr key={col} className="border-b border-border/70 last:border-0">
                    <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy">{col}</td>
                    <td className="py-2.5 pr-4 text-muted">
                      {labels?.[col] ?? "—"}
                    </td>
                    <td className="py-2.5">
                      <Pill tone={col === "Outcome" ? "neutral" : "primary"}>
                        <CheckCircle2 size={12} aria-hidden="true" />
                        {col === "Outcome" ? "Target" : "Yes"}
                      </Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="correlations" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Correlations"
            title="Where the dataset shows the strongest linear relationships"
            description="The six strongest Pearson correlations between features in this dataset."
          />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Strongest feature pairs</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                      <th scope="col" className="py-2.5 pr-4 font-semibold">Feature A</th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">Feature B</th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold text-navy">r</th>
                    </tr>
                  </thead>
                  <tbody>
                    {correlationPairs == null || correlationPairs.length === 0 ? (
                      <tr>
                        <td className="py-3 pr-4 text-muted">Correlation data is not available in this dataset view.</td>
                      </tr>
                    ) : (
                      correlationPairs.map((pair) => (
                        <tr key={pair.pair.join("__")} className="border-b border-border/70 last:border-0">
                          <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy">{pair.a}</td>
                          <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy">{pair.b}</td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-navy">{pair.r.toFixed(3)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-sm text-muted">
                These come directly from the dataset file on the server; they are not derived from the model.
              </p>
            </Card>
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">How to read this</h3>
              <div className="mt-3 space-y-2 text-sm text-muted">
                <p>
                  A value near +1 means the two features move together; a value near -1 means they move in opposite directions.
                </p>
                <p>
                  The strongest pairs here are the kind of relationships EDA surface before training, not a statement about cause.
                </p>
              </div>
            </Card>
          </div>
        </Section>

        <Section id="class-profile" className="py-0">
          <SectionHeader
            eyebrow="Class profile"
            title="How the two outcome groups differ"
            description="Average feature values for each outcome group in the dataset."
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">Feature</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold text-accent">No diabetes</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold text-success">Diabetes</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold text-muted">Whole dataset</th>
                </tr>
              </thead>
              <tbody>
                  {statColumns.length === 0 ? (
                    <tr>
                      <td className="py-3 pr-4 text-muted">Feature breakdown not available in this dataset view.</td>
                    </tr>
                  ) : (
                    statColumns.map((col) => {
                      const row = byOutcome?.[col];
                      const noMean = row?.no_diabetes_mean;
                      const diabMean = row?.diabetes_mean;
                      const wholeMean = stats?.[col]?.mean;
                      return (
                        <tr key={col} className="border-b border-border/70 last:border-0">
                          <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy">{col}</td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-accent">
                            {noMean == null ? "—" : formatNumber(noMean)}
                          </td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-success">
                            {diabMean == null ? "—" : formatNumber(diabMean)}
                          </td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-muted">
                            {wholeMean == null ? "—" : formatNumber(wholeMean)}
                          </td>
                        </tr>
                      );
                    })
                  )}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted">
            This table mirrors the kind of split usually shown in the dataset’s exploratory analysis.
            The differences between the two groups are what make the model learnable; they are not a clinical cut-off.
          </p>
        </Section>

        <Section id="source" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Provenance"
            title="Where this data comes from"
            description="The dataset is public and commonly used in machine-learning education."
          />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Source</h3>
              <p className="mt-2 text-sm leading-relaxed text-text">
                Pima Indians Diabetes Database,{" "}
                <a
                  href={dataset.url ?? "https://archive.ics.uci.edu/dataset/89/pima-indians-diabetes"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-primary"
                >
                  UCI Machine Learning Repository
                  <ExternalLink size={12} className="inline mr-1 align-middle -mt-0.5" aria-hidden="true" />
                </a>
                .
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Public domain. Originally collected by the National Institute of Diabetes and
                Digestive and Kidney Diseases from women of Pima Indian heritage aged 21+ who were
                screened near Phoenix, Arizona.
              </p>
            </Card>
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">What the numbers say</h3>
              <div className="mt-3 space-y-2 text-sm text-muted">
                <p>
                  {(stats?.["Glucose"] ?? null) && (
                    <span>
                      Glucose averaged {formatNumber(stats.Glucose.mean)} mg/dL across the {dataset.n_rows} records; the median was {formatNumber(stats.Glucose.median)}.
                      The dataset marks {stats.Glucose.zeros} records with a zero glucose value as missing.
                    </span>
                  )}
                </p>
                <p>
                  Insulin averaged {formatNumber(stats?.["Insulin"]?.mean ?? 0)} µU/ml, but the median was only {formatNumber(stats?.["Insulin"]?.median ?? 0)} because {stats?.["Insulin"]?.zeros ?? 0} records reported zero insulin and those are treated as missing.
                </p>
                <p>
                  Skin thickness shows the same pattern: a mean of {formatNumber(stats?.["SkinThickness"]?.mean ?? 0)} mm against a median of {formatNumber(stats?.["SkinThickness"]?.median ?? 0)} because {stats?.["SkinThickness"]?.zeros ?? 0} records are zero.
                </p>
              </div>
            </Card>
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Known data-quality issues</h3>
              <Callout tone="warn" title="Zeros are often missing values" icon={ShieldCheck}>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    Blood pressure, skin thickness, insulin, BMI and glucose can be physiologically
                    impossible at zero, so zeros in those fields are treated as missing.
                  </li>
                  <li>
                    Insulin is missing in a large share of records; skin thickness is also very sparse.
                  </li>
                  <li>
                    Pregnancies = 0 is kept as a real value: it is a legitimate count.
                  </li>
                </ul>
              </Callout>
            </Card>
          </div>
          <div className="mt-6">
            <Callout tone="info" title="Why this matters" icon={Database}>
              The model inherits these limitations. It should be read as an educational artifact
              built from a single, imperfect public dataset — not as a validated clinical instrument.
            </Callout>
          </div>
        </Section>

        <Section className="pb-0">
          <Card className="bg-navy text-white">
            <div className="flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
              <div>
                <h2 className="text-xl font-bold">Use the data</h2>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-blue-100">
                  Browse the raw records, or compare your own measurements against the dataset.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button as="link" to="/dataset/explore" icon={ArrowRight}>
                  Explore dataset
                </Button>
                <Button as="link" to="/compare" variant="secondary">
                  Compare profile
                </Button>
              </div>
            </div>
          </Card>
        </Section>
      </div>
    </div>
  );
}
