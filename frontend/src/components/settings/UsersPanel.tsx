import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Gate, NativeSelect, Panel, StatusBadge, td, th } from "@/components/pp";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { isUnauthorized } from "@/lib/api/http";
import { mapMember } from "@/lib/api/mappers";
import type { MemberDto, RoleDto } from "@/lib/api/types";
import { ROLES, type RoleCode } from "@/lib/mock";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

function scopeLabel(m: MemberDto) {
  const mode = m.groupScope?.mode;
  if (mode === "ALL_GROUPS") return "ALL_GROUPS";
  const codes = m.groupScope?.groupCodes ?? [];
  return codes.length ? codes.join(", ") : "SELECTED";
}

export function UsersPanel() {
  const { can, sites, authToken, accountDomain, t, term } = useSession();
  const ctx = { token: authToken, accountDomain };
  const [members, setMembers] = useState<MemberDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<MemberDto | null>(null);
  const canInvite = can("member.invite") || can("user.invite");
  const canManage = can("member.manage") || can("user.update");
  const invitable: RoleCode[] = can("member.invite.admin") || can("account.settings") ? ["ADMIN", "USER"] : ["USER"];
  const [f, setF] = useState({ name: "", email: "", role: invitable[invitable.length - 1]! as RoleCode, siteCodes: [] as string[] });
  const [editForm, setEditForm] = useState({ roleId: 0, status: "ACTIVE", siteCodes: [] as string[] });

  const reload = async () => {
    const [memberRows, roleRows] = await Promise.all([plantpulse.listMembers(ctx), plantpulse.listRoles(ctx)]);
    setMembers(memberRows.filter((m) => m.status !== "REMOVED"));
    setRoles(roleRows);
  };

  useEffect(() => {
    if (!authToken || !accountDomain) return;
    reload().catch((e) => { if (!isUnauthorized(e)) toast.error("Could not load members"); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, accountDomain]);

  const submitInvite = async () => {
    if (!/^\S+@\S+\.\S+$/.test(f.email)) {
      toast.error("Enter a valid email");
      return;
    }
    if (!f.siteCodes.length && f.role !== "ACCOUNT_ADMIN") {
      toast.error(t("Select at least one {group.lower}"));
      return;
    }
    const role = roles.find((r) => r.code === f.role);
    if (!role) {
      toast.error("Role not loaded");
      return;
    }
    const [firstName, ...rest] = (f.name || f.email.split("@")[0] || "User").split(" ");
    try {
      await plantpulse.inviteMember(
        {
          emailAddress: f.email,
          roleId: role.id,
          firstName,
          lastName: rest.join(" ") || undefined,
          groupIds: f.siteCodes.map((code) => sites.find((s) => s.code === code)?.id).filter(Boolean).map(Number),
        },
        ctx,
      );
      toast.success(`Invitation sent to ${f.email}`);
      setOpen(false);
      await reload();
    } catch {
      toast.error("Invite failed");
    }
  };

  const openEdit = (m: MemberDto) => {
    setEdit(m);
    setEditForm({
      roleId: m.roleId ?? 0,
      status: m.status ?? "ACTIVE",
      siteCodes: m.groupScope?.groupCodes ?? [],
    });
  };

  const saveEdit = async () => {
    if (!edit) return;
    try {
      await plantpulse.updateMember(
        edit.userId,
        {
          roleId: editForm.roleId || undefined,
          status: editForm.status,
          groupScopeMode: "SELECTED",
          groupIds: editForm.siteCodes.map((code) => Number(sites.find((s) => s.code === code)?.id)).filter(Boolean),
        },
        ctx,
      );
      toast.success("Member updated");
      setEdit(null);
      await reload();
    } catch {
      toast.error("Update failed");
    }
  };

  const remove = async (userId: number) => {
    try {
      await plantpulse.removeMember(userId, ctx);
      toast.success("Member removed");
      await reload();
    } catch {
      toast.error("Remove failed");
    }
  };

  return (
    <>
      <Panel title="Users" right={
        <Gate ok={canInvite} priv="member.invite">
          <Button size="sm" data-testid="settings-user-invite" onClick={() => { setF({ name: "", email: "", role: invitable[invitable.length - 1]!, siteCodes: [] }); setOpen(true); }}>
            <UserPlus className="size-4" />Invite member
          </Button>
        </Gate>
      }>
        <div className="overflow-x-auto" data-testid="settings-users-table">
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                {["Name", "Email", "Role", term("group", { plural: true }), "Status", ""].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!members.length ? (
                <tr><td className={td} colSpan={6}>No members</td></tr>
              ) : members.map((m) => {
                const mapped = mapMember(m);
                return (
                  <tr key={m.userId}>
                    <td className={td}>{mapped.name}</td>
                    <td className={cn(td, "font-mono text-xs")}>{m.emailAddress}</td>
                    <td className={td}><span className="font-mono text-xs">{m.roleCode}</span></td>
                    <td className={cn(td, "font-mono text-xs text-primary")}>{scopeLabel(m)}</td>
                    <td className={td}><StatusBadge status={m.status ?? "ACTIVE"} /></td>
                    <td className={td}>
                      {canManage && (
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(m)}>Edit</Button>
                          <Button variant="ghost" size="sm" onClick={() => void remove(m.userId)}>Remove</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Invite member</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="invite-name">Name</Label><Input id="invite-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="invite-role">Role</Label>
                <NativeSelect id="invite-role" className="w-full" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as RoleCode })}>
                  {invitable.map((r) => <option key={r} value={r}>{ROLES[r].name}</option>)}
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="invite-email">Email</Label><Input id="invite-email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>{term("group", { plural: true })}</Label>
              <div className="max-h-44 space-y-1 overflow-auto rounded-md border border-border p-2">
                {sites.map((s) => (
                  <label key={s.code} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/40">
                    <Checkbox checked={f.siteCodes.includes(s.code)} onCheckedChange={(v) => setF({ ...f, siteCodes: v ? [...f.siteCodes, s.code] : f.siteCodes.filter((c) => c !== s.code) })} />
                    <span className="font-mono text-xs text-primary">{s.code}</span>{s.name}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => void submitInvite()}>Send invite</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!edit} onOpenChange={(o) => { if (!o) setEdit(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit member</DialogTitle></DialogHeader>
          {edit && (
            <div className="space-y-3">
              <p className="font-mono text-xs text-muted-foreground">{edit.emailAddress}</p>
              <div className="space-y-1.5"><Label>Role</Label>
                <NativeSelect className="w-full" value={String(editForm.roleId)} onChange={(e) => setEditForm({ ...editForm, roleId: Number(e.target.value) })}>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5"><Label>Status</Label>
                <NativeSelect className="w-full" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                  {["ACTIVE", "INVITED", "SUSPENDED"].map((s) => <option key={s} value={s}>{s}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>{term("group", { plural: true })}</Label>
                <div className="max-h-44 space-y-1 overflow-auto rounded-md border border-border p-2">
                  {sites.map((s) => (
                    <label key={s.code} className="flex items-center gap-2 rounded px-1 py-1 text-sm">
                      <Checkbox checked={editForm.siteCodes.includes(s.code)} onCheckedChange={(v) => setEditForm({ ...editForm, siteCodes: v ? [...editForm.siteCodes, s.code] : editForm.siteCodes.filter((c) => c !== s.code) })} />
                      <span className="font-mono text-xs text-primary">{s.code}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={() => void saveEdit()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
