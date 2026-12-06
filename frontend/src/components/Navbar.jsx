import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Activity, Menu, X } from "lucide-react";

const PRIMARY = "#1769AA";

const links = [
  { to: "/", label: "Home", end: true },
  { to: "/about", label: "About" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/model-info", label: "Model Info" },
  { to: "/dataset", label: "Dataset" },
  { to: "/dashboard", label: "Dashboard" },
];

const datasetLinks = [
  { to: "/dataset", label: "Dataset" },
  { to: "/dataset/explore", label: "Explore" },
  { to: "/compare", label: "Compare" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile menu on any navigation or resize.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-shadow ${
        scrolled || open ? "border-border bg-white/95 shadow-card backdrop-blur" : "border-transparent bg-white"
      }`}
    >
      <div className="mx-auto flex w-full max-w-[1250px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        {/* Brand */}
        <Link to="/" className="group flex shrink-0 items-center gap-2.5" aria-label="DiaPredict home">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] text-white transition-transform group-hover:scale-[1.03]"
            style={{ backgroundColor: PRIMARY }}
          >
            <Activity size={20} strokeWidth={2.4} />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-navy">DiaPredict</span>
            <span className="mt-1 text-[11px] font-medium text-muted">Diabetes Risk Assessment</span>
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {links.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface hover:text-navy"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
          <div className="ml-2 h-5 w-px bg-border" aria-hidden="true" />
          {datasetLinks.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface hover:text-navy"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link
            to="/assessment"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(23,105,170,0.25)] transition-colors hover:bg-primary-dark"
          >
            Start assessment
          </Link>
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white text-navy hover:bg-surface lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Mobile navigation */}
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-border bg-white lg:hidden">
          <div className="mx-auto w-full max-w-[1250px] space-y-1 px-5 py-4 sm:px-8">
            {links.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2.5 text-sm font-semibold ${
                    isActive ? "bg-primary-soft text-primary" : "text-text hover:bg-surface"
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
            <Link
              to="/assessment"
              className="mt-2 flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-white"
            >
              Start assessment
            </Link>
            <div className="mt-3 border-t border-border pt-3" aria-hidden="true" />
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Data</p>
            {datasetLinks.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="block rounded-lg px-3 py-2 text-sm font-semibold text-text hover:bg-surface"
              >
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
