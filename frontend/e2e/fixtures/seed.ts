export const SEED = {
  ownerEmail: process.env.E2E_OWNER_EMAIL ?? "owner@acmeplant.test",
  ownerPassword: process.env.E2E_OWNER_PASSWORD ?? "P@ssw0rd123",
  accountDomain: process.env.E2E_ACCOUNT_DOMAIN ?? "acmeplant",
  siteCode: "PLANT-01",
  deviceCode: "UV500-01",
};

/** Written by global-setup; shared by all workers (one active session per user). */
export const OWNER_TOKEN_FILE = "playwright/.cache/owner-jwt.txt";

/** Tenant console origin (subdomain tenancy — no ?account=). */
export function tenantBaseURL(port = process.env.E2E_PORT ?? "5173") {
  return `http://${SEED.accountDomain}.localhost:${port}`;
}

export function tenantPath(path: string) {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${tenantBaseURL()}${p}`;
}
