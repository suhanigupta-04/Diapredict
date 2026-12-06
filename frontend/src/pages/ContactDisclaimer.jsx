import { Link } from "react-router-dom";
import { AlertTriangle, Database, Info, ShieldCheck } from "lucide-react";
import {
  Button,
  Card,
  Callout,
  Pill,
  Section,
  SectionHeader,
} from "../components/ui.jsx";

export default function ContactDisclaimer() {
  return (
    <div className="bg-surface">
      <section className="border-b border-border bg-white">
        <div className="mx-auto w-full max-w-[1250px] px-5 py-12 sm:px-8 lg:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
            Contact &amp; disclaimer
          </p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
            Limitations and contact
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
            What this project is, what it collects, and what to do if something
            looks wrong. DiaPredict is an educational prototype, not a medical
            device.
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1250px] space-y-8 px-5 py-12 sm:px-8 lg:py-16">
        <Section id="not-a-device" className="py-0">
          <Callout
            tone="warn"
            title="Not a medical device"
            icon={AlertTriangle}
          >
            <p className="leading-relaxed">
              DiaPredict is an educational prototype. It does not diagnose
              diabetes, does not provide medical advice, and must not be used to
              decide whether to seek care. Only qualified healthcare
              professionals, using laboratory testing, can diagnose diabetes.
            </p>
          </Callout>
        </Section>

        <Section id="privacy" className="bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="Privacy"
            title="What is stored"
            description="Every assessment you submit is sent to the backend and stored locally in a SQLite file so the dashboard can aggregate it."
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="flex items-start gap-3 p-5">
              <Database size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-muted">
                <span className="font-semibold text-text">Stored:</span> the eight
                input values, the predicted class, the predicted probability, the
                timestamp and the model version.
              </p>
            </Card>
            <Card className="flex items-start gap-3 p-5">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-muted">
                <span className="font-semibold text-text">Not collected:</span> names,
                emails, or any other identifiers. There are no accounts.
              </p>
            </Card>
            <Card className="flex items-start gap-3 p-5">
              <Info size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-muted">
                <span className="font-semibold text-text">Still apply:</span> access
                control and a retention policy appropriate to the data in any real
                deployment.
              </p>
            </Card>
          </div>
        </Section>

        <Section id="if-wrong" className="py-0">
          <SectionHeader
            eyebrow="If something looks wrong"
            title="A missing result is not a safe result"
            description="If the dashboard or assessment returns an error, the app shows the failure instead of a result."
          />
          <Callout tone="info" title="Do not read absence as low risk" icon={Info}>
            If a prediction is unavailable (backend down, model not loaded), treat
            that as no result at all — not as evidence of low risk. Check that the
            backend is running and try again.
          </Callout>
        </Section>

        <Section id="cta" className="pb-0">
          <Card className="bg-navy p-8 text-center text-white">
            <h2 className="text-xl font-bold">Ready to try it?</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-blue-100">
              Run an assessment to generate a live prediction, or read the model
              information and how the pipeline works.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button as="link" to="/assessment" size="lg">
                Run an assessment
              </Button>
              <Button as="link" to="/model-info" variant="secondary" size="lg">
                Model information
              </Button>
            </div>
            <p className="mt-6 text-xs text-blue-200">
              Educational prototype. Not a diagnostic device. Not medical advice.
            </p>
          </Card>
        </Section>
      </div>
    </div>
  );
}
