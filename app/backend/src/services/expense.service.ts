import { ExpenseStatus, Prisma, type PrismaClient } from "../../generated/prisma/client";
import { ForbiddenError, NotFoundError, ValidationError } from "../core/errors";
import { audit } from "../lib/audit";
import { notify } from "../lib/notify";
import type { AuthContext } from "./types";

const EXPENSE_INCLUDE = {
  user: { select: { name: true } },
  department: { select: { name: true } },
  project: { select: { name: true } },
  category: { select: { name: true } },
  attachments: true,
  approvals: { include: { approver: { select: { name: true } } }, orderBy: { decidedAt: "asc" } },
  payments: { include: { paidBy: { select: { name: true } } }, orderBy: { paidAt: "asc" } },
} satisfies Prisma.ExpenseInclude;

/** Statuses that count as committed spend against a budget. */
export const COUNTED_EXPENSE_STATUSES: ExpenseStatus[] = ["MANAGER_APPROVED", "VERIFIED", "PARTIALLY_PAID", "PAID"];

export class ExpenseService {
  constructor(private readonly prisma: PrismaClient) {}

  /** Row-level scoping for list reads, by role. */
  private listScope(auth: AuthContext) {
    switch (auth.role) {
      case "SUPER_ADMIN":
      case "MANAGEMENT":
      case "FINANCE_OFFICER":
      case "RESOURCE_MANAGER":
        return {};
      case "DEPARTMENT_MANAGER":
        return { departmentId: auth.departmentId ?? -1 };
      default:
        return { userId: auth.id };
    }
  }

  async list(auth: AuthContext, filters: { status?: string; departmentId?: number; projectId?: number; categoryId?: number; search?: string }) {
    const where = {
      ...this.listScope(auth),
      ...(filters.status ? { status: filters.status as ExpenseStatus } : {}),
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.search ? { title: { contains: filters.search, mode: "insensitive" as const } } : {}),
    };
    return this.prisma.expense.findMany({ where, include: EXPENSE_INCLUDE, orderBy: { createdAt: "desc" } });
  }

  async getById(auth: AuthContext, id: number) {
    const expense = await this.prisma.expense.findUnique({ where: { id }, include: EXPENSE_INCLUDE });
    if (!expense) throw new NotFoundError("Expense");
    this.assertCanRead(auth, expense.userId, expense.departmentId);
    return expense;
  }

  async create(auth: AuthContext, input: {
    title: string; description?: string; amount: number; expenseDate: string;
    paymentMethod?: string; isRecurring?: boolean; isReimbursement?: boolean;
    projectId?: number | null; categoryId: number;
  }) {
    const category = await this.prisma.category.findFirst({ where: { id: input.categoryId, type: "EXPENSE" } });
    if (!category) throw new ValidationError("Choose a valid expense category");

    if (!auth.departmentId) {
      throw new ValidationError("Your user account is not assigned to a department. Ask an administrator to assign your department before creating an expense.");
    }
    const dept = await this.prisma.department.findFirst({ where: { id: auth.departmentId, isActive: true } });
    if (!dept) throw new ValidationError("Your assigned department is inactive or unavailable. Contact an administrator.");
    if (auth.role === "DEPARTMENT_MANAGER" && dept.managerId !== auth.id) {
      throw new ValidationError("Only the assigned Department Manager can use the automatic manager-approval flow.");
    }

    if (input.projectId && !(await this.prisma.project.findUnique({ where: { id: input.projectId } }))) {
      throw new ValidationError("Choose a valid project");
    }

    const expense = await this.prisma.expense.create({
      data: {
        title: input.title,
        description: input.description,
        amount: input.amount,
        expenseDate: new Date(input.expenseDate),
        paymentMethod: input.paymentMethod as never,
        isRecurring: input.isRecurring ?? false,
        isReimbursement: input.isReimbursement ?? false,
        departmentId: auth.departmentId,
        projectId: input.projectId ?? null,
        categoryId: input.categoryId,
        userId: auth.id,
        ...(auth.role === "DEPARTMENT_MANAGER" ? {
          status: "MANAGER_APPROVED",
          approvals: {
            create: {
              approverId: auth.id,
              step: "DEPARTMENT_MANAGER",
              decision: "APPROVED",
              comment: "Automatically completed because the requester is the assigned Department Manager.",
            },
          },
        } : {}),
      },
      include: EXPENSE_INCLUDE,
    });
    await audit(auth.id, "CREATE", "Expense", expense.id, {
      title: input.title,
      amount: input.amount,
      ...(auth.role === "DEPARTMENT_MANAGER" ? { departmentManagerStage: "AUTO_APPROVED_ON_CREATION" } : {}),
    });
    if (auth.role === "DEPARTMENT_MANAGER") {
      if (input.amount > 500000) {
        const managers = await this.prisma.user.findMany({ where: { isActive: true, role: "MANAGEMENT" }, select: { id: true } });
        for (const manager of managers) await notify(manager.id, `Expense "${input.title}" (Br ${input.amount}) requires management sign-off.`);
      } else {
        const financeUsers = await this.prisma.user.findMany({ where: { isActive: true, role: "FINANCE_OFFICER" }, select: { id: true } });
        for (const financeUser of financeUsers) await notify(financeUser.id, `Expense "${input.title}" is ready for finance verification.`);
      }
    }
    return expense;
  }

  async update(auth: AuthContext, id: number, input: Partial<{
    title: string; description?: string; amount: number; expenseDate: string;
    paymentMethod?: string; isRecurring?: boolean; isReimbursement?: boolean;
    projectId?: number | null; categoryId: number;
  }>) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense) throw new NotFoundError("Expense");
    if (expense.userId !== auth.id) {
      throw new ForbiddenError("You can only edit your own expenses");
    }
    if (expense.status !== "DRAFT") {
      throw new ValidationError("Only draft expenses can be edited");
    }

    const { expenseDate, ...rest } = input;
    const data: Record<string, unknown> = { ...rest };
    if (expenseDate) data.expenseDate = new Date(expenseDate);

    const updated = await this.prisma.expense.update({ where: { id }, data, include: EXPENSE_INCLUDE });
    await audit(auth.id, "UPDATE", "Expense", id, data);
    return updated;
  }

  async cancel(auth: AuthContext, id: number) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense) throw new NotFoundError("Expense");
    if (expense.userId !== auth.id) {
      throw new ForbiddenError("You can only cancel your own draft expenses");
    }
    if (expense.status !== "DRAFT") {
      throw new ValidationError("Only draft expenses can be cancelled");
    }
    await this.prisma.expense.delete({ where: { id } });
    await audit(auth.id, "DELETE", "Expense", id);
  }

  /** DRAFT → SUBMITTED. Owner only. Notifies the department manager. */
  async submit(auth: AuthContext, id: number) {
    const expense = await this.prisma.expense.findUnique({
      where: { id },
      include: { department: { include: { manager: true } } },
    });
    if (!expense) throw new NotFoundError("Expense");
    if (expense.userId !== auth.id) throw new ForbiddenError("Only the requester can submit");
    if (expense.status !== "DRAFT") throw new ValidationError("Only drafts can be submitted");

    const updated = await this.prisma.expense.update({ where: { id }, data: { status: "SUBMITTED" }, include: EXPENSE_INCLUDE });
    await audit(auth.id, "SUBMIT", "Expense", id);
    if (expense.department?.manager) {
      await notify(expense.department.manager.id, `New expense request "${expense.title}" awaits your review.`);
    }
    return updated;
  }

  private assertCanRead(auth: AuthContext, ownerId: number, deptId: number) {
    if (auth.role === "SUPER_ADMIN" || auth.role === "MANAGEMENT" || auth.role === "FINANCE_OFFICER" || auth.role === "RESOURCE_MANAGER") return;
    if (auth.role === "DEPARTMENT_MANAGER") {
      if (deptId !== auth.departmentId) throw new ForbiddenError("You cannot view this expense");
      return;
    }
    if (ownerId !== auth.id) throw new ForbiddenError("You cannot view this expense");
  }

  // --- Attachments ---

  async createAttachment(auth: AuthContext, expenseId: number, file: { originalname: string; filename: string; mimetype: string }) {
    const expense = await this.prisma.expense.findUnique({ where: { id: expenseId } });
    if (!expense) throw new NotFoundError("Expense");
    if (expense.userId !== auth.id) {
      throw new ForbiddenError("You can only upload to your own expenses");
    }
    if (expense.status === "REJECTED" || expense.status === "PAID") {
      throw new ValidationError("This expense can no longer receive attachments");
    }
    return this.prisma.attachment.create({
      data: { expenseId, fileName: file.originalname, filePath: file.filename, mimeType: file.mimetype },
    });
  }

  async getAttachment(auth: AuthContext, expenseId: number, attachmentId: number) {
    const attachment = await this.prisma.attachment.findUnique({ where: { id: attachmentId } });
    if (!attachment || attachment.expenseId !== expenseId) return null;
    // Authorization handled by caller via getById; just return the record.
    return attachment;
  }

  async deleteAttachment(auth: AuthContext, expenseId: number, attachmentId: number) {
    const attachment = await this.prisma.attachment.findUnique({ where: { id: attachmentId } });
    if (!attachment || attachment.expenseId !== expenseId) throw new NotFoundError("Attachment");
    const expense = await this.prisma.expense.findUnique({ where: { id: expenseId } });
    if (!expense) throw new NotFoundError("Expense");
    if (expense.userId !== auth.id) {
      throw new ForbiddenError("You can only delete your own attachments");
    }
    if (expense.status !== "DRAFT") {
      throw new ValidationError("Only attachments on draft expenses can be deleted");
    }
    await this.prisma.attachment.delete({ where: { id: attachmentId } });
  }

  static get include() {
    return EXPENSE_INCLUDE;
  }
}
