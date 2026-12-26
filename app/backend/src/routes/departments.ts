import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { services } from "../services";
import { createDepartment, updateDepartment } from "../schemas/user";

export const departmentsRouter = Router();

// Any authenticated user can read departments (needed for expense/budget forms).
departmentsRouter.use(requireAuth);

departmentsRouter.get("/", asyncHandler(async (_req, res) => {
  ok(res, await services.department.list());
}));

// Only admins can create or modify departments.
departmentsRouter.post("/", requireRole("SUPER_ADMIN"), validate({ body: createDepartment }), asyncHandler(async (req, res) => {
  const { name } = req.body as { name: string };
  created(res, await services.department.create(req.user!, name));
}));

departmentsRouter.patch("/:id", requireRole("SUPER_ADMIN"), validate({ body: updateDepartment }), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  ok(res, await services.department.update(req.user!, id, req.body));
}));