import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { ok } from "../core/utils/response";
import { requireAuth } from "../middleware/auth";
import { services } from "../services";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get("/", asyncHandler(async (req, res) => {
  ok(res, await services.dashboard.forRole(req.user!));
}));
