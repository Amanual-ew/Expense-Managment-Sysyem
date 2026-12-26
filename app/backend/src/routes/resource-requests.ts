import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { services } from "../services";
import { allocateSchema, createResourceRequest, directAllocate, resourceRequestDecision, returnAllocation } from "../schemas/resource-request";
import { idParam } from "../schemas/common";

export const resourceRequestsRouter = Router();
resourceRequestsRouter.use(requireAuth);

resourceRequestsRouter.get("/available-assets", requireRole("EMPLOYEE", "DEPARTMENT_MANAGER", "MANAGEMENT", "RESOURCE_MANAGER"), asyncHandler(async (_req, res) => {
  ok(res, await services.resourceRequest.availableAssets());
}));

resourceRequestsRouter.get("/", requireRole("EMPLOYEE", "DEPARTMENT_MANAGER", "MANAGEMENT", "RESOURCE_MANAGER"), asyncHandler(async (req, res) => {
  ok(res, await services.resourceRequest.list(req.user!));
}));

resourceRequestsRouter.get("/:id", requireRole("EMPLOYEE", "DEPARTMENT_MANAGER", "MANAGEMENT", "RESOURCE_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.resourceRequest.getById(req.user!, id));
}));

resourceRequestsRouter.post("/", requireRole("EMPLOYEE", "DEPARTMENT_MANAGER", "MANAGEMENT"), validate({ body: createResourceRequest }), asyncHandler(async (req, res) => {
  created(res, await services.resourceRequest.create(req.user!, req.body as { categoryId: number; itemName: string; quantity: number; priority: "LOW" | "NORMAL" | "HIGH" | "URGENT"; neededBy?: string | null; specifications?: string | null; reason: string }));
}));

resourceRequestsRouter.post("/:id/decision", requireRole("RESOURCE_MANAGER"), validate({ params: idParam, body: resourceRequestDecision }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const { decision, comment } = req.body as { decision: "APPROVED" | "REJECTED"; comment?: string };
  ok(res, await services.resourceRequest.decide(req.user!, id, decision, comment));
}));

resourceRequestsRouter.post("/:id/allocate", requireRole("RESOURCE_MANAGER"), validate({ params: idParam, body: allocateSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const { assetId, ...assignee } = req.body as { assetId: number; userId?: number | null; departmentId?: number | null; projectId?: number | null };
  created(res, await services.resourceRequest.allocate(req.user!, id, assetId, assignee));
}));

resourceRequestsRouter.post("/direct/:assetId", requireRole("RESOURCE_MANAGER"), validate({ body: directAllocate }), asyncHandler(async (req, res) => {
  const assetId = Number(req.params.assetId);
  created(res, await services.resourceRequest.directAllocate(req.user!, assetId, req.body));
}));

resourceRequestsRouter.post("/allocations/:allocationId/return", requireRole("RESOURCE_MANAGER"), validate({ body: returnAllocation }), asyncHandler(async (req, res) => {
  const allocationId = Number(req.params.allocationId);
  const { markDamaged } = req.body as { markDamaged?: boolean };
  const result = await services.resourceRequest.returnAllocation(req.user!, allocationId, markDamaged ?? false);
  okWithMessage(res, result, "Asset returned");
}));

resourceRequestsRouter.get("/allocations/all", requireRole("RESOURCE_MANAGER", "MANAGEMENT"), asyncHandler(async (req, res) => {
  ok(res, await services.resourceRequest.activeAllocations());
}));
