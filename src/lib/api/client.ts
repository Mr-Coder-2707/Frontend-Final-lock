import { getShowcaseResponse, isShowcaseMode } from "../showcase.ts";

const DEV_AUTH_KEY = "carbona:dev-auth";

export type DevAuthContext = {
  userId: string;
  companyId: string;
  role: "admin" | "employee";
};

export function encodeDevAuth(context: DevAuthContext): string {
  return `dev:${context.userId}:${context.companyId}:${context.role}`;
}

export function parseDevAuth(token: string | null): DevAuthContext | null {
  if (!token) return null;
  const parts = token.split(":");
  if (parts.length !== 4 || parts[0] !== "dev") return null;
  const [, userId, companyId, role] = parts;
  if (!userId || !companyId || (role !== "admin" && role !== "employee")) return null;
  return { userId, companyId, role };
}

export function getDevAuth(): DevAuthContext | null {
  if (typeof window === "undefined" || !window.sessionStorage) return null;
  try {
    return parseDevAuth(window.sessionStorage.getItem(DEV_AUTH_KEY));
  } catch {
    return null;
  }
}

export function setDevAuth(context: DevAuthContext): void {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  window.sessionStorage.setItem(DEV_AUTH_KEY, encodeDevAuth(context));
}

export function clearDevAuth(): void {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  window.sessionStorage.removeItem(DEV_AUTH_KEY);
}

/** Browser-safe API transport. Defaults to same-origin `/api/*` when no external origin is configured. */
export function normalizeApiBaseUrl(value: string | undefined): string {
  const normalized = value?.trim().replace(/\/+$/, "").replace(/\/api$/, "");
  return normalized || "";
}

export const API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL);

export class ApiError extends Error {
  status: number;
  code: string;
  data: unknown;

  constructor(status: number, code: string, message?: string, data?: unknown) {
    super(message || code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function isServiceUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status === 503);
}

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  responseType?: "json" | "blob";
  signal?: AbortSignal;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 30_000;

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export async function requestAt<T>(
  baseUrl: string | null,
  path: string,
  options: Options = {},
  disconnectedCode = "SERVICE_NOT_CONFIGURED",
): Promise<T> {
  const { method = "GET", body, formData, responseType = "json", signal, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  if (isShowcaseMode()) {
    if (method !== "GET") {
      throw new ApiError(503, "SHOWCASE_READ_ONLY", "This action requires a connected backend.");
    }
    const response = getShowcaseResponse(path);
    if (response === null) {
      throw new ApiError(503, "SHOWCASE_ROUTE_UNAVAILABLE", "This preview section requires a connected service.");
    }
    return response as T;
  }
  if (baseUrl === null) {
    throw new ApiError(0, disconnectedCode, "The requested service is not configured.");
  }

  let serializedBody: string | undefined;
  if (body !== undefined && formData === undefined) {
    try {
      serializedBody = JSON.stringify(body);
    } catch {
      throw new ApiError(0, "INVALID_REQUEST_BODY", "The request body could not be serialized.");
    }
    if (serializedBody === undefined) {
      throw new ApiError(0, "INVALID_REQUEST_BODY", "The request body could not be serialized.");
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const forwardAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) forwardAbort();
  else signal?.addEventListener("abort", forwardAbort, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    let res: Response;
    try {
      const headers = new Headers();
      if (serializedBody !== undefined) headers.set("Content-Type", "application/json");
      if (process.env.NODE_ENV !== "production") {
        const auth = getDevAuth();
        if (auth) {
          headers.set("Authorization", `Bearer ${encodeDevAuth(auth)}`);
          headers.set("X-Company-ID", auth.companyId);
        }
      }
      res = await fetch(`${baseUrl}${path.startsWith("/") ? path : `/${path}`}`, {
        method,
        cache: method === "GET" ? "no-store" : undefined,
        headers,
        body: formData ?? serializedBody,
        credentials: "include",
        signal: controller.signal,
      });
    } catch (error) {
      if (timedOut) throw new ApiError(0, "REQUEST_TIMEOUT", "The request timed out.");
      if (signal?.aborted || isAbortError(error)) throw error;
      throw new ApiError(0, "NETWORK_ERROR", "Network request failed");
    }

    if (res.status === 204) return undefined as T;

    if (responseType === "blob") {
      if (!res.ok) {
        throw new ApiError(res.status, "REQUEST_FAILED", "The service returned an error.");
      }
      return await res.blob() as T;
    }

    let data: unknown = null;
    try {
      data = await res.json();
    } catch (error) {
      if (timedOut) throw new ApiError(0, "REQUEST_TIMEOUT", "The request timed out.");
      if (signal?.aborted || isAbortError(error)) throw error;
      if (res.ok) {
        throw new ApiError(res.status, "INVALID_RESPONSE", "The service returned an invalid response.");
      }
    }

    if (!res.ok) {
      const code =
        data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error
          : data && typeof data === "object" && "detail" in data && typeof data.detail === "string"
            ? data.detail
          : "REQUEST_FAILED";
      if (res.status === 401 && typeof window !== "undefined") {
        clearDevAuth();
        window.dispatchEvent(new Event("carbona:session-expired"));
      }
      throw new ApiError(res.status, code, code === "REQUEST_FAILED" ? undefined : code, data);
    }
    return data as T;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

export const request = <T>(path: string, options: Options = {}) =>
  requestAt<T>(API_BASE_URL, path, options, "BACKEND_NOT_CONFIGURED");

export const get = <T>(path: string, signal?: AbortSignal) => request<T>(path, { method: "GET", signal });
export const post = <T>(path: string, body?: unknown, signal?: AbortSignal, timeoutMs?: number) =>
  request<T>(path, { method: "POST", body, signal, timeoutMs });
export const patch = <T>(path: string, body?: unknown, signal?: AbortSignal, timeoutMs?: number) =>
  request<T>(path, { method: "PATCH", body, signal, timeoutMs });
export const del = <T>(path: string, signal?: AbortSignal) => request<T>(path, { method: "DELETE", signal });

export const postForm = <T>(
  path: string,
  formData: FormData,
  signal?: AbortSignal,
  timeoutMs?: number,
) => requestAt<T>(API_BASE_URL, path, { method: "POST", formData, signal, timeoutMs });

export const getBlob = (path: string, signal?: AbortSignal, timeoutMs?: number) =>
  requestAt<Blob>(API_BASE_URL, path, { method: "GET", responseType: "blob", signal, timeoutMs });
