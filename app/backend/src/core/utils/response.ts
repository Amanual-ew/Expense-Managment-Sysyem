import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/**
 * Consistent API response helpers. Every route responds through one of these
 * so the frontend can rely on a stable envelope.
 */
export function ok<T>(res: Response, data: T) {
  return res.json({ data });
}

export function created<T>(res: Response, data: T) {
  return res.status(201).json({ data });
}

export function okWithMessage<T>(res: Response, data: T, message: string) {
  return res.json({ data, message });
}

export function noContent(res: Response) {
  return res.status(204).send();
}

export function paginated<T>(res: Response, rows: T[], meta: PaginationMeta) {
  return res.json({ data: rows, meta });
}
