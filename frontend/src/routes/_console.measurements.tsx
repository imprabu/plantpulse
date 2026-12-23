import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { NativeSelect, PageHeader, Panel, meta, td, th } from "@/components/pp";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { ApiError, isUnauthorized } from "@/lib/api/http";
import { plantpulse } from "@/lib/api/plantpulseClient";
import type { DeviceIoMappingDto } from "@/lib/api/types";
import {
  fetchLatestMeasurements,
  fetchMeasurementSeries,
  fetchMeasurementSummary,
  type MeasurementLatestRow,
  type MeasurementSeriesResponse,
  type MeasurementSummaryResponse,
} from "@/lib/api/telemetryClient";
import {
  defaultMetricKeys,
  formatMetricValue,
  labelsForDevice,
  seriesWindow,
} from "@/lib/measurements";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_console/measurements")({
  head: () =>
    meta(
      "Measurements",
      "Query telemetry by group and device. Series from telemetry-ingest /v1.",
    ),
  component: Measurements,
});

const CHART_COLORS = [
  "var(--primary)",
  "var(--ok)",
  "var(--warn)",
  "var(--crit)",
] as const;

function chartColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length] ?? "var(--primary)";
}

function errorMessage(error: unknown): { status?: number; text: string } {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return {
        status: 403,
        text: error.message || "You do not have access to these measurements.",
      };
    }
    if (error.status === 503) {
      return {
        status: 503,
        text: "Telemetry ingest is unavailable. Group and device pickers still work.",
      };
    }
    return { status: error.status, text: error.message };
  }
  return {
    text:
      error instanceof Error ? error.message : "Could not load measurements",
  };
}

function Measurements() {
  const {
    sites,
    scopedDevices,
    t,
    term,
    bundle,
    authToken,
    accountDomain,
    session,
    can,
  } = useSession();
  const ctx = useMemo(
    () => ({ token: authToken, accountDomain }),
    [authToken, accountDomain],
  );
  const [site, setSite] = useState(sites[0]?.code ?? "");
  const selectedSite = sites.find((row) => row.code === site) ?? sites[0];
  const devs = scopedDevices.filter(
    (d) => d.siteCode === (selectedSite?.code ?? site),
  );
  const [devId, setDevId] = useState("");
  const dev =
    devs.find((d) => d.id === devId) ??
    devs.find((d) => d.type !== "GATEWAY") ??
    devs[0];
  const catalogDefaults = defaultMetricKeys(bundle);
  const [selectedMetrics, setSelectedMetrics] =
    useState<string[]>(catalogDefaults);
  const [mappings, setMappings] = useState<DeviceIoMappingDto[]>([]);
  const [latest, setLatest] = useState<MeasurementLatestRow[]>([]);
  const [series, setSeries] = useState<MeasurementSeriesResponse | null>(null);
  const [summary, setSummary] = useState<MeasurementSummaryResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ status?: number; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!sites.some((s) => s.code === site)) setSite(sites[0]?.code ?? "");
  }, [sites, site]);

  useEffect(() => {
    setSelectedMetrics(defaultMetricKeys(bundle));
  }, [bundle]);

  useEffect(() => {
    if (!dev || !authToken) {
      setMappings([]);
      return;
    }
    let cancelled = false;
    plantpulse
      .listDeviceIoMappings(dev.id, ctx)
      .then(async (rows) => {
        if (cancelled) return;
        if (rows.length) {
          setMappings(rows);
          return;
        }
        const templates = await plantpulse
          .listDeviceTypeIoTemplates(dev.profile, ctx)
          .catch(() => []);
        if (!cancelled) setMappings(templates);
      })
      .catch(() => {
        if (!cancelled) setMappings([]);
      });
    return () => {
      cancelled = true;
    };
  }, [dev, authToken, ctx]);

  const labels = useMemo(
    () => labelsForDevice(bundle, mappings),
    [bundle, mappings],
  );
  const labelByKey = useMemo(
    () => Object.fromEntries(labels.map((metric) => [metric.key, metric])),
    [labels],
  );
  const visibleMetrics = selectedMetrics.filter((key) =>
    labels.some((metric) => metric.key === key),
  );
  const visibleMetricKey = visibleMetrics.join(",");

  useEffect(() => {
    if (!can("measurement.read")) return;
    if (!authToken || !session.accountId || !selectedSite || !dev) {
      setLatest([]);
      setSeries(null);
      setSummary(null);
      return;
    }
    let cancelled = false;
    const window = seriesWindow(bundle);
    const query = {
      accountId: session.accountId,
      groupId: selectedSite.id,
      groupCode: selectedSite.code,
      deviceId: dev.id,
    };
    setLoading(true);
    setError(null);
    Promise.all([
      fetchLatestMeasurements(query, ctx),
      fetchMeasurementSeries(
        {
          ...query,
          start: window.start,
          end: window.end,
          metrics: visibleMetricKey ? visibleMetricKey.split(",") : [],
        },
        ctx,
      ),
      fetchMeasurementSummary(query, ctx),
    ])
      .then(([latestRows, seriesRows, summaryRows]) => {
        if (cancelled) return;
        setLatest(latestRows);
        setSeries(seriesRows);
        setSummary(summaryRows);
      })
      .catch((e: unknown) => {
        if (cancelled || isUnauthorized(e)) return;
        setLatest([]);
        setSeries(null);
        setSummary(null);
        setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    authToken,
    bundle,
    can,
    ctx,
    dev,
    selectedSite,
    session.accountId,
    visibleMetricKey,
  ]);

  const latestRow =
    latest.find((row) => row.deviceId === dev?.id) ?? latest[0] ?? null;
  const chartData = (series?.points ?? []).map((point) => ({
    timestamp: point.timestamp,
    label: new Date(point.timestamp).toLocaleString(),
    ...point.metrics,
  })) as Array<Record<string, string | number>>;

  if (!can("measurement.read")) {
    return (
      <>
        <PageHeader title="Measurements" />
        <Panel>
          <p className="p-8 text-center text-sm text-muted-foreground">
            Requires measurement.read
          </p>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Measurements"
        sub={t("{group}/{device.lower} readings from telemetry-ingest /v1.")}
      />
      <Panel className="mb-4">
        <div className="flex flex-wrap items-end gap-4 p-4">
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {term("group")}
            </div>
            <NativeSelect
              value={selectedSite?.code ?? ""}
              onChange={(e) => {
                setSite(e.target.value);
                setDevId("");
              }}
            >
              {!sites.length && (
                <option value="">{t("No {groups.lower}")}</option>
              )}
              {sites.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} · {s.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {term("device")}
            </div>
            <NativeSelect
              value={dev?.id ?? ""}
              onChange={(e) => setDevId(e.target.value)}
              disabled={!devs.length}
            >
              {!devs.length && (
                <option value="">{t("No {devices.lower}")}</option>
              )}
              {devs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.type})
                </option>
              ))}
            </NativeSelect>
          </div>
          {summary && (
            <div className="ml-auto font-mono text-xs text-muted-foreground">
              {summary.deviceCount}{" "}
              {term("device", {
                plural: summary.deviceCount !== 1,
                lower: true,
              })}{" "}
              · {summary.metricCount} metrics
            </div>
          )}
        </div>
      </Panel>

      {error && (
        <Panel className="mb-4">
          <p className="p-4 text-sm text-crit">{error.text}</p>
        </Panel>
      )}

      {!sites.length || !dev ? (
        <Panel>
          <p className="p-8 text-center text-sm text-muted-foreground">
            {!sites.length
              ? t("No {groups.lower} in this account yet.")
              : t("No {devices.lower} at this {group.lower} in PlantPulse.")}
          </p>
        </Panel>
      ) : (
        <>
          <Panel className="mb-4" title="Latest values">
            {loading && !latestRow ? (
              <p className="p-4 text-sm text-muted-foreground">
                Loading latest values…
              </p>
            ) : !latestRow ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                No telemetry reported for {dev.name} yet.
              </p>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {labels.map((metric) => (
                  <div
                    key={metric.key}
                    className="rounded-md border border-border p-3"
                  >
                    <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {metric.label}
                    </div>
                    <div className="mt-1 font-mono text-lg tabular-nums">
                      {formatMetricValue(
                        latestRow.metrics[metric.key],
                        metric.unit,
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="Series"
            right={
              <div className="flex flex-wrap gap-2">
                {labels.map((metric) => {
                  const checked = selectedMetrics.includes(metric.key);
                  return (
                    <label
                      key={metric.key}
                      className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedMetrics((current) =>
                            checked
                              ? current.filter((key) => key !== metric.key)
                              : [...current, metric.key],
                          )
                        }
                      />
                      {metric.label}
                    </label>
                  );
                })}
              </div>
            }
          >
            {loading && !chartData.length ? (
              <p className="p-4 text-sm text-muted-foreground">
                Loading series…
              </p>
            ) : !chartData.length ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                No series points in the default window.
              </p>
            ) : (
              <div className="grid gap-4 p-4 lg:grid-cols-2">
                {visibleMetrics.map((key, index) => {
                  const metric = labelByKey[key];
                  const hasPoints = chartData.some(
                    (point) => typeof point[key] === "number",
                  );
                  if (!hasPoints) {
                    return (
                      <p
                        key={key}
                        className="p-4 text-sm text-muted-foreground"
                      >
                        No series points for {metric?.label ?? key}.
                      </p>
                    );
                  }
                  const config = {
                    [key]: {
                      label: metric?.label ?? key,
                      color: chartColor(index),
                    },
                  } satisfies ChartConfig;
                  return (
                    <div key={key}>
                      <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        {metric?.label ?? key}
                        {metric?.unit ? ` (${metric.unit})` : ""}
                      </div>
                      <ChartContainer
                        config={config}
                        className="aspect-[2/1] w-full"
                      >
                        <LineChart data={chartData}>
                          <CartesianGrid vertical={false} />
                          <XAxis
                            dataKey="label"
                            tickLine={false}
                            axisLine={false}
                            minTickGap={24}
                          />
                          <YAxis tickLine={false} axisLine={false} width={48} />
                          <ChartTooltip content={<ChartTooltipContent />} />
                          <Line
                            type="monotone"
                            dataKey={key}
                            stroke={chartColor(index)}
                            dot={false}
                            strokeWidth={2}
                          />
                        </LineChart>
                      </ChartContainer>
                    </div>
                  );
                })}
                {series?.table && (
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground lg:col-span-2">
                    Source {series.table}
                  </p>
                )}
              </div>
            )}
          </Panel>

          {latestRow && (
            <Panel className="mt-4" title="Latest point">
              <table className="w-full">
                <thead className="border-b border-border">
                  <tr>
                    <th className={th}>Metric</th>
                    <th className={th}>Value</th>
                    <th className={th}>Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {labels.map((metric) => (
                    <tr key={metric.key}>
                      <td className={td}>{metric.label}</td>
                      <td className={`${td} font-mono tabular-nums`}>
                        {formatMetricValue(
                          latestRow.metrics[metric.key],
                          metric.unit,
                        )}
                      </td>
                      <td
                        className={`${td} font-mono text-xs text-muted-foreground`}
                      >
                        {new Date(latestRow.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </>
      )}
    </>
  );
}
