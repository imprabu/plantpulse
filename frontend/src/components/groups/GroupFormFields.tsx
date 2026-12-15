import { NativeSelect } from "@/components/pp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { GroupKind } from "@/lib/api/types";
import { GROUP_TIMEZONES, type GroupFormValues } from "./groupForm";

type Props = {
  value: GroupFormValues;
  onChange: (patch: Partial<GroupFormValues>) => void;
  kinds: GroupKind[];
  errors: Record<string, string>;
  /** Group code is the stable identifier; it cannot be edited after create. */
  codeLocked?: boolean;
  /** Shown when kind is OTHER and the user can add custom kinds. */
  customKind?:
    | { label: string; onLabelChange: (v: string) => void; onAdd: () => void }
    | undefined;
};

export function GroupFormFields({
  value: f,
  onChange,
  kinds,
  errors,
  codeLocked,
  customKind,
}: Props) {
  const set = onChange;
  const kindOptions =
    f.kind && !kinds.some((k) => k.code === f.kind)
      ? [...kinds, { code: f.kind, label: f.kind }]
      : kinds;
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="group-code">Code</Label>
        <Input
          id="group-code"
          data-testid="group-form-code"
          className="font-mono"
          placeholder="PLANT-03"
          value={f.code}
          disabled={codeLocked}
          onChange={(e) => set({ code: e.target.value.toUpperCase() })}
        />
        {errors["code"] ? (
          <p className="text-xs text-crit">{errors["code"]}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Stable identifier — cannot be changed later.
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="group-name">Name</Label>
        <Input
          id="group-name"
          data-testid="group-form-name"
          value={f.name}
          onChange={(e) => set({ name: e.target.value })}
        />
        {errors["name"] && (
          <p className="text-xs text-crit">{errors["name"]}</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="group-address">Address</Label>
        <Input
          id="group-address"
          data-testid="group-form-address"
          value={f.address}
          onChange={(e) => set({ address: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="group-description">Description</Label>
        <Textarea
          id="group-description"
          data-testid="group-form-description"
          value={f.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="group-kind">Kind</Label>
          <NativeSelect
            id="group-kind"
            data-testid="group-form-kind"
            className="w-full"
            value={f.kind}
            onChange={(e) => set({ kind: e.target.value })}
          >
            {kindOptions.map((k) => (
              <option key={k.code} value={k.code}>
                {k.label}
              </option>
            ))}
          </NativeSelect>
          {errors["kind"] && (
            <p className="text-xs text-crit">{errors["kind"]}</p>
          )}
          {customKind && f.kind === "OTHER" && (
            <div className="mt-2 flex gap-2">
              <Input
                placeholder="New kind label"
                value={customKind.label}
                onChange={(e) => customKind.onLabelChange(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={customKind.onAdd}
              >
                Add
              </Button>
            </div>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="group-timezone">Timezone</Label>
          <NativeSelect
            id="group-timezone"
            data-testid="group-form-timezone"
            className="w-full"
            value={f.timezone}
            onChange={(e) => set({ timezone: e.target.value })}
          >
            {(GROUP_TIMEZONES.includes(f.timezone)
              ? GROUP_TIMEZONES
              : [f.timezone, ...GROUP_TIMEZONES]
            ).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </NativeSelect>
        </div>
      </div>
    </div>
  );
}
