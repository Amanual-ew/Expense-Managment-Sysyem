import { Router } from "express";
import ExcelJS from "exceljs";
import { ForbiddenError } from "../core/errors";
import { asyncHandler } from "../core/utils/async-handler";
import { ok } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { audit } from "../lib/audit";
import { renderReport } from "../lib/report-pdf";
import { buildWorkbookBuffer, financePdfLayout, financeWorkbook, resourcePdfLayout, resourceWorkbook } from "../lib/report-documents";
import { financeCsv, resourceCsv } from "../lib/report-csv";
import { services } from "../services";
import { reportPeriodQuery } from "../schemas/report";
import type { ReportPeriod } from "../schemas/report";
import type { Request, Response } from "express";

/**
 * Summary report generation — restricted to the two reporting roles only.
 *
 * Access model (business rule):
 *   - FINANCE_OFFICER  -> finance summary report only
 *   - RESOURCE_MANAGER -> resource management summary report only
 *   - every other role -> no report generation at all
 *
 * The restriction is enforced twice on purpose: once at the router level
 * (whole feature is closed to other roles) and once per report family, so a
 * Finance Officer cannot generate the resource report and vice versa — even
 * by typing the URL directly. Hiding frontend controls alone is not
 * sufficient (SRS §3.1).
 */
export const reportsRouter = Router();
reportsRouter.use(requireAuth);

/** The feature as a whole is only available to the two reporting roles. */
reportsRouter.use(requireRole("FINANCE_OFFICER", "RESOURCE_MANAGER"));

function assertDomainRole(role: string, domain: "FINANCE" | "RESOURCE") {
  const allowed = domain === "FINANCE" ? "FINANCE_OFFICER" : "RESOURCE_MANAGER";
  if (role !== allowed) {
    throw new ForbiddenError(
      domain === "FINANCE"
        ? "The finance summary report is restricted to Finance Officers."
        : "The resource management summary report is restricted to Resource Managers.",
    );
  }
}

type PeriodQuery = { from?: string; to?: string };

function fileBase(reportId: string, kind: "Finance_Summary" | "Resource_Management_Summary") {
  return `TradeEthiopia_${kind}_${reportId}`;
}

function sendPdf(res: Response, buffer: Buffer, filename: string) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(buffer);
}

function sendXlsx(res: Response, buffer: Buffer, filename: string) {
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.xlsx"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(buffer);
}

function sendCsv(res: Response, csv: string, filename: string) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.csv"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(csv);
}

/* ---------------- Finance summary (FINANCE_OFFICER only) ---------------- */

reportsRouter.get("/finance-summary", requireRole("FINANCE_OFFICER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req, res) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "FINANCE");
  const payload = await services.report.financeSummary(req.user!, from, to);
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "json" });
  ok(res, payload);
}));

reportsRouter.get("/finance-summary.pdf", requireRole("FINANCE_OFFICER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req: Request, res: Response) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "FINANCE");
  const payload = await services.report.financeSummary(req.user!, from, to);
  const pdf = await renderReport(financePdfLayout(payload));
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "pdf" });
  sendPdf(res, pdf, fileBase(payload.reportId, "Finance_Summary"));
}));

reportsRouter.get("/finance-summary.xlsx", requireRole("FINANCE_OFFICER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req: Request, res: Response) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "FINANCE");
  const payload = await services.report.financeSummary(req.user!, from, to);
  const wb = new ExcelJS.Workbook();
  financeWorkbook(payload, wb);
  const buffer = await buildWorkbookBuffer(wb);
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "xlsx" });
  sendXlsx(res, buffer, fileBase(payload.reportId, "Finance_Summary"));
}));

reportsRouter.get("/finance-summary.csv", requireRole("FINANCE_OFFICER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req: Request, res: Response) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "FINANCE");
  const payload = await services.report.financeSummary(req.user!, from, to);
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "csv" });
  sendCsv(res, financeCsv(payload), fileBase(payload.reportId, "Finance_Summary"));
}));

/* ------------- Resource management summary (RESOURCE_MANAGER only) ------------- */

reportsRouter.get("/resource-summary", requireRole("RESOURCE_MANAGER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req, res) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "RESOURCE");
  const payload = await services.report.resourceSummary(req.user!, from, to);
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "json" });
  ok(res, payload);
}));

reportsRouter.get("/resource-summary.pdf", requireRole("RESOURCE_MANAGER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req: Request, res: Response) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "RESOURCE");
  const payload = await services.report.resourceSummary(req.user!, from, to);
  const pdf = await renderReport(resourcePdfLayout(payload));
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "pdf" });
  sendPdf(res, pdf, fileBase(payload.reportId, "Resource_Management_Summary"));
}));

reportsRouter.get("/resource-summary.xlsx", requireRole("RESOURCE_MANAGER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req: Request, res: Response) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "RESOURCE");
  const payload = await services.report.resourceSummary(req.user!, from, to);
  const wb = new ExcelJS.Workbook();
  resourceWorkbook(payload, wb);
  const buffer = await buildWorkbookBuffer(wb);
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "xlsx" });
  sendXlsx(res, buffer, fileBase(payload.reportId, "Resource_Management_Summary"));
}));

reportsRouter.get("/resource-summary.csv", requireRole("RESOURCE_MANAGER"), validate({ query: reportPeriodQuery }), asyncHandler(async (req: Request, res: Response) => {
  const { from, to } = req.query as unknown as ReportPeriod;
  assertDomainRole(req.user!.role, "RESOURCE");
  const payload = await services.report.resourceSummary(req.user!, from, to);
  await audit(req.user!.id, "GENERATE", "Report", null, { reportId: payload.reportId, reportType: payload.reportType, from: payload.from, to: payload.to, format: "csv" });
  sendCsv(res, resourceCsv(payload), fileBase(payload.reportId, "Resource_Management_Summary"));
}));
