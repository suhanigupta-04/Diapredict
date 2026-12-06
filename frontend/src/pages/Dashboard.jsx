import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Database,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import StateBanner from "../components/StateBanner.jsx";
import { fetchDashboard } from "../services/assessmentApi.js";
import {
  ClassDistribution,
  RecentTrends,
  ProbabilityBands,
} from "../charts/DashboardCharts.jsx";
import { Button, Card, EmptyState, Stat, formatDate } from "../components/ui.jsx";

const CATEGORY = {
  1: { label: "Diabetes recorded", tone: "warn", icon: TrendingUp },
  0: { label: "No diabetes recorded", tone: "primary", icon: TrendingDown },
};

function formatPercent(value) {
  return `${Number(value).toFixed(1)}%`;
}

export default function Dashboard() {
  const [state, setState] = useState("loading"); // loading | ready | error
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    const response = await fetchDashboard();
    if (response.ok) {
      setData(response.data);
      setUpdatedAt(new Date());
      setState("ready");
    } else {
      setError(response.error);
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (state === "loading") {
    return (
      <div className="mx-auto flex w-full max-w-[1250px] flex-col items-center justify-center px-5 py-24 text-center sm:px-8">
        <Loader2 size={28} className="animate-spin text-primary" aria-hidden="true" />
        <p className="mt-4 text-sm font-medium text-muted">Loading assessment data…</p>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="mx-auto w-full max-w-[1000px] px-5 py-14 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Dashboard</p>
        <h1 className="mt-2 text-2xl font-bold text-navy sm:text-3xl">Assessment overview</h1>
        <div className="mt-5">
          <StateBanner
            kind={error?.kind ?? "error"}
            title={error?.title ?? "Could not load the dashboard"}
            message={error?.message ?? "No data was shown."}
            detail={error?.detail}
            onRetry={load}
          />
        </div>
      </div>
    );
  }

  const distribution = data.class_distribution ?? {};
  const positive = distribution.diabetes_recorded ?? 0;
  const negative = distribution.no_diabetes_recorded ?? 0;
  const total = Number(data.total_assessments ?? 0);
  const mean = Number(data.mean_probability ?? 0);
  const recent = data.recent_assessments ?? [];
  const latest = recent.length > 0 ? recent[0] : null;

  return (
    <div className="mx-auto w-full max-w-[1250px] px-5 py-10 sm:px-8 lg:py-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Dashboard</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-navy sm:text-3xl">
            Assessment overview
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Live aggregates computed from the assessments stored in this
            backend&apos;s SQLite database. Every figure refreshes after each new
            assessment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {updatedAt && (
            <span className="mr-1 hidden items-center gap-1.5 text-xs text-muted sm:inline-flex">
              <Database size={13} aria-hidden="true" />
              Updated {updatedAt.toLocaleTimeString()}
            </span>
          )}
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load}>
            Refresh
          </Button>
        </div>
      </div>

      {total === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon="database"
            title="No assessments yet"
            description="Run a risk assessment and it will appear here, along with live counts and charts. Nothing is shown until a prediction has been stored."
            action={
              <Button as="link" to="/assessment" icon={Activity}>
                Start an assessment
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Total assessments"
              value={total}
              detail="Stored in the database"
              icon={Database}
            />
            <Stat
              label="Higher-risk predictions"
              value={positive}
              detail={`${total > 0 ? ((positive / total) * 100).toFixed(1) : "0.0"}% of assessments`}
              tone="warn"
              icon={TrendingUp}
            />
            <Stat
              label="Lower-risk predictions"
              value={negative}
              detail={`${total > 0 ? ((negative / total) * 100).toFixed(1) : "0.0"}% of assessments`}
              tone="primary"
              icon={TrendingDown}
            />
            <Stat
              label="Latest assessment"
              value={latest ? `#${latest.id}` : "—"}
              detail={latest ? formatDate(latest.created_at) : "None yet"}
              tone="accent"
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Mean predicted probability"
              value={formatPercent(mean)}
              detail="Across all stored assessments"
              tone="neutral"
            />
            <Stat
              label="Model version"
              value={data.model_version ?? "unknown"}
              detail="Version used for the most recent record"
              tone="neutral"
            />
            <Stat
              label="Records shown"
              value={recent.length}
              detail="Latest records returned by the API"
              tone="neutral"
            />
            <Stat
              label="Higher-risk share"
              value={total > 0 ? formatPercent((positive / total) * 100) : "0.0%"}
              detail="At the 0.5 model threshold"
              tone="warn"
            />
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-navy">Prediction distribution</h2>
                  <p className="mt-1 text-xs text-muted">
                    Share of stored assessments by class at the 0.5 threshold.
                  </p>
                </div>
                <Activity size={18} className="shrink-0 text-primary" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <ClassDistribution distribution={distribution} />
              </div>
            </Card>

            <Card className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-navy">Probability bands</h2>
                  <p className="mt-1 text-xs text-muted">
                    The latest records split across 20-point risk bands.
                  </p>
                </div>
                <CalendarDays size={18} className="shrink-0 text-accent" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <ProbabilityBands assessments={recent} />
              </div>
            </Card>
          </div>

          <Card className="mt-5 p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-navy">Assessment history</h2>
                <p className="mt-1 text-xs text-muted">
                  The latest {recent.length} record{recent.length === 1 ? "" : "s"} from
                  the database, newest first.
                </p>
              </div>
              <ArrowUpRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
            </div>

            {recent.length === 0 ? (
              <EmptyState
                icon="clipboard"
                title="No assessment history"
                description="The database is empty. Complete an assessment to populate this table."
              />
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                      <th scope="col" className="py-3 pr-4 font-semibold">ID</th>
                      <th scope="col" className="py-3 pr-4 font-semibold">Date</th>
                      <th scope="col" className="py-3 pr-4 text-right font-semibold">Age</th>
                      <th scope="col" className="py-3 pr-4 text-right font-semibold">BMI</th>
                      <th scope="col" className="py-3 pr-4 text-right font-semibold">Glucose</th>
                      <th scope="col" className="py-3 pr-4 font-semibold">Category</th>
                      <th scope="col" className="py-3 text-right font-semibold">Probability</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((row) => {
                      const meta = CATEGORY[row.predicted_class] ?? CATEGORY[0];
                      return (
                        <tr key={row.id} className="border-b border-border/70 last:border-0 hover:bg-surface/70">
                          <td className="py-3 pr-4 font-medium tabular-nums text-navy">#{row.id}</td>
                          <td className="py-3 pr-4 text-muted">{formatDate(row.created_at)}</td>
                          <td className="py-3 pr-4 text-right tabular-nums">{row.inputs?.age ?? "—"}</td>
                          <td className="py-3 pr-4 text-right tabular-nums">
                            {row.inputs?.bmi != null ? Number(row.inputs.bmi).toFixed(1) : "—"}
                          </td>
                          <td className="py-3 pr-4 text-right tabular-nums">
                            {row.inputs?.glucose != null ? Number(row.inputs.glucose).toFixed(0) : "—"}
                          </td>
                          <td className="py-3 pr-4">
                            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.tone === "warn" ? "text-accent" : "text-primary"}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.tone === "warn" ? "bg-accent" : "bg-primary"}`} aria-hidden="true" />
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-3 text-right tabular-nums font-semibold">
                            {(row.predicted_probability * 100).toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-5 bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <h2 className="text-sm font-bold text-navy">About this dashboard</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {data.note} Counts are model decisions at the 0.5 threshold, not
                  clinical findings, and reflect only assessments run from this
                  backend. Charts update when new assessments are stored.
                </p>
              </div>
              <Button variant="ghost" size="sm" as="link" to="/model-info">
                Model information
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
