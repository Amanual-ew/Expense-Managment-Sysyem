import { Router } from "express";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { services } from "../services";
import { createUser, updateUser } from "../schemas/user";

export const usersRouter = Router();

// Any authenticated user can read the user list (needed for project manager
// assignment, department manager selection, etc.).
usersRouter.use(requireAuth);

usersRouter.get("/", asyncHandler(async (_req, res) => {
  ok(res, await services.user.list());
}));

// Only admins can create or modify users.
usersRouter.post("/", requireRole("SUPER_ADMIN"), validate({ body: createUser }), asyncHandler(async (req, res) => {
  created(res, await services.user.create(req.user!, req.body));
}));

usersRouter.patch("/:id", requireRole("SUPER_ADMIN"), validate({ body: updateUser }), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  ok(res, await services.user.update(req.user!, id, req.body));
}));