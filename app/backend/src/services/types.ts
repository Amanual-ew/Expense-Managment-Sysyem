import type { Role } from "../../generated/prisma/client";

/**
 * The authenticated caller's identity, passed to every service method.
 * Decoupling this from Express's Request makes services testable and
 * transport-agnostic (they could be called from a CLI, a worker, or tests).
 *
 * The field names mirror Express's `req.user` so a route can pass `req.user`
 * directly as the auth context with no mapping.
 */
export interface AuthContext {
  id: number;
  role: Role;
  departmentId: number | null;
}
