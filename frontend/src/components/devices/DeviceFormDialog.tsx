import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/pp";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { plantpulse, type ClientCtx } from "@/lib/api/plantpulseClient";
import { ApiError } from "@/lib/api/http";
import type {
  DeviceCustomFieldDef,
  DeviceDto,
} from "@/lib/api/types";
import {
  buildCreatePayload,
  buildUpdatePayload,
  emptyDeviceForm,
  formFromDevice,
  validateDeviceForm,
  type DeviceFormValues,
  type DeviceTypeOption,
} from "./deviceForm";

export type DeviceFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  /** Edit target; ignored for create. */
  device?: DeviceDto | null | undefined;
  /** Prefill for create (e.g. Add child). */
  defaults?: Partial<DeviceFormValues> | undefined;
  /** Lock group when adding a child under a known parent. */
  lockGroup?: boolean | undefined;
  groups: { id: string; code: string; name: string }[];
  /** All devices used to pick a parent within the selected group. */
  devices: { id: string; label: string; groupId: string }[];
  deviceTypes: DeviceTypeOption[];
  fieldDefs: DeviceCustomFieldDef[];
  ctx: ClientCtx;
  onSaved: (device: DeviceDto) => void | Promise<void>;
};

const errorMessage = (e: unknown, fallback: string) =>
  e instanceof ApiError && e.message ? e.message : fallback;

export function DeviceFormDialog({
  open,
  onOpenChange,
  mode,
  device,
  defaults,
  lockGroup,
  groups,
  devices,
  deviceTypes,
  fieldDefs,
  ctx,
  onSaved,
}: DeviceFormDialogProps) {
  const [form, setForm] = useState<DeviceFormValues>(() =>
    mode === "edit" && device
      ? formFromDevice(device)
      : emptyDeviceForm({
          deviceType: deviceTypes[0]?.code ?? "",
          groupId: groups[0]?.id ?? "",
          ...defaults,
        }),
  );
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErr({});
    if (mode === "edit" && device) {
      setForm(formFromDevice(device));
    } else {
      setForm(
        emptyDeviceForm({
          deviceType: deviceTypes[0]?.code ?? "",
          groupId: groups[0]?.id ?? "",
          ...defaults,
        }),
      );
    }
  }, [open, mode, device, defaults, deviceTypes, groups]);

  const patch = (p: Partial<DeviceFormValues>) =>
    setForm((prev) => ({ ...prev, ...p }));

  const typeOptions = useMemo(() => {
    if (form.deviceType && !deviceTypes.some((t) => t.code === form.deviceType)) {
      return [
        ...deviceTypes,
        { code: form.deviceType, label: form.deviceType },
      ];
    }
    return deviceTypes;
  }, [deviceTypes, form.deviceType]);

  const parentCandidates = useMemo(() => {
    const selfId = device ? String(device.id) : "";
    return devices.filter(
      (d) => d.groupId === form.groupId && d.id !== selfId,
    );
  }, [devices, form.groupId, device]);

  const locked = mode === "edit" || Boolean(lockGroup);
  const title =
    mode === "edit"
      ? `Edit device ${device?.deviceCode ?? ""}`
      : defaults?.parentDeviceId
        ? "Add child device"
        : "Add device";

  const submit = async () => {
    const values = {
      ...form,
      deviceType: form.deviceType || typeOptions[0]?.code || "",
      groupId: form.groupId || groups[0]?.id || "",
    };
    const d = validateDeviceForm(values, { mode, fieldDefs });
    setErr(d);
    if (Object.keys(d).length) return;
    setBusy(true);
    try {
      if (mode === "create") {
        const created = await plantpulse.createDevice(
          values.groupId,
          buildCreatePayload(values, fieldDefs),
          ctx,
        );
        toast.success(`Device ${created.deviceCode} created`);
        onOpenChange(false);
        await onSaved(created);
      } else if (device) {
        const updated = await plantpulse.updateDevice(
          device.id,
          buildUpdatePayload(values, fieldDefs),
          ctx,
        );
        toast.success(`Device ${updated.deviceCode} updated`);
        onOpenChange(false);
        await onSaved(updated);
      }
    } catch (e) {
      toast.error(
        errorMessage(
          e,
          mode === "create" ? "Create device failed" : "Update device failed",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const activeFields = fieldDefs.filter((f) => f.active);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="device-form-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="device-group">Group</Label>
            <NativeSelect
              id="device-group"
              className="w-full"
              data-testid="device-form-group"
              value={form.groupId}
              disabled={locked}
              onChange={(e) =>
                patch({ groupId: e.target.value, parentDeviceId: "" })
              }
            >
              {groups.length === 0 && <option value="">No active groups</option>}
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {g.name}
                </option>
              ))}
            </NativeSelect>
            {err["groupId"] && (
              <p className="text-xs text-crit">{err["groupId"]}</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="device-code">Device code</Label>
              <Input
                id="device-code"
                data-testid="device-form-code"
                className="font-mono"
                placeholder="UV500-01"
                value={form.deviceCode}
                disabled={mode === "edit"}
                onChange={(e) => patch({ deviceCode: e.target.value })}
              />
              {err["deviceCode"] ? (
                <p className="text-xs text-crit">{err["deviceCode"]}</p>
              ) : mode === "create" ? (
                <p className="text-xs text-muted-foreground">
                  Stable identifier — cannot be changed later.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="device-type">Device type</Label>
              <NativeSelect
                id="device-type"
                className="w-full"
                data-testid="device-form-type"
                value={form.deviceType}
                disabled={mode === "edit"}
                onChange={(e) => patch({ deviceType: e.target.value })}
              >
                {typeOptions.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
              {err["deviceType"] && (
                <p className="text-xs text-crit">{err["deviceType"]}</p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="device-model">Model</Label>
              <Input
                id="device-model"
                data-testid="device-form-model"
                value={form.model}
                onChange={(e) => patch({ model: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="device-serial">Serial</Label>
              <Input
                id="device-serial"
                data-testid="device-form-serial"
                value={form.serial}
                onChange={(e) => patch({ serial: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="device-parent">Parent device</Label>
            <NativeSelect
              id="device-parent"
              className="w-full"
              data-testid="device-form-parent"
              value={form.parentDeviceId}
              onChange={(e) => patch({ parentDeviceId: e.target.value })}
            >
              <option value="">None</option>
              {parentCandidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          {activeFields.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Custom fields
              </p>
              {activeFields.map((def) => (
                <div key={def.key} className="space-y-1.5">
                  <Label htmlFor={`device-cf-${def.key}`}>
                    {def.label}
                    {def.required ? " *" : ""}
                  </Label>
                  <Input
                    id={`device-cf-${def.key}`}
                    data-testid={`device-form-cf-${def.key}`}
                    type={def.dataType === "NUMBER" ? "number" : "text"}
                    value={form.customFields[def.key] ?? ""}
                    onChange={(e) =>
                      patch({
                        customFields: {
                          ...form.customFields,
                          [def.key]: e.target.value,
                        },
                      })
                    }
                  />
                  {err[`cf:${def.key}`] && (
                    <p className="text-xs text-crit">{err[`cf:${def.key}`]}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            data-testid="device-form-submit"
            disabled={busy || (mode === "create" && groups.length === 0)}
            onClick={() => void submit()}
          >
            {mode === "create" ? "Create device" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
