import { Prisma, type ExpenseStatus, type PrismaClient } from "../../generated/prisma/client";
import type { AuthContext } from "./types";

/**
 * ReportService — summary report generation for the two reporting roles.
 *
 * Access model (business decision, enforced again at the route layer):
 *   - FINANCE_OFFICER  -> finance summary only
 *   - RESOURCE_MANAGER -> resource management summary only
 *   - every other role -> no report generation at all
 *
 * The reports are strictly summaries: aggregate totals, distributions and
 * trends. No line-item rows leave the system through this service, which
 * keeps the output compact and safe to circulate.
 *
 * Two kinds of figures are produced and always labelled distinctly:
 *   - "period" figures: activity scoped to the selected date range
 *   - "as of" figures : a snapshot of current state at generation time
 */

/** Expense statuses that count as actual expenditure (SRS OD-03 default policy). */
const COUNTED: ExpenseStatus[] = ["MANAGER_APPROVED", "VERIFIED", "PARTIALLY_PAID", "PAID"];

const MAX_MONTHLY_BUCKETS = 24;

export interface ReportPeriodRange {
  from: Date;
  to: Date;
}

interface NamedTotal {
  name: string;
  count: number;
  total: string;
}

interface StatusBreakdown {
  status: string;
  count: number;
  total: string;
}

export interface FinanceSummaryPayload {
  reportType: "FINANCE_SUMMARY";
  reportId: string;
  title: string;
  periodLabel: string;
  from: string;
  to: string;
  generatedAt: string;
  generatedBy: { id: number; name: string; role: string };
  summary: {
    totalExpenses: string;
    expenseCount: number;
    totalPaid: string;
    paymentCount: number;
    outstanding: string;
    pendingVerification: number;
    pendingVerificationAmount: string;
    totalBudget: string;
    budgetUsed: string;
    budgetRemaining: string;
    budgetUtilizationPct: number;
  };
  expensesByStatus: StatusBreakdown[];
  expensesByCategory: NamedTotal[];
  expensesByDepartment: NamedTotal[];
  expensesByProject: NamedTotal[];
  monthlyTrend: { month: string; total: string }[];
  paymentsByMethod: NamedTotal[];
  budgetUtilization: {
    scope: string;
    period: string;
    dateRange: string;
    amount: string;
    used: string;
    remaining: string;
    utilizationPct: number;
    overrun: boolean;
  }[];
  notes: string[];
}

export interface ResourceSummaryPayload {
  reportType: "RESOURCE_SUMMARY";
  reportId: string;
  title: string;
  periodLabel: string;
  from: string;
  to: string;
  generatedAt: string;
  generatedBy: { id: number; name: string; role: string };
  summary: {
    totalAssets: number;
    available: number;
    allocated: number;
    inMaintenance: number;
    damaged: number;
    lost: number;
    retired: number;
    fleetValue: string;
    activeAllocations: number;
    allocationsMade: number;
    allocationsReturned: number;
    pendingRequests: number;
    requestsReceived: number;
    maintenanceCost: string;
    openMaintenance: number;
  };
  assetsByStatus: { status: string; count: number; value: string }[];
  assetsByCondition: { condition: string; count: number }[];
  assetsByCategory: NamedTotal[];
  maintenanceByStatus: { status: string; count: number; cost: string }[];
  requestsByStatus: { status: string; count: number }[];
  requestsByPriority: { priority: string; count: number }[];
  topRequestedItems: NamedTotal[];
  notes: string[];
}

export type ReportPayload = FinanceSummaryPayload | ResourceSummaryPayload;

const D = (v: Prisma.Decimal | string | number | null | undefined) => new Prisma.Decimal(v ?? 0);
const s = (v: { toString(): string } | null | undefined) => (v ? v.toString() : "0");
const pct = (used: Prisma.Decimal, total: Prisma.Decimal) =>
  total.gt(0) ? Math.round(Number(used.mul(100).div(total)) * 100) / 100 : 0;

function makeReportId(prefix: string) {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

export class ReportService {
  constructor(private readonly prisma: PrismaClient) {}

  /** Resolve the query strings into safe UTC day boundaries. */
  static resolveRange(from?: string, to?: string): ReportPeriodRange {
    const now = new Date();
    const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const fallbackTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
    const fromD = from ? new Date(`${from.slice(0, 10)}T00:00:00.000Z`) : yearStart;
    const toD = to ? new Date(`${to.slice(0, 10)}T23:59:59.999Z`) : fallbackTo;
    return { from: fromD, to: toD };
  }

  private static periodLabel(range: ReportPeriodRange) {
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    return `${fmt(range.from)} to ${fmt(range.to)}`;
  }

  private static fmtDate(d: Date) {
    return d.toISOString().slice(0, 10);
  }

  /**
   * FINANCE SUMMARY — restricted to Finance Officers.
   * Aggregates expense, budget and payment data for the selected period.
   */
  async financeSummary(auth: AuthContext, from?: string, to?: string): Promise<FinanceSummaryPayload> {
    const range = ReportService.resolveRange(from, to);
    const expenseWhere: Prisma.ExpenseWhereInput = { expenseDate: { gte: range.from, lte: range.to } };
    const countedWhere: Prisma.ExpenseWhereInput = { ...expenseWhere, status: { in: COUNTED } };
    const paymentWhere: Prisma.PaymentWhereInput = { paidAt: { gte: range.from, lte: range.to } };

    const [
      totalExpenses,
      byStatus,
      byCategory,
      byDepartment,
      byProject,
      periodExpenses,
      payments,
      paymentsByMethod,
      pendingVerification,
      budgets,
    ] = await Promise.all([
      this.prisma.expense.aggregate({ _sum: { amount: true }, _count: { _all: true }, where: countedWhere }),
      this.prisma.expense.groupBy({ by: ["status"], _count: { _all: true }, _sum: { amount: true }, where: expenseWhere, orderBy: { status: "asc" } }),
      this.prisma.expense.groupBy({ by: ["categoryId"], _count: { _all: true }, _sum: { amount: true }, where: countedWhere }),
      this.prisma.expense.groupBy({ by: ["departmentId"], _count: { _all: true }, _sum: { amount: true }, where: countedWhere }),
      this.prisma.expense.groupBy({ by: ["projectId"], _count: { _all: true }, _sum: { amount: true }, where: countedWhere }),
      this.prisma.expense.findMany({ where: countedWhere, select: { amount: true, expenseDate: true } }),
      this.prisma.payment.findMany({ where: paymentWhere, select: { amount: true, method: true } }),
      this.prisma.payment.groupBy({ by: ["method"], _count: { _all: true }, _sum: { amount: true }, where: paymentWhere }),
      this.prisma.expense.findMany({ where: { status: "MANAGER_APPROVED" }, select: { amount: true } }),
      this.prisma.budget.findMany({
        where: {
          OR: [
            { startDate: { lte: range.to }, endDate: { gte: range.from } },
          ],
        },
        include: { department: { select: { name: true } }, project: { select: { name: true } } },
        orderBy: [{ startDate: "desc" }, { id: "desc" }],
        take: 15,
      }),
    ]);

    const [departments, categories, projects] = await Promise.all([
      this.prisma.department.findMany({ select: { id: true, name: true } }),
      this.prisma.category.findMany({ select: { id: true, name: true } }),
      this.prisma.project.findMany({ select: { id: true, name: true } }),
    ]);

    // Budget utilization per budget scope (same accounting policy as the dashboards).
    const utilizations = await Promise.all(
      budgets.map(async (b) => {
        const usedAgg = await this.prisma.expense.aggregate({
          _sum: { amount: true },
          where: {
            status: { in: COUNTED },
            expenseDate: { gte: b.startDate, lte: b.endDate },
            ...(b.projectId ? { projectId: b.projectId } : { departmentId: b.departmentId! }),
          },
        });
        const used = D(usedAgg._sum?.amount);
        const amount = D(b.amount);
        return {
          scope: b.department?.name ?? b.project?.name ?? "Organization",
          period: b.period,
          dateRange: `${ReportService.fmtDate(b.startDate)} – ${ReportService.fmtDate(b.endDate)}`,
          amount: s(b.amount),
          used: used.toString(),
          remaining: amount.sub(used).toString(),
          utilizationPct: pct(used, amount),
          overrun: used.gt(amount),
        };
      }),
    );

    const totalBudget = utilizations.reduce((acc, b) => acc.add(b.amount), new Prisma.Decimal(0));
    const budgetUsed = utilizations.reduce((acc, b) => acc.add(b.used), new Prisma.Decimal(0));
    const totalPaid = payments.reduce((acc, p) => acc.add(p.amount), new Prisma.Decimal(0));
    const outstanding = pendingVerification.reduce((acc, e) => acc.add(e.amount), new Prisma.Decimal(0));

    // Monthly trend buckets between the two range ends.
    const months: { key: string; label: string }[] = [];
    {
      const cursor = new Date(Date.UTC(range.from.getUTCFullYear(), range.from.getUTCMonth(), 1));
      const end = new Date(Date.UTC(range.to.getUTCFullYear(), range.to.getUTCMonth(), 1));
      while (cursor <= end && months.length < MAX_MONTHLY_BUCKETS) {
        months.push({
          key: `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`,
          label: cursor.toLocaleString("en", { month: "short", year: "2-digit", timeZone: "UTC" }),
        });
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    }
    const trendMap = new Map(months.map((m) => [m.key, new Prisma.Decimal(0)]));
    for (const e of periodExpenses) {
      const key = `${e.expenseDate.getUTCFullYear()}-${String(e.expenseDate.getUTCMonth() + 1).padStart(2, "0")}`;
      if (trendMap.has(key)) trendMap.set(key, trendMap.get(key)!.add(e.amount));
    }

    const nameOf = (list: { id: number; name: string }[], id: number | null) =>
      (id !== null && list.find((x) => x.id === id)?.name) || "Unassigned";

    return {
      reportType: "FINANCE_SUMMARY",
      reportId: makeReportId("FIN-SUM"),
      title: "Finance Summary Report",
      periodLabel: ReportService.periodLabel(range),
      from: ReportService.fmtDate(range.from),
      to: ReportService.fmtDate(range.to),
      generatedAt: new Date().toISOString(),
      generatedBy: { id: auth.id, name: await this.userName(auth.id), role: auth.role },
      summary: {
        totalExpenses: s(totalExpenses._sum?.amount),
        expenseCount: totalExpenses._count._all,
        totalPaid: totalPaid.toString(),
        paymentCount: payments.length,
        outstanding: outstanding.toString(),
        pendingVerification: pendingVerification.length,
        pendingVerificationAmount: outstanding.toString(),
        totalBudget: totalBudget.toString(),
        budgetUsed: budgetUsed.toString(),
        budgetRemaining: totalBudget.sub(budgetUsed).toString(),
        budgetUtilizationPct: pct(budgetUsed, totalBudget),
      },
      expensesByStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all, total: s(r._sum?.amount) })),
      expensesByCategory: byCategory.map((r) => ({ name: nameOf(categories, r.categoryId), count: r._count._all, total: s(r._sum?.amount) })).sort((a, b) => Number(b.total) - Number(a.total)),
      expensesByDepartment: byDepartment.map((r) => ({ name: nameOf(departments, r.departmentId), count: r._count._all, total: s(r._sum?.amount) })).sort((a, b) => Number(b.total) - Number(a.total)),
      expensesByProject: byProject.map((r) => ({ name: nameOf(projects, r.projectId), count: r._count._all, total: s(r._sum?.amount) })).sort((a, b) => Number(b.total) - Number(a.total)),
      monthlyTrend: months.map((m) => ({ month: m.label, total: (trendMap.get(m.key) ?? new Prisma.Decimal(0)).toString() })),
      paymentsByMethod: paymentsByMethod.map((r) => ({ name: r.method ?? "UNSPECIFIED", count: r._count._all, total: s(r._sum?.amount) })),
      budgetUtilization: utilizations,
      notes: [
        "Expenditure totals count expenses with status Manager Approved, Verified, Partially Paid or Paid (approved accounting policy).",
        "Budget utilization compares counted expenditure inside each budget's own date window against its approved amount.",
        "Outstanding amount equals expenses awaiting Finance verification; partially paid balances are tracked at expense level.",
        "Figures labelled 'period' are scoped to the report date range; asset and workflow snapshots are as of the generation time.",
      ],
    };
  }

  /**
   * RESOURCE MANAGEMENT SUMMARY — restricted to Resource Managers.
   * Aggregates asset, allocation, maintenance and request data.
   */
  async resourceSummary(auth: AuthContext, from?: string, to?: string): Promise<ResourceSummaryPayload> {
    const range = ReportService.resolveRange(from, to);
    const requestWhere: Prisma.ResourceRequestWhereInput = { createdAt: { gte: range.from, lte: range.to } };

    const [
      byStatus,
      byCondition,
      byCategory,
      fleetValue,
      allocationsMade,
      allocationsReturned,
      activeAllocations,
      maintenanceByStatusAll,
      maintenanceCostAgg,
      openMaintenance,
      requestsByStatus,
      requestsByPriority,
      periodRequests,
    ] = await Promise.all([
      this.prisma.asset.groupBy({ by: ["status"], _count: { _all: true }, _sum: { cost: true } }),
      this.prisma.asset.groupBy({ by: ["condition"], _count: { _all: true } }),
      this.prisma.asset.groupBy({ by: ["categoryId"], _count: { _all: true }, _sum: { cost: true } }),
      this.prisma.asset.aggregate({ _sum: { cost: true } }),
      this.prisma.allocation.count({ where: { assignedAt: { gte: range.from, lte: range.to } } }),
      this.prisma.allocation.count({ where: { returnedAt: { gte: range.from, lte: range.to } } }),
      this.prisma.allocation.count({ where: { returnedAt: null } }),
      this.prisma.maintenance.groupBy({ by: ["status"], _count: { _all: true }, _sum: { cost: true } }),
      this.prisma.maintenance.aggregate({
        _sum: { cost: true },
        where: { completedDate: { gte: range.from, lte: range.to } },
      }),
      this.prisma.maintenance.count({ where: { status: { in: ["REQUESTED", "SCHEDULED", "IN_PROGRESS"] } } }),
      this.prisma.resourceRequest.groupBy({ by: ["status"], _count: { _all: true }, where: requestWhere, orderBy: { status: "asc" } }),
      this.prisma.resourceRequest.groupBy({ by: ["priority"], _count: { _all: true }, where: requestWhere, orderBy: { priority: "asc" } }),
      this.prisma.resourceRequest.findMany({ where: requestWhere, select: { itemName: true, quantity: true } }),
    ]);

    const categories = await this.prisma.category.findMany({ select: { id: true, name: true } });

    // Top requested items by aggregated quantity (summary-level, max 8 rows).
    const itemMap = new Map<string, number>();
    for (const r of periodRequests) {
      itemMap.set(r.itemName, (itemMap.get(r.itemName) ?? 0) + r.quantity);
    }
    const topRequestedItems = Array.from(itemMap, ([name, qty]) => ({ name, count: qty, total: String(qty) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      reportType: "RESOURCE_SUMMARY",
      reportId: makeReportId("RES-SUM"),
      title: "Resource Management Summary Report",
      periodLabel: ReportService.periodLabel(range),
      from: ReportService.fmtDate(range.from),
      to: ReportService.fmtDate(range.to),
      generatedAt: new Date().toISOString(),
      generatedBy: { id: auth.id, name: await this.userName(auth.id), role: auth.role },
      summary: (() => {
        const statusMap = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])) as Record<string, number>;
        return {
          totalAssets: byStatus.reduce((n, r) => n + r._count._all, 0),
          available: statusMap["AVAILABLE"] ?? 0,
          allocated: statusMap["ALLOCATED"] ?? 0,
          inMaintenance: statusMap["IN_MAINTENANCE"] ?? 0,
          damaged: statusMap["DAMAGED"] ?? 0,
          lost: statusMap["LOST"] ?? 0,
          retired: statusMap["RETIRED"] ?? 0,
          fleetValue: s(fleetValue._sum?.cost),
          activeAllocations,
          allocationsMade,
          allocationsReturned,
          pendingRequests: requestsByStatus.find((r) => r.status === "PENDING")?._count._all ?? 0,
          requestsReceived: requestsByStatus.reduce((n, r) => n + r._count._all, 0),
          maintenanceCost: s(maintenanceCostAgg._sum?.cost),
          openMaintenance,
        };
      })(),
      assetsByStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all, value: s(r._sum?.cost) })).sort((a, b) => b.count - a.count),
      assetsByCondition: byCondition.map((r) => ({ condition: r.condition, count: r._count._all })).sort((a, b) => b.count - a.count),
      assetsByCategory: byCategory
        .map((r) => ({ name: categories.find((c) => c.id === r.categoryId)?.name ?? "Uncategorized", count: r._count._all, total: s(r._sum?.cost) }))
        .sort((a, b) => b.count - a.count),
      maintenanceByStatus: maintenanceByStatusAll.map((r) => ({ status: r.status, count: r._count._all, cost: s(r._sum?.cost) })).sort((a, b) => b.count - a.count),
      requestsByStatus: requestsByStatus.map((r) => ({ status: r.status, count: r._count._all })),
      requestsByPriority: requestsByPriority.map((r) => ({ priority: r.priority, count: r._count._all })),
      topRequestedItems,
      notes: [
        "Fleet composition, condition and value figures are an as-of-generation snapshot of the asset register.",
        "Allocation movement counts allocations assigned or returned inside the report period; active allocations are currently unreturned.",
        "Maintenance cost totals completed jobs whose completed date falls inside the report period.",
        "Resource request figures cover requests submitted inside the report period.",
      ],
    };
  }

  private async userName(id: number) {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { name: true } });
    return u?.name ?? `User #${id}`;
  }
}
