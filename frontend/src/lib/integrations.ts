import { profileOf, series, type Device, type RoleCode } from "./mock";

export type ConnectorType = "CUSTOM_REST" | "PCB_ODAMS";
export type DeliveryStatus = "QUEUED" | "RUNNING" | "SUCCESS" | "FAILED" | "RETRYING" | "DEAD";
export interface Binding { siteCode: string; deviceIds: string[] }
export interface Mapping { profile: string; source: string; target: string; unit: string; flag: "U" | "C" | "Z" | "M"; enabled: boolean }
export interface Integration {
  id: string; name: string; type: ConnectorType; pushStatus: "ACTIVE" | "HALTED"; lifecycle: "ACTIVE" | "ARCHIVED";
  endpoint: string; method: "POST" | "PUT"; auth: "NONE" | "BEARER" | "API_KEY" | "BASIC";
  apiKeyHeader: string; username: string; headers: string; mode: "ON_EVERY_ACCEPTED" | "INTERVAL" | "PCB_15MIN";
  intervalSeconds: number; timeoutMs: number; retryMax: number; bindings: Binding[]; mappings: Mapping[];
  stationId: string; iotDeviceId: string; latitude: string; longitude: string; includeDiagParams: boolean;
  credentialSet: boolean; publicKeySet: boolean; calibration: boolean;
}
export interface Delivery { id: string; integrationId: string; siteCode: string; deviceId: string; t: number; status: DeliveryStatus; http: number | null; remoteCode: number | null; attempt: number; latency: number; nextRetry: number | null; error: string; correlationId: string; trigger: string; checksum: string; payload: unknown }
export const RETENTION_MS = 3 * 86400000;
export const CONNECTORS = {
  CUSTOM_REST: { label: "Custom REST API", subtitle: "Customer endpoints · JSON over HTTPS" },
  PCB_ODAMS: { label: "CPCB OCEMS / ODAMS", subtitle: "Regulatory upload · ODAMS v1.0 / spec v1.6" },
};
export function newIntegration(type: ConnectorType, siteCode: string): Integration {
  return { id: "", name: "", type, pushStatus: "ACTIVE", lifecycle: "ACTIVE", endpoint: type === "PCB_ODAMS" ? "https://cems.cpcb.gov.in/v1.0/industry/data" : "https://", method: "POST", auth: type === "PCB_ODAMS" ? "NONE" : "BEARER", apiKeyHeader: "X-Api-Key", username: "", headers: "{}", mode: type === "PCB_ODAMS" ? "PCB_15MIN" : "ON_EVERY_ACCEPTED", intervalSeconds: 300, timeoutMs: 5000, retryMax: 5, bindings: siteCode ? [{ siteCode, deviceIds: [] }] : [], mappings: [], stationId: "", iotDeviceId: "", latitude: "", longitude: "", includeDiagParams: false, credentialSet: false, publicKeySet: false, calibration: false };
}
export function defaultMappings(profile: string, pcb = false): Mapping[] {
  return profileOf(profile).params.map(p => ({ profile, source: p.key, target: p.key, unit: p.unit, flag: "U", enabled: !pcb || ["cod", "bod", "tss", "ph"].includes(p.key) }));
}
export function seedIntegrations(): Integration[] {
  return [
    { ...newIntegration("PCB_ODAMS", "PLANT-01"), id: "int-pcb", name: "Whitefield · CPCB OCEMS", stationId: "DEMO_STATION_0142", iotDeviceId: "DEMO_IOT_0142", bindings: [{ siteCode: "PLANT-01", deviceIds: ["an-01"] }], mappings: defaultMappings("uv500-v1", true), credentialSet: true, publicKeySet: true },
    { ...newIntegration("CUSTOM_REST", "DC-01"), id: "int-rest", name: "Acme Operations API", endpoint: "https://ops.example.com/hooks/telemetry", bindings: [{ siteCode: "DC-01", deviceIds: [] }], mappings: defaultMappings("host-metrics-v1"), credentialSet: true },
  ];
}
export function matches(i: Integration, d: Device) { return i.bindings.length === 0 || i.bindings.some(b => b.siteCode === d.siteCode && (b.deviceIds.length === 0 || b.deviceIds.includes(d.id))); }
export function canManage(i: Integration, role: RoleCode, sites: string[]) { return role === "ACCOUNT_ADMIN" || (role === "ADMIN" && i.bindings.length > 0 && i.bindings.every(b => sites.includes(b.siteCode))); }
export function slotStart(t: number) { return Math.floor(t / 900000) * 900000; }
export function payloadFor(i: Integration, d: Device, t: number) {
  const timestamp = i.type === "PCB_ODAMS" && !i.calibration ? slotStart(t) : t;
  const measurements = i.mappings.filter(m => m.enabled && m.target && m.profile === d.profile).flatMap(m => {
    const param = profileOf(d.profile).params.find(p => p.key === m.source);
    if (!param) return [];
    const point = series(d.id, param, "15m", timestamp).at(-1);
    return point ? [{ parameter: m.source.toUpperCase(), targetParameter: m.target, value: point.v, unit: m.unit, flag: m.flag }] : [];
  });
  if (i.type === "PCB_ODAMS") return { data: [{ stationId: i.stationId, device_data: [{ deviceId: i.iotDeviceId, params: measurements.map(m => ({ parameter: m.targetParameter, value: m.value, unit: m.unit, timestamp, flag: m.flag })) }], ...(i.latitude ? { latitude: Number(i.latitude) } : {}), ...(i.longitude ? { longitude: Number(i.longitude) } : {}) }] };
  return { accountId: 1, siteCode: d.siteCode, deviceCode: d.name, messageId: `demo-${d.id}-${t}`, observedAt: new Date(t).toISOString(), profileVersion: d.profile, measurements: measurements.map(({ flag: _flag, ...m }) => m) };
}
export function seedDeliveries(items: Integration[], devices: Device[], now: number): Delivery[] {
  return items.flatMap(i => devices.filter(d => matches(i, d) && i.mappings.some(m => m.enabled && m.profile === d.profile)).flatMap(d => Array.from({ length: 24 }, (_, k): Delivery => {
    const t = slotStart(now) - k * 3600000; const retry = k % 11 === 5; const fail = k % 17 === 7;
    const state: DeliveryStatus = k === 1 ? "RETRYING" : k === 2 ? "QUEUED" : k === 3 ? "RUNNING" : fail ? "FAILED" : retry ? "DEAD" : "SUCCESS";
    const pending = state === "QUEUED" || state === "RUNNING";
    return { id: `${i.id}-${d.id}-${k}`, integrationId: i.id, siteCode: d.siteCode, deviceId: d.id, t, status: state, http: pending ? null : state === "RETRYING" || retry ? 503 : fail && i.type === "CUSTOM_REST" ? 401 : 200, remoteCode: i.type === "PCB_ODAMS" && !pending && state !== "RETRYING" && !retry ? (fail ? 111 : 1) : null, attempt: pending ? 1 : state === "RETRYING" ? 2 : retry ? i.retryMax + 1 : 1, latency: pending ? 0 : 140 + k * 13, nextRetry: state === "RETRYING" ? now + 60000 : null, error: state === "RETRYING" ? "HTTP 503: service unavailable. Retry scheduled with backoff." : fail ? i.type === "PCB_ODAMS" ? "ODAMS 111: reading does not match the 15-minute timeframe. Check slot alignment." : "HTTP 401: unauthorized. Replace the REST credential." : retry ? "HTTP 503: retry limit reached. Delivery moved to dead-letter queue." : "", correlationId: `corr-${i.id}-${d.id}-${k}`, trigger: i.type === "PCB_ODAMS" ? `slot:${slotStart(t)}` : `message:demo-${d.id}-${t}`, checksum: `demo-checksum-${k.toString(16).padStart(8, "0")}`, payload: payloadFor(i, d, t) };
  })));
}
export function validateIntegration(i: Integration, devices: Device[]): string | null {
  if (!i.name.trim()) return "Enter a target name.";
  try { const u = new URL(i.endpoint); if (u.protocol !== "https:" || !u.hostname) return "Use a valid HTTPS endpoint."; } catch { return "Use a valid HTTPS endpoint."; }
  if (i.type === "PCB_ODAMS" && (!i.stationId.trim() || !i.iotDeviceId.trim())) return "Station ID and IoT device ID are required.";
  if (i.type === "PCB_ODAMS" && i.bindings.length !== 1) return "Bind one PlantPulse site to this CPCB station / IoT ID.";
  if ((i.type === "PCB_ODAMS" || i.auth !== "NONE") && !i.credentialSet) return "Provide the required credential.";
  if (i.type === "PCB_ODAMS" && !i.publicKeySet) return "Provide the CPCB industry RSA public key.";
  if (i.auth === "BASIC" && i.type === "CUSTOM_REST" && !i.username.trim()) return "Enter the Basic auth username.";
  if (i.auth === "API_KEY" && !i.apiKeyHeader.trim()) return "Enter the API key header name.";
  if (i.mode === "INTERVAL" && (!Number.isFinite(i.intervalSeconds) || i.intervalSeconds < 30)) return "Interval must be at least 30 seconds.";
  if (!Number.isFinite(i.timeoutMs) || i.timeoutMs < 100 || !Number.isInteger(i.retryMax) || i.retryMax < 0 || i.retryMax > 10) return "Use a timeout of at least 100 ms and 0–10 retries.";
  for (const [value, max, label] of [[i.latitude, 90, "Latitude"], [i.longitude, 180, "Longitude"]] as const) if (value && (!Number.isFinite(Number(value)) || Math.abs(Number(value)) > max)) return `${label} is outside its valid range.`;
  try { const h: unknown = JSON.parse(i.headers); if (!h || typeof h !== "object" || Array.isArray(h) || Object.values(h).some(v => typeof v !== "string")) return "Headers must be a JSON object of text values."; if (Object.keys(h).some(k => /authorization|token|secret|api[-_]?key|cookie|signature/i.test(k))) return "Use the write-only credential fields for authentication, not custom headers."; } catch { return "Headers must be valid JSON."; }
  const maps = i.mappings.filter(m => m.enabled);
  if (!maps.length || maps.some(m => !m.target.trim() || !m.unit.trim())) return "Enable at least one mapping with a target code and unit.";
  if (maps.some(m => !devices.some(d => matches(i, d) && d.profile === m.profile))) return "Remove or disable mappings for profiles outside the selected source bindings.";
  if (i.type === "PCB_ODAMS" && i.calibration && maps.some(m => m.flag !== "C" && m.flag !== "Z")) return "Calibration cadence requires a C or Z flag for each enabled parameter.";
  if (i.type === "PCB_ODAMS" && !i.calibration && maps.some(m => m.flag === "C" || m.flag === "Z")) return "Enable calibration cadence when using C or Z flags.";
  if (!devices.some(d => matches(i, d) && maps.some(m => m.profile === d.profile))) return "Selected devices must match at least one enabled mapping profile.";
  if (i.type === "PCB_ODAMS" && maps.some(m => !["cod", "bod", "tss", "ph"].includes(m.target))) return "The water-quality pilot supports ODAMS codes cod, bod, tss and ph. Leave other signals unmapped.";
  if (i.type === "PCB_ODAMS" && maps.some(m => m.unit !== (m.target === "ph" ? "pH" : "mg/L"))) return "Use mg/L for COD, BOD and TSS, and pH for pH in the pilot mapping.";
  return null;
}
