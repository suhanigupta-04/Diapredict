import { Link } from "react-router-dom";
import {
  ArrowRight,
  AlertTriangle,
  Database,
  Info,
  Search,
  Server,
  TriangleAlert,
  ClipboardList,
  CircleHelp,
} from "lucide-react";

const PRIMARY = "#1769AA";
const NAVY = "#153B59";

export { PRIMARY, NAVY };

export const spacing = {
  section: "py-16 sm:py-20",
  container: "mx-auto w-full max-w-[1250px] px-5 sm:px-8",
};

/* ------------------------------------------------------------------ */
/* Section chrome                                                       */
/* ------------------------------------------------------------------ */

export function Section({ id, className = "", children }) {
  return (
    <section id={id} className={`${spacing.section} ${className}`}>
      <div className={spacing.container}>{children}</div>
    </section>
  );
}

export function SectionHeader({ eyebrow, title, description, align = "left", id }) {
  const isCenter = align === "center";
  return (
    <div className={`mb-10 flex max-w-2xl flex-col gap-3 ${isCenter ? "mx-auto items-center text-center" : ""}`}>
      {eyebrow && (
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>
      )}
      {title && (
        <h2 id={id} className="text-2xl font-bold leading-tight tracking-tight text-navy sm:text-3xl">
          {title}
        </h2>
      )}
      {description && <p className="text-base leading-relaxed text-muted">{description}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

const SIZES = {
  sm: "px-3.5 py-2 text-xs",
  md: "px-5 py-2.5 text-sm",
  lg: "px-6 py-3.5 text-base",
};

const VARIANTS = {
  primary:
    "bg-primary text-white shadow-[0_1px_2px_rgba(23,105,170,0.25)] hover:bg-primary-dark active:bg-[#0f4770]",
  secondary: "border border-border bg-white text-navy hover:border-primary/40 hover:bg-primary-soft",
  ghost: "text-navy hover:bg-white hover:shadow-card",
  danger: "bg-danger text-white hover:bg-[#9a1d14]",
};

export function Button({
  as: As = "button",
  to,
  href,
  variant = "primary",
  size = "md",
  icon: Icon,
  iconSide = "right",
  loading = false,
  className = "",
  type = "button",
  disabled,
  children,
  ...props
}) {
  const classes = [
    "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors",
    "focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
    SIZES[size],
    VARIANTS[variant],
    className,
  ].join(" ");

  const content = (
    <>
      {Icon && iconSide === "left" && (
        <Icon size={size === "lg" ? 19 : 17} strokeWidth={2.2} aria-hidden="true" />
      )}
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
        />
      )}
      <span>{children}</span>
      {Icon && iconSide === "right" && !loading && (
        <Icon size={size === "lg" ? 19 : 17} strokeWidth={2.2} aria-hidden="true" />
      )}
    </>
  );

  if (As === "a") return <a href={href} className={classes} {...props}>{content}</a>;
  if (As === "link")
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    );
  return (
    <button type={type} className={classes} disabled={disabled || loading} {...props}>
      {content}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Card({ className = "", children, as: As = "div", ...props }) {
  return (
    <As
      className={`rounded-[var(--radius-lg)] border border-border bg-white shadow-card ${className}`}
      {...props}
    >
      {children}
    </As>
  );
}

const TONES = {
  neutral: "border-border bg-white",
  accent: "border-primary/20 bg-primary-soft",
  warn: "border-accent/30 bg-accent-soft",
  success: "border-success/30 bg-[#f0fdf4]",
};

const VALUE_COLORS = {
  neutral: "text-navy",
  accent: "text-primary",
  warn: "text-accent",
  success: "text-success",
};

export function Stat({ label, value, detail, tone = "neutral", icon: Icon }) {
  return (
    <div className={`rounded-[var(--radius-md)] border p-5 ${TONES[tone]}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">{label}</p>
        {Icon && <Icon size={18} strokeWidth={2} className={VALUE_COLORS[tone]} aria-hidden="true" />}
      </div>
      <p className={`mt-3 text-3xl font-bold tabular-nums tracking-tight ${VALUE_COLORS[tone]}`}>
        {value}
      </p>
      {detail && <p className="mt-1.5 text-sm leading-relaxed text-muted">{detail}</p>}
    </div>
  );
}

const PILL_TONES = {
  neutral: "bg-surface text-muted border-border",
  primary: "bg-primary-soft text-primary border-primary/20",
  success: "bg-[#f0fdf4] text-success border-success/30",
  warn: "bg-accent-soft text-accent border-accent/30",
  danger: "bg-danger-soft text-danger border-danger/30",
};

export function formatDate(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function Pill({ children, tone = "neutral", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${PILL_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Callout({ tone = "info", title, children, icon: Icon }) {
  const tones = {
    info: "border-primary/25 bg-primary-soft",
    warn: "border-accent/40 bg-accent-soft",
    danger: "border-danger/30 bg-danger-soft",
    neutral: "border-border bg-white",
  };
  const defaults = {
    info: CircleHelp,
    warn: TriangleAlert,
    danger: TriangleAlert,
    neutral: Info,
  };
  const IconCmp = Icon ?? defaults[tone];
  return (
    <div className={`flex gap-3 rounded-[var(--radius-md)] border p-4 text-sm leading-relaxed ${tones[tone]}`}>
      <IconCmp size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-semibold text-navy">{title}</p>}
        <div className="text-text/90">{children}</div>
      </div>
    </div>
  );
}

const EMPTY_ICONS = { database: Database, server: Server, alert: TriangleAlert, clipboard: ClipboardList, search: Search };

export function EmptyState({ icon: Icon = Search, title, description, action }) {
  const IconCmp = typeof Icon === "string" ? EMPTY_ICONS[Icon] ?? Search : Icon;
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary">
        <IconCmp size={26} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <p className="text-base font-semibold text-navy">{title}</p>
      {description && <p className="max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form fields                                                         */
/* ------------------------------------------------------------------ */

export function inputClass(hasError = false) {
  return [
    "mt-1.5 w-full rounded-[var(--radius-sm)] border bg-white px-3.5 py-2.5 text-sm text-text",
    "placeholder:text-muted/70",
    "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20",
    hasError ? "border-danger" : "border-border",
  ].join(" ");
}

export function labelClass(hasError = false) {
  return `text-sm font-semibold ${hasError ? "text-danger" : "text-text"}`;
}

export function helperClass() {
  return "mt-1.5 text-xs leading-relaxed text-muted";
}

export function errorTextClass() {
  return "mt-1.5 text-xs font-semibold text-danger";
}

export function Field({ id, label, hint, error, required = false, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={labelClass(!!error)}>
        {label}
        {required && <span className="text-primary"> *</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className={errorTextClass()}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={helperClass()}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
