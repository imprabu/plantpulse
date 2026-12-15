import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Archive, ArrowLeft, CheckCircle2, ChevronRight, Clock, Database, Globe, Landmark, Lock, Pause, Pencil, Play, Plus, Radio, ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NativeSelect, PageHeader, StatusBadge, meta } from "@/components/pp";
import { IntegrationEditor } from "@/components/integrations/IntegrationEditor";
import { DeliveryAudit } from "@/components/integrations/DeliveryAudit";
import { useSession } from "@/lib/session";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { isUnauthorized } from "@/lib/api/http";
import { CONNECTORS, RETENTION_MS, canManage, matches, newIntegration, payloadFor, type Integration, type Delivery } from "@/lib/integrations";

export const Route = createFileRoute("/_console/integrations")({ head: () => meta("Integrations", "Manage Custom REST and CPCB ODAMS outbound connections, source bindings, push policies and delivery health."), component: Integrations });
function Integrations() {
  const { role, sites, scopedDevices, siteFilter, authToken, accountDomain } = useSession();
  const [items, setItems] = useState<Integration[]>([]);
  const [ledger, setLedger] = useState<Delivery[]>([]);
  const [now, setNow] = useState(Date.now);
  const [tab, setTab] = useState("connections"); const [openId, setOpenId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Integration | null>(null);
  const [action, setAction] = useState<{ item: Integration; kind: "halt" | "archive" } | null>(null);
  const [reason, setReason] = useState(""); const [lifecycle, setLifecycle] = useState("ACTIVE");
  const [events, setEvents] = useState<{ time: number; name: string; action: string; by: string; reason: string }[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 10000); return () => clearInterval(timer); }, []);
  const firstSiteCode = sites[0]?.code ?? "";
  useEffect(() => {
    if (!authToken || !accountDomain) {
      setItems([]);
      return;
    }
    plantpulse
      .listIntegrations({ token: authToken, accountDomain })
      .then((rows) => {
        setLoadError(null);
        setItems(
          rows.map((r) => ({
            ...newIntegration((r.type as "CUSTOM_REST" | "PCB_ODAMS") || "CUSTOM_REST", firstSiteCode),
            id: r.id,
            name: r.name,
            type: (r.type as Integration["type"]) || "CUSTOM_REST",
            pushStatus: (r.pushStatus as Integration["pushStatus"]) || "ACTIVE",
            lifecycle: (r.lifecycle as Integration["lifecycle"]) || "ACTIVE",
            endpoint: String((r.config as { url?: string } | undefined)?.url ?? ""),
          })),
        );
      })
      .catch((e) => {
        if (isUnauthorized(e)) return;
        setItems([]);
        setLoadError("Could not load integrations from PlantPulse");
      });
  }, [authToken, accountDomain, firstSiteCode]);
  const siteCodes = sites.map(s => s.code);
  const scope = items.filter(i => scopedDevices.some(d => matches(i, d)) && (siteFilter === "ALL" || i.bindings.length === 0 || i.bindings.some(b => b.siteCode === siteFilter)));
  const visible = scope.filter(i => i.lifecycle === lifecycle);
  const logs = ledger.filter(r => r.t > now - RETENTION_MS && siteCodes.includes(r.siteCode) && scope.some(i => i.id === r.integrationId) && (siteFilter === "ALL" || r.siteCode === siteFilter)).sort((a, b) => b.t - a.t);
  const open = visible.find(i => i.id === openId);
  const ctx = { token: authToken, accountDomain };
  const addEvent = (i: Integration, verb: string, why = "") => setEvents(e => [{ time: Date.now(), name: i.name, action: verb, by: role, reason: why }, ...e]);
  const update = (i: Integration) => setItems(xs => xs.map(x => x.id === i.id ? i : x));
  const manage = (i: Integration) => canManage(i, role, siteCodes);
  const changeState = (i: Integration) => {
    if (i.pushStatus === "ACTIVE") {
      setReason("");
      setAction({ item: i, kind: "halt" });
      return;
    }
    void plantpulse
      .resumeIntegration(i.id, {}, ctx)
      .then((row) => {
        update({ ...i, pushStatus: (row.pushStatus as Integration["pushStatus"]) || "ACTIVE" });
        addEvent(i, "Resumed");
        toast.success("Push resumed for new readings · no automatic CPCB backfill");
      })
      .catch(() => toast.error("Resume failed"));
  };
  const saveIntegration = async (i: Integration) => {
    if (!canManage(i, role, siteCodes)) {
      toast.error("Admin bindings must remain within assigned sites.");
      return;
    }
    if (i.type === "PCB_ODAMS" && !i.id && role !== "ACCOUNT_ADMIN") {
      toast.error("Account Admin must configure initial CPCB credentials.");
      return;
    }
    try {
      if (i.id) {
        update(i);
        addEvent(i, "Updated / credential state saved");
        toast.success("Configuration saved");
      } else {
        const created = await plantpulse.createIntegration(
          {
            name: i.name,
            type: i.type,
            pushMode: i.mode,
            intervalSeconds: i.intervalSeconds,
            config: { url: i.endpoint, method: i.method, auth: i.auth },
          },
          ctx,
        );
        const next = {
          ...i,
          id: created.id,
          pushStatus: (created.pushStatus as Integration["pushStatus"]) || "ACTIVE",
          lifecycle: (created.lifecycle as Integration["lifecycle"]) || "ACTIVE",
        };
        setItems((xs) => [...xs.filter((x) => x.id !== i.id), next]);
        setOpenId(next.id);
        addEvent(next, "Created");
        toast.success("Integration created on PlantPulse");
      }
      setEditor(null);
    } catch {
      toast.error("Could not save integration");
    }
  };
  const confirmAction = async () => {
    if (!action) return;
    try {
      if (action.kind === "halt") {
        const row = await plantpulse.haltIntegration(action.item.id, { reason }, ctx);
        update({
          ...action.item,
          pushStatus: (row.pushStatus as Integration["pushStatus"]) || "HALTED",
          lifecycle: "ACTIVE",
        });
        addEvent(action.item, "Halted", reason);
      } else {
        update({ ...action.item, pushStatus: "HALTED", lifecycle: "ARCHIVED" });
        addEvent(action.item, "Archived", reason);
        setOpenId(null);
      }
      setAction(null);
    } catch {
      toast.error(action.kind === "halt" ? "Halt failed" : "Archive failed");
    }
  };
  const dryRun = (_i: Integration) => {
    toast.message("Test / dry-run lives on telemetry-ingest /v1 — not available until that service is wired.");
  };
  return <>
    <PageHeader title="Integrations" sub="Outbound delivery · Custom REST & CPCB OCEMS"><span className="font-mono text-[10px] text-muted-foreground">PlantPulse config · ledger via ingest later</span><Button size="sm" disabled={role === "USER"} onClick={() => setEditor(newIntegration("CUSTOM_REST", sites[0]?.code ?? ""))}><Plus />Add integration</Button></PageHeader>
    {loadError && <p className="mb-3 text-sm text-crit">{loadError}</p>}
    <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border pb-4 text-xs"><span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-ok" />Ingest & storage continue independently</span><span className="flex items-center gap-2 text-muted-foreground"><ShieldCheck className="size-4" />PlantPulse configuration · telemetry-ingest delivery ledger (empty until that service)</span><span className="ml-auto text-muted-foreground">Live API · no mock seeds</span></div>
    <Tabs value={tab} onValueChange={v => { setTab(v); setOpenId(null); }}><TabsList className="mb-5"><TabsTrigger value="connections">Connections <span className="ml-2 font-mono text-xs">{scope.filter(i => i.lifecycle === "ACTIVE").length}</span></TabsTrigger><TabsTrigger value="deliveries">Delivery ledger</TabsTrigger><TabsTrigger value="activity">Activity</TabsTrigger></TabsList>
      <TabsContent value="connections">{!open ? <>
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{[["Active push", scope.filter(i => i.lifecycle === "ACTIVE" && i.pushStatus === "ACTIVE").length], ["Halted", scope.filter(i => i.lifecycle === "ACTIVE" && i.pushStatus === "HALTED").length], ["Success · 3 days", `${logs.length ? (logs.filter(r => r.status === "SUCCESS").length / logs.length * 100).toFixed(1) : "0.0"}%`], ["Needs attention", logs.filter(r => r.status === "DEAD" || r.status === "FAILED").length]].map(([label, value]) => <div key={label} className="bento-stat"><div className="font-mono text-[10px] uppercase text-muted-foreground">{label}</div><div className="mt-2 font-mono text-3xl tabular-nums">{value}</div></div>)}</div>
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Configured integrations</h2><NativeSelect aria-label="Integration lifecycle" value={lifecycle} onChange={e => setLifecycle(e.target.value)}><option value="ACTIVE">Current</option><option value="ARCHIVED">Archived</option></NativeSelect></div>
        <div className="grid auto-rows-fr gap-4 lg:grid-cols-2">{visible.map(i => { const mine = logs.filter(r => r.integrationId === i.id); const last = mine[0]; const Icon = i.type === "PCB_ODAMS" ? Landmark : Globe; return <article key={i.id} className="bento-tile flex flex-col p-5"><div className="flex items-start gap-3"><div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Icon className="size-5" /></div><div className="min-w-0 flex-1"><h3 className="font-medium">{i.name}</h3><p className="mt-0.5 text-xs text-muted-foreground">{CONNECTORS[i.type].label}</p></div><StatusBadge status={i.lifecycle === "ARCHIVED" ? "ARCHIVED" : i.pushStatus} /></div><p className="mt-4 break-all font-mono text-[11px] text-muted-foreground">{i.endpoint}</p><div className="mt-3 flex flex-wrap gap-2 text-xs"><span className="flex items-center gap-1"><Clock className="size-3 text-muted-foreground" />{schedule(i)}</span><span className="text-muted-foreground">· {i.bindings.length ? i.bindings.map(b => b.siteCode).join(", ") : "All account sites"}</span></div><div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4"><span className="font-mono text-[10px] text-muted-foreground">LAST {last ? new Date(last.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"} · {i.mappings.filter(m => m.enabled).length} MAPPED</span><Button variant="ghost" size="sm" onClick={() => setOpenId(i.id)}>Manage <ChevronRight /></Button></div></article>; })}{!visible.length && <p className="col-span-full py-8 text-sm text-muted-foreground">No {lifecycle === "ARCHIVED" ? "archived " : ""}integrations in the selected site scope.</p>}</div>
        <h2 className="mt-8 mb-3 text-sm font-semibold">Connector catalog</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{(["CUSTOM_REST", "PCB_ODAMS"] as const).map(type => { const Icon = type === "PCB_ODAMS" ? Landmark : Globe; return <article key={type} className="bento-tile flex flex-col p-4"><Icon className="size-5 text-primary" /><h3 className="mt-3 text-sm font-medium">{CONNECTORS[type].label}</h3><p className="mt-1 flex-1 text-xs text-muted-foreground">{CONNECTORS[type].subtitle}</p><Button size="sm" variant="outline" className="mt-4" disabled={role === "USER" || (type === "PCB_ODAMS" && role !== "ACCOUNT_ADMIN")} onClick={() => setEditor(newIntegration(type, sites[0]?.code ?? ""))}><Plus />Configure</Button></article>; })}{[["MQTT Forwarder", Radio], ["SCADA / Historian", Database]].map(([label, Icon]) => { const I = Icon as typeof Radio; return <article key={String(label)} className="bento-tile border-dashed bg-muted/30 p-4 text-muted-foreground"><I className="size-5" /><h3 className="mt-3 text-sm font-medium">{String(label)}</h3><p className="mt-1 font-mono text-[10px]">PLANNED · NOT AVAILABLE IN V1</p></article>; })}</div>
      </> : <>
        <div className="mb-5 flex flex-wrap items-center gap-2"><Button variant="ghost" size="sm" onClick={() => setOpenId(null)}><ArrowLeft />All integrations</Button><h2 className="text-lg font-semibold">{open.name}</h2><StatusBadge status={open.lifecycle === "ARCHIVED" ? "ARCHIVED" : open.pushStatus} /><div className="ml-auto flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={!manage(open) || open.lifecycle === "ARCHIVED"} onClick={() => setEditor(open)}><Pencil />Edit configuration</Button><Button variant="outline" size="sm" disabled={!manage(open) || open.lifecycle === "ARCHIVED"} onClick={() => dryRun(open)}><Zap />Test connection</Button><Button size="sm" variant={open.pushStatus === "ACTIVE" ? "secondary" : "default"} disabled={!manage(open) || open.lifecycle === "ARCHIVED"} onClick={() => changeState(open)}>{open.pushStatus === "ACTIVE" ? <Pause /> : <Play />}{open.pushStatus === "ACTIVE" ? "Halt push" : "Resume push"}</Button></div></div>
        {open.pushStatus === "HALTED" && <div className="mb-5 flex items-start gap-3 border-l-2 border-warn bg-warn/10 p-3 text-sm"><Pause className="size-4 shrink-0 text-warn" /><p><strong>Pushing paused.</strong> Configuration and credentials retained. Ingest continues. Changes take effect after the 30–60-second cache refresh; resume applies to new readings.</p></div>}
        {!manage(open) && <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground"><Lock className="size-4" />View only · management requires an assigned-site Admin or Account Admin.</p>}
        <div className="grid gap-6 border-y border-border py-5 lg:grid-cols-2"><section><h3 className="mb-3 text-sm font-semibold">Connection & policy</h3><dl className="grid grid-cols-[115px_minmax(0,1fr)] gap-y-3 text-sm"><dt className="text-muted-foreground">Connector</dt><dd>{CONNECTORS[open.type].label}</dd><dt className="text-muted-foreground">Endpoint</dt><dd className="break-all font-mono text-xs">{open.endpoint}</dd><dt className="text-muted-foreground">Method / auth</dt><dd>{open.type === "PCB_ODAMS" ? "POST · ODAMS signature + encrypted body" : `${open.method} · ${open.auth}`}</dd><dt className="text-muted-foreground">Schedule</dt><dd>{schedule(open)}</dd><dt className="text-muted-foreground">Credentials</dt><dd className="font-mono text-xs">{open.credentialSet ? "•••••• configured" : "Not configured"}{open.type === "PCB_ODAMS" && ` · RSA key ${open.publicKeySet ? "configured" : "missing"}`}</dd><dt className="text-muted-foreground">Retries</dt><dd>{open.retryMax} max · timeout {open.timeoutMs} ms</dd>{open.type === "PCB_ODAMS" && <><dt className="text-muted-foreground">Station / IoT</dt><dd className="break-all font-mono text-xs">{open.stationId} / {open.iotDeviceId}</dd></>}</dl></section><section><h3 className="mb-3 text-sm font-semibold">Source bindings & mappings</h3><div className="space-y-2 text-xs">{open.bindings.length ? open.bindings.filter(b => siteCodes.includes(b.siteCode)).map(b => <p key={b.siteCode}><span className="font-mono text-primary">{b.siteCode}</span> · {b.deviceIds.length ? b.deviceIds.map(id => scopedDevices.find(d => d.id === id)?.name ?? id).join(", ") : "All devices at site"}</p>) : <p>All account sites and devices</p>}</div><div className="mt-4 divide-y divide-border">{open.mappings.filter(m => m.enabled).map(m => <div key={`${m.profile}-${m.source}`} className="flex flex-wrap justify-between gap-2 py-2 font-mono text-xs"><span>{m.source} <span className="text-muted-foreground">→</span> {m.target}</span><span className="text-muted-foreground">{m.unit} · flag {m.flag}</span></div>)}</div></section></div>
        <section className="mt-6"><div className="mb-3 flex flex-wrap justify-between gap-2"><h3 className="text-sm font-semibold">{open.type === "PCB_ODAMS" ? "Decoded ODAMS payload preview" : "MEASUREMENTS_JSON_V1 · payload preview"}</h3><Button size="sm" variant="ghost" onClick={() => { setTab("deliveries"); setOpenId(null); }}>Inspect delivery ledger <ChevronRight /></Button></div>{open.type === "PCB_ODAMS" && <p className="mb-3 text-xs text-muted-foreground">MessageService encrypts the body with AES-ECB / SHA-256(token) and generates an RSA-OAEP-SHA256 signature. Secrets and signatures are omitted here.</p>}<pre className="max-h-80 overflow-auto border border-border bg-muted/40 p-4 font-mono text-xs">{JSON.stringify(scopedDevices.filter(d => matches(open, d) && open.mappings.some(m => m.enabled && m.profile === d.profile)).map(d => payloadFor(open, d, now)), null, 2)}</pre></section>
        <div className="mt-6 flex justify-end"><Button variant="ghost" size="sm" disabled={!manage(open) || open.lifecycle === "ARCHIVED"} onClick={() => { setReason(""); setAction({ item: open, kind: "archive" }); }}><Archive />Archive integration</Button></div>
      </>}</TabsContent>
      <TabsContent value="deliveries"><DeliveryAudit rows={logs} items={scope} sites={siteCodes} /></TabsContent>
      <TabsContent value="activity"><h2 className="mb-4 text-sm font-semibold">Configuration audit · this session</h2><div className="divide-y divide-border">{events.filter(e => scope.some(i => i.name === e.name)).map((e, n) => <div key={n} className="grid gap-2 py-4 text-sm sm:grid-cols-[150px_1fr]"><span className="font-mono text-xs text-muted-foreground">{new Date(e.time).toLocaleString()}</span><div><strong>{e.action}</strong> · {e.name}<p className="mt-1 text-xs text-muted-foreground">{e.by}{e.reason && ` · ${e.reason}`}</p></div></div>)}{!events.length && <p className="py-8 text-sm text-muted-foreground">No configuration changes this session.</p>}</div></TabsContent>
    </Tabs>
    {editor && <IntegrationEditor key={`${editor.id}-${editor.type}`} initial={editor} sites={sites} devices={scopedDevices} pcbCredentials={role === "ACCOUNT_ADMIN"} onClose={() => setEditor(null)} onSave={(i) => { void saveIntegration(i); }} />}
    {action && <Dialog open onOpenChange={o => { if (!o) setAction(null); }}><DialogContent><DialogHeader><DialogTitle>{action.kind === "halt" ? "Halt outbound push?" : "Archive integration?"}</DialogTitle><DialogDescription>{action.kind === "halt" ? "Push pauses after the cache refresh. Ingest and storage continue; credentials and mappings remain intact." : "Stops outbound delivery and keeps the configuration and existing delivery attempts for audit."}</DialogDescription></DialogHeader><Input aria-label="Reason" placeholder="Reason (optional)" value={reason} onChange={e => setReason(e.target.value)} /><DialogFooter><Button variant="outline" onClick={() => setAction(null)}>Cancel</Button><Button variant={action.kind === "archive" ? "destructive" : "default"} onClick={() => { void confirmAction(); }}>{action.kind === "halt" ? "Confirm halt" : "Confirm archive"}</Button></DialogFooter></DialogContent></Dialog>}
  </>;
}
function schedule(i: Integration) { return i.type === "PCB_ODAMS" ? i.calibration ? "30 sec · calibration" : "15 min · IST slots" : i.mode === "ON_EVERY_ACCEPTED" ? "Every accepted reading" : `${i.intervalSeconds} sec interval`; }
