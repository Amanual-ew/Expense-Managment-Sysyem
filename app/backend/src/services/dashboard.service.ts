import { Prisma, type ExpenseStatus, type PrismaClient } from "../../generated/prisma/client";
import type { Role } from "../../generated/prisma/client";
import type { AuthContext } from "./types";

const COUNTED: ExpenseStatus[] = ["MANAGER_APPROVED", "VERIFIED", "PARTIALLY_PAID", "PAID"];
const s = (v: { toString(): string } | null | undefined) => (v ? v.toString() : "0");

export class DashboardService {
  constructor(private readonly prisma: PrismaClient) {}

  async forRole(auth: AuthContext) {
    switch (auth.role as Role) {
      case "SUPER_ADMIN":
        return this.adminDashboard();
      case "MANAGEMENT":
        return this.orgDashboard();
      case "FINANCE_OFFICER":
        return this.financeDashboard();
      case "RESOURCE_MANAGER":
        return this.resourceDashboard();
      case "DEPARTMENT_MANAGER":
        return this.deptDashboard(auth.departmentId);
      default:
        return this.employeeDashboard(auth.id);
    }
  }

  private async adminDashboard() {
    const today = new Date();
    today.setUTCHours(23, 59, 59, 999);
    const startDate = new Date(today);
    startDate.setUTCDate(startDate.getUTCDate() - 13);
    startDate.setUTCHours(0, 0, 0, 0);

    const [totalUsers, activeUsers, totalRequests, requests, recentAudit] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.resourceRequest.count(),
      this.prisma.resourceRequest.findMany({
        where: { createdAt: { gte: startDate, lte: today } },
        select: { createdAt: true },
      }),
      this.prisma.auditLog.findMany({
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    const requestCounts = new Map<string, number>();
    for (let offset = 0; offset < 14; offset += 1) {
      const day = new Date(startDate);
      day.setUTCDate(startDate.getUTCDate() + offset);
      requestCounts.set(day.toISOString().slice(0, 10), 0);
    }
    for (const request of requests) {
      const day = request.createdAt.toISOString().slice(0, 10);
      requestCounts.set(day, (requestCounts.get(day) ?? 0) + 1);
    }

    return {
      role: "SUPER_ADMIN",
      summary: { totalUsers, activeUsers, suspendedUsers: totalUsers - activeUsers, totalRequests },
      requestsByDate: Array.from(requestCounts, ([date, count]) => ({ date, count })),
      recentAudit: recentAudit.map((entry) => ({
        id: entry.id,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        details: entry.details,
        createdAt: entry.createdAt,
        user: entry.user ? { name: entry.user.name, email: entry.user.email } : null,
      })),
    };
  }

  private async orgDashboard() {
    const [totalExpenses, totalBudgets, pendingApprovals, byStatus, byDepartment, byCategory, monthly, assets, pendingRequests] = await Promise.all([
      this.prisma.expense.aggregate({ _sum: { amount: true }, where: { status: { in: COUNTED } } }),
      this.prisma.budget.aggregate({ _sum: { amount: true } }),
      this.prisma.expense.count({ where: { status: { in: ["SUBMITTED", "MANAGER_APPROVED"] } } }),
      this.prisma.expense.groupBy({ by: ["status"], _sum: { amount: true }, orderBy: { status: "asc" } }),
      this.prisma.expense.groupBy({ by: ["departmentId"], _sum: { amount: true }, where: { status: { in: COUNTED } } }),
      this.prisma.expense.groupBy({ by: ["categoryId"], _sum: { amount: true }, where: { status: { in: COUNTED } } }),
      this.lastSixMonths(),
      this.prisma.asset.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.resourceRequest.count({ where: { status: "PENDING" } }),
    ]);

    const deptIds = byDepartment.map((d) => d.departmentId).filter(Boolean) as number[];
    const catIds = byCategory.map((c) => c.categoryId);
    const [departments, categories] = await Promise.all([
      deptIds.length ? this.prisma.department.findMany({ where: { id: { in: deptIds } }, select: { id: true, name: true } }) : [],
      catIds.length ? this.prisma.category.findMany({ where: { id: { in: catIds } }, select: { id: true, name: true } }) : [],
    ]);
    const deptName = (id: number) => departments.find((d) => d.id === id)?.name ?? "Unknown";
    const catName = (id: number) => categories.find((c) => c.id === id)?.name ?? "Unknown";

    const totalUsed = totalExpenses._sum?.amount ?? new Prisma.Decimal(0);
    const totalBudgeted = totalBudgets._sum?.amount ?? new Prisma.Decimal(0);
    const remaining = totalBudgeted.sub(totalUsed);

    return {
      role: "MANAGEMENT",
      summary: {
        totalExpenses: s(totalUsed),
        totalBudgets: s(totalBudgeted),
        remainingBudget: s(remaining),
        pendingApprovals,
        pendingResourceRequests: pendingRequests,
      },
      byStatus: byStatus.map((r) => ({ status: r.status, total: s(r._sum?.amount) })),
      byDepartment: byDepartment.map((r) => ({ name: deptName(r.departmentId!), total: s(r._sum?.amount) })),
      byCategory: byCategory.map((r) => ({ name: catName(r.categoryId), total: s(r._sum?.amount) })),
      monthly,
      assets: assets.map((r) => ({ status: r.status, count: r._count._all })),
    };
  }

  private async financeDashboard() {
    const [byStatus, pendingVerification, approvedUnpaid, paid, totalPaid, recentPayments, budgets] = await Promise.all([
      this.prisma.expense.groupBy({ by: ["status"], _count: { _all: true }, _sum: { amount: true }, orderBy: { status: "asc" } }),
      this.prisma.expense.count({ where: { status: "MANAGER_APPROVED" } }),
      this.prisma.expense.findMany({ where: { status: { in: ["VERIFIED", "PARTIALLY_PAID"] } }, select: { amount: true, payments: { select: { amount: true } } } }),
      this.prisma.expense.count({ where: { status: "PAID" } }),
      this.prisma.payment.aggregate({ _sum: { amount: true } }),
      this.prisma.payment.findMany({ include: { expense: { select: { title: true } }, paidBy: { select: { name: true } } }, orderBy: { paidAt: "desc" }, take: 10 }),
      this.prisma.budget.findMany({ include: { department: { select: { name: true } }, project: { select: { name: true } } }, orderBy: { startDate: "desc" }, take: 10 }),
    ]);

    const utilizations = await Promise.all(
      budgets.map(async (b) => {
        const agg = await this.prisma.expense.aggregate({
          _sum: { amount: true },
          where: { status: { in: COUNTED }, expenseDate: { gte: b.startDate, lte: b.endDate }, ...(b.projectId ? { projectId: b.projectId } : { departmentId: b.departmentId! }) },
        });
        const used = agg._sum?.amount ?? new Prisma.Decimal(0);
        const pct = b.amount.gt(0) ? Number(used.mul(100).div(b.amount)) : 0;
        return { id: b.id, scope: b.department?.name ?? b.project?.name ?? "Org", period: b.period, total: b.amount.toString(), used: used.toString(), utilizationPct: Math.round(pct * 100) / 100, overrun: used.gt(b.amount) };
      }),
    );

    return {
      role: "FINANCE_OFFICER",
      summary: {
        pendingVerification,
        approvedUnpaid: approvedUnpaid.reduce((sum, expense) => {
          const paid = expense.payments.reduce((paymentSum, payment) => paymentSum.add(payment.amount), new Prisma.Decimal(0));
          const outstanding = new Prisma.Decimal(expense.amount).sub(paid);
          return sum.add(Prisma.Decimal.max(outstanding, 0));
        }, new Prisma.Decimal(0)).toString(),
        paidCount: paid,
        totalPaid: s(totalPaid._sum?.amount),
        budgetCount: budgets.length,
      },
      byStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all, total: s(r._sum?.amount) })),
      recentPayments: recentPayments.map((p) => ({ id: p.id, title: p.expense.title, amount: p.amount.toString(), method: p.method, paidBy: p.paidBy.name, paidAt: p.paidAt })),
      budgetUtilization: utilizations,
    };
  }

  private async resourceDashboard() {
    const [byStatus, pendingRequests, activeAllocations, damaged, recentMaintenance] = await Promise.all([
      this.prisma.asset.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.resourceRequest.count({ where: { status: "PENDING" } }),
      this.prisma.allocation.count({ where: { returnedAt: null } }),
      this.prisma.asset.count({ where: { status: "DAMAGED" } }),
      this.prisma.maintenance.findMany({ where: { status: { in: ["REQUESTED", "SCHEDULED", "IN_PROGRESS"] } }, include: { asset: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 10 }),
    ]);

    const total = byStatus.reduce((n, r) => n + r._count._all, 0);
    const statusMap = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all]));
    return {
      role: "RESOURCE_MANAGER",
      summary: {
        totalAssets: total,
        available: statusMap["AVAILABLE"] ?? 0,
        allocated: statusMap["ALLOCATED"] ?? 0,
        inMaintenance: statusMap["IN_MAINTENANCE"] ?? 0,
        damaged,
        lost: statusMap["LOST"] ?? 0,
        retired: statusMap["RETIRED"] ?? 0,
        pendingRequests,
        activeAllocations,
      },
      recentMaintenance: recentMaintenance.map((m) => ({ id: m.id, asset: m.asset.name, description: m.description, status: m.status, scheduledDate: m.scheduledDate })),
    };
  }

  private async deptDashboard(deptId: number | null) {
    if (!deptId) return { role: "DEPARTMENT_MANAGER", summary: { message: "You are not assigned to a department." }, expenses: [], budget: null };
    const [totalExpenses, pendingApprovals, byStatus, budget, members] = await Promise.all([
      this.prisma.expense.aggregate({ _sum: { amount: true }, where: { departmentId: deptId, status: { in: COUNTED } } }),
      this.prisma.expense.count({ where: { departmentId: deptId, status: "SUBMITTED" } }),
      this.prisma.expense.groupBy({ by: ["status"], _count: { _all: true }, _sum: { amount: true }, where: { departmentId: deptId } }),
      this.prisma.budget.findFirst({ where: { departmentId: deptId }, orderBy: { startDate: "desc" } }),
      this.prisma.user.count({ where: { departmentId: deptId, isActive: true } }),
    ]);

    let utilization = null;
    if (budget) {
      const agg = await this.prisma.expense.aggregate({ _sum: { amount: true }, where: { departmentId: deptId, status: { in: COUNTED }, expenseDate: { gte: budget.startDate, lte: budget.endDate } } });
      const used = agg._sum?.amount ?? new Prisma.Decimal(0);
      const pct = budget.amount.gt(0) ? Number(used.mul(100).div(budget.amount)) : 0;
      utilization = { total: budget.amount.toString(), used: used.toString(), remaining: budget.amount.sub(used).toString(), utilizationPct: Math.round(pct * 100) / 100 };
    }

    return {
      role: "DEPARTMENT_MANAGER",
      summary: { totalExpenses: s(totalExpenses._sum?.amount), pendingApprovals, members, budget: budget ? budget.amount.toString() : "0" },
      byStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all, total: s(r._sum?.amount) })),
      utilization,
    };
  }

  private async employeeDashboard(userId: number) {
    const [byStatus, myRequests, myAllocations, recentExpenses] = await Promise.all([
      this.prisma.expense.groupBy({ by: ["status"], _count: { _all: true }, _sum: { amount: true }, where: { userId } }),
      this.prisma.resourceRequest.count({ where: { userId, status: { in: ["PENDING", "APPROVED"] } } }),
      this.prisma.allocation.count({ where: { userId, returnedAt: null } }),
      this.prisma.expense.findMany({ where: { userId }, include: { department: { select: { name: true } }, approvals: { select: { step: true, decision: true } }, payments: { select: { amount: true } } }, orderBy: { createdAt: "desc" }, take: 5 }),
    ]);

    return {
      role: "EMPLOYEE",
      summary: {
        totalRequests: byStatus.reduce((n, r) => n + r._count._all, 0),
        pending: byStatus.find((r) => r.status === "SUBMITTED")?._count._all ?? 0,
        approved: byStatus.filter((r) => ["MANAGER_APPROVED", "VERIFIED"].includes(r.status)).reduce((n, r) => n + r._count._all, 0),
        paid: byStatus.find((r) => r.status === "PAID")?._count._all ?? 0,
        partiallyPaid: byStatus.find((r) => r.status === "PARTIALLY_PAID")?._count._all ?? 0,
        resourceRequests: myRequests,
        assignedAssets: myAllocations,
      },
      byStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all, total: s(r._sum?.amount) })),
      recentExpenses: recentExpenses.map((e) => {
        const totalPaid = e.payments.reduce((sum, payment) => sum.add(payment.amount), new Prisma.Decimal(0));
        return {
          id: e.id,
          title: e.title,
          amount: e.amount.toString(),
          totalPaid: totalPaid.toString(),
          remaining: Prisma.Decimal.max(new Prisma.Decimal(e.amount).sub(totalPaid), 0).toString(),
          status: e.status,
          department: e.department.name,
          createdAt: e.createdAt,
          approvals: e.approvals.map((a) => ({ step: a.step, decision: a.decision })),
        };
      }),
    };
  }

  private async lastSixMonths() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const expenses = await this.prisma.expense.findMany({ where: { status: { in: COUNTED }, expenseDate: { gte: start } }, select: { amount: true, expenseDate: true } });
    const buckets: { label: string; total: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleString("en", { month: "short", year: "2-digit" });
      const monthExpenses = expenses.filter((e) => e.expenseDate.getFullYear() === d.getFullYear() && e.expenseDate.getMonth() === d.getMonth());
      const total = monthExpenses.reduce((sum, e) => sum.add(e.amount), new Prisma.Decimal(0));
      buckets.push({ label, total: total.toString() });
    }
    return buckets;
  }
}
