import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-white">
      <div className="mx-auto w-full max-w-[1250px] px-5 py-10 sm:px-8">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] text-white"
                style={{ backgroundColor: "#1769AA" }}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12h4l2.5-6 4 12 2.5-6h9" />
                </svg>
              </span>
              <div className="flex flex-col leading-none">
                <span className="text-sm font-bold text-navy">DiaPredict</span>
                <span className="mt-1 text-[11px] text-muted">Diabetes Risk Assessment</span>
              </div>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
              An educational machine-learning prototype. It estimates risk from
              eight measurements and is not a diagnostic device.
            </p>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-navy">Platform</p>
            <ul className="mt-4 space-y-2 text-sm">
              {[
                { to: "/", label: "Home" },
                { to: "/about", label: "About" },
                { to: "/how-it-works", label: "How It Works" },
                { to: "/model-info", label: "Model Information" },
              ].map(({ to, label }) => (
                <li key={to}>
                  <Link to={to} className="text-muted transition-colors hover:text-primary">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-navy">Tools</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <Link to="/assessment" className="text-muted transition-colors hover:text-primary">
                  Risk assessment
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="text-muted transition-colors hover:text-primary">
                  Assessment dashboard
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-muted transition-colors hover:text-primary">
                  Contact &amp; disclaimer
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-navy">Dataset</p>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Pima Indians Diabetes Database (UCI), 768 records × 8 predictors.
              Logistic Regression trained on a stratified 614/154 split.
            </p>
            <p className="mt-4 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2.5 text-xs leading-relaxed text-muted">
              <span className="font-semibold text-navy">Not a medical device.</span>
              <br />
              Educational use only. Not a diagnosis or medical advice.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} DiaPredict. Educational prototype.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/about" className="hover:text-primary">About the model</Link>
            <Link to="/contact" className="hover:text-primary">Disclaimer</Link>
            <Link to="/model-info" className="hover:text-primary">Model limitations</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
