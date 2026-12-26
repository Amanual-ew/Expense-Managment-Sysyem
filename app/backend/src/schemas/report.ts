import { z } from "zod";
import { dateString } from "./common";

/**
 * Report period query: ?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Both bounds are optional; the service falls back to the current fiscal-style
 * window (current calendar year). `from` must not be after `to` and the range
 * is capped so a caller cannot ask the database for an unbounded aggregation.
 */
export const reportPeriodQuery = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
  })
  .refine(
    (v) => !v.from || !v.to || Date.parse(v.from) <= Date.parse(v.to),
    { message: "'from' date must be on or before the 'to' date" },
  )
  .refine(
    (v) => {
      if (!v.from || !v.to) return true;
      const days = (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000;
      return days <= 366 * 2;
    },
    { message: "Report period cannot exceed two years" },
  );

export type ReportPeriod = z.infer<typeof reportPeriodQuery>;
