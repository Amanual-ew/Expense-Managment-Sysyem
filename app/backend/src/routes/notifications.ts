import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { ok, okWithMessage } from "../core/utils/response";
import { requireAuth } from "../middleware/auth";
import { services } from "../services";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get("/", asyncHandler(async (req, res) => {
  ok(res, await services.notification.listForUser(req.user!.id));
}));

notificationsRouter.patch("/:id/read", asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const n = await services.notification.markRead(req.user!.id, id);
  ok(res, n);
}));

notificationsRouter.patch("/read-all", asyncHandler(async (req, res) => {
  await services.notification.markAllRead(req.user!.id);
  okWithMessage(res, null, "All marked read");
}));
