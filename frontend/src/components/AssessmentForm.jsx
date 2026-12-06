import { useState } from "react";
import Field from "./Field.jsx";
import { Callout, inputClass, Button } from "./ui.jsx";
import { CircleHelp, FlaskConical, HeartPulse, Activity } from "lucide-react";

/**
 * The eight model inputs, grouped the way the assessment is presented.
 *
 * Group 1 = measurements a person can observe; group 2 = laboratory values.
 * Zero is a valid value for Pregnancies and for the sentinel-zero fields, but
 * is interpreted by the model as "missing" in those five fields. We never
 * convert a zero to another number, and we never auto-fill a field.
 */
export const FIELDS = [
  {
    group: "basic",
    title: "Basic health measurements",
    description: "Values you can observe or read from a routine check.",
    items: [
      { key: "age", label: "Age", unit: "years", min: 18, max: 120, placeholder: "e.g. 42", hint: "18–120 years." },
      { key: "pregnancies", label: "Pregnancies", unit: "", min: 0, max: 30, placeholder: "e.g. 2", hint: "0 is valid (never pregnant)." },
      { key: "bmi", label: "Body Mass Index (BMI)", unit: "", min: 0, max: 100, placeholder: "e.g. 32.1", hint: "Weight relative to height (kg/m²)." },
      { key: "blood_pressure", label: "Blood pressure", unit: "mm Hg", min: 0, max: 300, placeholder: "e.g. 72", hint: "Diastolic reading." },
    ],
  },
  {
    group: "lab",
    title: "Laboratory measurements",
    description: "Values from a glucose tolerance or serum panel.",
    items: [
      { key: "glucose", label: "Glucose", unit: "mg/dL", min: 0, max: 400, placeholder: "e.g. 148", hint: "0 means missing; the model imputes it." },
      { key: "insulin", label: "Insulin", unit: "µU/mL", min: 0, max: 1200, placeholder: "e.g. 0", hint: "0 means missing; the model imputes it." },
      { key: "skin_thickness", label: "Skin thickness", unit: "mm", min: 0, max: 120, placeholder: "e.g. 35", hint: "Triceps fold; 0 means missing." },
      { key: "diabetes_pedigree_function", label: "Diabetes pedigree function", unit: "", min: 0, max: 3, step: "0.001", placeholder: "e.g. 0.627", hint: "Family-history score from the dataset." },
    ],
  },
];

export const FIELD_MAP = Object.fromEntries(FIELDS.flatMap((group) => group.items).map((item) => [item.key, item]));

export const EMPTY_VALUES = Object.fromEntries(FIELDS.flatMap((group) => group.items).map((item) => [item.key, ""]));

export const payloadFromValues = (values) =>
  Object.fromEntries(FIELDS.flatMap((group) => group.items).map((item) => [item.key, Number(values[item.key])]));

export const fieldLabel = (key) => FIELD_MAP[key]?.label ?? key;

/** Client-side validation mirroring the backend's sanity bounds. */
export function validate(values) {
  const errors = {};
  for (const item of FIELDS.flatMap((group) => group.items)) {
    const raw = values[item.key];
    const label = item.label;

    if (raw === "" || raw === null || raw === undefined) {
      errors[item.key] = `${label} is required.`;
      continue;
    }
    const number = Number(raw);
    if (!Number.isFinite(number)) {
      errors[item.key] = `Enter a number for ${label}.`;
      continue;
    }
    if (item.min !== undefined && number < item.min) {
      errors[item.key] = `${label} must be at least ${item.min}${item.unit ? ` ${item.unit}` : ""}.`;
      continue;
    }
    if (item.max !== undefined && number > item.max) {
      errors[item.key] = `${label} must be at most ${item.max}${item.unit ? ` ${item.unit}` : ""}.`;
    }
  }
  return errors;
}

const ICONS = {
  basic: { Icon: HeartPulse, tone: "text-primary bg-primary-soft" },
  lab: { Icon: FlaskConical, tone: "text-accent bg-accent-soft" },
};

export default function AssessmentForm({ values, errors, onChange, onSubmit, onClear, submitting }) {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      {FIELDS.map((group) => {
        const { Icon, tone } = ICONS[group.group];
        return (
          <section key={group.group} aria-labelledby={`group-${group.group}`}>
            <div className="mb-4 flex items-center gap-3">
              <span className={`flex h-9 w-9 items-center justify-center rounded-full ${tone}`}>
                <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
              </span>
              <div>
                <h2 id={`group-${group.group}`} className="text-base font-bold text-navy">
                  {group.title}
                </h2>
                <p className="text-xs text-muted">{group.description}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              {group.items.map((item) => (
                <Field
                  key={item.key}
                  id={item.key}
                  label={item.label}
                  hint={item.hint}
                  error={errors[item.key]}
                  min={item.min}
                  max={item.max}
                  step={item.step ?? "any"}
                  placeholder={item.placeholder}
                >
                  <div className="relative">
                    <input
                      id={item.key}
                      name={item.key}
                      type="number"
                      inputMode="decimal"
                      min={item.min}
                      max={item.max}
                      step={item.step ?? "any"}
                      value={values[item.key]}
                      required
                      placeholder={item.placeholder}
                      aria-invalid={errors[item.key] ? "true" : "false"}
                      aria-describedby={errors[item.key] ? `${item.key}-error` : `${item.key}-hint`}
                      onChange={(event) => onChange(item.key, event.target.value)}
                      className={`${inputClass(!!errors[item.key])} ${item.unit ? "pr-16" : ""}`}
                    />
                    {item.unit && (
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted">
                        {item.unit}
                      </span>
                    )}
                  </div>
                </Field>
              ))}
            </div>
          </section>
        );
      })}

      <div className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={submitting} icon={submitting ? undefined : Activity} disabled={submitting}>
            {submitting ? "Analyzing…" : "Analyze risk"}
          </Button>
          <Button type="button" variant="secondary" onClick={onClear} disabled={submitting} icon={undefined}>
            Clear form
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          Fields are checked before submission; the API re-validates every value.{" "}
          <button
            type="button"
            className="font-semibold text-primary underline-offset-2 hover:underline"
            onClick={() => {
              // Reveal the "what does 0 mean" note without cluttering the form.
              const note = document.getElementById("sentinel-note");
              if (note) note.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          >
            What does 0 mean?
          </button>
        </p>
      </div>

      <div id="sentinel-note">
        <Callout
          tone="info"
          title="How missing values are handled"
          icon={CircleHelp}
        >
          In this dataset <span className="font-semibold">0</span> in glucose, insulin,
          skin thickness, BMI or blood pressure means the measurement was not
          recorded — it is not a true zero. The model treats those as missing and
          fills them with the training median. <span className="font-semibold">Pregnancies
          = 0</span> is a real value and is kept. We never replace a missing value with
          an arbitrary clinical measurement.
        </Callout>
      </div>
    </form>
  );
}
