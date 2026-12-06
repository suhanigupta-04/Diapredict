import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Database, ExternalLink, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  Callout,
  Pill,
  Section,
  SectionHeader,
} from "../components/ui.jsx";
import { api } from "../services/api.js";
import { formatNumber } from "../lib/format.js";

const PAGE_SIZE = 100;

const CELL_STYLES = "py-2.5 pr-4 font-mono tabular-nums text-navy";

function missingCell(value, zeroMeaningMissing = false) {
  if (zeroMeaningMissing && value === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-muted">
        0 <span aria-hidden="true">(missing)</span>
      </span>
    );
  }
  return <span className={CELL_STYLES}>{formatNumber(value)}</span>;
}

export default function DatasetExplore() {
  const [rows, setRows] = useState(null);
  const [totalRows, setTotalRows] = useState(0);
  const [status, setStatus] = useState("loading");
  const [offset, setOffset] = useState(0);
  const [sortCol, setSortCol] = useState("glucose");
  const [sortDir, setSortDir] = useState("desc");
  const [filters, setFilters] = useState({
    outcome: "",
    glucoseMin: "",
    glucoseMax: "",
    bmiMin: "",
    bmiMax: "",
    ageMin: "",
    ageMax: "",
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetRecord, setSheetRecord] = useState(null);
  const [filterStatus, setFilterStatus] = useState("idle");
  const [filterError, setFilterError] = useState(null);
  const filterTimer = useRef(null);
  const applyTimer = useRef(null);

  const statusBadge = (outcome) =>
    outcome === 0
      ? <Pill tone="neutral">No diabetes</Pill>
      : outcome === 1
      ? <Pill tone="accent">Diabetes recorded</Pill>
      : <span className="text-xs text-muted">—</span>;

  const load = useCallback((newOffset) => {
    if (newOffset == null) newOffset = offset;
    let cancelled = false;
    api.datasetRows(PAGE_SIZE, newOffset).then((r) => {
      if (cancelled) return;
      if (r.ok) {
        const rowsEnvelope = r.data?.rows;
        setRows(rowsEnvelope?.rows ?? []);
        setTotalRows(rowsEnvelope?.total_rows ?? 0);
        if (status !== "loading") setStatus("ready");
      } else {
        setStatus("error");
      }
    }).catch(() => {
      if (!cancelled) setStatus("error");
    });
    return () => { cancelled = true; };
  }, [offset, status]);

  useEffect(() => {
    const cleanup = load(0);
    return cleanup;
  }, [load]);

  useEffect(() => {
    setOffset(0);
    const cleanup = load(0);
    return cleanup;
  }, [load, sortCol, sortDir]);

  const applyFilters = useCallback(() => {
    setFilterStatus("loading");
    let cancelled = false;
    api.datasetRows(PAGE_SIZE, 0)
      .then((r) => {
        if (cancelled) return;
        if (!r.ok) {
          setFilterStatus("error");
          setFilterError("Could not load the rows needed to apply the filter.");
          return;
        }
        const rowsEnvelope = r.data?.rows ?? {};
        const rows = rowsEnvelope.rows ?? [];
        const filtered = rows.filter((row) => {
          if (filters.outcome !== "" && String(row.outcome) !== filters.outcome) return false;
          if (filters.glucoseMin !== "" && Number(row.glucose) < Number(filters.glucoseMin)) return false;
          if (filters.glucoseMax !== "" && Number(row.glucose) > Number(filters.glucoseMax)) return false;
          if (filters.bmiMin !== "" && Number(row.bmi) < Number(filters.bmiMin)) return false;
          if (filters.bmiMax !== "" && Number(row.bmi) > Number(filters.bmiMax)) return false;
          if (filters.ageMin !== "" && Number(row.age) < Number(filters.ageMin)) return false;
          if (filters.ageMax !== "" && Number(row.age) > Number(filters.ageMax)) return false;
          return true;
        });
        setRows(filtered);
        setTotalRows(filtered.length);
        setFilterStatus("ready");
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) {
          setFilterStatus("error");
          setFilterError("Could not apply the current filter.");
        }
      });
    return () => { cancelled = true; };
  }, [filters]);

  const scheduleFilter = useCallback(() => {
    if (filterTimer.current) clearTimeout(filterTimer.current);
    setFilterStatus("idle");
    filterTimer.current = setTimeout(() => {
      applyFilters();
    }, 350);
  }, [applyFilters]);

  const resetFilters = useCallback(() => {
    setFilters({
      outcome: "",
      glucoseMin: "",
      glucoseMax: "",
      bmiMin: "",
      bmiMax: "",
      ageMin: "",
      ageMax: "",
    });
    const cleanup = applyFilters();
    return cleanup;
  }, [applyFilters]);

  const openSheet = useCallback((row) => {
    setSheetRecord(row);
    setSheetOpen(true);
  }, []);

  const headerClick = useCallback((col) => {
    setSortCol((prev) => (prev === col ? (sortDir === "asc" ? "desc" : "asc") : col));
    if (sortCol !== col) {
      setSortDir("desc");
    } else {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    }
  }, [sortCol, sortDir]);

  const sortedRows = useMemo(() => {
    const source = rows ?? [];
    return [...source].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = Number(av) - Number(bv);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [rows, sortCol, sortDir]);

  const columnFields = [
    { key: "outcome", label: "Outcome" },
    { key: "pregnancies", label: "Pregnancies" },
    { key: "glucose", label: "Glucose" },
    { key: "blood_pressure", label: "BP" },
    { key: "skin_thickness", label: "Skin" },
    { key: "insulin", label: "Insulin", missingZero: true },
    { key: "bmi", label: "BMI", missingZero: true },
    { key: "diabetes_pedigree_function", label: "Pedigree" },
    { key: "age", label: "Age" },
  ];

  return (
    <div className="bg-surface">
      <div className="mx-auto w-full max-w-[1250px] px-5 py-12 sm:px-8 lg:py-16">
        <div className="mb-4 flex items-center gap-2 text-sm text-muted">
          <Link to="/dataset" className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-1.5 text-sm font-semibold text-navy hover:bg-surface hover:text-navy">
            <ArrowLeft size={15} aria-hidden="true" />
            Dataset
          </Link>
          <span className="text-muted">/</span>
          <span className="font-semibold text-navy">Explore</span>
        </div>

        <div className="mb-4 flex flex-wrap items-baseline gap-3">
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">Explore the dataset</h1>
          <Pill tone="neutral">{totalRows} rows shown</Pill>
          {status !== "loading" && status !== "error" && (
            <Button
              variant="ghost"
              size="sm"
              icon={RefreshCw}
              onClick={() => { setOffset(0); const cleanup = load(0); return cleanup; }}
            >
              Refresh
            </Button>
          )}
        </div>

        <p className="max-w-2xl text-base leading-relaxed text-muted">
          The records below come directly from the server's dataset file. Each row is one
          participant in the public Pima Indians study. Use the filter to narrow the view, and
          open a row to see the full profile.
        </p>

        <Section id="filters" className="mt-8 bg-white">
          <SectionHeader
            eyebrow="Filter"
            title="Filter the view"
            description="Narrow the table by outcome or by a numeric range. Filters apply automatically after a short pause."
          />
          <Card className="p-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-3">
                <Button variant="secondary" size="sm" onClick={applyFilters} icon={FilterRows}>
                  Apply filters
                </Button>
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
                {filterStatus === "loading" && (
                  <p className="text-xs text-muted">Filtering...</p>
                )}
                {filterStatus === "error" && (
                  <p className="text-xs text-accent">{filterError}</p>
                )}
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted">Outcome</label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Button
                      variant={filters.outcome === "" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => { setFilters((f) => ({ ...f, outcome: "" })); scheduleFilter(); }}
                    >
                      All
                    </Button>
                    <Button
                      variant={filters.outcome === "0" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => { setFilters((f) => ({ ...f, outcome: "0" })); scheduleFilter(); }}
                    >
                      No diabetes
                    </Button>
                    <Button
                      variant={filters.outcome === "1" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => { setFilters((f) => ({ ...f, outcome: "1" })); scheduleFilter(); }}
                    >
                      Diabetes recorded
                    </Button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                    Glucose range (mg/dL)
                  </label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <input
                      type="number"
                      min="0"
                      max="400"
                      placeholder="Min"
                      className="min-w-0 rounded-[var(--radius-sm)] border border-border bg-white px-3 py-2 text-sm text-navy placeholder:text-muted focus:border-primary focus:outline-none"
                      value={filters.glucoseMin}
                      onChange={(e) => {
                        setFilters((f) => ({ ...f, glucoseMin: e.target.value }));
                        scheduleFilter();
                      }}
                    />
                    <span className="text-xs text-muted">—</span>
                    <input
                      type="number"
                      min="0"
                      max="400"
                      placeholder="Max"
                      className="min-w-0 rounded-[var(--radius-sm)] border border-border bg-white px-3 py-2 text-sm text-navy placeholder:text-muted focus:border-primary focus:outline-none"
                      value={filters.glucoseMax}
                      onChange={(e) => {
                        setFilters((f) => ({ ...f, glucoseMax: e.target.value }));
                        scheduleFilter();
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                    BMI range
                  </label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="Min"
                      className="min-w-0 rounded-[var(--radius-sm)] border border-border bg-white px-3 py-2 text-sm text-navy placeholder:text-muted focus:border-primary focus:outline-none"
                      value={filters.bmiMin}
                      onChange={(e) => {
                        setFilters((f) => ({ ...f, bmiMin: e.target.value }));
                        scheduleFilter();
                      }}
                    />
                    <span className="text-xs text-muted">—</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="Max"
                      className="min-w-0 rounded-[var(--radius-sm)] border border-border bg-white px-3 py-2 text-sm text-navy placeholder:text-muted focus:border-primary focus:outline-none"
                      value={filters.bmiMax}
                      onChange={(e) => {
                        setFilters((f) => ({ ...f, bmiMax: e.target.value }));
                        scheduleFilter();
                      }}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                    Age range
                  </label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <input
                      type="number"
                      min="18"
                      max="120"
                      placeholder="Min"
                      className="min-w-0 rounded-[var(--radius-sm)] border border-border bg-white px-3 py-2 text-sm text-navy placeholder:text-muted focus:border-primary focus:outline-none"
                      value={filters.ageMin}
                      onChange={(e) => {
                        setFilters((f) => ({ ...f, ageMin: e.target.value }));
                        scheduleFilter();
                      }}
                    />
                    <span className="text-xs text-muted">—</span>
                    <input
                      type="number"
                      min="18"
                      max="120"
                      placeholder="Max"
                      className="min-w-0 rounded-[var(--radius-sm)] border border-border bg-white px-3 py-2 text-sm text-navy placeholder:text-muted focus:border-primary focus:outline-none"
                      value={filters.ageMax}
                      onChange={(e) => {
                        setFilters((f) => ({ ...f, ageMax: e.target.value }));
                        scheduleFilter();
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </Section>

        <Section id="table" className="mt-8">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                  {columnFields.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className="py-2.5 pr-4 font-semibold cursor-pointer select-none hover:text-navy"
                      onClick={() => headerClick(col.key)}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th scope="col" className="py-2.5 font-semibold">Open</th>
                </tr>
              </thead>
              <tbody>
                {status === "loading" && (
                  <tr className="border-b border-border/70">
                    <td colSpan={columnFields.length + 1} className="py-8 text-center text-sm text-muted">
                      Loading rows...
                    </td>
                  </tr>
                )}
                {status === "error" && rows == null && (
                  <tr className="border-b border-border/70">
                    <td colSpan={columnFields.length + 1} className="py-8 text-center text-sm text-accent">
                      Could not load the dataset table.
                    </td>
                  </tr>
                )}
                {(rows ?? []).length === 0 && status !== "loading" && status !== "error" && (
                  <tr className="border-b border-border/70">
                    <td colSpan={columnFields.length + 1} className="py-8 text-center text-sm text-muted">
                      No rows match the current filter.
                    </td>
                  </tr>
                )}
                {sortedRows.map((row, idx) => (
                  <tr
                    key={`${idx}|${row.pregnancies}|${row.age}|${row.glucose}|${row.blood_pressure}|${row.skin_thickness}|${row.insulin}|${row.bmi}|${row.diabetes_pedigree_function}`}
                    className="border-b border-border/70 last:border-0"
                  >
                    {columnFields.map((col) => (
                      <td key={col.key} className="py-2.5 pr-4">
                        {col.key === "outcome"
                          ? statusBadge(row.outcome)
                          : col.key === "insulin" || col.key === "bmi"
                          ? missingCell(row[col.key], true)
                          : <span className={CELL_STYLES}>{formatNumber(row[col.key])}</span>
                        }
                      </td>
                    ))}
                    <td className="py-2.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openSheet(row)}
                        icon={ExternalLink}
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {status !== "loading" && status !== "error" && sortedRows.length > 0 && (
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm text-muted">
              <span>
                Showing {sortedRows.length} of {totalRows} rows.
              </span>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const next = Math.max(0, offset - PAGE_SIZE);
                    setOffset(next);
                    const cleanup = load(next);
                    return cleanup;
                  }}
                  disabled={offset === 0}
                >
                  Previous
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const next = offset + PAGE_SIZE;
                    setOffset(next);
                    const cleanup = load(next);
                    return cleanup;
                  }}
                  disabled={offset + PAGE_SIZE >= totalRows}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Section>

        <Section id="about" className="mt-8 bg-white py-16 sm:py-20">
          <SectionHeader
            eyebrow="About"
            title="How to read this table"
            description="This table shows raw dataset records, not model predictions."
          />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Missing values are shown explicitly</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                In this dataset, a recorded 0 for glucose, blood pressure, skin thickness, insulin
                or BMI usually means the measurement was missing, not that it was exactly zero. The
                table marks those cells so the viewer can see them clearly.
              </p>
            </Card>
            <Card className="p-6">
              <h3 className="text-sm font-bold text-navy">Sorting is by the column you click</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Click any column header to sort ascending or descending. The filtered view is
                recalculated from the server, then sorted inside the browser.
              </p>
            </Card>
          </div>
          <div className="mt-5">
            <Callout tone="info" title="Important" icon={Database}>
              This explorer shows the dataset as it exists on the server. It does not run the model
              and it does not produce predictions.
            </Callout>
          </div>
        </Section>

        <Section className="mt-8 pb-0">
          <Card className="bg-navy text-white">
            <div className="flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
              <div>
                <h2 className="text-xl font-bold">Compare a profile</h2>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-blue-100">
                  Put in your own measurements and see how they compare with this dataset.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button as="link" to="/compare" icon={ArrowRight}>
                  Compare profile
                </Button>
                <Button as="link" to="/dataset" variant="secondary">
                  Back to dataset
                </Button>
              </div>
            </div>
          </Card>
        </Section>
      </div>

      <div className="fixed inset-0 z-40 hidden" onClick={() => { setSheetOpen(false); setSheetRecord(null); }} aria-hidden="true" />
      <div className={`fixed inset-0 z-50 flex items-center justify-center p-5 transition-opacity ${sheetOpen ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
        <div
          className="mx-auto max-w-[680px] rounded-[var(--radius-lg)] border border-border bg-white shadow-card overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Record detail"
        >
          {sheetRecord && (
            <>
              <div className="border-b border-border">
                <div className="flex items-center justify-between gap-3 px-5 py-4">
                  <h2 className="text-lg font-bold text-navy">Record detail</h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => { setSheetOpen(false); setSheetRecord(null); }}
                  >
                    Close
                  </Button>
                </div>
              </div>
              <div className="p-5">
                <div className="flex gap-4">
                  <div className="flex-1">
                    <Pill tone={sheetRecord.outcome === 0 ? "neutral" : "accent"}>
                      {sheetRecord.outcome === 0 ? "No diabetes recorded" : "Diabetes recorded"}
                    </Pill>
                    <p className="mt-2 text-sm text-muted">
                      Outcome as recorded in the dataset, not a clinical diagnosis.
                    </p>
                  </div>
                </div>

                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs font-bold uppercase tracking-[0.08em] text-muted">
                        <th scope="col" className="py-2.5 pr-4 font-semibold">Field</th>
                        <th scope="col" className="py-2.5 font-semibold">Value</th>
                        <th scope="col" className="py-2.5 font-semibold">In dataset</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { field: "Pregnancies", key: "pregnancies", value: sheetRecord.pregnancies, missingZero: false },
                        { field: "Glucose", key: "glucose", value: sheetRecord.glucose, missingZero: false },
                        { field: "Blood pressure", key: "blood_pressure", value: sheetRecord.blood_pressure, missingZero: false },
                        { field: "Skin thickness", key: "skin_thickness", value: sheetRecord.skin_thickness, missingZero: true },
                        { field: "Insulin", key: "insulin", value: sheetRecord.insulin, missingZero: true },
                        { field: "BMI", key: "bmi", value: sheetRecord.bmi, missingZero: true },
                        { field: "Diabetes pedigree function", key: "diabetes_pedigree_function", value: sheetRecord.diabetes_pedigree_function, missingZero: false },
                        { field: "Age", key: "age", value: sheetRecord.age, missingZero: false },
                        { field: "Outcome", key: "outcome", value: sheetRecord.outcome, missingZero: false },
                      ].map((row) => (
                        <tr key={row.field} className="border-b border-border/70 last:border-0">
                          <td className="py-2.5 pr-4 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                            {row.field}
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-navy">
                            {row.key === "outcome"
                              ? row.value === 0
                                ? "0 — no diabetes recorded"
                                : "1 — diabetes recorded"
                              : row.missingZero && row.value === 0
                              ? <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-muted">0 <span aria-hidden="true">(missing)</span></span>
                              : formatNumber(row.value)
                            }
                          </td>
                          <td className="py-2.5 text-xs text-muted">
                            {"outcome" === row.key
                              ? "Target column"
                              : row.missingZero && row.value === 0
                              ? "Likely missing"
                              : "Recorded value"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterRows({ icon }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
  );
}
