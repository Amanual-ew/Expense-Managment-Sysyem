import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { asyncHandler } from "../core/utils/async-handler";
import { ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth } from "../middleware/auth";
import { services } from "../services";
import { changePassword, login } from "../schemas/user";

export const authRouter = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: { error: { code: "RATE_LIMIT", message: "Too many attempts, try again later" } },
});

authRouter.post("/login", limiter, validate({ body: login }), asyncHandler(async (req, res) => {
  const { email, password } = req.body as { email: string; password: string };
  const user = await services.auth.login(email, password, res);
  // Return the user object directly (not wrapped in { user }) so the frontend's
  // apiPost, which unwraps the { data } envelope, receives the user as-is.
  ok(res, user);
}));

authRouter.post("/logout", (req, res) => {
  services.auth.logout(res);
  okWithMessage(res, null, "Logged out");
});

authRouter.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await services.auth.me(req.user!.id);
  ok(res, user);
}));

authRouter.post("/change-password", limiter, requireAuth, validate({ body: changePassword }), asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  await services.auth.changePassword(req.user!.id, currentPassword, newPassword);
  okWithMessage(res, null, "Password changed");
}));
