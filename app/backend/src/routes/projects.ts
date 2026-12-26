import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { audit } from "../lib/audit";
import { services } from "../services";
import { createProject, updateProject } from "../schemas/project";
import { idParam } from "../schemas/common";

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

projectsRouter.get("/", asyncHandler(async (_req, res) => {
  ok(res, await services.project.list());
}));

projectsRouter.get("/:id", validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.project.getById(id));
}));

projectsRouter.post("/", requireRole("DEPARTMENT_MANAGER"), validate({ body: createProject }), asyncHandler(async (req, res) => {
  const project = await services.project.create({ ...req.body, managerId: req.user!.id });
  await audit(req.user!.id, "CREATE", "Project", project.id, { ...req.body, managerId: req.user!.id });
  created(res, project);
}));

projectsRouter.patch("/:id", requireRole("MANAGEMENT"), validate({ params: idParam, body: updateProject }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const project = await services.project.update(id, req.body);
  await audit(req.user!.id, "UPDATE", "Project", id, req.body);
  ok(res, project);
}));

projectsRouter.delete("/:id", requireRole("MANAGEMENT"), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  await services.project.delete(id);
  await audit(req.user!.id, "DELETE", "Project", id);
  okWithMessage(res, null, "Project deleted");
}));
