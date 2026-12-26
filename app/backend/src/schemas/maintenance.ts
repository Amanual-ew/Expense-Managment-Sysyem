import { z } from "zod";
import { MaintenanceStatus } from "../../generated/prisma/client";
import { nonNegativeAmount, optionalDate } from "./common";

export const createMaintenance = z.object({
  assetId: z.number().int().positive(),
  description: z.string().trim().min(5).max(500),
  scheduledDate: optionalDate,
});

export const updateMaintenance = z.object({
  description: z.string().trim().min(5).max(500).optional(),
  status: z.enum(MaintenanceStatus).optional(),
  scheduledDate: optionalDate,
  completedDate: optionalDate,
  cost: nonNegativeAmount.optional(),
});
