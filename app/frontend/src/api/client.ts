/**
 * Typed API client.
 *
 * Every backend response is wrapped in `{ data }` (or `{ data, message }` for
 * mutations). This client unwraps `data` automatically and throws a typed
 * `ApiError` on failure so callers can use try/catch uniformly.
 */

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}

export async function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: "GET" });
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body });
}

export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "PATCH", body });
}

export async function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

async function request<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method,
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "include",
  });

  const text = await res.text();
  const parsed = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const errorBody = parsed as ApiErrorBody | null;
    const message = errorBody?.error?.message ?? "Cannot reach the server. Is the backend running?";
    const code = errorBody?.error?.code ?? "NETWORK_ERROR";
    throw new ApiError(code, message, res.status);
  }

  // 204 No Content
  if (res.status === 204) return undefined as T;

  // Unwrap the { data } envelope.
  const wrapped = parsed as ApiResponse<T> | T;
  if (wrapped && typeof wrapped === "object" && "data" in wrapped) {
    return (wrapped as ApiResponse<T>).data;
  }
  return parsed as T;
}

/** Upload a file (multipart) — returns the created entity. */
export async function apiUpload<T>(path: string, file: File): Promise<T> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`/api${path}`, { method: "POST", body: fd, credentials: "include" });
  const text = await res.text();
  const parsed = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const errorBody = parsed as ApiErrorBody | null;
    throw new ApiError(errorBody?.error?.code ?? "UPLOAD_ERROR", errorBody?.error?.message ?? "Upload failed", res.status);
  }
  const wrapped = parsed as ApiResponse<T> | T;
  if (wrapped && typeof wrapped === "object" && "data" in wrapped) {
    return (wrapped as ApiResponse<T>).data;
  }
  return parsed as T;
}

/**
 * Download a binary file (PDF / Excel export) with cookie authentication and
 * hand it to the browser as a normal download. Server errors still arrive as
 * JSON, so they are surfaced through the same ApiError type.
 */
export async function apiDownload(path: string, filename: string): Promise<void> {
  const res = await fetch(`/api${path}`, { credentials: "include" });

  if (!res.ok) {
    const text = await res.text();
    let message = "Download failed";
    try {
      message = (JSON.parse(text) as ApiErrorBody)?.error?.message ?? message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError("DOWNLOAD_ERROR", message, res.status);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
