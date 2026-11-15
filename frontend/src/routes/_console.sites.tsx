import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Gate, NativeSelect, PageHeader, Panel, StatusBadge, meta, td, th } from "@/components/pp";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/sites")({
  head: () => meta("Sites", "Site registry with codes, timezones, status and device counts."),
  component: Sites,
});

const TZ = ["Asia/Kolkata", "Europe/Amsterdam", "Europe/London", "America/New_York", "Asia/Singapore", "UTC"];

function Sites() {
  const { sites, scopedDevices, can, addSite, allSites } = useSession();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ code: "", name: "", timezone: "Asia/Kolkata", kind: "Plant" });
  const [err, setErr] = useState<Record<string, string>>({});

  const submit = () => {
    const d: Record<string, string> = {};
    if (!/^[A-Z0-9-]{3,20}$/.test(f.code)) d["code"] = "3–20 chars, A–Z 0–9 and dashes";
    else if (allSites.some((s) => s.code === f.code)) d["code"] = "Site code already exists";
    if (!f.name.trim()) d["name"] = "Name is required";
    setErr(d);
    if (Object.keys(d).length) return;
    addSite({ id: "s" + (allSites.length + 1), status: "ACTIVE", ...f });
    toast.success(`Site ${f.code} created`);
    setOpen(false); setF({ code: "", name: "", timezone: "Asia/Kolkata", kind: "Plant" });
  };

  return (
    <>
      <PageHeader title="Sites" sub="Plants, datacenters, labs, clinics — any location that hosts devices.">
        <Gate ok={can("site.create")} priv="site.create"><Button size="sm" onClick={() => setOpen(true)}><Plus className="size-4" />Create site</Button></Gate>
      </PageHeader>
      <Panel>
        <div className="overflow-x-auto"><table className="w-full">
          <thead className="border-b border-border"><tr><th className={th}>Code</th><th className={th}>Name</th><th className={th}>Kind</th><th className={th}>Timezone</th><th className={th}>Status</th><th className={cn(th, "text-right")}>Devices</th></tr></thead>
          <tbody className="divide-y divide-border">
            {sites.map((s) => {
              const ds = scopedDevices.filter((d) => d.siteCode === s.code);
              return (
                <tr key={s.code} className="hover:bg-muted/40">
                  <td className={cn(td, "font-mono text-xs text-primary")}>{s.code}</td>
                  <td className={td}>{s.name}</td>
                  <td className={cn(td, "text-muted-foreground")}>{s.kind}</td>
                  <td className={cn(td, "font-mono text-xs")}>{s.timezone}</td>
                  <td className={td}><StatusBadge status={s.status} /></td>
                  <td className={cn(td, "text-right font-mono text-xs tabular-nums")}>{ds.length} <span className="text-ok">{ds.filter((d) => d.status === "ACTIVE").length}</span>/<span className="text-warn">{ds.filter((d) => d.status === "STALE").length}</span>/<span className="text-crit">{ds.filter((d) => d.status === "OFFLINE").length}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </Panel>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create site</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Code</Label><Input className="font-mono" placeholder="PLANT-03" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />{err["code"] ? <p className="text-xs text-crit">{err["code"]}</p> : <p className="text-xs text-muted-foreground">Stable identifier — cannot be changed later.</p>}</div>
            <div className="space-y-1.5"><Label>Name</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />{err["name"] && <p className="text-xs text-crit">{err["name"]}</p>}</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Kind</Label><NativeSelect className="w-full" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{["Plant", "Datacenter", "Lab", "Clinic", "Project"].map((k) => <option key={k}>{k}</option>)}</NativeSelect></div>
              <div className="space-y-1.5"><Label>Timezone</Label><NativeSelect className="w-full" value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>{TZ.map((k) => <option key={k}>{k}</option>)}</NativeSelect></div>
            </div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={submit}>Create site</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
