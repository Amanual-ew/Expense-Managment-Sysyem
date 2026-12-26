import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { audit } from "../lib/audit";
import { services } from "../services";
import { createMaintenance, updateMaintenance } from "../schemas/maintenance";
import { idParam } from "../schemas/common";

export const maintenanceRouter = Router();
maintenanceRouter.use(requireAuth);

maintenanceRouter.get("/", requireRole("MANAGEMENT", "RESOURCE_MANAGER"), asyncHandler(async (req, res) => {
  const status = req.query.status ? String(req.query.status) : undefined;
  ok(res, await services.maintenance.list(status));
}));

maintenanceRouter.get("/:id", requireRole("MANAGEMENT", "RESOURCE_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.maintenance.getById(id));
}));

maintenanceRouter.post("/", requireRole("RESOURCE_MANAGER"), validate({ body: createMaintenance }), asyncHandler(async (req, res) => {
  const { assetId, description, scheduledDate } = req.body as { assetId: number; description: string; scheduledDate?: string | null };
  created(res, await services.maintenance.create(req.user!, assetId, description, scheduledDate));
}));

maintenanceRouter.patch("/:id", requireRole("RESOURCE_MANAGER"), validate({ params: idParam, body: updateMaintenance }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.maintenance.update(req.user!, id, req.body));
}));

maintenanceRouter.delete("/:id", requireRole("RESOURCE_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  await services.maintenance.delete(req.user!, id);
  okWithMessage(res, null, "Maintenance record deleted");
}));
