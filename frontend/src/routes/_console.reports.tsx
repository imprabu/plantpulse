import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader, Panel, meta } from "@/components/pp";
import { Input } from "@/components/ui/input";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/reports")({
  head: () => meta("Reports", "Compliance and uptime reports from telemetry-ingest aggregates."),
  component: Reports,
});

const iso = (d: Date) => d.toISOString().slice(0, 10);

function Reports() {
  const { sites, devices, t, term } = useSession();
  const REPORTS = [
    { id: "compliance" as const, name: "Daily Compliance Summary", desc: "Per-parameter min / avg / max vs. discharge limits." },
    { id: "uptime" as const, name: t("{group} Uptime & SLA"), desc: t("Telemetry availability per {group.lower} against 99.5% SLA.") },
    { id: "breach" as const, name: "Parameter Threshold Breach Log", desc: "Every warning and critical crossing with duration." },
  ];
  const [rep, setRep] = useState<(typeof REPORTS)[number]["id"]>("compliance");
  const [from, setFrom] = useState(() => iso(new Date(Date.now() - 6 * 864e5)));
  const [to, setTo] = useState(() => iso(new Date()));

  return (
    <>
      <PageHeader title={term("report", { plural: true })} sub={t("Filters use live PlantPulse {groups.lower}/{devices.lower}. Report bodies need telemetry-ingest.")} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setRep(r.id)}
            className={cn("bento-tile p-4 text-left", rep === r.id ? "border-primary" : "")}
          >
            <div className="text-sm font-medium">{r.name}</div>
            <p className="mt-1 text-xs text-muted-foreground">{r.desc}</p>
          </button>
        ))}
      </div>
      <Panel className="mb-4">
        <div className="flex flex-wrap items-end gap-4 p-4">
          <div className="space-y-1.5"><div className="font-mono text-[10px] uppercase text-muted-foreground">From</div><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="space-y-1.5"><div className="font-mono text-[10px] uppercase text-muted-foreground">To</div><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <div className="font-mono text-xs text-muted-foreground">{sites.length} {term("group", { plural: true, lower: true })} · {devices.length} {term("device", { plural: true, lower: true })} in scope</div>
        </div>
      </Panel>
      <Panel>
        <p className="p-8 text-center text-sm text-muted-foreground">
          No mock report data. Wire plantpulse-telemetry-ingest aggregates for “{REPORTS.find((r) => r.id === rep)?.name}”.
        </p>
      </Panel>
    </>
  );
}
