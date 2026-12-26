import { ApprovalStep, Decision, ExpenseStatus, type PrismaClient } from "../../generated/prisma/client";
import { BusinessRuleError, ForbiddenError, NotFoundError } from "../core/errors";
import { notify } from "../lib/notify";
import { ExpenseService } from "./expense.service";
import type { AuthContext } from "./types";

/** Amount (ETB) above which Management sign-off is required in addition to
 * the department manager. */
export const MANAGEMENT_THRESHOLD = 500000;

const INCLUDE = {
  user: { select: { name: true } },
  department: { select: { name: true } },
  category: { select: { name: true } },
  approvals: { include: { approver: { select: { name: true } } }, orderBy: { decidedAt: "asc" } },
} as const;

export class ApprovalService {
  constructor(private readonly prisma: PrismaClient) {}

  /** The pending approval queue for the current user, scoped by their role. */
  async pendingQueue(auth: AuthContext) {
    let expenses: Awaited<ReturnType<PrismaClient["expense"]["findMany"]>> = [];

    if (auth.role === "MANAGEMENT") {
      expenses = await this.prisma.expense.findMany({
        where: { status: { in: ["SUBMITTED", "MANAGER_APPROVED"] } },
        include: INCLUDE,
        orderBy: { createdAt: "asc" },
      });
    } else if (auth.role === "DEPARTMENT_MANAGER") {
      expenses = await this.prisma.expense.findMany({
        where: { status: "SUBMITTED", department: { managerId: auth.id } },
        include: INCLUDE,
        orderBy: { createdAt: "asc" },
      });
    } else if (auth.role === "FINANCE_OFFICER") {
      expenses = await this.prisma.expense.findMany({
        where: {
          status: "MANAGER_APPROVED",
          OR: [
            { amount: { lte: MANAGEMENT_THRESHOLD } },
            { approvals: { some: { step: "MANAGEMENT", decision: "APPROVED" } } },
          ],
        },
        include: INCLUDE,
        orderBy: { createdAt: "asc" },
      });
    }

    // For MANAGEMENT, narrow to expenses that actually need their sign-off:
    // amount above threshold and not yet signed off by management.
    if (auth.role === "MANAGEMENT") {
      const signed = await this.prisma.approval.findMany({
        where: { step: "MANAGEMENT", decision: "APPROVED" },
        select: { expenseId: true },
      });
      const signedIds = new Set(signed.map((a) => a.expenseId));
      expenses = expenses.filter(
        (e) => e.status === "MANAGER_APPROVED" && Number(e.amount) > MANAGEMENT_THRESHOLD && !signedIds.has(e.id),
      );
    }
    return expenses;
  }

  /** Record an approval or rejection. The step is inferred from the caller's
   * role, so a user cannot forge a step they are not authorized for. */
  async decide(auth: AuthContext, expenseId: number, decision: Decision, comment?: string) {
    const expense = await this.prisma.expense.findUnique({
      where: { id: expenseId },
      include: { department: { include: { manager: true } }, user: true, approvals: true },
    });
    if (!expense) throw new NotFoundError("Expense");
    if (!["DEPARTMENT_MANAGER", "MANAGEMENT", "FINANCE_OFFICER"].includes(auth.role)) {
      throw new ForbiddenError("Your role is not authorized to approve expenses");
    }

    if (expense.userId === auth.id) {
      throw new ForbiddenError("You cannot approve your own request");
    }
    if (auth.role === "DEPARTMENT_MANAGER" && expense.department.managerId !== auth.id) {
      throw new ForbiddenError("Only the assigned department manager can approve this expense");
    }

    const needsMgmt =
      Number(expense.amount) > MANAGEMENT_THRESHOLD &&
      !expense.approvals.some((a) => a.step === "MANAGEMENT" && a.decision === "APPROVED");

    const step = this.resolveStep(auth, expense.status, needsMgmt, expense.amount, expense.approvals);

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.approval.create({
        data: { expenseId, approverId: auth.id, step, decision, comment },
      });
      const newStatus = this.nextStatus(decision, step, expense.status);
      const updated = await tx.expense.update({ where: { id: expenseId }, data: { status: newStatus as ExpenseStatus }, include: ExpenseService.include });
      await tx.auditLog.create({
        data: { userId: auth.id, action: decision === "APPROVED" ? "APPROVE" : "REJECT", entity: "Expense", entityId: expenseId,
          details: { step, comment: comment ?? null } },
      });
      return updated;
    });

    const verb = decision === "APPROVED" ? "approved" : "rejected";
    await notify(expense.userId, `Your expense "${expense.title}" was ${verb} at the ${step.replace(/_/g, " ").toLowerCase()} step.`);

    if (decision === "APPROVED" && step === "DEPARTMENT_MANAGER" && Number(expense.amount) > MANAGEMENT_THRESHOLD) {
      const mgmt = await this.prisma.user.findMany({ where: { isActive: true, role: "MANAGEMENT" }, select: { id: true } });
      for (const m of mgmt) await notify(m.id, `Expense "${expense.title}" (Br ${expense.amount}) needs management sign-off.`);
    }
    if (decision === "APPROVED" && step === "FINANCE") {
      const fin = await this.prisma.user.findMany({ where: { isActive: true, role: "FINANCE_OFFICER" }, select: { id: true } });
      for (const f of fin) await notify(f.id, `Expense "${expense.title}" is verified and ready for payment.`);
    }

    return result;
  }

  private resolveStep(auth: AuthContext, status: string, needsMgmt: boolean, amount: { toString(): string }, approvals: { step: string; decision: string }[]): ApprovalStep {
    if (auth.role === "DEPARTMENT_MANAGER") {
      if (status !== "SUBMITTED") throw new BusinessRuleError("This expense is not awaiting manager review");
      return "DEPARTMENT_MANAGER";
    }
    if (auth.role === "MANAGEMENT") {
      if (status !== "MANAGER_APPROVED") throw new BusinessRuleError("Management can only act on manager-approved expenses");
      if (Number(amount) <= MANAGEMENT_THRESHOLD) throw new BusinessRuleError("This expense does not require management sign-off");
      if (!needsMgmt) throw new BusinessRuleError("Management has already signed off");
      return "MANAGEMENT";
    }
    // FINANCE_OFFICER
    if (status !== "MANAGER_APPROVED") throw new BusinessRuleError("Finance can only verify manager-approved expenses");
    if (needsMgmt) throw new BusinessRuleError("Management sign-off is required before finance verification");
    return "FINANCE";
  }

  private nextStatus(decision: Decision, step: ApprovalStep, current: string): string {
    if (decision === "REJECTED") return "REJECTED";
    if (step === "DEPARTMENT_MANAGER") return "MANAGER_APPROVED";
    if (step === "MANAGEMENT") return "MANAGER_APPROVED"; // sign-off; finance still verifies
    if (step === "FINANCE") return "VERIFIED";
    return current;
  }
}
