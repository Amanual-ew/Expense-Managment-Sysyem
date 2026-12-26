import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { services } from "../services";
import { recordPayment } from "../schemas/payment";
import { idParam } from "../schemas/common";

export const paymentsRouter = Router();
paymentsRouter.use(requireAuth);

paymentsRouter.get("/", requireRole("FINANCE_OFFICER", "MANAGEMENT"), asyncHandler(async (_req, res) => {
  ok(res, await services.payment.list());
}));

paymentsRouter.post("/expenses/:id/payment", requireRole("FINANCE_OFFICER"), validate({ params: idParam, body: recordPayment }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const { amount, method, reference } = req.body as { amount: number; method: string; reference?: string };
  created(res, await services.payment.record(req.user!, id, amount, method, reference));
}));
