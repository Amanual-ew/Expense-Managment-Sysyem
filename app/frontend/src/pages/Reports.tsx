import { useMemo, useState } from "react";
import { apiDownload, apiGet } from "../api/client";
import { assetStatusLabel, etb, expenseStatusLabel } from "../api/format";
import type { FinanceSummaryReport, ResourceSummaryReport, SummaryReport } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, Card, Field, Input, PageHeader, Select } from "../components/ui";

/**
 * Summary report generation — restricted to FINANCE_OFFICER and
 * RESOURCE_MANAGER (the nav item and the route guard exclude every other
 * role, and the backend enforces the same rule again).
 *
 * The report is intentionally a summary: aggregate indicators and
 * distributions only, exactly what the PDF carries, so the on-screen preview
 * always matches the exported document.
 */

type Preset = "this_month" | "last_month" | "last_3_months" | "year_to_date" | "last_year" | "custom";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "last_3_months", label: "Last 3 months" },
  { value: "year_to_date", label: "Year to date" },
  { value: "last_year", label: "Last year" },
  { value: "custom", label: "Custom range" },
];

const iso = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

function presetRange(preset: Preset): { from: string; to: string } {
  const now = new Date();
  const today = iso(now);
  switch (preset) {
    case "this_month":
      return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
    case "last_month":
      return { from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: iso(new Date(now.getFullYear(), now.getMonth(), 0)) };
    case "last_3_months":
      return { from: iso(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: today };
    case "year_to_date":
      return { from: iso(new Date(now.getFullYear(), 0, 1)), to: today };
    case "last_year":
      return { from: `${now.getFullYear() - 1}-01-01`, to: `${now.getFullYear() - 1}-12-31` };
    default:
      return { from: "", to: "" };
  }
}

const humanize = (v: string) => v.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Compact branded table used for the summary sections. */
function MiniTable({ headers, rows, aligns = [], empty }: { headers: string[]; rows: (string | number)[][]; aligns?: ("left" | "right")[]; empty?: boolean }) {
  if (empty) return <p className="px-1 py-3 text-xs text-navy-400">No records for this period.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-navy-100">
          {headers.map((h, i) => (
            <th key={h} className={`px-2 py-2 text-xs font-semibold uppercase tracking-wide text-navy-500 ${aligns[i] === "right" ? "text-right" : "text-left"}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, ri) => (
          <tr key={ri} className="border-b border-navy-50 last:border-0">
            {row.map((cell, ci) => (
              <td key={ci} className={`px-2 py-1.5 tabular-nums text-navy-800 ${aligns[ci] === "right" ? "text-right" : "text-left"}`}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const toast = useToast();

  const isFinance = user?.role === "FINANCE_OFFICER";
  const reportKind: "finance" | "resource" = isFinance ? "finance" : "resource";
  const reportTitle = isFinance ? "Finance Summary Report" : "Resource Management Summary Report";
  const reportScope = isFinance
    ? "Aggregates expenses, budgets and payment activity for the selected period. Restricted to the Finance Officer role."
    : "Aggregates assets, allocations, maintenance and resource requests. Restricted to the Resource Manager role.";

  const [preset, setPreset] = useState<Preset>("this_month");
  const initial = presetRange("this_month");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [report, setReport] = useState<SummaryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyFormat, setBusyFormat] = useState<"pdf" | "xlsx" | "csv" | null>(null);

  function applyPreset(next: Preset) {
    setPreset(next);
    if (next !== "custom") {
      const range = presetRange(next);
      setFrom(range.from);
      setTo(range.to);
    } else {
      setFrom("");
      setTo("");
      setReport(null);
    }
  }

  const periodValid = useMemo(() => Boolean(from && to && Date.parse(from) <= Date.parse(to)), [from, to]);

  const base = reportKind === "finance" ? "/reports/finance-summary" : "/reports/resource-summary";
  const query = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

  async function generatePreview() {
    if (!periodValid) {
      setError("Choose a valid date range: 'From' must be on or before 'To'.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<SummaryReport>(`${base}?${query}`);
      setReport(data);
    } catch (err) {
      setReport(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function download(format: "pdf" | "xlsx" | "csv") {
    if (!periodValid) {
      setError("Choose a valid date range before downloading.");
      return;
    }
    setBusyFormat(format);
    setError(null);
    try {
      const kind = reportKind === "finance" ? "Finance_Summary" : "Resource_Management_Summary";
      const id = report?.reportId ?? iso(new Date()).replace(/-/g, "");
      await apiDownload(`${base}.${format}?${query}`, `TradeEthiopia_${kind}_${id}.${format}`);
      toast.success(`${format === "pdf" ? "PDF report" : format === "xlsx" ? "Excel export" : "CSV export"} downloaded`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyFormat(null);
    }
  }

  return (
    <>
      <PageHeader title="Reports" description="Summary reporting — restricted to Finance and Resource Management" />

      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        {/* ── Report configuration ─────────────────────────────── */}
        <div className="space-y-5">
          <Card title={reportTitle} description="Professional summary document (PDF) + Excel & CSV exports">
            <div className="space-y-4">
              <p className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-xs leading-relaxed text-teal-900">{reportScope}</p>

              <Field label="Reporting period">
                <Select value={preset} onChange={(e) => applyPreset(e.target.value as Preset)}>
                  {PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </Select>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="From" required>
                  <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }} max={to || undefined} />
                </Field>
                <Field label="To" required>
                  <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }} min={from || undefined} />
                </Field>
              </div>

              {error && <p className="rounded-lg border border-danger/30 bg-danger-50 px-3 py-2 text-xs text-danger">{error}</p>}

              <div className="space-y-2 pt-1">
                <Button className="w-full" onClick={generatePreview} loading={loading} disabled={!periodValid}>Generate Preview</Button>
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="secondary" onClick={() => download("pdf")} loading={busyFormat === "pdf"} disabled={!periodValid}>PDF</Button>
                  <Button variant="secondary" onClick={() => download("xlsx")} loading={busyFormat === "xlsx"} disabled={!periodValid}>Excel</Button>
                  <Button variant="ghost" onClick={() => download("csv")} loading={busyFormat === "csv"} disabled={!periodValid}>CSV</Button>
                </div>
              </div>
            </div>
          </Card>

          <Card title="What this report contains">
            <ul className="space-y-1.5 text-xs leading-relaxed text-navy-600">
              <li>• Summary only — aggregate totals, no transaction line items.</li>
              {isFinance ? (
                <>
                  <li>• Expenditure by status, category, department and project.</li>
                  <li>• Monthly trend, payment methods and budget utilization.</li>
                </>
              ) : (
                <>
                  <li>• Fleet composition by status, condition and category.</li>
                  <li>• Allocation movement, maintenance and request summaries.</li>
                </>
              )}
              <li>• Branded cover, methodology notes and page-numbered footer.</li>
              <li>• One click exports a PDF, an Excel workbook or a CSV file.</li>
              <li>• Every generation is recorded in the audit log.</li>
            </ul>
          </Card>
        </div>

        {/* ── Preview ──────────────────────────────────────────── */}
        <div className="space-y-5">
          {!report && !loading && (
            <Card>
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-navy-800">No report generated yet</p>
                <p className="mx-auto mt-1 max-w-sm text-xs text-navy-400">Pick a reporting period and press <span className="font-semibold text-navy-600">Generate Preview</span> to review the summary before downloading the PDF, Excel or CSV file.</p>
              </div>
            </Card>
          )}

          {loading && (
            <Card>
              <div className="py-10 text-center text-sm text-navy-400">Generating summary…</div>
            </Card>
          )}

          {report && <ReportPreview report={report} />}
        </div>
      </div>
    </>
  );
}

/* ── Preview renderer (mirrors the PDF structure) ───────────────────────── */

function ReportPreview({ report }: { report: SummaryReport }) {
  const meta = `Report ID ${report.reportId} · Generated ${new Date(report.generatedAt).toLocaleString("en")} · By ${report.generatedBy.name}`;

  return (
    <>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-navy-900">{report.title}</h2>
            <p className="mt-0.5 text-xs text-navy-500">Reporting period: {report.periodLabel}</p>
            <p className="mt-1 text-[11px] text-navy-400">{meta}</p>
          </div>
          <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800">Summary — no line items</span>
        </div>
      </Card>

      {report.reportType === "FINANCE_SUMMARY" ? <FinancePreview report={report} /> : <ResourcePreview report={report} />}

      <Card title="Methodology & Notes">
        <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-navy-600">
          {report.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ol>
      </Card>
    </>
  );
}

function FinancePreview({ report }: { report: FinanceSummaryReport }) {
  const s = report.summary;
  const util = s.budgetUtilizationPct > 100 ? "text-danger" : "";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat label="Total expenditure" value={etb(s.totalExpenses)} hint={`${s.expenseCount} counted records`} />
        <MiniStat label="Total paid" value={etb(s.totalPaid)} hint={`${s.paymentCount} payments`} />
        <MiniStat label="Outstanding" value={etb(s.outstanding)} hint={`${s.pendingVerification} awaiting finance`} tone="danger" />
        <MiniStat label="Budget utilization" value={`${s.budgetUtilizationPct}%`} hint={`${etb(s.budgetUsed)} of ${etb(s.totalBudget)}`} tone={util} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Expenditure by status" description="All expense records in the period">
          <MiniTable headers={["Status", "Records", "Amount"]} aligns={["left", "right", "right"]} rows={report.expensesByStatus.map((r) => [expenseStatusLabel[r.status], r.count, etb(r.total)])} />
        </Card>
        <Card title="Payments by method" description="Payments recorded in the period">
          <MiniTable headers={["Method", "Payments", "Amount"]} aligns={["left", "right", "right"]} rows={report.paymentsByMethod.map((r) => [humanize(r.name), r.count, etb(r.total)])} />
        </Card>
        <Card title="Expenditure by category">
          <MiniTable headers={["Category", "Records", "Amount"]} aligns={["left", "right", "right"]} rows={report.expensesByCategory.map((r) => [r.name, r.count, etb(r.total)])} />
        </Card>
        <Card title="Expenditure by department">
          <MiniTable headers={["Department", "Records", "Amount"]} aligns={["left", "right", "right"]} rows={report.expensesByDepartment.map((r) => [r.name, r.count, etb(r.total)])} />
        </Card>
        {report.expensesByProject.length > 0 && (
          <Card title="Expenditure by project">
            <MiniTable headers={["Project", "Records", "Amount"]} aligns={["left", "right", "right"]} rows={report.expensesByProject.map((r) => [r.name, r.count, etb(r.total)])} />
          </Card>
        )}
        <Card title="Monthly trend" description="Counted expenditure per month">
          <MiniTable headers={["Month", "Amount"]} aligns={["left", "right"]} rows={report.monthlyTrend.map((m) => [m.month, etb(m.total)])} />
        </Card>
        <Card title="Budget utilization" description="Budgets overlapping the reporting period" className="xl:col-span-2">
          {report.budgetUtilization.length === 0 ? (
            <p className="px-1 py-3 text-xs text-navy-400">No budgets overlap this reporting period.</p>
          ) : (
            <MiniTable
              headers={["Scope", "Type", "Budget", "Used", "Remaining", "Utilization"]}
              aligns={["left", "left", "right", "right", "right", "right"]}
              rows={report.budgetUtilization.map((b) => [b.scope, humanize(b.period), etb(b.amount), etb(b.used), etb(b.remaining), `${b.utilizationPct}%${b.overrun ? " ⚠" : ""}`])}
            />
          )}
        </Card>
      </div>
    </>
  );
}

function ResourcePreview({ report }: { report: ResourceSummaryReport }) {
  const s = report.summary;
  const share = (count: number) => (s.totalAssets ? `${Math.round((count / s.totalAssets) * 1000) / 10}%` : "—");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat label="Total assets" value={String(s.totalAssets)} hint={`Register value ${etb(s.fleetValue)}`} />
        <MiniStat label="Available now" value={String(s.available)} hint={`${s.allocated} allocated · ${s.inMaintenance} in maintenance`} />
        <MiniStat label="Active allocations" value={String(s.activeAllocations)} hint={`${s.allocationsMade} made · ${s.allocationsReturned} returned in period`} />
        <MiniStat label="Pending requests" value={String(s.pendingRequests)} hint={`${s.requestsReceived} received in period`} tone="danger" />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Fleet composition by status" description="As-of snapshot of the asset register">
          <MiniTable headers={["Status", "Assets", "Value"]} aligns={["left", "right", "right"]} rows={report.assetsByStatus.map((r) => [assetStatusLabel[r.status], r.count, etb(r.value)])} />
        </Card>
        <Card title="Fleet composition by condition">
          <MiniTable headers={["Condition", "Assets", "Share"]} aligns={["left", "right", "right"]} rows={report.assetsByCondition.map((r) => [humanize(r.condition), r.count, share(r.count)])} />
        </Card>
        <Card title="Fleet composition by category">
          <MiniTable headers={["Category", "Assets", "Value"]} aligns={["left", "right", "right"]} rows={report.assetsByCategory.map((r) => [r.name, r.count, etb(r.total)])} />
        </Card>
        <Card title="Maintenance overview" description={`Cost completed in period: ${etb(s.maintenanceCost)}`}>
          <MiniTable headers={["Status", "Jobs", "Recorded cost"]} aligns={["left", "right", "right"]} rows={report.maintenanceByStatus.map((r) => [humanize(r.status), r.count, etb(r.cost)])} />
        </Card>
        <Card title="Resource requests" description={`Submitted between ${report.from} and ${report.to}`}>
          <MiniTable
            headers={["Status", "Requests", "Priority mix"]}
            rows={report.requestsByStatus.map((r) => [humanize(r.status), r.count, report.requestsByPriority.map((p) => `${humanize(p.priority)}: ${p.count}`).join(" · ") || "—"])}
          />
        </Card>
        <Card title="Most requested items" description="Ranked by total quantity requested">
          {report.topRequestedItems.length === 0 ? (
            <p className="px-1 py-3 text-xs text-navy-400">No resource requests in this period.</p>
          ) : (
            <MiniTable headers={["Item", "Qty requested"]} aligns={["left", "right"]} rows={report.topRequestedItems.map((r) => [r.name, r.count])} />
          )}
        </Card>
      </div>
    </>
  );
}

function MiniStat({ label, value, hint, tone = "" }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-navy-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-navy-500">{label}</p>
      <p className={`mt-1.5 text-xl font-semibold tabular-nums ${tone || "text-navy-900"}`}>{value}</p>
      {hint && <p className="mt-1 truncate text-xs text-navy-400">{hint}</p>}
    </div>
  );
}
