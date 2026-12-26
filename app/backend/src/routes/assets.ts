import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { audit } from "../lib/audit";
import { services } from "../services";
import { createAsset, updateAsset } from "../schemas/asset";
import { idParam } from "../schemas/common";

export const assetsRouter = Router();
assetsRouter.use(requireAuth);

assetsRouter.get("/", requireRole("MANAGEMENT", "RESOURCE_MANAGER"), asyncHandler(async (req, res) => {
  const status = req.query.status ? String(req.query.status) : undefined;
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
  const search = req.query.search ? String(req.query.search) : undefined;
  ok(res, await services.asset.list({ status, categoryId, search }));
}));

assetsRouter.get("/:id", requireRole("MANAGEMENT", "RESOURCE_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.asset.getById(id));
}));

assetsRouter.post("/", requireRole("RESOURCE_MANAGER"), validate({ body: createAsset }), asyncHandler(async (req, res) => {
  const asset = await services.asset.create(req.body);
  await audit(req.user!.id, "CREATE", "Asset", asset.id, { name: req.body.name });
  created(res, asset);
}));

assetsRouter.patch("/:id", requireRole("RESOURCE_MANAGER"), validate({ params: idParam, body: updateAsset }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const asset = await services.asset.update(id, req.body);
  await audit(req.user!.id, "UPDATE", "Asset", id, req.body);
  ok(res, asset);
}));

assetsRouter.delete("/:id", requireRole("RESOURCE_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  await services.asset.delete(id);
  await audit(req.user!.id, "DELETE", "Asset", id);
  okWithMessage(res, null, "Asset deleted");
}));
