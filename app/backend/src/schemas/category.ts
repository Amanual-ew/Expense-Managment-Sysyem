import { z } from "zod";
import { CategoryType } from "../../generated/prisma/client";

export const createCategory = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum(CategoryType),
});
