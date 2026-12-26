import { z } from "zod";

/** Path parameter: positive integer id. */
export const idParam = z.object({
  id: z.coerce.number().int().positive(),
});

export const idParam2 = z.object({
  id: z.coerce.number().int().positive(),
  attId: z.coerce.number().int().positive().optional(),
});

/** Pagination query: ?page=1&pageSize=20 */
export const paginationQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

/** Positive monetary amount, accepted as string or number, emitted as number. */
export const amount = z
  .union([z.string(), z.number()])
  .transform((v) => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n) || n <= 0) throw new Error("Amount must be a positive number");
    return n;
  });

/** Non-negative monetary amount (for costs that may be zero). */
export const nonNegativeAmount = z
  .union([z.string(), z.number()])
  .transform((v) => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error("Amount must be a non-negative number");
    return n;
  });

/** ISO date string that parses to a valid Date. */
export const dateString = z
  .string()
  .refine((v) => !isNaN(Date.parse(v)), { message: "Invalid date" });

/** Optional ISO date string (nullable). */
export const optionalDate = z
  .string()
  .refine((v) => !isNaN(Date.parse(v)), { message: "Invalid date" })
  .nullable()
  .optional();

export const email = z.string().trim().toLowerCase().pipe(z.email());

/** Standard search/filter query shape for list endpoints. */
export const searchQuery = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
