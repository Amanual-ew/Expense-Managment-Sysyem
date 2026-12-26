import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { ok } from "../core/utils/response";
import { requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../core/middleware/validate";
import { services } from "../services";
import { auditLogListQuery } from "../schemas/audit";

export const auditRouter = Router();
auditRouter.use(requireAuth, requireRole("SUPER_ADMIN"));

/**
 * Paginated audit log listing. All filters are optional; `page`/`pageSize`
 * keep responses bounded regardless of how large the log grows.
 */
auditRouter.get("/", validate({ query: auditLogListQuery }), asyncHandler(async (req, res) => {
  const { page, pageSize, search, entity, action, userId, from, to } = req.query as unknown as {
    page?: number;
    pageSize?: number;
    search?: string;
    entity?: string;
    action?: string;
    userId?: number;
    from?: string;
    to?: string;
  };
  ok(res, await services.audit.list({
    page: page ?? 1,
    pageSize: pageSize ?? 20,
    search,
    entity,
    action,
    userId,
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
  }));
}));

/** Distinct entities/actions (with counts) + activity stats for the filter bar. */
auditRouter.get("/facets", asyncHandler(async (_req, res) => {
  ok(res, await services.audit.facets());
}));

/** Latest 20 entries — used by the dashboard activity feed. */
auditRouter.get("/recent", asyncHandler(async (_req, res) => {
  ok(res, await services.audit.recent());
}));
