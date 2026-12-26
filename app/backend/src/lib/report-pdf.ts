import PDFDocument from "pdfkit";
/**
 * Professional summary-report PDF renderer (SRS §10, FR-RE-09).
 *
 * Design language mirrors the ETRMS web UI: deep navy primary, teal accent,
 * light-gray zebra tables. Built on PDFKit with the standard Helvetica family
 * so no external font assets are required.
 *
 * Structure: branded cover band -> report metadata -> executive summary
 * metric cards -> numbered sections with tables -> methodology notes ->
 * running footer with page numbers and a confidentiality line.
 *
 * Callers build a {@link ReportLayout} (pure data) and pass it to
 * {@link renderReport}; all layout logic lives here so both report types stay
 * visually consistent.
 */

/* Brand palette (mirrors frontend/src/index.css @theme). */
const NAVY = "#102a43";
const NAVY_100 = "#d9e2ec";
const NAVY_50 = "#f0f4f8";
const TEXT = "#243b53";
const MUTED = "#627d98";
const TEAL = "#2c7a7b";
const DANGER = "#dc2626";
const WHITE = "#ffffff";

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const M = { top: 42, bottom: 56, left: 44, right: 44 };
const CONTENT_W = PAGE_W - M.left - M.right;

/* ---------- public layout model ---------- */

export type Align = "left" | "right" | "center";

export interface ReportColumn {
  header: string;
  width: number;
  align?: Align;
}

export interface ReportRow {
  cells: string[];
  tone?: "total" | "danger" | null;
}

export interface ReportSection {
  heading: string;
  intro?: string;
  columns?: ReportColumn[];
  rows?: ReportRow[];
  /** Numbered methodology notes rendered as a compact key-value list. */
  keyValues?: { label: string; value: string }[];
}

export interface ReportMetric {
  value: string;
  label: string;
  caption?: string;
  tone?: "default" | "danger";
}

export interface ReportMeta {
  reportId: string;
  periodLabel: string;
  generatedAt: string;
  generatedBy: string;
  roleLabel: string;
  subtitle: string;
}

export interface ReportLayout {
  title: string;
  meta: ReportMeta;
  /** Heading + intro of the executive summary (metrics are drawn under it). */
  summaryHeading: string;
  summaryIntro?: string;
  metrics: ReportMetric[];
  sections: ReportSection[];
  notes: string[];
}

/* ---------- formatting helpers ---------- */

const money = (v: string | number) => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return "0.00";
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const int = (v: number) => Number(v ?? 0).toLocaleString("en-US");
export const humanize = (v: string) => v.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

const dateTime = (iso: string) =>
  `${new Date(iso).toLocaleString("en", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" })} UTC`;

/* ---------- renderer ---------- */

class ReportRenderer {
  private readonly doc: PDFKit.PDFDocument;
  private readonly title: string;
  private readonly period: string;

  constructor(layout: ReportLayout) {
    this.doc = new PDFDocument({
      size: "A4",
      margins: { top: M.top, bottom: M.bottom, left: M.left, right: M.right },
      bufferPages: true,
      info: { Title: layout.title, Author: "TradeEthiopia ETRMS", Subject: "Summary Report", Creator: "ETRMS Report Service" },
    });
    this.title = layout.title;
    this.period = layout.meta.periodLabel;
  }

  /** Render the whole layout and resolve with the finished PDF buffer. */
  render(layout: ReportLayout): Promise<Buffer> {
    const chunks: Buffer[] = [];
    this.doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve) => this.doc.on("end", () => resolve(Buffer.concat(chunks))));

    this.drawCoverBand(layout.meta);
    this.drawMetadata(layout.meta);
    this.doc.moveDown(1);

    this.drawSectionHeading(layout.summaryHeading, layout.summaryIntro);
    this.drawMetricGrid(layout.metrics);

    for (const section of layout.sections) this.drawSection(section);

    this.drawNotes(layout.notes);

    // Running footers on every page.
    const range = this.doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      this.doc.switchToPage(i);
      this.drawFooter(i - range.start + 1, range.count);
    }

    this.doc.end();
    return done;
  }

  /* ----- page management ----- */

  private ensureSpace(needed: number) {
    if (this.doc.y + needed > PAGE_H - M.bottom + 14) this.breakPage();
  }

  private breakPage() {
    this.doc.addPage();
    this.drawContinuationHeader();
  }

  /** Slim branded header for pages after the first. */
  private drawContinuationHeader() {
    const doc = this.doc;
    doc.save();
    doc.rect(0, 0, PAGE_W, 30).fill(NAVY);
    doc.fillColor(WHITE).font("Helvetica-Bold").fontSize(8.5).text(this.title.toUpperCase(), M.left, 11, { characterSpacing: 0.6, ellipsis: true, width: CONTENT_W - 190, lineBreak: false });
    doc.font("Helvetica").fontSize(8).fillColor(NAVY_100).text(`Reporting period: ${this.period}`, M.left, 11, { width: CONTENT_W - 10, align: "right", lineBreak: false, ellipsis: true });
    doc.restore();
    doc.y = 46;
  }

  /* ----- fixed blocks ----- */

  private drawCoverBand(meta: ReportMeta) {
    const doc = this.doc;
    const bandH = 118;
    doc.save();
    doc.rect(0, 0, PAGE_W, bandH).fill(NAVY);
    doc.rect(0, bandH, PAGE_W, 4).fill(TEAL);

    doc.fillColor(WHITE).font("Helvetica-Bold").fontSize(10).text("T R A D E E T H I O P I A", M.left, 24, { characterSpacing: 1.2 });
    doc.font("Helvetica").fontSize(7.5).fillColor(NAVY_100).text(meta.subtitle.toUpperCase(), M.left, 44, { characterSpacing: 0.6, ellipsis: true, width: CONTENT_W - 180, lineBreak: false });

    doc.font("Helvetica-Bold").fontSize(20).fillColor(WHITE).text(this.title, M.left, 62, { width: CONTENT_W - 180, ellipsis: true });

    doc.font("Helvetica").fontSize(8).fillColor(NAVY_100)
      .text(`Report ID: ${meta.reportId}`, PAGE_W - M.right - 170, 28, { width: 170, align: "right", lineBreak: false })
      .text(`Generated: ${dateTime(meta.generatedAt)}`, PAGE_W - M.right - 170, 42, { width: 170, align: "right", lineBreak: false })
      .text("Classification: Summary", PAGE_W - M.right - 170, 56, { width: 170, align: "right", lineBreak: false });
    doc.restore();
    doc.y = bandH + 24;
  }

  private drawMetadata(meta: ReportMeta) {
    const doc = this.doc;
    const rows: [string, string][] = [
      ["Reporting period", meta.periodLabel],
      ["Report type", "Summary — aggregate totals only, no transaction line items"],
      ["Generated by", `${meta.generatedBy} (${meta.roleLabel})`],
      ["Generated at", dateTime(meta.generatedAt)],
    ];

    const boxTop = doc.y;
    const rowH = 18;
    doc.save();
    doc.rect(M.left, boxTop, CONTENT_W, rows.length * rowH).fill(NAVY_50);
    doc.rect(M.left, boxTop, 3, rows.length * rowH).fill(TEAL);
    let y = boxTop;
    for (const [label, value] of rows) {
      doc.fillColor(MUTED).font("Helvetica-Bold").fontSize(8).text(label.toUpperCase(), M.left + 14, y + 5, { width: 120, characterSpacing: 0.5 });
      doc.fillColor(TEXT).font("Helvetica").fontSize(9).text(value, M.left + 140, y + 5, { width: CONTENT_W - 155, ellipsis: true });
      y += rowH;
    }
    doc.restore();
    doc.y = boxTop + rows.length * rowH + 12;
  }

  private drawSectionHeading(heading: string, intro?: string) {
    const doc = this.doc;
    this.ensureSpace(64);
    const y = doc.y;
    doc.save();
    doc.rect(M.left, y - 1, 3, 14).fill(TEAL);
    doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(11.5).text(heading, M.left + 10, y, { lineBreak: false, ellipsis: true });
    doc.restore();
    // Fixed heading slot: text() with explicit coordinates leaves the cursor
    // in an unreliable state, so advance manually.
    doc.y = y + 17;
    if (intro) {
      doc.x = M.left;
      doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(intro, M.left, doc.y, { width: CONTENT_W });
      doc.x = M.left;
      doc.y += 5;
    }
  }

  private drawMetricGrid(metrics: ReportMetric[]) {
    const doc = this.doc;
    const perRow = 2;
    const gap = 10;
    const cardW = (CONTENT_W - gap) / perRow;
    const cardH = 52;

    for (let i = 0; i < metrics.length; i += perRow) {
      this.ensureSpace(cardH + 6);
      const rowTop = doc.y;
      const rowMetrics = metrics.slice(i, i + perRow);
      rowMetrics.forEach((m, j) => {
        const x = M.left + j * (cardW + gap);
        const y = rowTop;
        doc.save();
        doc.rect(x, y, cardW, cardH).fill(NAVY_50);
        doc.rect(x, y, 2.5, cardH).fill(m.tone === "danger" ? DANGER : TEAL);
        doc.fillColor(MUTED).font("Helvetica-Bold").fontSize(7.5).text(m.label.toUpperCase(), x + 12, y + 8, { width: cardW - 24, characterSpacing: 0.5, ellipsis: true, lineBreak: false });
        doc.fillColor(m.tone === "danger" ? DANGER : NAVY).font("Helvetica-Bold").fontSize(13).text(m.value, x + 12, y + 20, { width: cardW - 24, lineBreak: false, ellipsis: true });
        if (m.caption) doc.fillColor(MUTED).font("Helvetica").fontSize(7).text(m.caption, x + 12, y + 38, { width: cardW - 24, ellipsis: true, lineBreak: false });
        doc.restore();
      });
      doc.y = rowTop + cardH + 8;
      doc.x = M.left;
    }
    doc.moveDown(0.5);
  }

  private drawSection(section: ReportSection) {
    this.drawSectionHeading(section.heading, section.intro);
    if (section.keyValues) this.drawKeyValues(section.keyValues);
    if (section.columns && section.rows) this.drawTable(section.columns, section.rows);
    this.doc.moveDown(0.9);
  }

  private drawKeyValues(pairs: { label: string; value: string }[]) {
    const doc = this.doc;
    for (const { label, value } of pairs) {
      this.ensureSpace(30);
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(MUTED).text(label, M.left, y, { width: 60 });
      doc.font("Helvetica").fontSize(9).fillColor(TEXT).text(value, M.left + 70, y, { width: CONTENT_W - 70 });
      doc.y = Math.max(doc.y, y + 12) + 4;
    }
    doc.moveDown(0.4);
  }

  private drawTable(columns: ReportColumn[], rows: ReportRow[]) {
    const doc = this.doc;
    const rowH = 17;
    const headerH = 20;

    const drawHeader = () => {
      const yTop = doc.y;
      doc.save();
      doc.rect(M.left, yTop, CONTENT_W, headerH).fill(NAVY);
      let x = M.left;
      doc.font("Helvetica-Bold").fontSize(8).fillColor(WHITE);
      for (const col of columns) {
        doc.text(col.header.toUpperCase(), x + 6, yTop + 6, { width: col.width - 12, align: col.align ?? "left", characterSpacing: 0.4, lineBreak: false, ellipsis: true });
        x += col.width;
      }
      doc.restore();
      doc.x = M.left;
      doc.y = yTop + headerH;
    };

    this.ensureSpace(headerH + rowH * 2);
    drawHeader();

    rows.forEach((row, idx) => {
      if (doc.y + rowH > PAGE_H - M.bottom + 10) {
        this.breakPage();
        drawHeader();
      }
      const y = doc.y;
      const bg = row.tone === "total" ? NAVY_100 : idx % 2 === 1 ? NAVY_50 : WHITE;
      doc.save();
      doc.rect(M.left, y, CONTENT_W, rowH).fill(bg);
      if (row.tone === "total") {
        doc.rect(M.left, y, CONTENT_W, 1).fill(NAVY);
        doc.rect(M.left, y + rowH - 1, CONTENT_W, 1).fill(NAVY);
      }
      let x = M.left;
      row.cells.forEach((cell, ci) => {
        const col = columns[ci];
        const color = row.tone === "danger" && ci > 0 ? DANGER : TEXT;
        doc.font(row.tone === "total" ? "Helvetica-Bold" : "Helvetica").fontSize(8.5).fillColor(color);
        doc.text(cell, x + 6, y + 5, { width: col.width - 12, align: col.align ?? "left", lineBreak: false, ellipsis: true });
        x += col.width;
      });
      doc.restore();
      doc.x = M.left;
      doc.y = y + rowH;
    });

    doc.save();
    doc.moveTo(M.left, doc.y).lineTo(PAGE_W - M.right, doc.y).lineWidth(0.75).strokeColor(NAVY_100).stroke();
    doc.restore();
  }

  private drawNotes(notes: string[]) {
    if (!notes.length) return;
    this.drawSectionHeading("Methodology & Notes");
    for (let i = 0; i < notes.length; i += 1) {
      this.ensureSpace(34);
      const y = this.doc.y;
      this.doc.font("Helvetica-Bold").fontSize(8.5).fillColor(MUTED).text(`Note ${i + 1}`, M.left, y, { width: 60, lineBreak: false });
      this.doc.x = M.left + 70;
      this.doc.font("Helvetica").fontSize(9).fillColor(TEXT).text(notes[i], M.left + 70, y, { width: CONTENT_W - 70 });
      this.doc.x = M.left;
      this.doc.y = Math.max(this.doc.y, y + 12) + 5;
    }
  }

  private drawFooter(page: number, total: number) {
    const doc = this.doc;
    doc.save();
    // The footer lives inside the bottom margin zone. Text drawn below the
    // page's maxY triggers PDFKit's automatic page break, so the bottom
    // margin is temporarily zeroed while stamping (standard PDFKit footer
    // idiom with bufferPages).
    const originalBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = PAGE_H - 42;
    doc.moveTo(M.left, y).lineTo(PAGE_W - M.right, y).lineWidth(0.5).strokeColor(NAVY_100).stroke();
    doc.font("Helvetica").fontSize(7.5).fillColor(MUTED)
      .text(`TradeEthiopia ETRMS — ${this.title}`, M.left, y + 6, { lineBreak: false, ellipsis: true, width: CONTENT_W - 90 })
      .text(`Page ${page} of ${total}`, PAGE_W - M.right - 80, y + 6, { width: 80, align: "right", lineBreak: false });
    doc.font("Helvetica-Oblique").fontSize(7).fillColor(MUTED)
      .text("Confidential — for internal management use. System-generated summary.", M.left, y + 17, { width: CONTENT_W, align: "center", lineBreak: false });
    doc.page.margins.bottom = originalBottom;
    doc.restore();
  }
}

/* ---------- entry point ---------- */

export function renderReport(layout: ReportLayout): Promise<Buffer> {
  return new ReportRenderer(layout).render(layout);
}

/* ---------- shared building blocks for both report types ---------- */

export const col = (header: string, width: number, align: Align = "left"): ReportColumn => ({ header, width, align });

export interface NamedTotalRow {
  name: string;
  count: number;
  total: string;
}

export function rowsWithTotal(rows: NamedTotalRow[], total: string): ReportRow[] {
  const out: ReportRow[] = rows.map((r) => ({ cells: [r.name, int(r.count), money(r.total)] }));
  out.push({ cells: ["Total", int(rows.reduce((n, r) => n + r.count, 0)), money(total)], tone: "total" });
  return out;
}

export { money, int };
