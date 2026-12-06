import { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  Button,
  Card,
  Callout,
  Pill,
  Section,
  SectionHeader,
} from "../components/ui.jsx";
import { api } from "../services/api.js";
import { formatNumber, formatZ } from "../lib/format.js";

const featureSpec = [
  { key: "pregnancies", label: "Pregnancies", unit: "", min: 0, max: 30, step: 1 },
  { key: "glucose", label: "Glucose", unit: "mg/dL", min: 0, max: 400, step: 0.1 },
  { key: "blood_pressure", label: "Blood pressure", unit: "mm Hg", min: 0, max: 300, step: 1 },
  { key: "skin_thickness", label: "Skin thickness", unit: "mm", min: 0, max: 120, step: 1 },
  { key: "insulin", label: "Insulin", unit: "µU/mL", min: 0, max: 1200, step: 1 },
  { key: "bmi", label: "BMI", unit: "kg/m²", min: 0, max: 100, step: 0.1 },
  { key: "diabetes_pedigree_function", label: "Diabetes pedigree function", unit: "", min: 0, max: 3, step: 0.001 },
  { key: "age", label: "Age", unit: "years", min: 18, max: 120, step: 1 },
];

export default function ProfileCompare() {
  const [inputs, setInputs] = useState({
    pregnancies: 6,
    glucose: 148,
    blood_pressure: 72,
    skin_thickness: 35,
    insulin: 0,
    bmi: 33.6,
    diabetes_pedigree_function: 0.627,
    age: 50,
  });

  const [dataset, setDataset] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);

  const datasetStats = dataset?.statistics ?? {};
  const byOutcome = comparison?.by_outcome ?? {};
  const zScores = comparison?.z_scores ?? {};
  const manhattan = comparison?.median_manhattan_distance_by_outcome ?? {};

  const submitCompare = useCallback(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    api.datasetCompare(inputs)
      .then((r) => {
        if (cancelled) return;
        if (r.ok) {
          setComparison(r.data?.compare ?? null);
          if (r.data?.compare) setStatus("ready");
          else {
            setError("Compare did not return a result.");
            setStatus("error");
          }
        } else {
          setError("Compare did not return a result.");
          setStatus("error");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not compare this profile.");
          setStatus("error");
        }
      });
    return () => { cancelled = true; };
  }, [inputs]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.dataset().then((r) => (r.ok ? r.data?.info : null)).catch(() => null),
      submitCompare(),
    ]).then(([info]) => {
      if (cancelled) return;
      if (info) setDataset(info);
      else if (status !== "ready") {
        setError("The dataset could not be loaded from the server.");
        setStatus("error");
      }
    });
    return () => { cancelled = true; };
  }, [submitCompare]);

  useEffect(() => {
    if (status === "ready" && comparison) return;
    const cleanup = submitCompare();
    return cleanup;
  }, []);

  const update = (key, raw) => {
    const value = raw === "" ? "" : Number(raw);
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const updateAndSubmit = useCallback((key, raw) => {
    update(key, raw);
    submitCompare();
  }, [submitCompare]);

  const statColumns = featureSpec.map((s) => s.key);
  const zColumns = featureSpec.map((s) => s.key);

  const COL_MAP = {
    pregnancies: "Pregnancies",
    glucose: "Glucose",
    blood_pressure: "BloodPressure",
    skin_thickness: "SkinThickness",
    insulin: "Insulin",
    bmi: "BMI",
    diabetes_pedigree_function: "DiabetesPedigreeFunction",
    age: "Age",
  };
  const capCol = (col) => COL_MAP[col] ?? col;

  const noDiabMean = (col) => byOutcome?.[capCol(col)]?.no_diabetes_mean;
  const diabMean = (col) => byOutcome?.[capCol(col)]?.diabetes_mean;
  const wholeMean = (col) => datasetStats?.[capCol(col)]?.mean;

  return (
    <div className="bg-surface">
      <div className="mx-auto w-full max-w-[1250px] px-5 py-12 sm:px-8 lg:py-16">
        <div className="mb-4 flex items-center gap-2 text-sm text-muted">
          <Link to="/dataset" className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-1.5 text-sm font-semibold text-navy hover:bg-surface hover:text-navy">
            <ArrowLeft size={15} aria-hidden="true" />
            Dataset
          </Link>
          <span className="text-muted">/</span>
          <span className="font-semibold text-navy">Compare</span>
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">
          Compare a profile with the dataset
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          Enter a set of measurements and see how it compares with the public dataset behind
          this model: the population average, the two outcome groups, and how unusual each value is
          relative to the data.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 space-y-5">
            <Card className="p-5">
              <SectionHeader
                eyebrow="Inputs"
                title="Your measurements"
                description="These are the same eight fields the model uses. Missing values in the real dataset are often encoded as zero; you can enter a 0 where a value was not measured."
              />
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {featureSpec.map(({ key, label, unit, min, max, step }) => (
                  <div key={key} className="rounded-[var(--radius-sm)] border border-border bg-surface p-4">
                    <label className="block text-sm font-semibold text-navy">{label}</label>
                    <p className="mt-0.5 text-xs text-muted">{unit}</p>
                    <input
                      type="number"
                      min={min}
                      max={max}
                      step={step}
                      className="mt-2 w-full rounded-[var(--radius-sm)] border border-border bg-white px-3 py-2 text-sm text-navy placeholder:text-muted focus:border-primary focus:outline-none"
                      placeholder={min}
                      value={inputs[key] ?? ""}
                      onChange={(e) => updateAndSubmit(key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-5">
                <Button onClick={submitCompare} icon={ArrowRight}>
                  Compare this profile
                </Button>
              </div>
              {status === "loading" && (
                <p className="mt-3 text-sm text-muted">Comparing with the dataset...</p>
              )}
              {status === "error" && (
                <p className="mt-3 text-sm text-accent">{error}</p>
              )}
            </Card>

            <Card className="p-5">
              <SectionHeader
                eyebrow="Interpretation"
                title="How to read the comparison"
                description="The numbers below describe the dataset, not a diagnosis."
              />
              <div className="mt-4 space-y-3 text-sm text-muted">
                <p>
                  <span className="text-text font-semibold">Outcome cohorts</span> show the average
                  measurement for people in the dataset whose recorded outcome was negative or positive.
                  These are associations in a single population.
                </p>
                <p>
                  <span className="text-text font-semibold">Z-scores</span> show how many standard
                  deviations each input is from the dataset mean. A positive value means higher than
                  average; a negative value means lower.
                </p>
                <p>
                  <span className="text-text font-semibold">Median Manhattan distance</span> shows how
                  many total units a profile is from the average profile of each outcome group. Smaller
                  is closer to the typical member of that group.
                </p>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-2 space-y-5">
            <Card className="p-5">
              <SectionHeader
                eyebrow="Dataset"
                title="Population reference"
                description="These are the dataset averages for each field."
              />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                      <th scope="col" className="py-2.5 pr-4 font-semibold">Field</th>
                      <th scope="col" className="py-2.5 font-semibold">Whole dataset mean</th>
                      <th scope="col" className="py-2.5 font-semibold text-accent">No-diabetes mean</th>
                      <th scope="col" className="py-2.5 font-semibold text-success">Diabetes mean</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statColumns.length === 0 ? (
                      <tr>
                        <td className="py-3 pr-4 text-muted">Feature breakdown not available in this dataset view.</td>
                      </tr>
                    ) : (
                      statColumns.map((k) => (
                        <tr key={k} className="border-b border-border/70 last:border-0">
                          <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy">{k}</td>
                          <td className="py-2.5 font-mono tabular-nums text-navy">
                            {wholeMean(k) == null ? "—" : formatNumber(wholeMean(k))}
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-accent">
                            {noDiabMean(k) == null ? "—" : formatNumber(noDiabMean(k))}
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-success">
                            {diabMean(k) == null ? "—" : formatNumber(diabMean(k))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            {status === "ready" && comparison && (
              <Card className="p-5">
                <SectionHeader
                  eyebrow="Comparison"
                  title="How this profile compares"
                  description="Read against the population, not against a clinical cut-off."
                />
                <div className="mt-4 space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                          <th scope="col" className="py-2.5 pr-4 font-semibold">Field</th>
                          <th scope="col" className="py-2.5 pr-4 text-right font-semibold">Your value</th>
                          <th scope="col" className="py-2.5 text-right font-semibold">Z-score</th>
                          <th scope="col" className="py-2.5 text-right font-semibold text-accent">No-diabetes mean</th>
                          <th scope="col" className="py-2.5 text-right font-semibold text-success">Diabetes mean</th>
                        </tr>
                      </thead>
                      <tbody>
                        {zColumns.length === 0 ? (
                          <tr>
                            <td className="py-3 pr-4 text-muted">Comparison data is not available in this dataset view.</td>
                          </tr>
                        ) : (
                          zColumns.map((k) => (
                            <tr key={k} className="border-b border-border/70 last:border-0">
                              <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy">{k}</td>
                              <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-navy">
                                {inputs[k] == null ? "—" : formatNumber(inputs[k])}
                              </td>
                              <td className="py-2.5 text-right font-mono tabular-nums text-navy">
                                {formatZ(zScores?.[capCol(k)])}
                              </td>
                              <td className="py-2.5 text-right font-mono tabular-nums text-accent">
                                {noDiabMean(k) == null ? "—" : formatNumber(noDiabMean(k))}
                              </td>
                              <td className="py-2.5 text-right font-mono tabular-nums text-success">
                                {diabMean(k) == null ? "—" : formatNumber(diabMean(k))}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-[var(--radius-sm)] border border-border bg-surface p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                        No-diabetes group
                      </p>
                      <p className="mt-2 text-xl font-bold tabular-nums text-accent">
                        {manhattan?.[0]?.median_manhattan_distance == null
                          ? "—"
                          : formatNumber(manhattan[0].median_manhattan_distance)}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Median Manhattan distance from the typical non-diabetes profile.
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Cohort size: {manhattan?.[0]?.cohort_size ?? "—"}.
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] border border-border bg-surface p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                        Diabetes group
                      </p>
                      <p className="mt-2 text-xl font-bold tabular-nums text-success">
                        {manhattan?.[1]?.median_manhattan_distance == null
                          ? "—"
                          : formatNumber(manhattan[1].median_manhattan_distance)}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Median Manhattan distance from the typical diabetes profile.
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Cohort size: {manhattan?.[1]?.cohort_size ?? "—"}.
                      </p>
                    </div>
                  </div>

                  <Callout tone="info" title="Read carefully" icon={ArrowLeft}>
                    Z-scores near zero mean the input is close to the dataset average. Large positive or
                    negative z-scores mean the input is unusual relative to this dataset. These are
                    dataset-statistics comparisons, not clinical thresholds.
                  </Callout>
                </div>
              </Card>
            )}

            {status !== "ready" && !comparison && (
              <Card className="p-5">
                <SectionHeader
                  eyebrow="Comparison"
                  title="Waiting for a result"
                  description="Submit a profile to see the comparison."
                />
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
