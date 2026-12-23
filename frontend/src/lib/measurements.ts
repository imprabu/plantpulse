import type { DeviceIoMappingDto } from "@/lib/api/types";
import type { BundleSummary } from "@/lib/bundle";
import type { DeviceStatus } from "@/lib/mock";

export type MetricDef = {
  key: string;
  label: string;
  unit: string;
};

const DEFAULT_RANGE_MS = 24 * 60 * 60 * 1000;
const HEALTH_RANK: Record<DeviceStatus, number> = {
  ACTIVE: 0,
  STALE: 1,
  OFFLINE: 2,
};

export function parseIsoDurationMs(
  value: string | undefined,
  fallbackMs = DEFAULT_RANGE_MS,
): number {
  if (!value?.trim()) return fallbackMs;
  const match =
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
      value.trim(),
    );
  if (!match) return fallbackMs;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const seconds = Number(match[4] ?? 0);
  const ms = (((days * 24 + hours) * 60 + minutes) * 60 + seconds) * 1000;
  return ms > 0 ? ms : fallbackMs;
}

export function bundleMetrics(bundle: BundleSummary): MetricDef[] {
  return (bundle.metrics ?? []).flatMap((row) => {
    const key = typeof row["key"] === "string" ? row["key"] : "";
    if (!key) return [];
    return [
      {
        key,
        label: typeof row["label"] === "string" ? row["label"] : key,
        unit: typeof row["unit"] === "string" ? row["unit"] : "",
      },
    ];
  });
}

export function defaultMetricKeys(bundle: BundleSummary): string[] {
  const defaults = bundle.measurements?.defaultMetrics;
  if (Array.isArray(defaults) && defaults.length) {
    return defaults.filter((key): key is string => typeof key === "string");
  }
  return bundleMetrics(bundle).map((metric) => metric.key);
}

export function defaultRangeMs(bundle: BundleSummary): number {
  return parseIsoDurationMs(bundle.measurements?.defaultRange);
}

export function seriesWindow(bundle: BundleSummary, now = Date.now()) {
  const end = new Date(now);
  const start = new Date(now - defaultRangeMs(bundle));
  return { start: start.toISOString(), end: end.toISOString() };
}

export function dashboardLatestMetricKeys(bundle: BundleSummary): string[] {
  const widget = bundle.dashboard?.widgets?.find(
    (row) => row["type"] === "latestValues",
  );
  const metrics = widget?.["metrics"];
  if (Array.isArray(metrics) && metrics.length) {
    return metrics.filter((key): key is string => typeof key === "string");
  }
  return defaultMetricKeys(bundle);
}

export function labelsForDevice(
  bundle: BundleSummary,
  mappings: DeviceIoMappingDto[],
): MetricDef[] {
  const byKey = new Map(
    bundleMetrics(bundle).map((metric) => [metric.key, metric]),
  );
  for (const mapping of mappings) {
    const key = mapping.ingestColumn;
    if (!key) continue;
    if (mapping.enabled === false) {
      byKey.delete(key);
      continue;
    }
    const existing = byKey.get(key);
    byKey.set(key, {
      key,
      label: existing?.label || mapping.deviceMetricParameter || key,
      unit: existing?.unit || mapping.unit || "",
    });
  }
  return [...byKey.values()];
}

export function asHealth(status: string | undefined): DeviceStatus {
  if (status === "ACTIVE" || status === "STALE" || status === "OFFLINE") {
    return status;
  }
  return "OFFLINE";
}

export function worstHealth(statuses: DeviceStatus[]): DeviceStatus | null {
  if (!statuses.length) return null;
  return statuses.reduce((worst, status) =>
    HEALTH_RANK[status] > HEALTH_RANK[worst] ? status : worst,
  );
}

export function lastSeenMinutes(
  lastSeen: string | null | undefined,
  now = Date.now(),
) {
  if (!lastSeen) return null;
  const then = Date.parse(lastSeen);
  if (Number.isNaN(then)) return null;
  return Math.max(0, (now - then) / 60000);
}

export function formatMetricValue(value: number | undefined, unit: string) {
  if (value == null || Number.isNaN(value)) return "—";
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return unit ? `${text} ${unit}` : text;
}
