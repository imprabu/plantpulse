import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useEffect, useState } from "react";
import { AlertTriangle, Check, ChevronRight, Copy, CornerDownRight, Download, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Gate, NativeSelect, PageHeader, Panel, StatusBadge, TypeBadge, meta, td, th } from "@/components/pp";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useSession } from "@/lib/session";
import { PROFILES, fmtSeen, type Device, type DeviceType } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/devices")({
  head: () => meta("Devices", "Multi-type device inventory with hierarchy and provisioning."),
  component: Devices,
});

function Devices() {
  const { devices, can } = useSession();
  const [view, setView] = useState<"tree" | "flat">("tree");
  const [type, setType] = useState<"ALL" | DeviceType>("ALL");
  const [open, setOpen] = useState(false);
  const list = devices.filter((d) => type === "ALL" || d.type === type);
  const roots = view === "tree" ? list.filter((d) => !d.parentId || !list.some((p) => p.id === d.parentId)) : list;

  const row = (d: Device, child = false) => (
    <tr key={d.id} className="hover:bg-muted/40">
      <td className={td}><div className={cn("flex items-center gap-2", child && "pl-5")}>{child && <CornerDownRight className="size-3.5 text-muted-foreground" />}<div><div className="font-medium">{d.name}</div><div className="text-xs text-muted-foreground">{d.model}</div></div></div></td>
      <td className={td}><TypeBadge type={d.type} /></td>
      <td className={cn(td, "font-mono text-xs text-primary")}>{d.siteCode}</td>
      <td className={cn(td, "font-mono text-xs")}>{d.profile}</td>
      <td className={cn(td, "font-mono text-xs text-muted-foreground")}>{d.protocol ? `${d.protocol} @${d.address}` : "MQTT/TLS"}</td>
      <td className={cn(td, "font-mono text-xs text-muted-foreground")}>{fmtSeen(d.lastSeenMin)}</td>
      <td className={td}><StatusBadge status={d.status} /></td>
    </tr>
  );

  return (
    <>
      <PageHeader title="Devices" sub="Gateways, servers, harnesses, analysers — anything that sends signals.">
        <Gate ok={can("device.provision")} priv="device.provision"><Button size="sm" onClick={() => setOpen(true)}><Plus className="size-4" />Provision device</Button></Gate>
      </PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-border p-0.5 text-xs">
          {(["tree", "flat"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cn("rounded px-2.5 py-1", view === v ? "bg-accent text-foreground" : "text-muted-foreground")}>{v === "tree" ? "Hierarchy" : "Flat"}</button>)}
        </div>
        <div className="flex flex-wrap gap-1">
          {(["ALL", "GATEWAY", "ANALYSER", "SERVER", "HARNESS"] as const).map((t) => <button key={t} onClick={() => setType(t)} className={cn("rounded-sm border px-2 py-1 font-mono text-[10px] tracking-wider", type === t ? "border-primary text-primary" : "border-border text-muted-foreground")}>{t}</button>)}
        </div>
        <span className="ml-auto font-mono text-xs text-muted-foreground">{list.length} devices</span>
      </div>
      <Panel>
        <div className="overflow-x-auto"><table className="w-full">
          <thead className="border-b border-border"><tr>{["Device", "Type", "Site", "Profile", "Link", "Last seen", "Status"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {roots.map((d) => <Fragment key={d.id}>{row(d)}{view === "tree" && list.filter((c) => c.parentId === d.id).map((c) => row(c, true))}</Fragment>)}
            {list.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-sm text-muted-foreground">No devices in this scope yet.</td></tr>}
          </tbody>
        </table></div>
      </Panel>
      {open && <ProvisionWizard onClose={() => setOpen(false)} />}
    </>
  );
}

const STEPS = ["Target", "Credentials", "Bind children", "Verify"];
type Child = { name: string; protocol: string; address: string; profile: string };

function ProvisionWizard({ onClose }: { onClose: () => void }) {
  const { sites, addDevices, scopedDevices } = useSession();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ siteCode: sites[0]?.code ?? "", type: "GATEWAY" as DeviceType, name: "", model: "Teltonika TRB142" });
  const [token, setToken] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  const [children, setChildren] = useState<Child[]>([{ name: "UV500-NEW-01", protocol: "Modbus RTU", address: "1", profile: "uv500-v1" }]);
  const [hs, setHs] = useState(0);
  const [err, setErr] = useState("");
  const defaultProfile = f.type === "GATEWAY" ? "trb142-v1" : f.type === "SERVER" ? "host-metrics-v1" : f.type === "HARNESS" ? "harness-io-v1" : "uv500-v1";

  useEffect(() => {
    if (step !== 3) return;
    setHs(0);
    const ts = [1, 2, 3, 4].map((i) => setTimeout(() => setHs(i), i * 700));
    return () => ts.forEach(clearTimeout);
  }, [step]);

  const next = () => {
    setErr("");
    if (step === 0) {
      if (!f.name.trim()) return setErr("Device name is required");
      const a = new Uint8Array(24); crypto.getRandomValues(a);
      setToken("ppd_" + Array.from(a, (b) => b.toString(16).padStart(2, "0")).join(""));
    }
    if (step === 1) { if (!ack) return setErr("Confirm you stored the credentials"); setToken(null); /* zero retention */ if (f.type !== "GATEWAY") return setStep(3); }
    if (step === 2) {
      const addrs = children.map((c) => c.protocol + c.address);
      if (children.some((c) => !c.name.trim() || !c.address.trim())) return setErr("Each child needs a name and address");
      if (new Set(addrs).size !== addrs.length) return setErr("Duplicate protocol/address binding");
    }
    setStep(step + 1);
  };

  const finish = () => {
    const id = "dev-" + (scopedDevices.length + Date.now() % 10000);
    addDevices([
      { id, name: f.name, model: f.model, type: f.type, siteCode: f.siteCode, profile: defaultProfile, status: "ACTIVE", lastSeenMin: 0.1 },
      ...(f.type === "GATEWAY" ? children.map((c, i) => ({ id: `${id}-c${i}`, name: c.name, model: "Horiba UV500", type: "ANALYSER" as DeviceType, siteCode: f.siteCode, parentId: id, profile: c.profile, status: "ACTIVE" as const, lastSeenMin: 0.1, address: c.address, protocol: c.protocol })) : []),
    ]);
    toast.success(`${f.name} provisioned and reporting`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader><DialogTitle>Provision device</DialogTitle></DialogHeader>
        <ol className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-1">
              <span className={cn("rounded-sm px-1.5 py-0.5", i === step ? "bg-primary text-primary-foreground" : i < step ? "text-ok" : "text-muted-foreground")}>{i < step ? "✓" : i + 1} {s}</span>
              {i < 3 && <ChevronRight className="size-3 text-muted-foreground" />}
            </li>
          ))}
        </ol>

        <div className="min-h-64 py-2">
          {step === 0 && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Target site</Label><NativeSelect className="w-full" value={f.siteCode} onChange={(e) => setF({ ...f, siteCode: e.target.value })}>{sites.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}</NativeSelect></div>
              <div className="space-y-1.5"><Label>Device type</Label><NativeSelect className="w-full" value={f.type} onChange={(e) => { const t = e.target.value as DeviceType; setF({ ...f, type: t, model: { GATEWAY: "Teltonika TRB142", SERVER: "Dell PowerEdge R650", HARNESS: "NI PXIe-1082", ANALYSER: "Horiba UV500" }[t] }); }}>{["GATEWAY", "SERVER", "HARNESS", "ANALYSER"].map((t) => <option key={t}>{t}</option>)}</NativeSelect></div>
              <div className="space-y-1.5"><Label>Device name</Label><Input className="font-mono" placeholder="TRB142-WF-02" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Model</Label><Input value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /></div>
              <p className="col-span-2 font-mono text-[11px] text-muted-foreground">Signal profile: {defaultProfile}{f.type === "GATEWAY" && " · child analysers bound in step 3"}</p>
            </div>
          )}
          {step === 1 && token && (
            <div className="space-y-3">
              <div className="flex gap-2 rounded-md border border-crit/50 bg-crit/10 p-3 text-sm">
                <AlertTriangle className="size-4 shrink-0 text-crit" />
                <div><b>Shown once. Zero retention.</b> PlantPulse does not store this private key or token. Copy or download now — closing this step discards it permanently.</div>
              </div>
              <Label>Device token</Label>
              <div className="flex gap-2"><code className="flex-1 truncate rounded-md border border-border bg-muted px-3 py-2 font-mono text-xs">{token}</code>
                <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(token); toast.success("Token copied"); }}><Copy className="size-4" />Copy</Button></div>
              <Button variant="outline" size="sm" onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([`# ${f.name} cert bundle\nDEVICE_TOKEN=${token}\n-----BEGIN PRIVATE KEY-----\n(mock)\n-----END PRIVATE KEY-----\n-----BEGIN CERTIFICATE-----\n(mock)\n-----END CERTIFICATE-----\n`], { type: "application/x-pem-file" }));
                a.download = `${f.name}-bundle.pem`; a.click();
              }}><Download className="size-4" />Download cert bundle (.pem)</Button>
              <label className="flex items-center gap-2 pt-2 text-sm"><Checkbox checked={ack} onCheckedChange={(v) => setAck(!!v)} />I have stored the credentials securely</label>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Bind field devices behind <b className="text-foreground">{f.name}</b>.</p>
              <div className="grid grid-cols-[1.4fr_1fr_0.6fr_1fr_auto] gap-2 font-mono text-[10px] uppercase text-muted-foreground"><span>Name</span><span>Protocol</span><span>Addr</span><span>Profile</span><span /></div>
              {children.map((c, i) => {
                const upd = (p: Partial<Child>) => setChildren(children.map((x, j) => (j === i ? { ...x, ...p } : x)));
                return (
                  <div key={i} className="grid grid-cols-[1.4fr_1fr_0.6fr_1fr_auto] gap-2">
                    <Input className="h-9 font-mono text-xs" value={c.name} onChange={(e) => upd({ name: e.target.value })} />
                    <NativeSelect value={c.protocol} onChange={(e) => upd({ protocol: e.target.value })}><option>Modbus RTU</option><option>Modbus TCP</option></NativeSelect>
                    <Input className="h-9 font-mono text-xs" value={c.address} placeholder={c.protocol === "Modbus TCP" ? "10.0.0.5:502" : "1"} onChange={(e) => upd({ address: e.target.value })} />
                    <NativeSelect value={c.profile} onChange={(e) => upd({ profile: e.target.value })}>{PROFILES.filter((p) => p.code !== "trb142-v1").map((p) => <option key={p.code}>{p.code}</option>)}</NativeSelect>
                    <Button variant="ghost" size="icon" onClick={() => setChildren(children.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
                  </div>
                );
              })}
              <Button variant="outline" size="sm" onClick={() => setChildren([...children, { name: `UV500-NEW-0${children.length + 1}`, protocol: "Modbus RTU", address: String(children.length + 1), profile: "uv500-v1" }])}><Plus className="size-4" />Add child</Button>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-2 font-mono text-sm">
              {["MQTT/TLS connect with device cert", "Birth message received", f.type === "GATEWAY" ? `Children polled (${children.length})` : "Profile catalog matched", "First telemetry frame validated"].map((l, i) => (
                <div key={l} className="flex items-center gap-2">{hs > i ? <Check className="size-4 text-ok" /> : hs === i ? <Loader2 className="size-4 animate-spin text-primary" /> : <span className="size-4" />}<span className={hs > i ? "" : "text-muted-foreground"}>{l}</span></div>
              ))}
              {hs >= 4 && <div className="mt-4 rounded-md border border-ok/40 bg-ok/10 p-3 text-ok">Handshake complete · device ACTIVE</div>}
            </div>
          )}
        </div>
        {err && <p className="text-sm text-crit">{err}</p>}
        <div className="flex justify-between border-t border-border pt-4">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {step < 3 ? <Button onClick={next}>{step === 0 ? "Generate credentials" : "Continue"}</Button> : <Button disabled={hs < 4} onClick={finish}>Finish</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
