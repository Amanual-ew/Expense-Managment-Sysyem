import type { Workbook, Worksheet } from "exceljs";
import type { FinanceSummaryPayload, ResourceSummaryPayload } from "../services/report.service";
import { col, humanize, int, money, rowsWithTotal, type ReportLayout, type ReportRow, type ReportSection } from "./report-pdf";

/**
 * Document builders: convert a report payload into (a) a PDF layout for the
 * generic renderer and (b) a formatted Excel workbook. Both document types
 * carry the same summary content so the formats can be circulated together.
 */

/* =============================================================
   PDF layouts
   ============================================================= */

export function financePdfLayout(p: FinanceSummaryPayload): ReportLayout {
  const s = p.summary;
  const amt = 0; // last column auto-fills in section()
  return {
    title: p.title,
    meta: {
      reportId: p.reportId,
      periodLabel: p.periodLabel,
      generatedAt: p.generatedAt,
      generatedBy: p.generatedBy.name,
      roleLabel: humanize(p.generatedBy.role),
      subtitle: "Finance domain summary — expenses, budgets and payments",
    },
    summaryHeading: "1. Executive Summary",
    summaryIntro: "Key financial indicators for the selected reporting period. Expenditure counts expenses with status Manager Approved, Verified, Partially Paid or Paid.",
    metrics: [
      { value: `ETB ${money(s.totalExpenses)}`, label: "Total expenditure (period)", caption: `${int(s.expenseCount)} counted expense records` },
      { value: `ETB ${money(s.totalPaid)}`, label: "Total paid (period)", caption: `${int(s.paymentCount)} payments recorded` },
      { value: `ETB ${money(s.outstanding)}`, label: "Outstanding — awaiting finance", caption: `${int(s.pendingVerification)} expenses pending verification`, tone: "danger" },
      { value: `${s.budgetUtilizationPct}%`, label: "Budget utilization", caption: `ETB ${money(s.budgetUsed)} of ETB ${money(s.totalBudget)}`, tone: s.budgetUtilizationPct > 100 ? "danger" : "default" },
    ],
    sections: [
      section("2. Expenditure by Status", "All expense records dated inside the reporting period, grouped by workflow status.", [col("Status", 240), col("Records", 110, "right"), col("Amount (ETB)", amt)], p.expensesByStatus.map((r) => ({ cells: [humanize(r.status), int(r.count), money(r.total)] }))),
      section("3. Expenditure by Category", "Counted expenditure distributed across expense categories, largest first.", [col("Category", 280), col("Records", 110, "right"), col("Amount (ETB)", amt)], rowsWithTotal(p.expensesByCategory, s.totalExpenses)),
      section("4. Expenditure by Department", "Counted expenditure distributed across departments, largest first.", [col("Department", 280), col("Records", 110, "right"), col("Amount (ETB)", amt)], rowsWithTotal(p.expensesByDepartment, s.totalExpenses)),
      ...(p.expensesByProject.length
        ? [section("5. Expenditure by Project", "Counted expenditure linked to projects, largest first.", [col("Project", 280), col("Records", 110, "right"), col("Amount (ETB)", amt)], rowsWithTotal(p.expensesByProject, s.totalExpenses))]
        : []),
      section("6. Monthly Trend", "Counted expenditure per calendar month within the reporting period.", [col("Month", 200), col("Amount (ETB)", 200, "right")], p.monthlyTrend.map((m) => ({ cells: [m.month, money(m.total)] }))),
      section("7. Payment Summary", "Payments recorded inside the reporting period, grouped by payment method.", [col("Method", 220), col("Payments", 110, "right"), col("Amount (ETB)", amt)], p.paymentsByMethod.map((r) => ({ cells: [humanize(r.name), int(r.count), money(r.total)] }))),
      section("8. Budget Utilization", "Budgets overlapping the reporting period; utilization uses each budget's own date window.", [col("Scope", 128), col("Type", 50), col("Budget (ETB)", 85, "right"), col("Used (ETB)", 85, "right"), col("Remaining", 85, "right"), col("Util. %", 74, "right")], p.budgetUtilization.map((b) => ({ cells: [b.scope, humanize(b.period), money(b.amount), money(b.used), money(b.remaining), `${b.utilizationPct}%`], tone: b.overrun ? "danger" : null }))),
    ],
    notes: p.notes,
  };
}

export function resourcePdfLayout(p: ResourceSummaryPayload): ReportLayout {
  const s = p.summary;
  const amt = 0; // last column auto-fills in section()
  return {
    title: p.title,
    meta: {
      reportId: p.reportId,
      periodLabel: p.periodLabel,
      generatedAt: p.generatedAt,
      generatedBy: p.generatedBy.name,
      roleLabel: humanize(p.generatedBy.role),
      subtitle: "Resource domain summary — assets, allocations, maintenance, requests",
    },
    summaryHeading: "1. Executive Summary",
    summaryIntro: "Asset fleet, allocation activity and maintenance indicators. Fleet composition is an as-of-generation snapshot; movement figures cover the reporting period.",
    metrics: [
      { value: int(s.totalAssets), label: "Total assets", caption: `Register value ETB ${money(s.fleetValue)}` },
      { value: int(s.available), label: "Available now", caption: `${int(s.allocated)} allocated · ${int(s.inMaintenance)} in maintenance` },
      { value: int(s.activeAllocations), label: "Active allocations", caption: `${int(s.allocationsMade)} made · ${int(s.allocationsReturned)} returned in period` },
      { value: int(s.pendingRequests), label: "Pending requests", caption: `${int(s.requestsReceived)} received in period · ${int(s.openMaintenance)} open maintenance jobs`, tone: "danger" },
    ],
    sections: [
      section("2. Fleet Composition by Status", "Current asset register grouped by lifecycle status, with registered value.", [col("Status", 240), col("Assets", 110, "right"), col("Value (ETB)", amt)], p.assetsByStatus.map((r) => ({ cells: [humanize(r.status), int(r.count), money(r.value)] }))),
      section("3. Fleet Composition by Condition", "Current asset register grouped by physical condition.", [col("Condition", 240), col("Assets", 110, "right"), col("Share of fleet", amt)], p.assetsByCondition.map((r) => ({ cells: [humanize(r.condition), int(r.count), s.totalAssets ? `${Math.round((r.count / s.totalAssets) * 1000) / 10}%` : "—"] }))),
      section("4. Fleet Composition by Category", "Assets grouped by category with registered value.", [col("Category", 260), col("Assets", 100, "right"), col("Value (ETB)", amt)], p.assetsByCategory.map((r) => ({ cells: [r.name, int(r.count), money(r.total)] }))),
      section("5. Maintenance Overview", "Maintenance jobs by current status; recorded cost reflects jobs worked on to date.", [col("Status", 200), col("Jobs", 110, "right"), col("Recorded cost (ETB)", amt)], p.maintenanceByStatus.map((r) => ({ cells: [humanize(r.status), int(r.count), money(r.cost)] }))),
      section("6. Resource Requests", `Requests submitted between ${p.from} and ${p.to}, grouped by status with the priority mix of the period.`, [col("Status", 180), col("Requests", 120, "right"), col("Priority mix", 230)], p.requestsByStatus.map((r) => ({ cells: [humanize(r.status), int(r.count), priorityMix(p.requestsByPriority)] }))),
      section("7. Most Requested Items", "Requested item names ranked by total quantity requested in the period.", [col("Item", 320), col("Qty requested", 130, "right")], p.topRequestedItems.map((r) => ({ cells: [r.name, int(r.count)] }))),
    ],
    notes: p.notes,
  };
}


function section(heading: string, intro: string, columns: ReturnType<typeof col>[], rows: ReportRow[]): ReportSection {
  // Ensure the last column exactly fills the remaining table width.
  const used = columns.slice(0, -1).reduce((n, c2) => n + c2.width, 0);
  columns[columns.length - 1].width = 595.28 - 44 - 44 - used;
  return { heading, intro, columns, rows };
}

function priorityMix(list: { priority: string; count: number }[]) {
  if (!list.length) return "—";
  return list.map((r) => `${humanize(r.priority)}: ${int(r.count)}`).join("  ·  ");
}

/* =============================================================
   Excel workbooks
   ============================================================= */

const NAVY = "FF102A43";
const NAVY_50 = "FFF0F4F8";
const NAVY_100 = "FFD9E2EC";
const TEAL = "FF2C7A7B";
const TEXT = "FF243B53";
const MUTED = "FF627D98";
const WHITE = "FFFFFFFF";

/** The sheet is laid out on a fixed 7-column grid (A..G). */
const GRID_COLS = 7;
const MONEY_FMT = "#,##0.00;[Red]-#,##0.00";
/** 303.43 -> "303.43%", 205 -> "205%", 33.3 -> "33.3%" (matches the PDF). */
const PCT_FMT = '0.##"%"';

interface XlsxSection {
  heading: string;
  intro?: string;
  headers: string[];
  rows: (string | number)[][];
  /** 0-based column indexes formatted as ETB money (negatives in red). */
  amountCols?: number[];
  /** 0-based column indexes formatted as percentages (matches the PDF's "303.43%"). */
  pctCols?: number[];
  /** 0-based column indexes that carry text and must be left-aligned. */
  leftCols?: number[];
  /** Optional bold TOTAL row appended after the data rows (mirrors the PDF). */
  totals?: (string | number)[];
}

const isNum = (v: string | number) => typeof v === "number";

/**
 * Writes one fully-styled worksheet.
 *
 * Every block (brand band, title, metadata, metrics, section headings,
 * table header bands and rows) spans the full 7-column grid, so the sheet
 * reads like the PDF instead of leaving dead white space to the right of
 * narrow tables. The last column of every table is merged across the
 * remaining grid columns so tables always fill the printable width.
 */
function styleSheet(ws: Worksheet, title: string, period: string, meta: string[], metrics: [string, string][], sections: XlsxSection[], notes: string[]) {
  ws.columns = [{ width: 34 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 14 }, { width: 40 }];

  const bold = { name: "Helvetica", bold: true } as const;
  const regular = { name: "Helvetica" } as const;

  let row = 1;
  // Brand block
  ws.mergeCells(row, 1, row, GRID_COLS);
  const brandCell = ws.getCell(row, 1);
  brandCell.value = "TRADEETHIOPIA — EXPENSE TRACKER & RESOURCE MANAGEMENT SYSTEM";
  brandCell.font = { ...bold, size: 12, color: { argb: WHITE } };
  brandCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  brandCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(row).height = 26;
  row += 1;

  ws.mergeCells(row, 1, row, GRID_COLS);
  const titleCell = ws.getCell(row, 1);
  titleCell.value = title;
  titleCell.font = { ...bold, size: 14, color: { argb: NAVY } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(row).height = 24;
  row += 1;

  for (const line of [period, ...meta]) {
    ws.mergeCells(row, 1, row, GRID_COLS);
    const c = ws.getCell(row, 1);
    c.value = line;
    c.font = { ...regular, size: 10, color: { argb: MUTED } };
    c.alignment = { horizontal: "left", indent: 1 };
    row += 1;
  }
  row += 1;

  // Metrics block
  if (metrics.length) {
    ws.mergeCells(row, 1, row, GRID_COLS);
    const head = ws.getCell(row, 1);
    head.value = "EXECUTIVE SUMMARY";
    head.font = { ...bold, size: 11, color: { argb: WHITE } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TEAL } };
    head.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(row).height = 20;
    row += 1;
    for (const [label, value] of metrics) {
      const lc = ws.getCell(row, 1);
      lc.value = label;
      lc.font = { ...regular, size: 10, color: { argb: TEXT } };
      lc.alignment = { indent: 1 };
      ws.mergeCells(row, 2, row, GRID_COLS);
      ws.getCell(row, 2).value = value;
      ws.getCell(row, 2).font = { ...bold, size: 10, color: { argb: NAVY } };
      row += 1;
    }
    row += 1;
  }

  // Sections
  for (const sec of sections) {
    ws.mergeCells(row, 1, row, GRID_COLS);
    const head = ws.getCell(row, 1);
    head.value = sec.heading.toUpperCase();
    head.font = { ...bold, size: 10.5, color: { argb: WHITE } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    head.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(row).height = 18;
    row += 1;

    if (sec.intro) {
      ws.mergeCells(row, 1, row, GRID_COLS);
      const ic = ws.getCell(row, 1);
      ic.value = sec.intro;
      ic.font = { ...regular, size: 9, italic: true, color: { argb: MUTED } };
      ic.alignment = { horizontal: "left", indent: 1, wrapText: true, vertical: "middle" };
      ws.getRow(row).height = 24;
      row += 1;
    }

    const nCols = sec.headers.length;
    const lastCol = nCols; // 1-based index of the last table column

    // Header band — filled across the full grid width via the merged tail.
    sec.headers.forEach((h, i) => {
      const c = ws.getCell(row, i + 1);
      c.value = h.toUpperCase();
      c.font = { ...bold, size: 9, color: { argb: WHITE } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
      c.alignment = { horizontal: sec.leftCols?.includes(i) || i === 0 ? "left" : "right", indent: sec.leftCols?.includes(i) || i === 0 ? 1 : 0 };
    });
    if (lastCol < GRID_COLS) {
      ws.mergeCells(row, lastCol, row, GRID_COLS);
      const tail = ws.getCell(row, lastCol);
      tail.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    }
    row += 1;

    // Data rows — zebra striping across the full width, numbers under their headers.
    sec.rows.forEach((r, ri) => {
      const zebra = ri % 2 === 1;
      r.forEach((v, ci) => {
        const c = ws.getCell(row, ci + 1);
        c.value = v;
        c.font = { ...regular, size: 9.5, color: { argb: TEXT } };
        const left = sec.leftCols?.includes(ci) || ci === 0;
        c.alignment = { horizontal: left ? "left" : "right", indent: left ? 1 : 0 };
        if (zebra) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_50 } };
        if (isNum(v)) {
          if (sec.amountCols?.includes(ci)) c.numFmt = MONEY_FMT;
          if (sec.pctCols?.includes(ci)) c.numFmt = PCT_FMT;
        }
      });
      if (lastCol < GRID_COLS) {
        ws.mergeCells(row, lastCol, row, GRID_COLS);
        const tail = ws.getCell(row, lastCol);
        if (zebra) tail.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_50 } };
      }
      row += 1;
    });

    // TOTAL row — bold with a rule above/below, exactly like the PDF.
    if (sec.totals) {
      sec.totals.forEach((v, ci) => {
        const c = ws.getCell(row, ci + 1);
        c.value = v;
        c.font = { ...bold, size: 9.5, color: { argb: NAVY } };
        c.alignment = { horizontal: ci === 0 ? "left" : "right", indent: ci === 0 ? 1 : 0 };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_100 } };
        c.border = { top: { style: "thin", color: { argb: NAVY } }, bottom: { style: "thin", color: { argb: NAVY } } };
        if (isNum(v) && sec.amountCols?.includes(ci)) c.numFmt = MONEY_FMT;
        if (isNum(v) && sec.pctCols?.includes(ci)) c.numFmt = PCT_FMT;
      });
      if (lastCol < GRID_COLS) {
        ws.mergeCells(row, lastCol, row, GRID_COLS);
        const tail = ws.getCell(row, lastCol);
        tail.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_100 } };
        tail.border = { top: { style: "thin", color: { argb: NAVY } }, bottom: { style: "thin", color: { argb: NAVY } } };
      }
      row += 1;
    }
    row += 1;
  }

  // Notes
  if (notes.length) {
    ws.mergeCells(row, 1, row, GRID_COLS);
    const head = ws.getCell(row, 1);
    head.value = "METHODOLOGY & NOTES";
    head.font = { ...bold, size: 10.5, color: { argb: WHITE } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    head.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(row).height = 18;
    row += 1;
    notes.forEach((n, i) => {
      const nc = ws.getCell(row, 1);
      nc.value = `Note ${i + 1}`;
      nc.font = { ...bold, size: 9, color: { argb: MUTED } };
      nc.alignment = { vertical: "top", indent: 1 };
      ws.mergeCells(row, 2, row, GRID_COLS);
      const c = ws.getCell(row, 2);
      c.value = n;
      c.font = { ...regular, size: 9, color: { argb: TEXT } };
      c.alignment = { wrapText: true, vertical: "top" };
      ws.getRow(row).height = 30;
      row += 1;
    });
  }

  ws.views = [{ state: "frozen", ySplit: 4 }];
  ws.pageSetup = { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } };
  ws.headerFooter = { oddFooter: `&L&8TradeEthiopia ETRMS — Summary Report&C&8Confidential — internal use&R&8Page &P of &N` };
}

export function financeWorkbook(p: FinanceSummaryPayload, wb: Workbook): void {
  const ws = wb.addWorksheet("Finance Summary", { properties: { tabColor: { argb: NAVY } } });
  const s = p.summary;
  const countSum = (rows: { count: number }[]) => rows.reduce((n, r) => n + r.count, 0);
  styleSheet(
    ws,
    p.title,
    `Reporting period: ${p.periodLabel}`,
    [
      `Report ID: ${p.reportId}  ·  Generated: ${new Date(p.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC  ·  By: ${p.generatedBy.name} (${humanize(p.generatedBy.role)})`,
      "Report type: Summary — aggregate totals only, no transaction line items",
    ],
    [
      ["Total expenditure (period)", `ETB ${money(s.totalExpenses)} — ${int(s.expenseCount)} counted expense records`],
      ["Total paid (period)", `ETB ${money(s.totalPaid)} — ${int(s.paymentCount)} payments recorded`],
      ["Outstanding — awaiting finance", `ETB ${money(s.outstanding)} — ${int(s.pendingVerification)} expenses pending verification`],
      ["Budget utilization", `${s.budgetUtilizationPct}% — ETB ${money(s.budgetUsed)} of ETB ${money(s.totalBudget)}`],
    ],
    [
      { heading: "Expenditure by Status", intro: "All expense records dated inside the reporting period.", headers: ["Status", "Records", "Amount (ETB)"], rows: p.expensesByStatus.map((r) => [humanize(r.status), r.count, Number(r.total)]), amountCols: [2] },
      { heading: "Expenditure by Category", intro: "Counted expenditure across expense categories, largest first.", headers: ["Category", "Records", "Amount (ETB)"], rows: p.expensesByCategory.map((r) => [r.name, r.count, Number(r.total)]), amountCols: [2], totals: ["Total", countSum(p.expensesByCategory), Number(s.totalExpenses)] },
      { heading: "Expenditure by Department", intro: "Counted expenditure across departments, largest first.", headers: ["Department", "Records", "Amount (ETB)"], rows: p.expensesByDepartment.map((r) => [r.name, r.count, Number(r.total)]), amountCols: [2], totals: ["Total", countSum(p.expensesByDepartment), Number(s.totalExpenses)] },
      ...(p.expensesByProject.length ? [{ heading: "Expenditure by Project", intro: "Counted expenditure linked to projects, largest first.", headers: ["Project", "Records", "Amount (ETB)"], rows: p.expensesByProject.map((r) => [r.name, r.count, Number(r.total)]), amountCols: [2] as number[], totals: ["Total", countSum(p.expensesByProject), Number(s.totalExpenses)] as (string | number)[] }] : []),
      { heading: "Monthly Trend", intro: "Counted expenditure per calendar month within the reporting period.", headers: ["Month", "Amount (ETB)"], rows: p.monthlyTrend.map((m) => [m.month, Number(m.total)]), amountCols: [1] },
      { heading: "Payment Summary", intro: "Payments recorded inside the reporting period, by payment method.", headers: ["Method", "Payments", "Amount (ETB)"], rows: p.paymentsByMethod.map((r) => [humanize(r.name), r.count, Number(r.total)]), amountCols: [2] },
      { heading: "Budget Utilization", intro: "Budgets overlapping the reporting period; utilization uses each budget's own date window.", headers: ["Scope", "Type", "Budget (ETB)", "Used (ETB)", "Remaining (ETB)", "Util. %"], rows: p.budgetUtilization.map((b) => [b.scope, humanize(b.period), Number(b.amount), Number(b.used), Number(b.remaining), b.utilizationPct]), amountCols: [2, 3, 4], pctCols: [5], leftCols: [1] },
    ],
    p.notes,
  );
}

export function resourceWorkbook(p: ResourceSummaryPayload, wb: Workbook): void {
  const ws = wb.addWorksheet("Resource Summary", { properties: { tabColor: { argb: TEAL } } });
  const s = p.summary;
  const share = (count: number) => (s.totalAssets ? Math.round((count / s.totalAssets) * 1000) / 10 : "—");
  styleSheet(
    ws,
    p.title,
    `Reporting period: ${p.periodLabel}`,
    [
      `Report ID: ${p.reportId}  ·  Generated: ${new Date(p.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC  ·  By: ${p.generatedBy.name} (${humanize(p.generatedBy.role)})`,
      "Report type: Summary — aggregate totals only, no transaction line items",
    ],
    [
      ["Total assets", `${int(s.totalAssets)} — register value ETB ${money(s.fleetValue)}`],
      ["Available now", `${int(s.available)} available · ${int(s.allocated)} allocated · ${int(s.inMaintenance)} in maintenance`],
      ["Allocations", `${int(s.activeAllocations)} active · ${int(s.allocationsMade)} made in period · ${int(s.allocationsReturned)} returned in period`],
      ["Requests & maintenance", `${int(s.pendingRequests)} pending requests · ${int(s.requestsReceived)} received in period · ETB ${money(s.maintenanceCost)} maintenance cost in period`],
    ],
    [
      { heading: "Fleet Composition by Status", intro: "Current asset register grouped by lifecycle status, with registered value.", headers: ["Status", "Assets", "Value (ETB)"], rows: p.assetsByStatus.map((r) => [humanize(r.status), r.count, Number(r.value)]), amountCols: [2] },
      { heading: "Fleet Composition by Condition", intro: "Current asset register grouped by physical condition.", headers: ["Condition", "Assets", "Share of fleet"], rows: p.assetsByCondition.map((r) => [humanize(r.condition), r.count, share(r.count)]), pctCols: [2] },
      { heading: "Fleet Composition by Category", intro: "Assets grouped by category with registered value.", headers: ["Category", "Assets", "Value (ETB)"], rows: p.assetsByCategory.map((r) => [r.name, r.count, Number(r.total)]), amountCols: [2] },
      { heading: "Maintenance Overview", intro: "Maintenance jobs by current status; recorded cost reflects jobs worked on to date.", headers: ["Status", "Jobs", "Recorded cost (ETB)"], rows: p.maintenanceByStatus.map((r) => [humanize(r.status), r.count, Number(r.cost)]), amountCols: [2] },
      { heading: "Resource Requests", intro: `Requests submitted between ${p.from} and ${p.to}, with the priority mix of the period.`, headers: ["Status", "Requests", "Priority mix"], rows: p.requestsByStatus.map((r) => [humanize(r.status), r.count, p.requestsByPriority.map((x) => `${humanize(x.priority)}: ${x.count}`).join(" · ") || "—"]), leftCols: [2] },
      { heading: "Most Requested Items", intro: "Requested item names ranked by total quantity requested in the period.", headers: ["Item", "Qty requested"], rows: p.topRequestedItems.map((r) => [r.name, r.count]) },
    ],
    p.notes,
  );
}

export async function buildWorkbookBuffer(wb: Workbook): Promise<Buffer> {
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
