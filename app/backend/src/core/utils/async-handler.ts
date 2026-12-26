import type { Request, Response } from "express";
import { ZodError } from "zod";
import { AppError, ValidationError } from "../errors";

/**
 * Wrap an async route handler so rejected promises are forwarded to Express's
 * error handler instead of silently swallowing or crashing the process.
 */
export function asyncHandler<T extends Request>(
  fn: (req: T, res: Response, next: (err?: unknown) => void) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: (err?: unknown) => void) => {
    Promise.resolve(fn(req as T, res, next)).catch(next);
  };
}

/** Convert any thrown value into an AppError so the handler has a uniform shape. */
export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return new ValidationError(first ? `${first.path.join(".")}: ${first.message}` : "Validation failed");
  }
  if (err instanceof Error) {
    // Prisma unique-constraint violation
    if ("code" in err && err.code === "P2002") {
      return new AppError("A record with these details already exists", 409, "CONFLICT");
    }
    // Prisma record not found
    if ("code" in err && err.code === "P2025") {
      return new AppError("Record not found", 404, "NOT_FOUND");
    }
    return new AppError(err.message || "Internal error", 500, "INTERNAL_ERROR");
  }
  return new AppError("Internal error", 500, "INTERNAL_ERROR");
}
