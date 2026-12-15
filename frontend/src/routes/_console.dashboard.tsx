import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, StatusBadge, TypeBadge, meta, td, th } from "@/components/pp";
import { useSession } from "@/lib/session";
import { fmtSeen, type DeviceStatus } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/dashboard")({
  head: () => meta("Dashboard", "Cross-group fleet health from PlantPulse registry. Series from telemetry-ingest when wired."),
  component: Dashboard,
});

const rank: Record<DeviceStatus, number> = { ACTIVE: 0, STALE: 1, OFFLINE: 2 };

function Dashboard() {
  const { devices, sites, siteFilter, registryLoading, authToken, t, term, bundle } = useSession();
  const counts = { total: devices.length, ACTIVE: 0, STALE: 0, OFFLINE: 0 };
  devices.forEach((d) => counts[d.status]++);
  const shownSites = siteFilter === "ALL" ? sites : sites.filter((s) => s.code === siteFilter);
  const title =
    typeof bundle.terminology.en?.dashboardTitle === "string"
      ? bundle.terminology.en.dashboardTitle
      : "Overview";

  return (
    <>
      <PageHeader title={title} sub="Registry from PlantPulse. Last-seen / series require telemetry-ingest /v1 (not mocked)." />
      {!authToken && <p className="mb-4 text-sm text-crit">Sign in to load live account data.</p>}
      {registryLoading && <p className="mb-4 text-sm text-muted-foreground">Loading registry…</p>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[[t("Total {devices.lower}"), counts.total, "text-foreground"], ["Active", counts.ACTIVE, "text-ok"], ["Stale", counts.STALE, "text-warn"], ["Offline", counts.OFFLINE, "text-crit"]].map(([l, v, c]) => (
          <div key={l as string} className="bento-stat">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{l}</div>
            <div className={cn("mt-1 font-mono text-3xl font-semibold tabular-nums", c as string)}>{v}</div>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Spotlight</h2>
      <p className="mb-6 text-sm text-muted-foreground">
        Measurement spotlight charts are deferred until plantpulse-telemetry-ingest exposes /v1 series. Device inventory below is live from PlantPulse.
      </p>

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
              ) : shownSites.map((s) => {
                const ds = devices.filter((d) => d.siteCode === s.code);
                const worst = ds.reduce<DeviceStatus | null>((w, d) => (!w || rank[d.status] > rank[w as DeviceStatus] ? d.status : w), null);
                const seen = ds.length ? Math.min(...ds.map((d) => d.lastSeenMin)) : null;
                return (
                  <tr key={s.code} className="hover:bg-muted/40">
                    <td className={td}><div className="font-mono text-xs text-primary">{s.code}</div><div>{s.name}</div></td>
                    <td className={cn(td, "text-muted-foreground")}>{s.kind}</td>
                    <td className={cn(td, "font-mono tabular-nums")}>{ds.length}</td>
                    <td className={td}><div className="flex flex-wrap gap-1">{[...new Set(ds.map((d) => d.type))].map((type) => <TypeBadge key={type} type={type} />)}</div></td>
                    <td className={cn(td, "font-mono text-xs text-muted-foreground")}>{seen != null ? fmtSeen(seen) : "—"}</td>
                    <td className={td}>{worst ? <StatusBadge status={worst} /> : <span className="text-xs text-muted-foreground">{t("No {devices.lower}")}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
