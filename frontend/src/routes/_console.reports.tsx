import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Gate, PageHeader, Panel, StatusBadge, downloadCsv, meta, td, th } from "@/components/pp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSession } from "@/lib/session";
import { levelOf, profileOf, series } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/reports")({
  head: () => meta("Reports", "Compliance summaries, uptime and SLA, and threshold breach logs."),
  component: Reports,
});

const REPORTS = [
  { id: "compliance", name: "Daily Compliance Summary", desc: "Per-parameter min / avg / max vs. discharge limits." },
  { id: "uptime", name: "Site Uptime & SLA", desc: "Telemetry availability per site against 99.5% SLA." },
  { id: "breach", name: "Parameter Threshold Breach Log", desc: "Every warning and critical crossing with duration." },
] as const;

const iso = (d: Date) => d.toISOString().slice(0, 10);

function Reports() {
  const { devices, sites, can } = useSession();
  const [rep, setRep] = useState<(typeof REPORTS)[number]["id"]>("compliance");
  const [from, setFrom] = useState(() => iso(new Date(Date.now() - 6 * 864e5)));
  const [to, setTo] = useState(() => iso(new Date()));
  const now = useMemo(() => new Date(to + "T23:59:00").getTime(), [to]);
  const days = Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 864e5) + 1);

  const table = useMemo(() => {
    if (rep === "compliance") {
      const head = ["Device", "Parameter", "Unit", "Min", "Avg", "Max", "Limit", "Result"];
      const body = devices.filter((d) => d.type !== "GATEWAY").flatMap((d) => profileOf(d.profile).params.map((p) => {
        const vs = series(d.id, p, "7d", now).map((x) => x.v);
        const max = Math.max(...vs), min = Math.min(...vs), avg = vs.reduce((a, b) => a + b, 0) / vs.length;
        const res = levelOf(p, p.dir === "low" ? min : max) === "critical" ? "NON-COMPLIANT" : "COMPLIANT";
        return [d.name, p.label, p.unit, min.toFixed(2), avg.toFixed(2), max.toFixed(2), p.crit, res];
      }));
      return { head, body };
    }
    if (rep === "uptime") {
      const head = ["Site", "Devices", "Uptime %", "Downtime (min)", "SLA 99.5%"];
      const body = sites.map((s) => {
        const ds = devices.filter((d) => d.siteCode === s.code);
        const pen = ds.reduce((a, d) => a + (d.status === "OFFLINE" ? 4.2 : d.status === "STALE" ? 0.9 : 0.05), 0) / Math.max(1, ds.length);
        const up = ds.length ? 100 - pen : 0;
        return [s.code, ds.length, up.toFixed(2), Math.round(((100 - up) / 100) * days * 1440), ds.length ? (up >= 99.5 ? "MET" : "BREACHED") : "N/A"];
      });
      return { head, body };
    }
    const head = ["Timestamp", "Device", "Parameter", "Value", "Threshold", "Level"];
    const body = devices.flatMap((d) => profileOf(d.profile).params.flatMap((p) => series(d.id, p, "7d", now).filter((x) => levelOf(p, x.v) !== "normal").map((x) => {
      const l = levelOf(p, x.v);
      return [new Date(x.t).toISOString().replace("T", " ").slice(0, 16), d.name, p.label, `${x.v} ${p.unit}`, l === "critical" ? p.crit : p.warn, l.toUpperCase()];
    }))).sort((a, b) => String(b[0]).localeCompare(String(a[0])));
    return { head, body };
  }, [rep, devices, sites, now, days]);

  const stats = rep === "compliance" ? [["Checks", table.body.length], ["Non-compliant", table.body.filter((r) => r[7] === "NON-COMPLIANT").length]]
    : rep === "uptime" ? [["Sites", table.body.length], ["SLA breached", table.body.filter((r) => r[4] === "BREACHED").length]]
    : [["Breaches", table.body.length], ["Critical", table.body.filter((r) => r[5] === "CRITICAL").length]];
  const cur = REPORTS.find((r) => r.id === rep)!;
  const tone = (v: unknown) => ["NON-COMPLIANT", "BREACHED", "CRITICAL"].includes(String(v)) ? "OFFLINE" : ["WARNING"].includes(String(v)) ? "STALE" : ["COMPLIANT", "MET"].includes(String(v)) ? "ACTIVE" : null;

  return (
    <>
      <PageHeader title="Reports" sub="Predefined operational reports, scoped to your sites." />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="space-y-1">
          {REPORTS.map((r) => (
            <button key={r.id} onClick={() => setRep(r.id)} className={cn("w-full rounded-md border p-3 text-left", rep === r.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40")}>
              <div className="text-sm font-medium">{r.name}</div><div className="mt-0.5 text-xs text-muted-foreground">{r.desc}</div>
            </button>
          ))}
        </div>
        <div>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="space-y-1"><span className="block font-mono text-[10px] uppercase text-muted-foreground">From</span><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" /></label>
            <label className="space-y-1"><span className="block font-mono text-[10px] uppercase text-muted-foreground">To</span><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" /></label>
            <div className="ml-auto flex gap-px overflow-hidden rounded-md border border-border bg-border">
              {[["Days", days], ...stats].map(([k, v]) => <div key={String(k)} className="bg-card px-4 py-1.5"><div className="font-mono text-[10px] uppercase text-muted-foreground">{k}</div><div className="font-mono text-lg tabular-nums">{v}</div></div>)}
            </div>
            <Gate ok={can("measurement.export")} priv="measurement.export"><Button variant="outline" size="sm" onClick={() => downloadCsv(`${rep}-${from}_${to}.csv`, [table.head, ...table.body] as (string | number)[][])}><Download className="size-4" />Export CSV</Button></Gate>
          </div>
          <Panel title={cur.name}>
            <div className="max-h-[32rem] overflow-auto"><table className="w-full">
              <thead className="sticky top-0 border-b border-border bg-card"><tr>{table.head.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-border">
                {table.body.slice(0, 200).map((r, i) => <tr key={i} className="hover:bg-muted/40">{r.map((c, j) => <td key={j} className={cn(td, "font-mono text-xs")}>{tone(c) ? <StatusBadge status={String(c)} /> : String(c)}</td>)}</tr>)}
                {table.body.length === 0 && <tr><td colSpan={table.head.length} className="p-8 text-center text-sm text-muted-foreground">No rows for this period.</td></tr>}
              </tbody>
            </table></div>
          </Panel>
        </div>
      </div>
    </>
  );
}
