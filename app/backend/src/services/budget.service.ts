import { Prisma, type PrismaClient } from "../../generated/prisma/client";
import { NotFoundError, ValidationError } from "../core/errors";
import { COUNTED_EXPENSE_STATUSES } from "./expense.service";
import type { AuthContext } from "./types";

export class BudgetService {
  constructor(private readonly prisma: PrismaClient) {}

  private async departmentManagerScope(auth: AuthContext) {
    if (auth.role !== "DEPARTMENT_MANAGER") return null;

    // Prefer the department explicitly assigned to the user. Also support
    // departments where this user is recorded as the department manager.
    const managedDepartment = await this.prisma.department.findFirst({
      where: { managerId: auth.id },
      select: { id: true },
    });
    const departmentId = auth.departmentId ?? managedDepartment?.id ?? null;

    return {
      OR: [
        ...(departmentId !== null ? [{ departmentId }] : []),
        { project: { managerId: auth.id } },
      ],
    };
  }

  private async assertCanRead(auth: AuthContext, budget: { departmentId: number | null; projectId: number | null }) {
    if (auth.role !== "DEPARTMENT_MANAGER") return;

    const managedDepartment = await this.prisma.department.findFirst({
      where: { managerId: auth.id },
      select: { id: true },
    });
    const departmentId = auth.departmentId ?? managedDepartment?.id ?? null;
    const project = budget.projectId
      ? await this.prisma.project.findUnique({ where: { id: budget.projectId }, select: { managerId: true } })
      : null;

    if (!(budget.departmentId !== null && budget.departmentId === departmentId) && project?.managerId !== auth.id) {
      // Return 404 rather than revealing that another department's budget exists.
      throw new NotFoundError("Budget");
    }
  }

  async list(auth: AuthContext, filters: { departmentId?: number; projectId?: number }) {
    const scope = await this.departmentManagerScope(auth);
    return this.prisma.budget.findMany({
      where: {
        ...(scope ?? {}),
        ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
      },
      include: { department: { select: { name: true } }, project: { select: { name: true } } },
      orderBy: { startDate: "desc" },
    });
  }

  async getById(auth: AuthContext, id: number) {
    const budget = await this.prisma.budget.findUnique({
      where: { id },
      include: { department: { select: { name: true } }, project: { select: { name: true } } },
    });
    if (!budget) throw new NotFoundError("Budget");
    await this.assertCanRead(auth, budget);
    return budget;
  }

  async create(auth: AuthContext, input: {
    departmentId: number | null; projectId: number | null; period: string;
    startDate: string; endDate: string; amount: number;
  }) {
    if (new Date(input.endDate) <= new Date(input.startDate)) {
      throw new ValidationError("End date must be after start date");
    }
    if (!input.departmentId && !input.projectId) {
      throw new ValidationError("Budget must target a department or a project");
    }
    const budget = await this.prisma.budget.create({
      data: {
        departmentId: input.departmentId,
        projectId: input.projectId,
        period: input.period as never,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        amount: input.amount,
      },
      include: { department: { select: { name: true } }, project: { select: { name: true } } },
    });
    return budget;
  }

  async update(auth: AuthContext, id: number, input: Partial<{
    departmentId: number | null; projectId: number | null; period: string;
    startDate: string; endDate: string; amount: number;
  }>) {
    const current = await this.prisma.budget.findUnique({ where: { id } });
    if (!current) throw new NotFoundError("Budget");

    const start = input.startDate ? new Date(input.startDate) : current.startDate;
    const end = input.endDate ? new Date(input.endDate) : current.endDate;
    if (end <= start) throw new ValidationError("End date must be after start date");

    const data: Record<string, unknown> = { ...input };
    if (input.startDate) data.startDate = start;
    if (input.endDate) data.endDate = end;

    return this.prisma.budget.update({ where: { id }, data, include: { department: { select: { name: true } }, project: { select: { name: true } } } });
  }

  async delete(auth: AuthContext, id: number) {
    if (!(await this.prisma.budget.findUnique({ where: { id } }))) throw new NotFoundError("Budget");
    await this.prisma.budget.delete({ where: { id } });
  }

  /** Committed-spend utilization against a budget. */
  async utilization(auth: AuthContext, id: number) {
    const budget = await this.prisma.budget.findUnique({ where: { id } });
    if (!budget) throw new NotFoundError("Budget");
    await this.assertCanRead(auth, budget);
    const where = {
      status: { in: COUNTED_EXPENSE_STATUSES },
      expenseDate: { gte: budget.startDate, lte: budget.endDate },
      ...(budget.projectId ? { projectId: budget.projectId } : { departmentId: budget.departmentId! }),
    };
    const agg = await this.prisma.expense.aggregate({ _sum: { amount: true }, where });
    const used = agg._sum?.amount ?? new Prisma.Decimal(0);
    const remaining = budget.amount.sub(used);
    const utilizationPct = budget.amount.gt(0) ? Number(used.mul(100).div(budget.amount)) : 0;
    return {
      total: budget.amount.toString(),
      used: used.toString(),
      remaining: remaining.toString(),
      utilizationPct: Math.round(utilizationPct * 100) / 100,
      overrun: remaining.lt(0),
    };
  }
}
