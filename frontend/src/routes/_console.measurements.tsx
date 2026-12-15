import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { NativeSelect, PageHeader, Panel, meta } from "@/components/pp";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_console/measurements")({
  head: () => meta("Measurements", "Query telemetry by group and device. Series from telemetry-ingest /v1."),
  component: Measurements,
});

function Measurements() {
  const { sites, scopedDevices, t, term } = useSession();
  const [site, setSite] = useState(sites[0]?.code ?? "");
  const devs = scopedDevices.filter((d) => d.siteCode === site);
  const [devId, setDevId] = useState("");
  const dev = devs.find((d) => d.id === devId) ?? devs.find((d) => d.type !== "GATEWAY") ?? devs[0];

  useEffect(() => {
    if (!sites.some((s) => s.code === site)) setSite(sites[0]?.code ?? "");
  }, [sites, site]);

  return (
    <>
      <PageHeader
        title="Measurements"
        sub={t("{group}/{device.lower} pickers from PlantPulse. Charts require plantpulse-telemetry-ingest /v1.")}
      />
      <Panel className="mb-4">
        <div className="flex flex-wrap items-end gap-4 p-4">
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {term("group")}
            </div>
            <NativeSelect value={site} onChange={(e) => { setSite(e.target.value); setDevId(""); }}>
              {!sites.length && <option value="">{t("No {groups.lower}")}</option>}
              {sites.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {term("device")}
            </div>
            <NativeSelect value={dev?.id ?? ""} onChange={(e) => setDevId(e.target.value)} disabled={!devs.length}>
              {!devs.length && <option value="">{t("No {devices.lower}")}</option>}
              {devs.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.type})</option>)}
            </NativeSelect>
          </div>
        </div>
      </Panel>
      <Panel>
        <p className="p-8 text-center text-sm text-muted-foreground">
          {dev
            ? `Selected ${dev.name} · ${dev.profile}. Live series / last-seen are owned by telemetry-ingest (see docs/PLANTPULSE.md). No mock charts.`
            : t("No {devices.lower} at this {group.lower} in PlantPulse.")}
        </p>
      </Panel>
    </>
  );
}
