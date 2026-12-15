import { apiRequest } from "./http";

export type MeasurementLatestRow = {
  accountId: string;
  groupId: string;
  deviceId: string;
  timestamp: string;
  metrics: Record<string, number>;
  stringAttributes?: Record<string, string>;
};

export type MeasurementSeriesResponse = {
  table?: string;
  points: Array<{
    timestamp: string;
    deviceId?: string;
    metrics: Record<string, number>;
  }>;
};

export type MeasurementSummaryResponse = {
  deviceCount: number;
  metricCount: number;
  latest: MeasurementLatestRow[];
};

const telemetryBase =
  (import.meta.env["VITE_TELEMETRY_BASE_URL"] as string | undefined)?.replace(
    /\/$/,
    "",
  ) || "";

function telemetryUrl(path: string): string {
  if (!telemetryBase) {
    return path;
  }
  return `${telemetryBase}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function fetchLatestMeasurements(params: {
  accountId: string;
  groupId: string;
  deviceId?: string;
  groupCode?: string;
}): Promise<MeasurementLatestRow[]> {
  const qs = new URLSearchParams({
    accountId: params.accountId,
    groupId: params.groupId,
  });
  if (params.deviceId) qs.set("deviceId", params.deviceId);
  if (params.groupCode) qs.set("groupCode", params.groupCode);
  return apiRequest<MeasurementLatestRow[]>(
    telemetryUrl(`/v1/measurements/latest?${qs.toString()}`),
  );
}

export async function fetchMeasurementSeries(params: {
  accountId: string;
  groupId: string;
  deviceId?: string;
  groupCode?: string;
  start: string;
  end: string;
  metrics?: string[];
}): Promise<MeasurementSeriesResponse> {
  const qs = new URLSearchParams({
    accountId: params.accountId,
    groupId: params.groupId,
    start: params.start,
    end: params.end,
  });
  if (params.deviceId) qs.set("deviceId", params.deviceId);
  if (params.groupCode) qs.set("groupCode", params.groupCode);
  if (params.metrics?.length) qs.set("metrics", params.metrics.join(","));
  return apiRequest<MeasurementSeriesResponse>(
    telemetryUrl(`/v1/measurements/series?${qs.toString()}`),
  );
}

export async function fetchMeasurementSummary(params: {
  accountId: string;
  groupId: string;
  deviceId?: string;
  groupCode?: string;
}): Promise<MeasurementSummaryResponse> {
  const qs = new URLSearchParams({
    accountId: params.accountId,
    groupId: params.groupId,
  });
  if (params.deviceId) qs.set("deviceId", params.deviceId);
  if (params.groupCode) qs.set("groupCode", params.groupCode);
  return apiRequest<MeasurementSummaryResponse>(
    telemetryUrl(`/v1/measurements/summary?${qs.toString()}`),
  );
}
