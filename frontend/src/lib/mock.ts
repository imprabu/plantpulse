// Mocked PlantPulse /accounts + MessageService /v1 data. Pure data + deterministic generators.
export type RoleCode = "ACCOUNT_ADMIN" | "ADMIN" | "USER";
export type DeviceType = "GATEWAY" | "SERVER" | "HARNESS" | "ANALYSER";
export type DeviceStatus = "ACTIVE" | "STALE" | "OFFLINE";

export interface Site { id: string; code: string; name: string; timezone: string; status: "ACTIVE" | "ARCHIVED"; kind: string; address?: string | undefined; description?: string | undefined }
export interface Param { key: string; label: string; unit: string; warn: number; crit: number; base: number; amp: number; dir?: "high" | "low" }
export interface SignalProfile { code: string; name: string; domain: string; version: string; params: Param[] }
export interface Device { id: string; name: string; model: string; type: DeviceType; siteCode: string; parentId?: string | undefined; profile: string; status: DeviceStatus; lastSeenMin: number; address?: string | undefined; protocol?: string | undefined }
export interface Member { id: string; name: string; email: string; role: RoleCode; siteCodes: string[] | "ALL"; status: "ACTIVE" | "INVITED" }

export const TENANT = { companyName: "Acme Plant Monitoring", accountDomain: "acmeplantmonitoring886" };

export const ROLES: Record<RoleCode, { name: string; privileges: string[]; scope: "ALL_GROUPS" | "SELECTED"; siteCodes: string[]; user: string; email: string }> = {
  ACCOUNT_ADMIN: {
    name: "Account Admin", scope: "ALL_GROUPS", siteCodes: [], user: "Priya Raman", email: "priya@acme.io",
    privileges: ["account.settings", "member.invite", "member.invite.admin", "member.manage", "group.create", "group.update", "group.status", "group.archive", "group.view", "device.provision", "device.view", "measurement.read", "measurement.export"],
  },
  ADMIN: {
    name: "Admin", scope: "SELECTED", siteCodes: ["PLANT-01", "PLANT-02"], user: "Arjun Mehta", email: "arjun@acme.io",
    privileges: ["member.invite", "group.view", "device.provision", "device.view", "measurement.read", "measurement.export"],
  },
  USER: {
    name: "User", scope: "SELECTED", siteCodes: ["PLANT-01"], user: "Kavya Iyer", email: "kavya@acme.io",
    privileges: ["group.view", "device.view", "measurement.read"],
  },
};

export const SEED_SITES: Site[] = [
  { id: "s1", code: "PLANT-01", name: "Whitefield STP", timezone: "Asia/Kolkata", status: "ACTIVE", kind: "Plant" },
  { id: "s2", code: "PLANT-02", name: "Hadapsar WTP", timezone: "Asia/Kolkata", status: "ACTIVE", kind: "Plant" },
  { id: "s3", code: "DC-01", name: "Mumbai Edge DC", timezone: "Asia/Kolkata", status: "ACTIVE", kind: "Datacenter" },
  { id: "s4", code: "LAB-01", name: "Rotterdam QA Lab", timezone: "Europe/Amsterdam", status: "ACTIVE", kind: "Lab" },
];

export const PROFILES: SignalProfile[] = [
  {
    code: "uv500-v1", name: "Horiba UV500 Water Quality", domain: "Water / Environmental", version: "1.2.0",
    params: [
      { key: "so2_abs", label: "SO2 Absorption", unit: "Abs", warn: 0.8, crit: 1.0, base: 0.55, amp: 0.2 },
      { key: "cod", label: "COD", unit: "mg/L", warn: 200, crit: 250, base: 150, amp: 45 },
      { key: "bod", label: "BOD", unit: "mg/L", warn: 30, crit: 40, base: 22, amp: 7 },
      { key: "tss", label: "TSS", unit: "mg/L", warn: 80, crit: 100, base: 55, amp: 18 },
      { key: "ph", label: "pH", unit: "pH", warn: 8.5, crit: 9.0, base: 7.4, amp: 0.6 },
      { key: "bench_temp", label: "Optical Bench Temp", unit: "°C", warn: 42, crit: 46, base: 37, amp: 3.5 },
    ],
  },
  {
    code: "trb142-v1", name: "Teltonika TRB142 Gateway", domain: "Connectivity", version: "1.0.3",
    params: [
      { key: "uplink_latency", label: "Gateway Uplink Latency", unit: "ms", warn: 250, crit: 400, base: 140, amp: 70 },
      { key: "rssi", label: "Cellular RSSI", unit: "dBm", warn: -95, crit: -105, base: -78, amp: 8, dir: "low" },
    ],
  },
  {
    code: "host-metrics-v1", name: "Host Metrics", domain: "IT / DevOps", version: "2.0.0",
    params: [
      { key: "cpu", label: "CPU Utilisation", unit: "%", warn: 75, crit: 90, base: 48, amp: 22 },
      { key: "mem", label: "Memory Used", unit: "%", warn: 80, crit: 92, base: 62, amp: 12 },
      { key: "disk", label: "Disk Used", unit: "%", warn: 85, crit: 95, base: 71, amp: 4 },
      { key: "net_lat", label: "Network Latency", unit: "ms", warn: 50, crit: 100, base: 18, amp: 10 },
    ],
  },
  {
    code: "harness-io-v1", name: "Test Harness I/O", domain: "Test & Validation", version: "0.9.1",
    params: [
      { key: "rail_v", label: "Supply Rail", unit: "V", warn: 12.6, crit: 13.0, base: 12.0, amp: 0.3 },
      { key: "cycle_ms", label: "Cycle Time", unit: "ms", warn: 900, crit: 1200, base: 620, amp: 150 },
    ],
  },
];

export const SEED_DEVICES: Device[] = [
  { id: "gw-01", name: "TRB142-WF-01", model: "Teltonika TRB142", type: "GATEWAY", siteCode: "PLANT-01", profile: "trb142-v1", status: "ACTIVE", lastSeenMin: 0.5 },
  { id: "an-01", name: "UV500-WF-INLET", model: "Horiba UV500", type: "ANALYSER", siteCode: "PLANT-01", parentId: "gw-01", profile: "uv500-v1", status: "ACTIVE", lastSeenMin: 0.5, address: "1", protocol: "Modbus RTU" },
  { id: "an-02", name: "UV500-WF-OUTLET", model: "Horiba UV500", type: "ANALYSER", siteCode: "PLANT-01", parentId: "gw-01", profile: "uv500-v1", status: "ACTIVE", lastSeenMin: 1, address: "2", protocol: "Modbus RTU" },
  { id: "gw-02", name: "TRB142-HD-01", model: "Teltonika TRB142", type: "GATEWAY", siteCode: "PLANT-02", profile: "trb142-v1", status: "STALE", lastSeenMin: 14 },
  { id: "an-03", name: "UV500-HD-CLARIFIER", model: "Horiba UV500", type: "ANALYSER", siteCode: "PLANT-02", parentId: "gw-02", profile: "uv500-v1", status: "STALE", lastSeenMin: 14, address: "1", protocol: "Modbus RTU" },
  { id: "an-04", name: "UV500-HD-FINAL", model: "Horiba UV500", type: "ANALYSER", siteCode: "PLANT-02", parentId: "gw-02", profile: "uv500-v1", status: "OFFLINE", lastSeenMin: 312, address: "3", protocol: "Modbus TCP" },
  { id: "srv-01", name: "edge-mum-01", model: "Dell PowerEdge R650", type: "SERVER", siteCode: "DC-01", profile: "host-metrics-v1", status: "ACTIVE", lastSeenMin: 0.2 },
  { id: "srv-02", name: "build-runner-03", model: "Supermicro SYS-1029", type: "SERVER", siteCode: "DC-01", profile: "host-metrics-v1", status: "ACTIVE", lastSeenMin: 0.4 },
  { id: "hr-01", name: "HIL-RIG-A", model: "NI PXIe-1082", type: "HARNESS", siteCode: "LAB-01", profile: "harness-io-v1", status: "OFFLINE", lastSeenMin: 1440 },
];

export const SEED_MEMBERS: Member[] = [
  { id: "m1", name: "Priya Raman", email: "priya@acme.io", role: "ACCOUNT_ADMIN", siteCodes: "ALL", status: "ACTIVE" },
  { id: "m2", name: "Arjun Mehta", email: "arjun@acme.io", role: "ADMIN", siteCodes: ["PLANT-01", "PLANT-02"], status: "ACTIVE" },
  { id: "m3", name: "Kavya Iyer", email: "kavya@acme.io", role: "USER", siteCodes: ["PLANT-01"], status: "ACTIVE" },
  { id: "m4", name: "Lucas de Vries", email: "lucas@acme.io", role: "ADMIN", siteCodes: ["LAB-01", "DC-01"], status: "ACTIVE" },
  { id: "m5", name: "Rohan Das", email: "rohan@acme.io", role: "USER", siteCodes: ["PLANT-02"], status: "INVITED" },
];

export const profileOf = (code: string) => PROFILES.find((p) => p.code === code)!;

export const RANGES = { "15m": { mins: 15, step: 0.5 }, "1h": { mins: 60, step: 1 }, "24h": { mins: 1440, step: 30 }, "7d": { mins: 10080, step: 180 } } as const;
export type RangeKey = keyof typeof RANGES;

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function prng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Deterministic mocked series for a device/param. `now` passed in to stay SSR-stable. */
export function series(deviceId: string, p: Param, range: RangeKey, now: number) {
  const { mins, step } = RANGES[range];
  const rnd = prng(hash(deviceId + p.key + range));
  const pts: { t: number; v: number; q: "GOOD" | "SUSPECT" }[] = [];
  const n = Math.floor(mins / step);
  for (let i = n; i >= 0; i--) {
    const t = now - i * step * 60000;
    const phase = (t / 3600000) * 0.6 + hash(deviceId) % 10;
    let v = p.base + Math.sin(phase) * p.amp * 0.7 + (rnd() - 0.5) * p.amp * 0.6;
    const spike = rnd() > 0.985;
    if (spike) v = p.dir === "low" ? p.crit - Math.abs(p.amp) * 0.3 : p.crit + p.amp * 0.2;
    pts.push({ t, v: Number(v.toFixed(p.unit === "Abs" || p.unit === "pH" ? 3 : 1)), q: spike || rnd() > 0.97 ? "SUSPECT" : "GOOD" });
  }
  return pts;
}

export function levelOf(p: Param, v: number): "normal" | "warning" | "critical" {
  if (p.dir === "low") return v <= p.crit ? "critical" : v <= p.warn ? "warning" : "normal";
  return v >= p.crit ? "critical" : v >= p.warn ? "warning" : "normal";
}

export const fmtSeen = (m: number) => (m < 1 ? `${Math.round(m * 60)}s ago` : m < 60 ? `${Math.round(m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`);
