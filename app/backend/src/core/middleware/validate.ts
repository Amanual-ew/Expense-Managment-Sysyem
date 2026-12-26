import type { RequestHandler } from "express";
import { ZodError, type ZodType } from "zod";

type Schemas = {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
};

/**
 * Declarative request validation. Validates body, query, and/or params against
 * Zod schemas and makes the parsed values available to downstream handlers.
 *
 * Express 5 exposes req.query through a getter, so it must not be assigned to
 * directly. Define an own property containing the parsed query instead.
 * Validation errors are passed to the centralized error handler as 400 errors.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params) as Record<string, string>;
      }

      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query);
        Object.defineProperty(req, "query", {
          configurable: true,
          enumerable: true,
          writable: true,
          value: parsedQuery,
        });
      }

      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }

      next();
    } catch (err) {
      next(err instanceof ZodError ? err : err);
    }
  };
}
