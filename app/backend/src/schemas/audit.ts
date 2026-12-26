import { z } from "zod";
import { dateString } from "./common";

/**
 * Audit log list query: ?page=1&pageSize=25&entity=Expense&action=APPROVE
 *                      &userId=3&from=2026-12-01&to=2026-12-23
 *
 * `pageSize` is hard-capped at 100 so the log (which grows without bound) can
 * never dump thousands of rows into one response.
 */
export const auditLogListQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  entity: z.string().trim().min(1).max(80).optional(),
  action: z.string().trim().min(1).max(80).optional(),
  userId: z.coerce.number().int().positive().optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

export type AuditLogListQuery = z.infer<typeof auditLogListQuery>;
