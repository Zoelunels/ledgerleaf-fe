import type { z } from "zod";
import { API_URL } from "../config";
import { ApiErrorBody } from "./schemas";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

export interface ClientOptions {
  baseUrl?: string;
  getToken: () => string | null;
  onUnauthenticated?: () => void;
  fetch?: typeof fetch;
}

export interface RequestOptions<T extends z.ZodType> {
  body?: unknown;
  schema?: T;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

/**
 * Typed JSON client for the control plane. Responses are validated with zod, so a contract change in the API
 * surfaces as a clear error instead of a broken screen. API errors become ApiError with the server's code,
 * details and request id.
 */
export function createClient(opts: ClientOptions) {
  const base = opts.baseUrl ?? API_URL;
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  async function request<T extends z.ZodType>(
    method: string,
    path: string,
    o: RequestOptions<T> = {},
  ): Promise<z.infer<T>> {
    const headers: Record<string, string> = { accept: "application/json", ...o.headers };
    const token = opts.getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    if (o.body !== undefined) headers["content-type"] = "application/json";
    let res: Response;
    try {
      res = await doFetch(`${base}/api/v1${path}`, {
        method,
        headers,
        body: o.body === undefined ? undefined : JSON.stringify(o.body),
        signal: o.signal,
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") throw err;
      throw new ApiError(0, "NETWORK", "Cannot reach the LedgerLeaf API. Check that it is running and try again.");
    }
    const text = await res.text();
    const json: unknown = text ? safeJson(text) : null;
    if (!res.ok) {
      if (res.status === 401) opts.onUnauthenticated?.();
      const parsed = ApiErrorBody.safeParse(json);
      if (parsed.success) {
        const e = parsed.data.error;
        throw new ApiError(res.status, e.code, e.message, e.details, e.requestId);
      }
      throw new ApiError(res.status, "HTTP_ERROR", `Request failed (${res.status})`);
    }
    if (!o.schema) return json as z.infer<T>;
    const parsed = o.schema.safeParse(json);
    if (!parsed.success) {
      console.error("Unexpected API response", path, parsed.error.issues);
      throw new ApiError(res.status, "CONTRACT", "The server sent a response this app does not understand.");
    }
    return parsed.data;
  }

  return {
    get: <T extends z.ZodType>(path: string, schema?: T, signal?: AbortSignal) =>
      request("GET", path, { schema, signal }),
    post: <T extends z.ZodType>(path: string, body?: unknown, schema?: T, headers?: Record<string, string>) =>
      request("POST", path, { body: body ?? {}, schema, headers }),
    put: <T extends z.ZodType>(path: string, body: unknown, schema?: T) => request("PUT", path, { body, schema }),
    patch: <T extends z.ZodType>(path: string, body: unknown, schema?: T) => request("PATCH", path, { body, schema }),
    del: (path: string, body?: unknown) => request("DELETE", path, { body }),
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Field-level messages from a VALIDATION_ERROR, keyed by path. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) return {};
  const out: Record<string, string> = {};
  for (const d of err.details as { path?: string; message?: string }[]) {
    if (d?.path !== undefined && d.message) out[d.path] ??= d.message;
  }
  return out;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const fields = Object.values(fieldErrors(err));
    return fields.length ? `${err.message}: ${fields.slice(0, 3).join("; ")}` : err.message;
  }
  return (err as Error)?.message ?? "Something went wrong";
}
