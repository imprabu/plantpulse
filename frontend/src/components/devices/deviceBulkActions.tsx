import type { ReactNode } from "react";
import { Archive, Pencil } from "lucide-react";
import type {
  BulkActionConfig,
  BulkFormValues,
  BulkPayloadResult,
} from "@/components/bulk/bulk";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/pp";

export const DEVICE_BULK_NOUN = { one: "device", many: "devices" } as const;

/** Only toggled fields are sent; clearing parentDeviceId sends null. */
export function buildDeviceModifyPayload(v: BulkFormValues): BulkPayloadResult {
  const payload: Record<string, unknown> = {};
  if (v["applyModel"]) {
    payload["model"] = String(v["model"] ?? "").trim() || null;
  }
  if (v["applySerial"]) {
    payload["serial"] = String(v["serial"] ?? "").trim() || null;
  }
  if (v["applyParent"]) {
    const raw = String(v["parentDeviceId"] ?? "").trim();
    if (!raw) {
      payload["parentDeviceId"] = null;
    } else if (!/^\d+$/.test(raw)) {
      return { error: "Parent device id must be numeric" };
    } else {
      payload["parentDeviceId"] = Number(raw);
    }
  }
  if (Object.keys(payload).length === 0)
    return { error: "Select at least one field to change" };
  return { payload };
}

function FieldToggle({
  id,
  label,
  checked,
  onChecked,
  children,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChecked: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-center gap-3">
      <label className="flex items-center gap-2 text-sm" htmlFor={id}>
        <Checkbox
          id={id}
          data-testid={id}
          checked={checked}
          onCheckedChange={(c) => onChecked(c === true)}
        />
        {label}
      </label>
      <div className={checked ? "" : "pointer-events-none opacity-50"}>
        {children}
      </div>
    </div>
  );
}

export function deviceBulkActions(opts?: {
  parentOptions?: { id: string; label: string }[];
}): BulkActionConfig[] {
  const parents = opts?.parentOptions ?? [];
  return [
    {
      action: "ARCHIVE",
      privilege: "device.provision",
      label: "Archive",
      icon: <Archive className="size-3.5" />,
      destructive: true,
      title: (n) => `Archive ${n} device${n === 1 ? "" : "s"}?`,
      description: () =>
        "Archived devices stop being served to telemetry ingest. You can restore them from the Archive; restoring a device whose group is archived will restore that group too.",
      confirmLabel: "Archive devices",
      doneVerb: "archived",
    },
    {
      action: "MODIFY",
      privilege: "device.provision",
      label: "Modify",
      icon: <Pencil className="size-3.5" />,
      title: (n) => `Modify ${n} device${n === 1 ? "" : "s"}`,
      description: () =>
        "Tick the fields to change; unticked fields keep each device's current value.",
      confirmLabel: "Apply changes",
      doneVerb: "updated",
      initialForm: () => ({
        applyModel: false,
        model: "",
        applySerial: false,
        serial: "",
        applyParent: false,
        parentDeviceId: "",
      }),
      buildPayload: buildDeviceModifyPayload,
      renderForm: (v, set) => (
        <div className="space-y-3" data-testid="bulk-modify-form">
          <FieldToggle
            id="bulk-apply-model"
            label="Model"
            checked={Boolean(v["applyModel"])}
            onChecked={(c) => set({ applyModel: c })}
          >
            <Input
              data-testid="bulk-model"
              placeholder="Leave empty to clear"
              value={String(v["model"] ?? "")}
              onChange={(e) =>
                set({ model: e.target.value, applyModel: true })
              }
            />
          </FieldToggle>
          <FieldToggle
            id="bulk-apply-serial"
            label="Serial"
            checked={Boolean(v["applySerial"])}
            onChecked={(c) => set({ applySerial: c })}
          >
            <Input
              data-testid="bulk-serial"
              placeholder="Leave empty to clear"
              value={String(v["serial"] ?? "")}
              onChange={(e) =>
                set({ serial: e.target.value, applySerial: true })
              }
            />
          </FieldToggle>
          <FieldToggle
            id="bulk-apply-parent"
            label="Parent"
            checked={Boolean(v["applyParent"])}
            onChecked={(c) => set({ applyParent: c })}
          >
            {parents.length > 0 ? (
              <NativeSelect
                className="w-full"
                aria-label="Parent device"
                data-testid="bulk-parent"
                value={String(v["parentDeviceId"] ?? "")}
                onChange={(e) =>
                  set({ parentDeviceId: e.target.value, applyParent: true })
                }
              >
                <option value="">None</option>
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </NativeSelect>
            ) : (
              <div className="space-y-1">
                <Label htmlFor="bulk-parent-id" className="sr-only">
                  Parent device id
                </Label>
                <Input
                  id="bulk-parent-id"
                  data-testid="bulk-parent"
                  placeholder="Device id (empty = none)"
                  value={String(v["parentDeviceId"] ?? "")}
                  onChange={(e) =>
                    set({ parentDeviceId: e.target.value, applyParent: true })
                  }
                />
              </div>
            )}
          </FieldToggle>
        </div>
      ),
    },
  ];
}
