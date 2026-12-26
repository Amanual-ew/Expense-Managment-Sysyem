import { z } from "zod";
import { Decision } from "../../generated/prisma/client";

export const createResourceRequest = z.object({
  categoryId: z.number().int().positive(),
  itemName: z.string().trim().min(2).max(120),
  quantity: z.number().int().min(1).max(1000),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  neededBy: z.string().date().optional().nullable(),
  specifications: z.string().trim().max(1000).optional().nullable(),
  reason: z.string().trim().min(10).max(1000),
});

export const resourceRequestDecision = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  comment: z.string().trim().max(500).optional(),
});

export const allocateSchema = z.object({
  assetId: z.number().int().positive(),
  userId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  projectId: z.number().int().positive().nullable().optional(),
});

export const directAllocate = z.object({
  userId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  projectId: z.number().int().positive().nullable().optional(),
});

export const returnAllocation = z.object({
  markDamaged: z.boolean().optional(),
});

export const approvalDecision = z.object({
  decision: z.enum(Decision),
  comment: z.string().trim().max(1000).optional(),
});
