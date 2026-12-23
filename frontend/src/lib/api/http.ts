/**
 * Production-ready HTTP helpers for PlantPulse people APIs.
 * Local: HTTP via Vite proxy. HTTPS later = flip VITE_PLANTPULSE_API_URL / base.
 */

import { accountContext } from "../accounts";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type RequestOptions = {
  method?: string | undefined;
  body?: unknown;
  /** Expected tenant; must match the hostname subdomain when one is present. */
  accountDomain?: string | undefined;
  token?: string | null | undefined;
  headers?: Record<string, string> | undefined;
  signal?: AbortSignal | undefined;
};

const API_PREFIX: string = import.meta.env["VITE_PLANTPULSE_API_PREFIX"] ?? "";

function isAbsoluteUrl(path: string): boolean {
  return /^https?:\/\//i.test(path);
}

function buildUrl(path: string): string {
  if (isAbsoluteUrl(path)) {
    return path;
  }
  const p = path.startsWith("/") ? path : `/${path}`;
  if (p === "/v1" || p.startsWith("/v1/")) {
    const telemetryBase =
      (
        import.meta.env["VITE_TELEMETRY_BASE_URL"] as string | undefined
      )?.replace(/\/$/, "") ?? "";
    return telemetryBase ? `${telemetryBase}${p}` : p;
  }
  if (API_PREFIX) {
    return `${API_PREFIX.replace(/\/$/, "")}${p}`;
  }
  // Same-origin via Vite proxy in dev; absolute URL when set
  const base: string = import.meta.env["VITE_PLANTPULSE_API_URL"] ?? "";
  return base ? `${base.replace(/\/$/, "")}${p}` : p;
}

function assertTenantMatches(expected?: string) {
  if (!expected || typeof window === "undefined") return;
  const hostTenant = accountContext(window.location.hostname);
  if (hostTenant && hostTenant !== expected) {
    throw new ApiError(
      400,
      "tenant_mismatch",
      `Request for account "${expected}" blocked on host for "${hostTenant}"`,
    );
  }
}

/** 401 on these means bad credentials, not an expired session. */
const PUBLIC_AUTH_PATHS = [
  "/accounts/signin",
  "/accounts/signup",
  "/accounts/activate",
];

let unauthorizedHandler: (() => void) | null = null;
let authFailureNotified = false;

/** Called once per page load when an authenticated request gets 401 (session expired or replaced). */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

export function resetUnauthorizedGuard() {
  authFailureNotified = false;
}

function notifyUnauthorized(path: string, hadToken: boolean) {
  if (!hadToken || authFailureNotified) return;
  if (PUBLIC_AUTH_PATHS.some((p) => path.startsWith(p))) return;
  authFailureNotified = true;
  unauthorizedHandler?.();
}

export function isUnauthorized(e: unknown) {
  return e instanceof ApiError && e.status === 401;
}

export async function apiRequest<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  assertTenantMatches(opts.accountDomain);

  const headers: Record<string, string> = {
    Accept: "application/json",
    "x-request-source": "web",
    ...(opts.headers ?? {}),
  };

  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (opts.token) {
    headers["Authorization"] = `Bearer ${opts.token}`;
  }
  const init: RequestInit = {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    credentials: "include",
    headers,
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.signal) init.signal = opts.signal;
  const res = await fetch(buildUrl(path), init);

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    if (res.status === 401) notifyUnauthorized(path, Boolean(opts.token));
    const errObj = data as
      { code?: string; message?: string; error?: string } | undefined;
    throw new ApiError(
      res.status,
      errObj?.code ?? `http_${res.status}`,
      errObj?.message ?? errObj?.error ?? res.statusText,
      data,
    );
  }

  return data as T;
}
