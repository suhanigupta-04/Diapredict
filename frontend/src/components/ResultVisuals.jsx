import { AlertTriangle, ShieldCheck, Stethoscope } from "lucide-react";

export const FEATURE_ORDER = [
  "Pregnancies",
  "Glucose",
  "BloodPressure",
  "SkinThickness",
  "Insulin",
  "BMI",
  "DiabetesPedigreeFunction",
  "Age",
];

export const FEATURE_LABELS = {
  Pregnancies: "Pregnancies",
  Glucose: "Glucose (mg/dL)",
  BloodPressure: "Blood pressure (mm Hg)",
  SkinThickness: "Skin thickness (mm)",
  Insulin: "Insulin (µU/mL)",
  BMI: "BMI",
  DiabetesPedigreeFunction: "Diabetes pedigree function",
  Age: "Age (years)",
};

export const LABEL_TO_KEY = {
  "Pregnancies": "pregnancies",
  "Glucose (mg/dL)": "glucose",
  "Blood pressure (mm Hg)": "blood_pressure",
  "Skin thickness (mm)": "skin_thickness",
  "Insulin (µU/mL)": "insulin",
  "BMI": "bmi",
  "Diabetes pedigree function": "diabetes_pedigree_function",
  "Age (years)": "age",
};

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

/** Format a value using the field's unit, if any. */
export function formatInput(key, value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const num = Number(value);
  const label = INPUT_LABELS[key] ?? key;
  const unit = INPUT_UNITS[key] ?? "";
  const decimals = key === "diabetes_pedigree_function" ? 3 : 1;
  const number = num.toLocaleString(undefined, {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  });
  return unit ? `${number} ${unit}` : number;
}

/** Map an explanation entry to a display record with a stable feature key. */
export function normalizeExplanations(explanations = []) {
  return explanations
    .filter((item) => item && item.feature)
    .map((item) => {
      const key = LABEL_TO_KEY[item.feature] ?? item.feature;
      return {
        key,
        feature: item.feature,
        label: FEATURE_LABELS[item.feature] ?? item.feature,
        value: item.contribution_log_odds,
        direction: item.direction ?? "neutral",
      };
    })
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}

/**
 * A probability gauge rendered with a real, accessible track. The position is
 * driven entirely by the model's probability; the label below states the
 * model's own threshold and never claims clinical meaning.
 */
export function ProbabilityGauge({ probability, threshold = 0.5, labelled }) {
  const pct = Math.max(0, Math.min(1, Number(probability) || 0)) * 100;
  const shown = pct.toFixed(1);
  const above = Number(probability) >= (Number(threshold) || 0.5);

  return (
    <div className="w-full">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
            Estimated risk
          </p>
          <p className="mt-1 text-4xl font-bold tabular-nums tracking-tight text-navy">
            {shown}%
            <span className="ml-2 text-sm font-normal text-muted">
              probability of a recorded diabetes outcome
            </span>
          </p>
        </div>
        <span
          className={`hidden shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold sm:inline-flex ${
            above
              ? "border-accent/30 bg-accent-soft text-accent"
              : "border-primary/20 bg-primary-soft text-primary"
          }`}
        >
          <Stethoscope size={14} aria-hidden="true" />
          {above ? "Above model threshold" : "Below model threshold"}
        </span>
      </div>

      <div
        className="gauge-track relative mt-4 h-4 w-full overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label={`Estimated diabetes risk: ${shown}%`}
        aria-valuetext={`${shown}% estimated risk`}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-white/40"
          style={{ width: `${pct}%` }}
        />
        <div
          className="absolute inset-y-0 left-0 w-0.5 bg-navy/80"
          style={{ left: `${Math.min(100, (Number(threshold) || 0.5) * 100)}%` }}
          title={`Model threshold: ${Number(threshold).toFixed(2)}`}
        />
      </div>

      <div className="mt-2 flex justify-between text-[11px] font-medium text-muted">
        <span>0%</span>
        <span className="text-navy">
          threshold {Number(threshold).toFixed(2)} (model default, not a clinical cut-off)
        </span>
        <span>100%</span>
      </div>

      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          This is the model&apos;s estimated probability, not a diagnosis. A single
          number at one threshold; the model does not know about factors outside
          these eight measurements.
        </span>
      </p>
    </div>
  );
}

/**
 * Horizontal diverging bar chart of per-feature contributions.
 *
 * Positive values raise the model's log-odds for this profile; negative values
 * lower it. The scale is symmetric so a negative bar has the same visual weight
 * as an equivalent positive one.
 */
export function ContributionChart({ explanations }) {
  const items = normalizeExplanations(explanations);
  const maxAbs = Math.max(0.0001, ...items.map((item) => Math.abs(item.value)));

  if (items.length === 0) {
    return (
      <p className="text-sm text-muted">
        No feature contributions were returned by the model.
      </p>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-3 flex items-center justify-between gap-3 text-xs font-semibold text-muted">
        <span>Lower risk ←</span>
        <span>This profile raises the estimate →</span>
      </div>

      <ul className="space-y-3">
        {items.map((item) => {
          const width = (Math.abs(item.value) / maxAbs) * 100;
          const positive = item.value >= 0;
          return (
            <li key={item.key ?? item.feature}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium text-text">{item.label}</span>
                <span
                  className={`shrink-0 tabular-nums font-semibold ${
                    positive ? "text-accent" : "text-primary"
                  }`}
                >
                  {item.value > 0 ? "+" : ""}
                  {item.value.toFixed(2)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
                  <div
                    className={`h-full rounded-full ${positive ? "bg-accent" : "bg-primary"}`}
                    style={{
                      width: `${Math.max(2, width)}%`,
                      marginLeft: positive ? "auto" : undefined,
                      float: positive ? "right" : "left",
                    }}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
        <span>
          Contributions show how much each input moved this model&apos;s estimate for
          this profile. They describe the model&apos;s calculation, not medical cause.
        </span>
      </p>
    </div>
  );
}

/** A neutral card showing the assessment metadata. */
export function MetaRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2 last:border-0">
      <dt className="shrink-0 text-xs font-semibold uppercase tracking-[0.08em] text-muted">{label}</dt>
      <dd className="text-right text-sm font-medium text-text">{value}</dd>
    </div>
  );
}
