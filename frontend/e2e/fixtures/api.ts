import { readFile } from "node:fs/promises";
import { OWNER_TOKEN_FILE, tenantPath } from "./seed";
import { api } from "./ids";

/** Calls PlantPulse through the tenant-host Vite proxy with the shared owner JWT from global-setup. */
export async function ownerApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = (await readFile(OWNER_TOKEN_FILE, "utf8")).trim();
  const res = await fetch(tenantPath(path), {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : null,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} → ${res.status}: ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

export const uniqueCode = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;

export type E2eSite = { id: number; code: string; name: string; status: string; archivedDeviceCount?: number | null };
export type E2eGroup = E2eSite;

export async function createSiteWithDevice(prefix: string, deviceCodes: string[] = ["GW-E2E"]) {
  const code = uniqueCode(prefix);
  const site = await ownerApi<E2eGroup>(api.groups, {
    body: { code, name: `E2E ${code}`, kind: "STP", timezone: "UTC" },
  });
  for (const deviceCode of deviceCodes) {
    await ownerApi(api.groupDevices(site.id), { body: { deviceCode, deviceType: "GATEWAY" } });
  }
  return site;
}

export const createGroupWithDevice = createSiteWithDevice;
