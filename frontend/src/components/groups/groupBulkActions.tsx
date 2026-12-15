import type { ReactNode } from "react";
import { Archive, Pencil, Power } from "lucide-react";
import { NativeSelect } from "@/components/pp";
import type {
  BulkActionConfig,
  BulkFormValues,
  BulkPayloadResult,
} from "@/components/bulk/bulk";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  GROUP_OPERATIONAL_STATUSES,
  type GroupKind,
  type GroupOperationalStatus,
} from "@/lib/api/types";
import { GROUP_TIMEZONES } from "./groupForm";

export const GROUP_BULK_NOUN = { one: "group", many: "groups" } as const;

/** Only toggled fields are sent; an applied empty address clears it. */
export function buildGroupModifyPayload(v: BulkFormValues): BulkPayloadResult {
  const payload: Record<string, unknown> = {};
  if (v["applyKind"]) {
    if (!v["kind"]) return { error: "Choose a kind" };
    payload["kind"] = v["kind"];
  }
  if (v["applyTimezone"]) {
    if (!v["timezone"]) return { error: "Choose a timezone" };
    payload["timezone"] = v["timezone"];
  }
  if (v["applyAddress"]) {
    const address = String(v["address"] ?? "").trim();
    if (address.length > 512)
      return { error: "Address must be at most 512 characters" };
    payload["address"] = address;
  }
  if (Object.keys(payload).length === 0)
    return { error: "Select at least one field to change" };
  return { payload };
}

export function buildGroupStatusPayload(v: BulkFormValues): BulkPayloadResult {
  const status = String(v["status"] ?? "");
  if (!(GROUP_OPERATIONAL_STATUSES as readonly string[]).includes(status))
    return { error: "Choose a status" };
  return { payload: { status } };
}

export function operationalStatusLabel(s: GroupOperationalStatus): string {
  return s === "ACTIVE" ? "Active" : "Inactive";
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

export function groupBulkActions(kinds: GroupKind[]): BulkActionConfig[] {
  return [
    {
      action: "STATUS",
      privilege: "group.status",
      label: "Change status",
      icon: <Power className="size-3.5" />,
      title: (n) => `Change status of ${n} group${n === 1 ? "" : "s"}`,
      description: () =>
        "Inactive groups stay in the registry and keep their devices; telemetry ingest still receives them with the status.",
      confirmLabel: "Change status",
      doneVerb: "updated",
      initialForm: () => ({ status: "INACTIVE" }),
      buildPayload: buildGroupStatusPayload,
      renderForm: (v, set) => (
        <div className="grid grid-cols-[7rem_1fr] items-center gap-3">
          <Label htmlFor="bulk-status">New status</Label>
          <NativeSelect
            id="bulk-status"
            className="w-full"
            data-testid="bulk-status"
            value={String(v["status"] ?? "")}
            onChange={(e) => set({ status: e.target.value })}
          >
            {GROUP_OPERATIONAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {operationalStatusLabel(s)}
              </option>
            ))}
          </NativeSelect>
        </div>
      ),
    },
    {
      action: "ARCHIVE",
      privilege: "group.archive",
      label: "Archive",
      icon: <Archive className="size-3.5" />,
      destructive: true,
      title: (n) => `Archive ${n} group${n === 1 ? "" : "s"}?`,
      description: () =>
        "All active devices at these groups are archived too and stop being served to telemetry ingest. You can restore them from the Archive within 30 days; after that they are permanently deleted.",
      confirmLabel: "Archive groups",
      doneVerb: "archived",
    },
    {
      action: "MODIFY",
      privilege: "group.update",
      label: "Modify",
      icon: <Pencil className="size-3.5" />,
      title: (n) => `Modify ${n} group${n === 1 ? "" : "s"}`,
      description: () =>
        "Tick the fields to change; unticked fields keep each group's current value.",
      confirmLabel: "Apply changes",
      doneVerb: "updated",
      initialForm: () => ({
        applyKind: false,
        kind: kinds[0]?.code ?? "",
        applyTimezone: false,
        timezone: GROUP_TIMEZONES[0],
        applyAddress: false,
        address: "",
      }),
      buildPayload: buildGroupModifyPayload,
      renderForm: (v, set) => (
        <div className="space-y-3" data-testid="bulk-modify-form">
          <FieldToggle
            id="bulk-apply-kind"
            label="Kind"
            checked={Boolean(v["applyKind"])}
            onChecked={(c) => set({ applyKind: c })}
          >
            <NativeSelect
              className="w-full"
              aria-label="Kind"
              data-testid="bulk-kind"
              value={String(v["kind"] ?? "")}
              onChange={(e) => set({ kind: e.target.value, applyKind: true })}
            >
              {kinds.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.label}
                </option>
              ))}
            </NativeSelect>
          </FieldToggle>
          <FieldToggle
            id="bulk-apply-timezone"
            label="Timezone"
            checked={Boolean(v["applyTimezone"])}
            onChecked={(c) => set({ applyTimezone: c })}
          >
            <NativeSelect
              className="w-full"
              aria-label="Timezone"
              data-testid="bulk-timezone"
              value={String(v["timezone"] ?? "")}
              onChange={(e) =>
                set({ timezone: e.target.value, applyTimezone: true })
              }
            >
              {GROUP_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </NativeSelect>
          </FieldToggle>
          <FieldToggle
            id="bulk-apply-address"
            label="Address"
            checked={Boolean(v["applyAddress"])}
            onChecked={(c) => set({ applyAddress: c })}
          >
            <div className="space-y-1">
              <Label htmlFor="bulk-address" className="sr-only">
                Address
              </Label>
              <Input
                id="bulk-address"
                data-testid="bulk-address"
                placeholder="Leave empty to clear"
                value={String(v["address"] ?? "")}
                onChange={(e) =>
                  set({ address: e.target.value, applyAddress: true })
                }
              />
            </div>
          </FieldToggle>
        </div>
      ),
    },
  ];
}
