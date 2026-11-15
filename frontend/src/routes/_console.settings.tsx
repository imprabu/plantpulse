import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Lock } from "lucide-react";
import { PageHeader, Panel, meta, td, th } from "@/components/pp";
import { useSession } from "@/lib/session";
import { PROFILES } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/settings")({
  head: () => meta("Settings", "Account details, API access and the SignalProfile catalog."),
  component: Settings,
});

function Settings() {
  const { tenant, can, session, role } = useSession();
  const [pc, setPc] = useState(PROFILES[0]!.code);
  const prof = PROFILES.find((p) => p.code === pc)!;
  const admin = can("account.settings");

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Account">
          {admin ? (
            <dl className="grid grid-cols-[140px_1fr] gap-y-2 p-4 text-sm">
              <dt className="text-muted-foreground">Company</dt><dd>{tenant.companyName}</dd>
              <dt className="text-muted-foreground">Account domain</dt><dd className="font-mono text-xs">{tenant.accountDomain}</dd>
              <dt className="text-muted-foreground">Tenant host</dt><dd className="font-mono text-xs text-primary">{tenant.accountDomain}.plantpulse.app</dd>
              <dt className="text-muted-foreground">Product</dt><dd className="font-mono text-xs">PLANTPULSE</dd>
              <dt className="text-muted-foreground">Plan</dt><dd>Pilot · 4 sites · 50 devices</dd>
            </dl>
          ) : <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Lock className="size-4" />Account settings require <code className="font-mono">account.settings</code> (Account Admin).</p>}
        </Panel>
        <Panel title="Your session">
          <dl className="grid grid-cols-[140px_1fr] gap-y-2 p-4 text-sm">
            <dt className="text-muted-foreground">User</dt><dd>{session.user} · {session.email}</dd>
            <dt className="text-muted-foreground">roleCode</dt><dd className="font-mono text-xs">{role}</dd>
            <dt className="text-muted-foreground">siteScope</dt><dd className="font-mono text-xs">{session.scope}{session.scope === "SELECTED" && ` [${session.siteCodes.join(", ")}]`}</dd>
            <dt className="text-muted-foreground">privileges</dt><dd className="flex flex-wrap gap-1">{session.privileges.map((p) => <span key={p} className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-[10px]">{p}</span>)}</dd>
          </dl>
        </Panel>
        <Panel title="API access" className="lg:col-span-2">
          <div className="grid gap-4 p-4 text-sm md:grid-cols-3">
            <div><div className="font-medium">PlantPulse IAM</div><p className="mt-1 text-muted-foreground">Sites, members, session. Send <code className="font-mono text-xs">Authorization: Bearer &lt;jwt&gt;</code> and/or the <code className="font-mono text-xs">hrsession</code> cookie to <code className="font-mono text-xs">/accounts/*</code>.</p></div>
            <div><div className="font-medium">MessageService</div><p className="mt-1 text-muted-foreground">Devices, catalog and measurements via <code className="font-mono text-xs">/v1/*</code> with the same session token. Mocked in this prototype.</p></div>
            <div><div className="font-medium">Channel APIs</div><p className="mt-1 text-muted-foreground">Service-to-service only. The browser never calls <code className="font-mono text-xs">/channel/**</code>; device private keys are never retained.</p></div>
          </div>
        </Panel>
        <Panel title="SignalProfile catalog" className="lg:col-span-2">
          <div className="grid md:grid-cols-[240px_1fr]">
            <div className="border-b border-border p-2 md:border-r md:border-b-0">
              {PROFILES.map((p) => (
                <button key={p.code} onClick={() => setPc(p.code)} className={cn("w-full rounded-md px-3 py-2 text-left", pc === p.code ? "bg-accent" : "hover:bg-muted/40")}>
                  <div className="font-mono text-xs text-primary">{p.code}</div><div className="text-xs text-muted-foreground">{p.domain}</div>
                </button>
              ))}
            </div>
            <div>
              <div className="border-b border-border px-4 py-3"><div className="font-medium">{prof.name}</div><div className="font-mono text-[11px] text-muted-foreground">v{prof.version} · {prof.params.length} parameters</div></div>
              <div className="overflow-x-auto"><table className="w-full">
                <thead className="border-b border-border"><tr>{["Key", "Label", "Unit", "Warning", "Critical", "Direction"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-border">{prof.params.map((p) => (
                  <tr key={p.key}><td className={cn(td, "font-mono text-xs")}>{p.key}</td><td className={td}>{p.label}</td><td className={cn(td, "font-mono text-xs")}>{p.unit}</td><td className={cn(td, "font-mono text-xs text-warn")}>{p.warn}</td><td className={cn(td, "font-mono text-xs text-crit")}>{p.crit}</td><td className={cn(td, "font-mono text-xs text-muted-foreground")}>{p.dir === "low" ? "≤ low" : "≥ high"}</td></tr>
                ))}</tbody>
              </table></div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
