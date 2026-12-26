import { z } from "zod";
import { PaymentMethod } from "../../generated/prisma/client";

export const recordPayment = z.object({
  amount: z.coerce.number().positive(),
  method: z.enum(PaymentMethod),
  reference: z.string().trim().max(200).optional(),
});
