import type { ErrorRequestHandler } from "express";
import { normalizeError } from "../utils/async-handler";

/**
 * Centralized error handler. Every thrown error from any route is normalized
 * to an AppError and rendered as a consistent JSON envelope.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const error = normalizeError(err);

  if (error.status >= 500) {
    console.error(`[${error.code}]`, error.message, err instanceof Error ? err.stack : err);
  } else if (error.status >= 400) {
    console.warn(`[${error.code}] ${error.message}`);
  }

  res.status(error.status).json({
    error: {
      code: error.code,
      message: error.message,
    },
  });
};
