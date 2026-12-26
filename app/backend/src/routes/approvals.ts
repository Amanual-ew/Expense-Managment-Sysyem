import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { ok } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { services } from "../services";
import { approvalDecision } from "../schemas/resource-request";
import { idParam } from "../schemas/common";

export const approvalsRouter = Router();
approvalsRouter.use(requireAuth);

approvalsRouter.get("/", asyncHandler(async (req, res) => {
  ok(res, await services.approval.pendingQueue(req.user!));
}));

approvalsRouter.post("/expenses/:id/decision", requireRole("MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"), validate({ params: idParam, body: approvalDecision }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const { decision, comment } = req.body as { decision: "APPROVED" | "REJECTED"; comment?: string };
  ok(res, await services.approval.decide(req.user!, id, decision, comment));
}));

approvalsRouter.get("/expenses/:id", validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  // Reuse expense include to show approval history.
  ok(res, (await services.expense.getById(req.user!, id)).approvals);
}));
