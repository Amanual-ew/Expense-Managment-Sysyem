import { Prisma, type PrismaClient } from "../../generated/prisma/client";
import { BusinessRuleError, NotFoundError } from "../core/errors";
import { notify } from "../lib/notify";
import type { AuthContext } from "./types";

const INCLUDE = {
  expense: { select: { id: true, title: true, amount: true, user: { select: { name: true } } } },
  paidBy: { select: { name: true } },
} as const;

export class PaymentService {
  constructor(private readonly prisma: PrismaClient) {}

  async list() {
    return this.prisma.payment.findMany({ include: INCLUDE, orderBy: { paidAt: "desc" }, take: 500 });
  }

  /** Record a partial or final payment against an approved expense. */
  async record(auth: AuthContext, expenseId: number, amount: number, method: string, reference?: string) {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BusinessRuleError("Payment amount must be greater than zero");
    }

    const payment = await this.prisma.$transaction(async (tx) => {
      // Serialize payment attempts per expense to prevent concurrent overpayment.
      await tx.$queryRaw`SELECT "id" FROM "Expense" WHERE "id" = ${expenseId} FOR UPDATE`;
      const expense = await tx.expense.findUnique({
        where: { id: expenseId },
        include: { user: true, payments: true },
      });
      if (!expense) throw new NotFoundError("Expense");
      if (expense.status !== "VERIFIED" && expense.status !== "PARTIALLY_PAID") {
        throw new BusinessRuleError("Only finance-approved expenses can receive payments");
      }

      const alreadyPaid = expense.payments.reduce(
        (sum, item) => sum.add(item.amount),
        new Prisma.Decimal(0),
      );
      const requested = new Prisma.Decimal(amount);
      const remaining = new Prisma.Decimal(expense.amount).sub(alreadyPaid);
      if (requested.gt(remaining)) {
        throw new BusinessRuleError(`Payment exceeds the remaining payable amount (${remaining.toFixed(2)} ETB)`);
      }

      const created = await tx.payment.create({
        data: { expenseId, amount: requested, method: method as never, reference, paidById: auth.id },
        include: INCLUDE,
      });
      await tx.expense.update({
        where: { id: expenseId },
        data: {
          status: requested.eq(remaining) ? "PAID" : "PARTIALLY_PAID",
          paymentMethod: method as never,
        },
      });
      await tx.auditLog.create({
        data: { userId: auth.id, action: "PAY", entity: "Expense", entityId: expenseId,
          details: { amount: requested.toString(), method, reference: reference ?? null } },
      });
      return { created, userId: expense.userId, title: expense.title, totalPaid: alreadyPaid.add(requested).toString(), remaining: remaining.sub(requested).toString() };
    });

    await notify(payment.userId, `A payment of Br ${amount.toFixed(2)} was recorded for your expense "${payment.title}". Remaining balance: Br ${payment.remaining}.`);
    return { ...payment.created, totalPaid: payment.totalPaid, remaining: payment.remaining };
  }

}
