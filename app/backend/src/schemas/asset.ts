import { z } from "zod";
import { AssetCondition, AssetStatus } from "../../generated/prisma/client";
import { nonNegativeAmount, optionalDate } from "./common";

export const createAsset = z.object({
  name: z.string().trim().min(2).max(120),
  serialNumber: z.string().trim().max(120).nullable().optional(),
  categoryId: z.number().int().positive(),
  purchaseDate: optionalDate,
  cost: nonNegativeAmount.optional(),
  condition: z.enum(AssetCondition).optional(),
});

export const updateAsset = createAsset.partial().extend({
  status: z.enum(AssetStatus).optional(),
});
