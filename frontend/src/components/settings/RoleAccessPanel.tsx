import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/pp";
import { plantpulse } from "@/lib/api/plantpulseClient";
import type { PrivilegeDto, RoleDto } from "@/lib/api/types";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export function RoleAccessPanel() {
  const { authToken, accountDomain, can } = useSession();
  const ctx = { token: authToken, accountDomain };
  const canMutate = can("role.manage") || can("account.settings");
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [privileges, setPrivileges] = useState<PrivilegeDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<RoleDto | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ code: "", name: "", privilegeCodes: [] as string[] });

  const reloadRoles = async () => {
    const list = await plantpulse.listRoles(ctx);
    setRoles(list);
    if (!selectedId && list[0]) setSelectedId(list[0].id);
  };

  useEffect(() => {
    if (!authToken || !accountDomain) return;
    Promise.all([plantpulse.listRoles(ctx), plantpulse.listPrivileges(ctx)])
      .then(([r, p]) => {
        setRoles(r);
        setPrivileges(p);
        if (r[0]) setSelectedId(r[0].id);
      })
      .catch(() => toast.error("Could not load roles / privileges"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, accountDomain]);

  useEffect(() => {
    if (!selectedId || !authToken) return;
    plantpulse
      .getRole(selectedId, ctx)
      .then((d) => {
        setDetail(d);
        setDraft(d.privileges ?? []);
      })
      .catch(() => toast.error("Could not load role detail"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, authToken, accountDomain]);

  const byCategory = useMemo(() => {
    const map = new Map<string, PrivilegeDto[]>();
    for (const p of privileges) {
      const cat = p.category || "other";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(p);
    }
    return [...map.entries()];
  }, [privileges]);

  const isCustom = !!detail?.isCustom || detail?.roleType === "CUSTOM";
  const readOnly = !isCustom;

  const toggle = (code: string) => {
    if (readOnly || !canMutate) return;
    setDraft((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const save = async () => {
    if (!detail || !isCustom) return;
    try {
      const updated = await plantpulse.setRolePrivileges(detail.id, draft, ctx);
      setDetail(updated);
      setDraft(updated.privileges ?? []);
      toast.success("Privileges saved");
    } catch {
      toast.error("Save failed (SYSTEM roles are read-only)");
    }
  };

  const create = async () => {
    try {
      const created = await plantpulse.createRole(
        {
          code: createForm.code,
          name: createForm.name,
          privilegeCodes: createForm.privilegeCodes.length ? createForm.privilegeCodes : ["group.view"],
        },
        ctx,
      );
      toast.success("Custom role created");
      setOpen(false);
      setCreateForm({ code: "", name: "", privilegeCodes: [] });
      await reloadRoles();
      setSelectedId(created.id);
    } catch {
      toast.error("Create role failed");
    }
  };

  const deactivate = async () => {
    if (!detail || !isCustom) return;
    try {
      await plantpulse.deactivateRole(detail.id, ctx);
      toast.success("Role deactivated");
      setSelectedId(null);
      await reloadRoles();
    } catch {
      toast.error("Deactivate failed (role may be in use)");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
      <Panel title="Roles" right={
        canMutate ? (
          <Button size="sm" data-testid="settings-role-create" onClick={() => setOpen(true)}>
            <Plus className="size-4" />Custom
          </Button>
        ) : null
      }>
        <div className="space-y-1 p-2" data-testid="settings-role-list">
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={cn(
                "flex w-full flex-col items-start rounded-md px-3 py-2 text-left text-sm",
                selectedId === r.id ? "bg-accent" : "hover:bg-muted/40",
              )}
            >
              <span className="font-mono text-xs text-primary">{r.code}</span>
              <span className="text-xs text-muted-foreground">{r.isCustom || r.roleType === "CUSTOM" ? "CUSTOM" : "SYSTEM"} · {r.name}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title={detail ? `${detail.name} privileges` : "Privileges"} right={
        isCustom && canMutate ? (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void deactivate()}>Deactivate</Button>
            <Button size="sm" onClick={() => void save()}>Save</Button>
          </div>
        ) : readOnly ? (
          <span className="font-mono text-[10px] text-muted-foreground">SYSTEM · read-only</span>
        ) : null
      }>
        <div className="max-h-[480px] space-y-4 overflow-auto p-4" data-testid="settings-role-privileges">
          {!detail ? (
            <p className="text-sm text-muted-foreground">Select a role</p>
          ) : byCategory.map(([cat, items]) => (
            <div key={cat}>
              <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{cat}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {items.map((p) => {
                  const on = draft.includes(p.code);
                  return (
                    <label key={p.code} className={cn("flex items-start gap-2 rounded-md border border-border p-2 text-sm", readOnly && "opacity-80")}>
                      <Checkbox checked={on} disabled={readOnly || !canMutate} onCheckedChange={() => toggle(p.code)} />
                      <span>
                        <span className="font-mono text-xs text-primary">{p.code}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{p.name}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create custom role</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="role-code">Code</Label><Input id="role-code" className="font-mono" value={createForm.code} onChange={(e) => setCreateForm({ ...createForm, code: e.target.value.toUpperCase() })} placeholder="E2E_OPS" /></div>
            <div className="space-y-1.5"><Label htmlFor="role-name">Name</Label><Input id="role-name" value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} /></div>
            <p className="text-xs text-muted-foreground">Starts with group.view; edit privileges after create.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => void create()}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
