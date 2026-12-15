import { apiRequest } from "@/lib/api/http";
import { NEUTRAL_BUNDLE } from "./neutral";
import type { BundleSummary } from "./types";

function normalize(raw: BundleSummary): BundleSummary {
  return {
    ...raw,
    terminology: raw.terminology ?? NEUTRAL_BUNDLE.terminology,
    features: raw.features ?? {},
  };
}

type AuthOpts = { token?: string; accountDomain?: string; signal?: AbortSignal };

/** Public catalog for the signup picker. */
export async function loadBundles(opts: AuthOpts = {}): Promise<BundleSummary[]> {
  const rows = await apiRequest<BundleSummary[]>("/accounts/bundles", {
    method: "GET",
    signal: opts.signal,
    token: opts.token,
    accountDomain: opts.accountDomain,
  });
  return (rows ?? []).map(normalize);
}

/** One enabled bundle by code (signup preview / session hydrate). */
export async function loadBundle(
  code: string,
  opts: AuthOpts = {},
): Promise<BundleSummary> {
  const raw = await apiRequest<BundleSummary>(
    `/accounts/bundles/${encodeURIComponent(code)}`,
    {
      method: "GET",
      signal: opts.signal,
      token: opts.token,
      accountDomain: opts.accountDomain,
    },
  );
  return normalize(raw);
}

/** Authenticated: resolved bundle for the current tenant account. */
export async function loadCurrentBundle(
  opts: AuthOpts = {},
): Promise<BundleSummary> {
  const raw = await apiRequest<BundleSummary>("/accounts/bundle", {
    method: "GET",
    signal: opts.signal,
    token: opts.token,
    accountDomain: opts.accountDomain,
  });
  return normalize(raw);
}

/**
 * Resolve the account's bundle, falling back to neutral Group/Device terms
 * when the code is missing or the request fails.
 * Prefer authenticated `/accounts/bundle` when a token is available.
 */
export async function resolveAccountBundle(
  bundleType: string | null | undefined,
  opts: AuthOpts = {},
): Promise<{ bundle: BundleSummary; error: string | null }> {
  try {
    if (opts.token) {
      const bundle = await loadCurrentBundle(opts);
      return { bundle, error: null };
    }
    if (!bundleType?.trim()) {
      return { bundle: NEUTRAL_BUNDLE, error: null };
    }
    const bundle = await loadBundle(bundleType.trim(), opts);
    return { bundle, error: null };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Could not load product bundle";
    // Secondary attempt: public catalog by code (signup / recovery)
    if (bundleType?.trim() && opts.token) {
      try {
        const bundle = await loadBundle(bundleType.trim(), opts);
        return { bundle, error: null };
      } catch {
        /* fall through */
      }
    }
    return { bundle: NEUTRAL_BUNDLE, error: message };
  }
}
