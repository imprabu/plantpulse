import { useState } from "react";
import { Globe, Landmark, Lock, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect, td, th } from "@/components/pp";
import { PROFILES, type Device, type Site } from "@/lib/mock";
import { CONNECTORS, defaultMappings, newIntegration, validateIntegration, type Integration, type Mapping } from "@/lib/integrations";
import { useSession } from "@/lib/session";

export function IntegrationEditor({ initial, sites, devices, pcbCredentials, onClose, onSave }: { initial: Integration; sites: Site[]; devices: Device[]; pcbCredentials: boolean; onClose: () => void; onSave: (i: Integration) => void }) {
  const { t } = useSession();
  const [v, setV] = useState(initial);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);
  const [secret, setSecret] = useState("");
  const [pem, setPem] = useState("");
  const set = (p: Partial<Integration>) => setV(x => ({ ...x, ...p }));
  const pcb = v.type === "PCB_ODAMS";
  const credentialEditable = !pcb || pcbCredentials;
  const profiles = PROFILES.filter(p => devices.some(d => d.profile === p.code && (v.bindings.length === 0 || v.bindings.some(b => b.siteCode === d.siteCode && (!b.deviceIds.length || b.deviceIds.includes(d.id))))));
  const mapChange = (idx: number, p: Partial<Mapping>) => set({ mappings: v.mappings.map((m, n) => n === idx ? { ...m, ...p } : m) });
  const save = () => {
    if (pem && !/^-----BEGIN (RSA )?PUBLIC KEY-----[\s\S]+-----END (RSA )?PUBLIC KEY-----\s*$/.test(pem.trim())) return setError("Enter a PEM-formatted RSA public key, not a private key.");
    const next = { ...v, credentialSet: v.credentialSet || !!secret.trim(), publicKeySet: v.publicKeySet || !!pem.trim() };
    const err = validateIntegration(next, devices);
    if (err) return setError(err);
    setSecret(""); setPem(""); onSave(next);
  };
  return <Dialog open onOpenChange={o => { if (!o) onClose(); }}><DialogContent className="max-h-[92vh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto">
    <DialogHeader><DialogTitle>{v.id ? "Edit integration" : "Add integration"}</DialogTitle><DialogDescription>{CONNECTORS[v.type].label} · {v.id ? v.name : "New outbound target"}</DialogDescription></DialogHeader>
    {!v.id && <div className="flex flex-wrap gap-2">{(["CUSTOM_REST", "PCB_ODAMS"] as const).map(type => <Button key={type} variant={type === v.type ? "secondary" : "outline"} size="sm" onClick={() => { setV({ ...newIntegration(type, sites[0]?.code ?? ""), name: v.name }); setSecret(""); setPem(""); setError(""); }}>{type === "PCB_ODAMS" ? <Landmark /> : <Globe />}{CONNECTORS[type].label}</Button>)}</div>}
    <div className="flex flex-wrap border-b border-border">{["Connection", "Bindings & mappings", "Delivery policy"].map((s, idx) => <Button key={s} size="sm" variant="ghost" className={step === idx ? "border-b-2 border-primary rounded-none text-primary" : "rounded-none text-muted-foreground"} onClick={() => setStep(idx)}>{idx + 1}. {s}</Button>)}</div>
    {step === 0 && <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Target name" wide><Input aria-label="Target name" value={v.name} onChange={e => set({ name: e.target.value })} /></Field>
      <Field label={pcb ? "CPCB endpoint URL" : "Endpoint URL"} wide><Input aria-label="Endpoint URL" className="font-mono text-xs" value={v.endpoint} onChange={e => set({ endpoint: e.target.value })} /></Field>
      {pcb ? <>
        <Field label="Station ID"><Input aria-label="Station ID" value={v.stationId} onChange={e => set({ stationId: e.target.value })} /></Field>
        <Field label="IoT device ID · X-Device-Id"><Input aria-label="IoT device ID" value={v.iotDeviceId} onChange={e => set({ iotDeviceId: e.target.value })} /></Field>
        <Field label="Latitude (optional)"><Input type="number" min={-90} max={90} value={v.latitude} onChange={e => set({ latitude: e.target.value })} /></Field>
        <Field label="Longitude (optional)"><Input type="number" min={-180} max={180} value={v.longitude} onChange={e => set({ longitude: e.target.value })} /></Field>
        <div className="sm:col-span-2 border-l-2 border-primary bg-primary/5 p-3 text-xs text-muted-foreground">CPCB registration and datalogger activation must already be complete. Use the station, IoT device and token IDs issued by CPCB. One IoT ID belongs to one station. <a href="https://cems.cpcb.gov.in/#/p/login" target="_blank" rel="noreferrer" className="text-primary underline">OCEMS portal</a></div>
      </> : <>
        <Field label="HTTP method"><NativeSelect aria-label="HTTP method" className="w-full" value={v.method} onChange={e => set({ method: e.target.value as Integration["method"] })}><option>POST</option><option>PUT</option></NativeSelect></Field>
        <Field label="Authentication"><NativeSelect aria-label="Authentication" className="w-full" value={v.auth} onChange={e => { set({ auth: e.target.value as Integration["auth"], credentialSet: false }); setSecret(""); }}><option value="NONE">None</option><option value="BEARER">Static Bearer token</option><option value="API_KEY">API key header</option><option value="BASIC">Basic authentication</option></NativeSelect></Field>
        {v.auth === "API_KEY" && <Field label="API key header"><Input aria-label="API key header" value={v.apiKeyHeader} onChange={e => set({ apiKeyHeader: e.target.value })} /></Field>}
        {v.auth === "BASIC" && <Field label="Username"><Input aria-label="Username" value={v.username} onChange={e => set({ username: e.target.value })} /></Field>}
        <Field label="Custom headers · non-secret JSON" wide><Textarea aria-label="Custom headers" className="font-mono text-xs" value={v.headers} onChange={e => set({ headers: e.target.value })} /></Field>
      </>}
      {(pcb || v.auth !== "NONE") && <Field label={pcb ? "Token ID · write-only" : v.auth === "BASIC" ? "Password · write-only" : "Credential · write-only"} wide><Input aria-label={pcb ? "Token ID" : "Credential"} type="password" autoComplete="new-password" disabled={!credentialEditable} value={secret} placeholder={v.credentialSet ? "Configured · leave blank to keep, enter to replace" : "Enter credential"} onChange={e => setSecret(e.target.value)} /></Field>}
      {pcb && <Field label="Industry RSA public key · PEM · write-only" wide><Textarea aria-label="Industry RSA public key" value={pem} disabled={!credentialEditable} className="font-mono text-xs" placeholder={v.publicKeySet ? "Configured · leave blank to keep, paste PEM to replace" : "-----BEGIN PUBLIC KEY-----"} onChange={e => setPem(e.target.value)} /></Field>}
      {pcb && !pcbCredentials && <p className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-2"><Lock className="size-3" />CPCB credentials can only be replaced by Account Admin.</p>}
      <p className="text-xs text-muted-foreground sm:col-span-2">Prototype: credential values are discarded on save. Only their configured state is retained in this session.</p>
    </div>}
    {step === 1 && <div className="space-y-5">
      <section><h3 className="mb-2 text-sm font-medium">{t("{group} & {device.lower} bindings")}</h3>
        {!pcb && <label className="mb-3 flex items-center gap-2 text-sm"><Checkbox aria-label={t("All account {groups.lower}")} checked={!v.bindings.length} onCheckedChange={checked => set({ bindings: checked ? [] : [{ siteCode: sites[0]?.code ?? "", deviceIds: [] }] })} />{t("All account {groups.lower}")}</label>}
        <div className="divide-y divide-border">{sites.map(s => { const binding = v.bindings.find(b => b.siteCode === s.code); return <div key={s.code} className="py-3"><label className="flex items-center gap-2 text-sm"><Checkbox aria-label={`Bind ${s.code}`} checked={!!binding} onCheckedChange={checked => set({ bindings: checked ? pcb ? [{ siteCode: s.code, deviceIds: [] }] : [...v.bindings, { siteCode: s.code, deviceIds: [] }] : v.bindings.filter(b => b.siteCode !== s.code) })} /><span className="font-mono text-xs text-primary">{s.code}</span>{s.name}</label>{binding && <div className="mt-2 ml-6 space-y-2"><label className="flex items-center gap-2 text-xs"><Checkbox aria-label={t(`All {devices.lower} at ${s.code}`)} checked={!binding.deviceIds.length} onCheckedChange={checked => set({ bindings: v.bindings.map(b => b.siteCode === s.code ? { ...b, deviceIds: checked ? [] : devices.filter(d => d.siteCode === s.code).map(d => d.id) } : b) })} />{t("All {devices.lower} at this {group.lower}")}</label><div className="flex flex-wrap gap-x-4 gap-y-2">{devices.filter(d => d.siteCode === s.code).map(d => <label key={d.id} className="flex items-center gap-2 text-xs"><Checkbox aria-label={`Bind ${d.name}`} checked={binding.deviceIds.includes(d.id)} onCheckedChange={checked => set({ bindings: v.bindings.map(b => b.siteCode === s.code ? { ...b, deviceIds: checked ? [...b.deviceIds, d.id] : b.deviceIds.filter(id => id !== d.id) } : b) })} />{d.name}</label>)}</div></div>}</div>; })}</div>
      </section>
      <section><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-medium">Parameter mappings</h3><div className="flex flex-wrap gap-1">{profiles.map(p => <Button key={p.code} variant="outline" size="sm" disabled={v.mappings.some(m => m.profile === p.code)} onClick={() => set({ mappings: [...v.mappings, ...defaultMappings(p.code, pcb)] })}><Plus />{p.code}</Button>)}</div></div><div className="overflow-x-auto"><table className="w-full"><thead className="border-y border-border"><tr>{["Use", "Source / profile", "Target code", "Target unit", "Flag"].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{v.mappings.map((m, idx) => <tr key={`${m.profile}-${m.source}`}><td className={td}><Checkbox aria-label={`Enable ${m.source}`} checked={m.enabled} onCheckedChange={c => mapChange(idx, { enabled: !!c })} /></td><td className={td}><div className="font-mono text-xs">{m.source}</div><div className="text-[10px] text-muted-foreground">{m.profile}</div></td><td className={td}>{pcb ? <NativeSelect aria-label={`Target ${m.source}`} className="w-28" value={m.target} onChange={e => mapChange(idx, { target: e.target.value })}><option value={m.target}>{m.target}</option>{["cod", "bod", "tss", "ph"].filter(k => k !== m.target).map(k => <option key={k}>{k}</option>)}</NativeSelect> : <Input aria-label={`Target ${m.source}`} className="h-8 min-w-28 font-mono text-xs" value={m.target} onChange={e => mapChange(idx, { target: e.target.value })} />}</td><td className={td}><Input aria-label={`Unit ${m.source}`} className="h-8 w-24 font-mono text-xs" value={m.unit} onChange={e => mapChange(idx, { unit: e.target.value })} /></td><td className={td}><NativeSelect aria-label={`Flag ${m.source}`} value={m.flag} onChange={e => mapChange(idx, { flag: e.target.value as Mapping["flag"] })}>{["U", "C", "Z", "M"].map(f => <option key={f}>{f}</option>)}</NativeSelect></td></tr>)}</tbody></table>{!v.mappings.length && <p className="py-5 text-sm text-muted-foreground">No mapped profiles.</p>}</div></section>
    </div>}
    {step === 2 && <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Push mode" wide>{pcb ? <div className="border-l-2 border-primary bg-primary/5 p-3 text-sm">PCB_15MIN · Asia/Kolkata · 00 / 15 / 30 / 45 minutes</div> : <NativeSelect aria-label="Push mode" className="w-full" value={v.mode} onChange={e => set({ mode: e.target.value as Integration["mode"] })}><option value="ON_EVERY_ACCEPTED">Every accepted reading</option><option value="INTERVAL">Scheduled interval</option></NativeSelect>}</Field>
      {!pcb && v.mode === "INTERVAL" && <Field label="Interval (seconds)"><Input aria-label="Interval seconds" type="number" min={30} value={v.intervalSeconds} onChange={e => set({ intervalSeconds: Number(e.target.value) })} /></Field>}
      {pcb && <><label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox aria-label="Calibration mode" checked={v.calibration} onCheckedChange={c => set({ calibration: !!c })} />Calibration · 30-second cadence (CPCB scheduled only)</label><p className="text-xs text-muted-foreground sm:col-span-2">Calibration requires C or Z mapping flags. Normal mode uses 15-minute slots. Epoch milliseconds, no future timestamps, maximum age 7 days. Resume does not backfill CPCB readings.</p></>}
      <Field label="Timeout (ms)"><Input aria-label="Timeout" type="number" min={100} value={v.timeoutMs} onChange={e => set({ timeoutMs: Number(e.target.value) })} /></Field>
      <Field label="Maximum retries"><Input aria-label="Maximum retries" type="number" min={0} max={10} value={v.retryMax} onChange={e => set({ retryMax: Number(e.target.value) })} /></Field>
      <p className="text-xs text-muted-foreground sm:col-span-2">TLS verification on · 429 / 5xx / timeout retry with backoff · other 4xx fail without retry.</p>
    </div>}
    {error && <p role="alert" className="text-sm text-crit">{error}</p>}
    <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button>{step < 2 && <Button variant="secondary" onClick={() => setStep(step + 1)}>Continue</Button>}<Button onClick={save}><Save />{v.id ? "Save changes" : "Create integration"}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) { return <div className={wide ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}><Label>{label}</Label>{children}</div>; }
