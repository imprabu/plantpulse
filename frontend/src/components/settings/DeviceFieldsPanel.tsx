import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, Panel, td, th } from "@/components/pp";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { isUnauthorized } from "@/lib/api/http";
import type { DeviceCustomFieldDef } from "@/lib/api/types";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const MAX = 10;

export function DeviceFieldsPanel() {
  const { authToken, accountDomain, can } = useSession();
  const ctx = { token: authToken, accountDomain };
  const [rows, setRows] = useState<DeviceCustomFieldDef[]>([]);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ key: "", label: "", dataType: "TEXT" as "TEXT" | "NUMBER", required: false });
  const mutate = can("device.provision");

  const reload = async () => {
    const list = await plantpulse.listDeviceCustomFields(ctx);
    setRows(list);
  };

  useEffect(() => {
    if (!authToken || !accountDomain) return;
    reload().catch((e) => { if (!isUnauthorized(e)) toast.error("Could not load device custom fields"); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, accountDomain]);

  const activeText = rows.filter((r) => r.active && r.dataType === "TEXT").length;
  const activeNumber = rows.filter((r) => r.active && r.dataType === "NUMBER").length;

  const create = async () => {
    if (!f.key.trim() || !f.label.trim()) {
      toast.error("Key and label are required");
      return;
    }
    try {
      await plantpulse.createDeviceCustomField(
        { key: f.key.trim(), label: f.label.trim(), dataType: f.dataType, required: f.required },
        ctx,
      );
      toast.success("Field created");
      setOpen(false);
      setF({ key: "", label: "", dataType: "TEXT", required: false });
      await reload();
    } catch {
      toast.error("Create failed (check key unique and TEXT/NUMBER limits)");
    }
  };

  const deactivate = async (id: string) => {
    try {
      await plantpulse.deactivateDeviceCustomField(id, ctx);
      toast.success("Field deactivated");
      await reload();
    } catch {
      toast.error("Deactivate failed");
    }
  };

  return (
    <Panel title="Device custom fields" right={
      mutate ? (
        <Button size="sm" data-testid="settings-device-field-create" onClick={() => setOpen(true)}>
          <Plus className="size-4" />Add field
        </Button>
      ) : null
    }>
      <p className="border-b border-border px-4 py-2 font-mono text-[10px] text-muted-foreground">
        TEXT {activeText}/{MAX} · NUMBER {activeNumber}/{MAX}
      </p>
      <div className="overflow-x-auto" data-testid="settings-device-field-table">
        <table className="w-full">
          <thead className="border-b border-border">
            <tr>
              {["Key", "Label", "Type", "Required", "Active", ""].map((h) => (
                <th key={h} className={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {!rows.length ? (
              <tr><td className={td} colSpan={6}>No custom fields defined.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id} data-testid={`device-field-${r.key}`}>
                <td className={cn(td, "font-mono text-xs")}>{r.key}</td>
                <td className={td}>{r.label}</td>
                <td className={cn(td, "font-mono text-xs")}>{r.dataType}</td>
                <td className={td}>{r.required ? "Yes" : "No"}</td>
                <td className={td}>{r.active ? "Yes" : "No"}</td>
                <td className={td}>
                  {mutate && r.active && (
                    <Button variant="ghost" size="sm" onClick={() => void deactivate(String(r.id))}>Deactivate</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add device custom field</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="dff-key">Key</Label><Input id="dff-key" className="font-mono" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} /></div>
            <div className="space-y-1.5"><Label htmlFor="dff-label">Label</Label><Input id="dff-label" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="dff-type">Type</Label>
              <NativeSelect id="dff-type" className="w-full" value={f.dataType} onChange={(e) => setF({ ...f, dataType: e.target.value as "TEXT" | "NUMBER" })}>
                <option value="TEXT">TEXT</option>
                <option value="NUMBER">NUMBER</option>
              </NativeSelect>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={f.required} onCheckedChange={(v) => setF({ ...f, required: !!v })} />
              Required
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => void create()}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
