import { z } from "zod";
import { BudgetPeriod } from "../../generated/prisma/client";
import { amount, dateString } from "./common";

export const createBudget = z.object({
  departmentId: z.number().int().positive().nullable(),
  projectId: z.number().int().positive().nullable(),
  period: z.enum(BudgetPeriod),
  startDate: dateString,
  endDate: dateString,
  amount,
});

export const updateBudget = createBudget.partial();
