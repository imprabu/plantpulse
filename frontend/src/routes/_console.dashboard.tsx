import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts";
import { PageHeader, Panel, StatusBadge, TypeBadge, meta, td, th } from "@/components/pp";
import { useSession } from "@/lib/session";
import { fmtSeen, levelOf, profileOf, series, type DeviceStatus } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/dashboard")({
  head: () => meta("Dashboard", "Cross-site fleet health, spotlight metrics and site status."),
  component: Dashboard,
});

const SPOT = [
  { profile: "uv500-v1", key: "so2_abs" },
  { profile: "uv500-v1", key: "bench_temp" },
  { profile: "trb142-v1", key: "uplink_latency" },
  { profile: "host-metrics-v1", key: "cpu" },
];

const rank: Record<DeviceStatus, number> = { ACTIVE: 0, STALE: 1, OFFLINE: 2 };

function Dashboard() {
  const { devices, sites, siteFilter } = useSession();
  const now = useMemo(() => Date.now(), []);
  const counts = { total: devices.length, ACTIVE: 0, STALE: 0, OFFLINE: 0 };
  devices.forEach((d) => counts[d.status]++);
  const shownSites = siteFilter === "ALL" ? sites : sites.filter((s) => s.code === siteFilter);

  const spots = SPOT.map((sp) => {
    const dev = devices.find((d) => d.profile === sp.profile && d.status !== "OFFLINE") ?? devices.find((d) => d.profile === sp.profile);
    if (!dev) return null;
    const p = profileOf(sp.profile).params.find((x) => x.key === sp.key)!;
    const pts = series(dev.id, p, "1h", now);
    const last = pts[pts.length - 1]!.v;
    return { dev, p, pts, last, lvl: levelOf(p, last) };
  }).filter(Boolean) as any[];

  return (
    <>
      <PageHeader title="Fleet health" sub="Last-seen derived from telemetry. STALE > 10 min, OFFLINE > 60 min." />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border lg:grid-cols-4">
        {[["Total devices", counts.total, "text-foreground"], ["Active", counts.ACTIVE, "text-ok"], ["Stale", counts.STALE, "text-warn"], ["Offline", counts.OFFLINE, "text-crit"]].map(([l, v, c]) => (
          <div key={l as string} className="bg-card p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{l}</div>
            <div className={cn("mt-1 font-mono text-3xl font-semibold tabular-nums", c as string)}>{v}</div>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Spotlight · profile-driven</h2>
      {spots.length === 0 ? <p className="text-sm text-muted-foreground">No devices in scope report spotlight parameters.</p> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {spots.map(({ dev, p, pts, last, lvl }: any) => (
            <div key={dev.id + p.key} className={cn("rounded-md border bg-card p-4", lvl === "critical" ? "border-crit/50" : lvl === "warning" ? "border-warn/50" : "border-border")}>
              <div className="flex items-start justify-between gap-2">
                <div><div className="text-sm font-medium">{p.label}</div><div className="font-mono text-[10px] text-muted-foreground">{dev.name} · {dev.profile}</div></div>
                <span className={cn("font-mono text-[10px] uppercase", lvl === "critical" ? "text-crit" : lvl === "warning" ? "text-warn" : "text-ok")}>{lvl}</span>
              </div>
              <div className="mt-2 font-mono text-2xl tabular-nums">{last}<span className="ml-1 text-sm text-muted-foreground">{p.unit}</span></div>
              <div className="h-10"><ResponsiveContainer><LineChart data={pts}><YAxis hide domain={["auto", "auto"]} /><Line dataKey="v" dot={false} stroke="var(--primary)" strokeWidth={1.5} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
              <div className="font-mono text-[10px] text-muted-foreground">warn {p.warn} · crit {p.crit}</div>
            </div>
          ))}
        </div>
      )}

      <Panel title="Site status" className="mt-8" right={<Link to="/sites" className="text-xs text-primary hover:underline">All sites →</Link>}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-border"><tr><th className={th}>Site</th><th className={th}>Kind</th><th className={th}>Devices</th><th className={th}>Types</th><th className={th}>Last seen</th><th className={th}>Worst state</th></tr></thead>
            <tbody className="divide-y divide-border">
              {shownSites.map((s) => {
                const ds = devices.filter((d) => d.siteCode === s.code);
                const worst = ds.reduce<DeviceStatus | null>((w, d) => (!w || rank[d.status] > rank[w as DeviceStatus] ? d.status : w), null);
                const seen = ds.length ? Math.min(...ds.map((d) => d.lastSeenMin)) : null;
                return (
                  <tr key={s.code} className="hover:bg-muted/40">
                    <td className={td}><div className="font-mono text-xs text-primary">{s.code}</div><div>{s.name}</div></td>
                    <td className={cn(td, "text-muted-foreground")}>{s.kind}</td>
                    <td className={cn(td, "font-mono tabular-nums")}>{ds.length}</td>
                    <td className={td}><div className="flex flex-wrap gap-1">{[...new Set(ds.map((d) => d.type))].map((t) => <TypeBadge key={t} type={t} />)}</div></td>
                    <td className={cn(td, "font-mono text-xs text-muted-foreground")}>{seen != null ? fmtSeen(seen) : "—"}</td>
                    <td className={td}>{worst ? <StatusBadge status={worst} /> : <span className="text-xs text-muted-foreground">No devices</span>}</td>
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
