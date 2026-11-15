import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Gate, NativeSelect, PageHeader, Panel, StatusBadge, meta, td, th } from "@/components/pp";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/lib/session";
import { ROLES, type RoleCode } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console/members")({
  head: () => meta("Members", "Team directory with roles and site scopes; invite new members."),
  component: Members,
});

function Members() {
  const { members, can, sites, addMember } = useSession();
  const [open, setOpen] = useState(false);
  const invitable: RoleCode[] = can("member.invite.admin") ? ["ADMIN", "USER"] : ["USER"];
  const [f, setF] = useState({ name: "", email: "", role: invitable[invitable.length - 1]!, siteCodes: [] as string[] });
  const [err, setErr] = useState<Record<string, string>>({});

  const openInvite = () => { setF({ name: "", email: "", role: invitable[invitable.length - 1]!, siteCodes: [] }); setErr({}); setOpen(true); };
  const submit = () => {
    const d: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(f.email)) d["emailAddress"] = "Enter a valid email address";
    if (members.some((m) => m.email === f.email)) d["emailAddress"] = "Member already exists";
    if (!f.siteCodes.length) d["siteIds"] = "error.site.required — select at least one site";
    setErr(d);
    if (Object.keys(d).length) return;
    addMember({ id: "m" + Date.now(), name: f.name || f.email.split("@")[0]!, email: f.email, role: f.role, siteCodes: f.siteCodes, status: "INVITED" });
    toast.success(`Invitation sent to ${f.email}`);
    setOpen(false);
  };

  return (
    <>
      <PageHeader title="Members" sub="Admins and Users are always scoped to selected sites.">
        <Gate ok={can("member.invite")} priv="member.invite"><Button size="sm" onClick={openInvite}><UserPlus className="size-4" />Invite member</Button></Gate>
      </PageHeader>
      <Panel>
        <div className="overflow-x-auto"><table className="w-full">
          <thead className="border-b border-border"><tr>{["Member", "Role", "Site scope", "Status"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {members.map((m) => (
              <tr key={m.id} className="hover:bg-muted/40">
                <td className={td}><div className="font-medium">{m.name}</div><div className="text-xs text-muted-foreground">{m.email}</div></td>
                <td className={td}><span className="font-mono text-xs">{m.role}</span></td>
                <td className={td}>{m.siteCodes === "ALL" ? <span className="font-mono text-xs text-primary">ALL_SITES</span> : <div className="flex flex-wrap gap-1">{m.siteCodes.map((c) => <span key={c} className="rounded-sm border border-border px-1.5 py-0.5 font-mono text-[10px]">{c}</span>)}</div>}</td>
                <td className={td}><StatusBadge status={m.status} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Panel>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Invite member</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Name</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Role</Label><NativeSelect className="w-full" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as RoleCode })}>{invitable.map((r) => <option key={r} value={r}>{ROLES[r].name}</option>)}</NativeSelect></div>
            </div>
            <div className="space-y-1.5"><Label>Email</Label><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />{err["emailAddress"] && <p className="text-xs text-crit">{err["emailAddress"]}</p>}</div>
            <div className="space-y-1.5">
              <Label>Sites <span className="text-crit">*</span></Label>
              <div className={cn("max-h-44 space-y-1 overflow-auto rounded-md border p-2", err["siteIds"] ? "border-crit" : "border-border")}>
                {sites.map((s) => (
                  <label key={s.code} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/40">
                    <Checkbox checked={f.siteCodes.includes(s.code)} onCheckedChange={(v) => setF({ ...f, siteCodes: v ? [...f.siteCodes, s.code] : f.siteCodes.filter((c) => c !== s.code) })} />
                    <span className="font-mono text-xs text-primary">{s.code}</span>{s.name}
                  </label>
                ))}
              </div>
              {err["siteIds"] ? <p className="font-mono text-xs text-crit">{err["siteIds"]}</p> : <p className="text-xs text-muted-foreground">Required for Admin and User roles.</p>}
            </div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={submit}>Send invite</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
