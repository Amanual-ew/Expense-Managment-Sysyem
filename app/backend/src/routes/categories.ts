import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { services } from "../services";
import { ForbiddenError } from "../core/errors";
import { createCategory } from "../schemas/category";
import { idParam } from "../schemas/common";

export const categoriesRouter = Router();
categoriesRouter.use(requireAuth);

categoriesRouter.get("/", asyncHandler(async (req, res) => {
  const type = req.query.type === "ASSET" ? "ASSET" : req.query.type === "EXPENSE" ? "EXPENSE" : undefined;
  const categories = await services.category.list(type);
  ok(res, categories);
}));

categoriesRouter.post("/", requireRole("FINANCE_OFFICER", "RESOURCE_MANAGER"), validate({ body: createCategory }), asyncHandler(async (req, res) => {
  const { name, type } = req.body as { name: string; type: "EXPENSE" | "ASSET" };
  if ((type === "EXPENSE" && req.user!.role !== "FINANCE_OFFICER") ||
      (type === "ASSET" && req.user!.role !== "RESOURCE_MANAGER")) {
    throw new ForbiddenError("Finance Officers create expense categories; Resource Managers create asset categories");
  }
  const category = await services.category.create(name, type);
  created(res, category);
}));

categoriesRouter.delete("/:id", requireRole("FINANCE_OFFICER", "RESOURCE_MANAGER"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const category = await services.category.getById(id);
  if ((category.type === "EXPENSE" && req.user!.role !== "FINANCE_OFFICER") ||
      (category.type === "ASSET" && req.user!.role !== "RESOURCE_MANAGER")) {
    throw new ForbiddenError("Only the responsible role can delete this category");
  }
  await services.category.delete(id);
  okWithMessage(res, null, "Category deleted");
}));
