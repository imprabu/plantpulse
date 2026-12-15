import { TENANT, type RoleCode } from "./mock";
import type { DiscoverAccount } from "./api/types";

export interface DemoAccount {
  companyName: string;
  accountDomain: string;
  siteCodes: string[];
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { ...TENANT, siteCodes: ["PLANT-01", "PLANT-02", "DC-01", "LAB-01"] },
  {
    companyName: "Riverbend Water",
    accountDomain: "riverbendwater",
    siteCodes: [],
  },
];

export function accountByDomain(domain: string) {
  return DEMO_ACCOUNTS.find((account) => account.accountDomain === domain);
}

/** Apex hosts with no tenant subdomain (discover / select-account only). */
export function isApexHost(hostname: string) {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "plantpulse.app" ||
    host === "www.plantpulse.app" ||
    host.endsWith(".lovable.app")
  );
}

/** Tenant from hostname only — never from query params. */
export function accountContext(hostname: string): string | undefined {
  const host = hostname.toLowerCase().split(":")[0]!;
  const plantpulse = /^([a-z0-9-]+)\.plantpulse\.app$/.exec(host);
  if (plantpulse && plantpulse[1] !== "www") return plantpulse[1];
  const local = /^([a-z0-9-]+)\.localhost$/.exec(host);
  if (local) return local[1];
  return undefined;
}

export function localDevPort(): string {
  if (typeof window === "undefined") return "5173";
  return window.location.port || "5173";
}

/** Origin for a tenant console (local subdomain or prod). */
export function tenantOrigin(accountDomain: string): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".localhost")
    ) {
      const port = localDevPort();
      return `http://${accountDomain}.localhost${port ? `:${port}` : ""}`;
    }
  }
  return `https://${accountDomain}.plantpulse.app`;
}

/** Apex origin for sign-out / discover (local or prod marketing host). */
export function apexOrigin(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".localhost")
    ) {
      const port = localDevPort();
      return `http://localhost${port ? `:${port}` : ""}`;
    }
  }
  return "https://plantpulse.app";
}

/** Routes reachable without a session; never used as a post-sign-in target. */
export const PUBLIC_PATHS = [
  "/",
  "/signup",
  "/activate",
  "/auth/handoff",
  "/select-account",
];

export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.includes(pathname.replace(/\/+$/, "") || "/");
}

/** Same-origin path to return to after sign-in; anything else falls back to /dashboard. */
export function safeNextPath(raw?: string | null): string {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.includes("\\")
  )
    return "/dashboard";
  const pathname = raw.split(/[?#]/)[0] ?? "";
  return isPublicPath(pathname) ? "/dashboard" : raw;
}

/** Sign-in page on the tenant host (or apex when no tenant) after the session is lost. */
export function signInUrl(accountDomain?: string, next?: string): string {
  if (!accountDomain) return `${apexOrigin()}/`;
  const params = new URLSearchParams({ reason: "session_expired" });
  const target = next ? safeNextPath(next) : null;
  if (target && target !== "/dashboard") params.set("next", target);
  return `${tenantOrigin(accountDomain)}/?${params.toString()}`;
}

export function accountUrl(account: { accountDomain: string }) {
  return tenantOrigin(account.accountDomain);
}

export type HandoffPayload = {
  email: string;
  continuationToken: string;
};

function toBase64Url(json: string): string {
  const b64 =
    typeof btoa === "function"
      ? btoa(json)
      : Buffer.from(json, "utf8").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): string {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return typeof atob === "function"
    ? atob(b64)
    : Buffer.from(b64, "base64").toString("utf8");
}

/** Full URL to complete continuation sign-in on the tenant host. */
export function handoffUrl(
  accountDomain: string,
  payload: HandoffPayload,
): string {
  const encoded = toBase64Url(JSON.stringify(payload));
  return `${tenantOrigin(accountDomain)}/auth/handoff#pp=${encoded}`;
}

export function parseHandoffHash(hash: string): HandoffPayload | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw.includes("=") ? raw : `pp=${raw}`);
  const pp = params.get("pp");
  if (!pp) return null;
  try {
    const data = JSON.parse(fromBase64Url(pp)) as HandoffPayload;
    if (!data?.email || !data?.continuationToken) return null;
    return data;
  } catch {
    return null;
  }
}

/** @deprecated Prefer discover API memberships; kept for Vitest helpers. */
export function activeMemberships(email: string) {
  const memberships: Record<
    string,
    { accountDomain: string; role: RoleCode }[]
  > = {
    "priya@acme.io": [
      { accountDomain: TENANT.accountDomain, role: "ACCOUNT_ADMIN" },
      { accountDomain: "riverbendwater", role: "ACCOUNT_ADMIN" },
    ],
    "arjun@acme.io": [{ accountDomain: TENANT.accountDomain, role: "ADMIN" }],
    "kavya@acme.io": [{ accountDomain: TENANT.accountDomain, role: "USER" }],
    "owner@acmeplant.test": [
      { accountDomain: "acmeplant", role: "ACCOUNT_ADMIN" },
    ],
  };
  return (memberships[email.trim().toLowerCase()] ?? []).flatMap(
    ({ accountDomain, role }) => {
      const account = accountByDomain(accountDomain) ?? {
        companyName: accountDomain,
        accountDomain,
        siteCodes: [] as string[],
      };
      return [{ account, role }];
    },
  );
}

export function signInDecision(email: string, accountDomain?: string) {
  const memberships = activeMemberships(email);
  if (!accountDomain) return { kind: "choose" as const, memberships };
  const membership = memberships.find(
    (item) => item.account.accountDomain === accountDomain,
  );
  return membership
    ? { kind: "direct" as const, membership }
    : { kind: "denied" as const };
}

export function toChooserAccounts(discovered: DiscoverAccount[]) {
  return discovered.map((a) => ({
    account: {
      companyName: a.companyName,
      accountDomain: a.accountDomain,
      siteCodes: [] as string[],
    },
    role: (a.roleCode as RoleCode) || "USER",
    accountId: a.accountId,
  }));
}
