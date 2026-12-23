import { apiRequest } from "./http";
import type { ClientCtx } from "./plantpulseClient";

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
  source?: string;
  points: Array<{
    timestamp: string;
    deviceId?: string;
    metrics: Record<string, number>;
  }>;
  aggregates?: unknown;
};

export type MeasurementSummaryResponse = {
  deviceCount: number;
  metricCount: number;
  latest: MeasurementLatestRow[];
};

export type LastSeenDevice = {
  groupId: string;
  groupCode: string;
  deviceId: string;
  deviceCode: string;
  lastSeen: string | null;
  status: "ACTIVE" | "STALE" | "OFFLINE" | string;
};

export type LastSeenResponse = {
  devices: LastSeenDevice[];
};

export type MeasurementQuery = {
  accountId: string;
  groupId: string;
  deviceId?: string;
  groupCode?: string;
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

function ctxOpts(ctx?: ClientCtx) {
  return { token: ctx?.token, accountDomain: ctx?.accountDomain };
}

function measurementParams(params: MeasurementQuery): URLSearchParams {
  const qs = new URLSearchParams({
    accountId: params.accountId,
    groupId: params.groupId,
  });
  if (params.deviceId) qs.set("deviceId", params.deviceId);
  if (params.groupCode) qs.set("groupCode", params.groupCode);
  return qs;
}

export async function fetchLatestMeasurements(
  params: MeasurementQuery,
  ctx?: ClientCtx,
): Promise<MeasurementLatestRow[]> {
  return apiRequest<MeasurementLatestRow[]>(
    telemetryUrl(
      `/v1/measurements/latest?${measurementParams(params).toString()}`,
    ),
    ctxOpts(ctx),
  );
}

export async function fetchMeasurementSeries(
  params: MeasurementQuery & {
    start: string;
    end: string;
    metrics?: string[];
  },
  ctx?: ClientCtx,
): Promise<MeasurementSeriesResponse> {
  const qs = measurementParams(params);
  qs.set("start", params.start);
  qs.set("end", params.end);
  if (params.metrics?.length) qs.set("metrics", params.metrics.join(","));
  return apiRequest<MeasurementSeriesResponse>(
    telemetryUrl(`/v1/measurements/series?${qs.toString()}`),
    ctxOpts(ctx),
  );
}

export async function fetchMeasurementSummary(
  params: MeasurementQuery,
  ctx?: ClientCtx,
): Promise<MeasurementSummaryResponse> {
  return apiRequest<MeasurementSummaryResponse>(
    telemetryUrl(
      `/v1/measurements/summary?${measurementParams(params).toString()}`,
    ),
    ctxOpts(ctx),
  );
}

export async function fetchLastSeen(
  params: {
    accountId: string;
    groupCodes: string[];
    groupId?: string;
  },
  ctx?: ClientCtx,
): Promise<LastSeenResponse> {
  const qs = new URLSearchParams({
    accountId: params.accountId,
    groupCodes: params.groupCodes.join(","),
  });
  if (params.groupId) qs.set("groupId", params.groupId);
  return apiRequest<LastSeenResponse>(
    telemetryUrl(`/v1/status/last-seen?${qs.toString()}`),
    ctxOpts(ctx),
  );
}
