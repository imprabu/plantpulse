import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  PageHeader,
  Panel,
  StatusBadge,
  TypeBadge,
  meta,
  td,
  th,
} from "@/components/pp";
import { ApiError, isUnauthorized } from "@/lib/api/http";
import {
  fetchLastSeen,
  fetchLatestMeasurements,
  type LastSeenDevice,
  type MeasurementLatestRow,
} from "@/lib/api/telemetryClient";
import {
  asHealth,
  dashboardLatestMetricKeys,
  formatMetricValue,
  lastSeenMinutes,
  labelsForDevice,
  worstHealth,
} from "@/lib/measurements";
import { useSession } from "@/lib/session";
import { fmtSeen, type DeviceStatus } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/dashboard")({
  head: () =>
    meta(
      "Dashboard",
      "Cross-group fleet health from telemetry-ingest last-seen and latest readings.",
    ),
  component: Dashboard,
});

function Dashboard() {
  const {
    devices,
    sites,
    siteFilter,
    registryLoading,
    authToken,
    accountDomain,
    session,
    can,
    t,
    term,
    bundle,
  } = useSession();
  const ctx = useMemo(
    () => ({ token: authToken, accountDomain }),
    [authToken, accountDomain],
  );
  const shownSites = useMemo(
    () =>
      siteFilter === "ALL" ? sites : sites.filter((s) => s.code === siteFilter),
    [siteFilter, sites],
  );
  const shownSiteCodes = shownSites.map((site) => site.code).join(",");
  const [healthByDevice, setHealthByDevice] = useState<
    Record<string, LastSeenDevice>
  >({});
  const [latest, setLatest] = useState<MeasurementLatestRow[]>([]);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [healthLoaded, setHealthLoaded] = useState(false);
  const title =
    typeof bundle.terminology.en?.dashboardTitle === "string"
      ? bundle.terminology.en.dashboardTitle
      : "Overview";
  const latestKeys = dashboardLatestMetricKeys(bundle);
  const labels = labelsForDevice(bundle, []);
  const labelByKey = Object.fromEntries(
    labels.map((metric) => [metric.key, metric]),
  );

  useEffect(() => {
    if (
      !can("measurement.read") ||
      !authToken ||
      !session.accountId ||
      !shownSites.length
    ) {
      setHealthByDevice({});
      setLatest([]);
      setHealthLoaded(false);
      return;
    }
    let cancelled = false;
    const groupCodes = shownSites.map((site) => site.code);
    setHealthError(null);
    setHealthLoaded(false);
    Promise.all([
      fetchLastSeen({ accountId: session.accountId, groupCodes }, ctx),
      Promise.all(
        shownSites.map((site) =>
          fetchLatestMeasurements(
            {
              accountId: session.accountId!,
              groupId: site.id,
              groupCode: site.code,
            },
            ctx,
          ),
        ),
      ),
    ])
      .then(([lastSeen, latestGroups]) => {
        if (cancelled) return;
        const next: Record<string, LastSeenDevice> = {};
        for (const row of lastSeen.devices ?? []) {
          next[row.deviceId] = row;
        }
        setHealthByDevice(next);
        setLatest(latestGroups.flat());
        setHealthLoaded(true);
      })
      .catch((error: unknown) => {
        if (cancelled || isUnauthorized(error)) return;
        setHealthByDevice({});
        setLatest([]);
        setHealthLoaded(true);
        setHealthError(
          error instanceof ApiError && error.status === 503
            ? "Telemetry ingest is unavailable. Registry inventory is still shown."
            : error instanceof Error
              ? error.message
              : "Could not load telemetry health",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [authToken, can, ctx, session.accountId, shownSiteCodes, shownSites]);

  const healthFor = (deviceId: string): DeviceStatus =>
    healthLoaded ? asHealth(healthByDevice[deviceId]?.status) : "OFFLINE";
  const counts = { total: devices.length, ACTIVE: 0, STALE: 0, OFFLINE: 0 };
  if (healthLoaded) {
    devices.forEach((device) => {
      counts[healthFor(device.id)]++;
    });
  }

  return (
    <>
      <PageHeader
        title={title}
        sub="Registry from PlantPulse. Last-seen and latest readings from telemetry-ingest /v1."
      />
      {!authToken && (
        <p className="mb-4 text-sm text-crit">
          Sign in to load live account data.
        </p>
      )}
      {registryLoading && (
        <p className="mb-4 text-sm text-muted-foreground">Loading registry…</p>
      )}
      {healthError && <p className="mb-4 text-sm text-crit">{healthError}</p>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          [t("Total {devices.lower}"), counts.total, "text-foreground"],
          ["Active", counts.ACTIVE, "text-ok"],
          ["Stale", counts.STALE, "text-warn"],
          ["Offline", counts.OFFLINE, "text-crit"],
        ].map(([label, value, color]) => (
          <div key={label as string} className="bento-stat">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {label}
            </div>
            <div
              className={cn(
                "mt-1 font-mono text-3xl font-semibold tabular-nums",
                color as string,
              )}
            >
              {value}
            </div>
          </div>
        ))}
      </div>

      {can("measurement.read") && (
        <>
          <h2 className="mt-8 mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Latest readings
          </h2>
          <Panel className="mb-6">
            {!latest.length ? (
              <p className="p-6 text-sm text-muted-foreground">
                No latest telemetry for the selected{" "}
                {term("group", { plural: true, lower: true })}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-border">
                    <tr>
                      <th className={th}>{term("device")}</th>
                      {latestKeys.map((key) => (
                        <th key={key} className={th}>
                          {labelByKey[key]?.label ?? key}
                        </th>
                      ))}
                      <th className={th}>Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {latest.map((row) => {
                      const device = devices.find(
                        (item) => item.id === row.deviceId,
                      );
                      return (
                        <tr key={`${row.deviceId}-${row.timestamp}`}>
                          <td className={td}>{device?.name ?? row.deviceId}</td>
                          {latestKeys.map((key) => (
                            <td
                              key={key}
                              className={`${td} font-mono tabular-nums`}
                            >
                              {formatMetricValue(
                                row.metrics[key],
                                labelByKey[key]?.unit ?? "",
                              )}
                            </td>
                          ))}
                          <td
                            className={`${td} font-mono text-xs text-muted-foreground`}
                          >
                            {new Date(row.timestamp).toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}

      <Panel
        title={t("{group} status")}
        right={
          <Link to="/groups" className="text-xs text-primary hover:underline">
            {t("All {groups.lower} →")}
          </Link>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={th}>{term("group")}</th>
                <th className={th}>Kind</th>
                <th className={th}>{term("device", { plural: true })}</th>
                <th className={th}>Types</th>
                <th className={th}>Last seen</th>
                <th className={th}>Worst state</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!shownSites.length ? (
                <tr>
                  <td className={td} colSpan={6}>
                    {registryLoading
                      ? "Loading…"
                      : t("No {groups.lower} in this account yet.")}
                  </td>
                </tr>
              ) : (
                shownSites.map((site) => {
                  const groupDevices = devices.filter(
                    (d) => d.siteCode === site.code,
                  );
                  const worst = worstHealth(
                    groupDevices.map((d) => healthFor(d.id)),
                  );
                  const seenMinutes = groupDevices
                    .map((d) => lastSeenMinutes(healthByDevice[d.id]?.lastSeen))
                    .filter((value): value is number => value != null);
                  const seen = seenMinutes.length
                    ? Math.min(...seenMinutes)
                    : null;
                  return (
                    <tr key={site.code} className="hover:bg-muted/40">
                      <td className={td}>
                        <div className="font-mono text-xs text-primary">
                          {site.code}
                        </div>
                        <div>{site.name}</div>
                      </td>
                      <td className={cn(td, "text-muted-foreground")}>
                        {site.kind}
                      </td>
                      <td className={cn(td, "font-mono tabular-nums")}>
                        {groupDevices.length}
                      </td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1">
                          {[...new Set(groupDevices.map((d) => d.type))].map(
                            (type) => (
                              <TypeBadge key={type} type={type} />
                            ),
                          )}
                        </div>
                      </td>
                      <td
                        className={cn(
                          td,
                          "font-mono text-xs text-muted-foreground",
                        )}
                      >
                        {seen != null ? fmtSeen(seen) : "—"}
                      </td>
                      <td className={td}>
                        {healthLoaded && worst ? (
                          <StatusBadge status={worst} />
                        ) : healthLoaded ? (
                          <span className="text-xs text-muted-foreground">
                            {t("No {devices.lower}")}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
