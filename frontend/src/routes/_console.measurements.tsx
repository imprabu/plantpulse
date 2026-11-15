import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Gate, NativeSelect, PageHeader, Panel, StatusBadge, downloadCsv, meta, td, th } from "@/components/pp";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { RANGES, type Param, levelOf, profileOf, series, type RangeKey } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/measurements")({
  head: () => meta("Measurements", "Query profile-driven telemetry by site, device, parameter and time range."),
  component: Measurements,
});

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

function Measurements() {
  const { sites, scopedDevices, can } = useSession();
  const [site, setSite] = useState(sites[0]?.code ?? "");
  const devs = scopedDevices.filter((d) => d.siteCode === site);
  const [devId, setDevId] = useState("");
  const dev = devs.find((d) => d.id === devId) ?? devs.find((d) => d.type !== "GATEWAY") ?? devs[0];
  const profile = dev ? profileOf(dev.profile) : null;
  const [keys, setKeys] = useState<string[]>([]);
  const [range, setRange] = useState<RangeKey>("1h");
  const now = useMemo(() => Date.now(), [range, dev?.id]);

  useEffect(() => { if (!sites.some((s) => s.code === site)) setSite(sites[0]?.code ?? ""); }, [sites, site]);
  useEffect(() => { if (profile) setKeys(profile.params.slice(0, 2).map((p) => p.key)); }, [dev?.id]);

  const params = profile?.params.filter((p) => keys.includes(p.key)) ?? [];
  const data = useMemo(() => {
    if (!dev || !params.length) return [];
    const ss = params.map((p) => series(dev.id, p, range, now));
    return ss[0]!.map((pt, i) => { const r: Record<string, any> = { t: pt.t }; params.forEach((p, j) => { r[p.key] = ss[j]![i]!.v; r[p.key + "_q"] = ss[j]![i]!.q; }); return r; });
  }, [dev?.id, keys.join(), range, now]);
  const zp = params[0] as Param;
  const fmtT = (t: number) => new Date(t).toLocaleString([], range === "7d" ? { month: "short", day: "numeric", hour: "2-digit" } : { hour: "2-digit", minute: "2-digit" });
  const yMax = zp ? Math.max(zp.crit * 1.15, ...data.map((d) => Number(d[zp.key]))) : 0;
  const yMin = zp ? Math.min(...data.map((d) => Number(d[zp.key]))) * 0.9 : 0;
  const rows = [...data].reverse().slice(0, 60);

  return (
    <>
      <PageHeader title="Measurements" sub="Parameters come from each device's bound SignalProfile." />
      <Panel className="mb-4">
        <div className="flex flex-wrap items-end gap-4 p-4">
          <Field n="1" label="Site"><NativeSelect value={site} onChange={(e) => { setSite(e.target.value); setDevId(""); }}>{sites.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}</NativeSelect></Field>
          <Field n="2" label="Device"><NativeSelect value={dev?.id ?? ""} onChange={(e) => setDevId(e.target.value)} disabled={!devs.length}>{devs.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.type})</option>)}</NativeSelect></Field>
          <Field n="3" label={`Parameters · ${profile?.code ?? "—"}`}>
            <div className="flex flex-wrap gap-1">{profile?.params.map((p) => {
              const on = keys.includes(p.key);
              return <button key={p.key} onClick={() => setKeys(on ? keys.filter((k) => k !== p.key) : [...keys, p.key])} className={cn("h-9 rounded-md border px-2.5 text-xs", on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground")}>{p.label} <span className="font-mono opacity-70">{p.unit}</span></button>;
            })}</div>
          </Field>
          <Field n="4" label="Range"><div className="flex rounded-md border border-border p-0.5">{(Object.keys(RANGES) as RangeKey[]).map((r) => <button key={r} onClick={() => setRange(r)} className={cn("rounded px-2.5 py-1.5 font-mono text-xs", range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{r}</button>)}</div></Field>
        </div>
      </Panel>

      {!dev ? <Panel><p className="p-8 text-center text-sm text-muted-foreground">No devices at this site.</p></Panel> : !params.length ? <Panel><p className="p-8 text-center text-sm text-muted-foreground">Select at least one parameter.</p></Panel> : (
        <>
          <Panel title={`${dev.name} · ${range}`} right={<div className="flex items-center gap-3 font-mono text-[10px]"><span>zones for <b className="text-foreground">{zp.label}</b>:</span><span className="text-ok">■ normal</span><span className="text-warn">■ warning ≥{zp.warn}</span><span className="text-crit">■ critical ≥{zp.crit}</span></div>}>
            <div className="h-80 p-2">
              <ResponsiveContainer>
                <LineChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  {zp.dir === "low" ? <>
                    <ReferenceArea yAxisId="a" y1={zp.warn} y2={zp.crit} fill="var(--warn)" fillOpacity={0.08} />
                    <ReferenceArea yAxisId="a" y2={zp.crit} fill="var(--crit)" fillOpacity={0.1} />
                  </> : <>
                    <ReferenceArea yAxisId="a" y1={zp.warn} y2={zp.crit} fill="var(--warn)" fillOpacity={0.08} />
                    <ReferenceArea yAxisId="a" y1={zp.crit} y2={yMax} fill="var(--crit)" fillOpacity={0.1} />
                  </>}
                  <ReferenceLine yAxisId="a" y={zp.warn} stroke="var(--warn)" strokeDasharray="4 4" />
                  <ReferenceLine yAxisId="a" y={zp.crit} stroke="var(--crit)" strokeDasharray="4 4" />
                  <XAxis dataKey="t" tickFormatter={fmtT} stroke="var(--muted-foreground)" fontSize={11} minTickGap={40} />
                  <YAxis yAxisId="a" domain={[yMin, yMax]} stroke="var(--muted-foreground)" fontSize={11} width={50} tickFormatter={(v) => Number(v).toFixed(1)} />
                  <YAxis yAxisId="b" orientation="right" stroke="var(--muted-foreground)" fontSize={11} width={50} hide={params.length < 2} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 }} labelFormatter={(t) => new Date(Number(t)).toLocaleString()} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {params.map((p, i) => <Line key={p.key} yAxisId={i === 0 ? "a" : "b"} dataKey={p.key} name={`${p.label} (${p.unit})`} stroke={COLORS[i % 5]} dot={false} strokeWidth={1.6} isAnimationActive={false} />)}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Telemetry" className="mt-4" right={<Gate ok={can("measurement.export")} priv="measurement.export"><Button size="sm" variant="outline" onClick={() => downloadCsv(`${dev.name}-${range}.csv`, [["timestamp", ...params.flatMap((p) => [`${p.key}_${p.unit}`, `${p.key}_quality`])], ...data.map((d) => [new Date(Number(d["t"])).toISOString(), ...params.flatMap((p) => [d[p.key], d[p.key + "_q"]])])])}><Download className="size-4" />CSV</Button></Gate>}>
            <div className="max-h-96 overflow-auto"><table className="w-full">
              <thead className="sticky top-0 border-b border-border bg-card"><tr><th className={th}>Timestamp</th>{params.map((p) => <th key={p.key} className={th}>{p.label} [{p.unit}]</th>)}</tr></thead>
              <tbody className="divide-y divide-border font-mono text-xs">
                {rows.map((r) => (
                  <tr key={String(r["t"])} className="hover:bg-muted/40">
                    <td className={cn(td, "text-xs text-muted-foreground")}>{new Date(Number(r["t"])).toLocaleString()}</td>
                    {params.map((p) => { const v = Number(r[p.key]); const l = levelOf(p, v); return (
                      <td key={p.key} className={cn(td, "text-xs")}><span className={cn("tabular-nums", l === "critical" ? "text-crit" : l === "warning" ? "text-warn" : "")}>{v}</span> <StatusBadge status={String(r[p.key + "_q"])} /></td>
                    ); })}
                  </tr>
                ))}
              </tbody>
            </table></div>
            <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Showing latest {rows.length} of {data.length} samples · export includes all.</p>
          </Panel>
        </>
      )}
    </>
  );
}

function Field({ n, label, children }: { n: string; label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground"><span className="text-primary">{n}</span> {label}</div>{children}</div>;
}
