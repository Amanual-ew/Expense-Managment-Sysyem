import { z } from "zod";
import { PaymentMethod } from "../../generated/prisma/client";
import { amount, dateString } from "./common";

export const createExpense = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().max(2000).optional(),
  amount,
  expenseDate: dateString,
  paymentMethod: z.enum(PaymentMethod).optional(),
  isRecurring: z.boolean().optional(),
  isReimbursement: z.boolean().optional(),
  projectId: z.number().int().positive().nullable().optional(),
  categoryId: z.number().int().positive(),
});

export const updateExpense = createExpense.partial();

export const expenseListQuery = z.object({
  status: z.string().optional(),
  departmentId: z.coerce.number().int().positive().optional(),
  projectId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
