import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { audit } from "../lib/audit";
import { services } from "../services";
import { createBudget, updateBudget } from "../schemas/budget";
import { idParam } from "../schemas/common";

export const budgetsRouter = Router();
budgetsRouter.use(requireAuth);

budgetsRouter.get("/", requireRole("MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"), asyncHandler(async (req, res) => {
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;
  const projectId = req.query.projectId ? Number(req.query.projectId) : undefined;
  ok(res, await services.budget.list(req.user!, { departmentId, projectId }));
}));

budgetsRouter.get("/:id", requireRole("MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.budget.getById(req.user!, id));
}));

budgetsRouter.get("/:id/utilization", requireRole("MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.budget.utilization(req.user!, id));
}));

budgetsRouter.post("/", requireRole("FINANCE_OFFICER"), validate({ body: createBudget }), asyncHandler(async (req, res) => {
  const budget = await services.budget.create(req.user!, req.body);
  await audit(req.user!.id, "CREATE", "Budget", budget.id, { amount: req.body.amount, ...req.body });
  created(res, budget);
}));

budgetsRouter.patch("/:id", requireRole("FINANCE_OFFICER"), validate({ params: idParam, body: updateBudget }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const budget = await services.budget.update(req.user!, id, req.body);
  await audit(req.user!.id, "UPDATE", "Budget", id, req.body);
  ok(res, budget);
}));

budgetsRouter.delete("/:id", requireRole("FINANCE_OFFICER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  await services.budget.delete(req.user!, id);
  await audit(req.user!.id, "DELETE", "Budget", id);
  okWithMessage(res, null, "Budget deleted");
}));
