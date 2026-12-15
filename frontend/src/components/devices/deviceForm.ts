import type {
  CreateDeviceBody,
  DeviceCustomFieldDef,
  DeviceDto,
  UpdateDeviceBody,
} from "@/lib/api/types";

export const FALLBACK_DEVICE_TYPES = [
  { code: "GATEWAY", label: "Gateway" },
  { code: "HORIBA_STP", label: "Horiba STP analyser" },
  { code: "HORIBA_WTP", label: "Horiba WTP analyser" },
] as const;

export type DeviceTypeOption = { code: string; label: string };

export type DeviceFormValues = {
  groupId: string;
  deviceCode: string;
  deviceType: string;
  model: string;
  serial: string;
  parentDeviceId: string;
  customFields: Record<string, string>;
};

export const emptyDeviceForm = (
  defaults?: Partial<DeviceFormValues>,
): DeviceFormValues => ({
  groupId: defaults?.groupId ?? "",
  deviceCode: defaults?.deviceCode ?? "",
  deviceType: defaults?.deviceType ?? "",
  model: defaults?.model ?? "",
  serial: defaults?.serial ?? "",
  parentDeviceId: defaults?.parentDeviceId ?? "",
  customFields: { ...(defaults?.customFields ?? {}) },
});

export function formFromDevice(d: DeviceDto): DeviceFormValues {
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.customFields ?? {})) {
    fields[k] = v == null ? "" : String(v);
  }
  return {
    groupId: String(d.groupId),
    deviceCode: d.deviceCode,
    deviceType: d.deviceType,
    model: d.model ?? "",
    serial: d.serial ?? "",
    parentDeviceId:
      d.parentDeviceId != null && d.parentDeviceId !== ""
        ? String(d.parentDeviceId)
        : "",
    customFields: fields,
  };
}

export function validateDeviceForm(
  f: DeviceFormValues,
  opts: {
    mode: "create" | "edit";
    fieldDefs?: DeviceCustomFieldDef[];
  },
) {
  const err: Record<string, string> = {};
  if (opts.mode === "create") {
    if (!f.groupId) err["groupId"] = "Group is required";
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(f.deviceCode.trim()))
      err["deviceCode"] =
        "Alphanumeric code starting with a letter or digit; _ and - allowed";
    if (!f.deviceType) err["deviceType"] = "Device type is required";
  }
  for (const def of opts.fieldDefs ?? []) {
    if (!def.active || !def.required) continue;
    const v = (f.customFields[def.key] ?? "").trim();
    if (!v) err[`cf:${def.key}`] = `${def.label} is required`;
  }
  return err;
}

function customFieldPayload(
  f: DeviceFormValues,
  fieldDefs: DeviceCustomFieldDef[],
): Record<string, string | number | null> | undefined {
  const active = fieldDefs.filter((d) => d.active);
  if (active.length === 0) return undefined;
  const out: Record<string, string | number | null> = {};
  for (const def of active) {
    const raw = (f.customFields[def.key] ?? "").trim();
    if (!raw) {
      out[def.key] = null;
      continue;
    }
    if (def.dataType === "NUMBER") {
      const n = Number(raw);
      out[def.key] = Number.isFinite(n) ? n : raw;
    } else {
      out[def.key] = raw;
    }
  }
  return out;
}

export function buildCreatePayload(
  f: DeviceFormValues,
  fieldDefs: DeviceCustomFieldDef[] = [],
): CreateDeviceBody {
  const customFields = customFieldPayload(f, fieldDefs);
  return {
    deviceCode: f.deviceCode.trim(),
    deviceType: f.deviceType,
    ...(f.model.trim() ? { model: f.model.trim() } : {}),
    ...(f.serial.trim() ? { serial: f.serial.trim() } : {}),
    ...(f.parentDeviceId
      ? { parentDeviceId: Number(f.parentDeviceId) }
      : {}),
    ...(customFields ? { customFields } : {}),
  };
}

export function buildUpdatePayload(
  f: DeviceFormValues,
  fieldDefs: DeviceCustomFieldDef[] = [],
): UpdateDeviceBody {
  const customFields = customFieldPayload(f, fieldDefs);
  return {
    model: f.model.trim() || null,
    serial: f.serial.trim() || null,
    parentDeviceId: f.parentDeviceId ? Number(f.parentDeviceId) : null,
    ...(customFields ? { customFields } : {}),
  };
}

export function deviceTypesFromBundle(
  rows?: Array<Record<string, unknown>> | null,
): DeviceTypeOption[] {
  if (!rows?.length) return [...FALLBACK_DEVICE_TYPES];
  const mapped = rows
    .map((r) => {
      const code = String(r["code"] ?? "").trim();
      if (!code) return null;
      const label = String(r["label"] ?? code).trim() || code;
      return { code, label };
    })
    .filter((x): x is DeviceTypeOption => x != null);
  return mapped.length ? mapped : [...FALLBACK_DEVICE_TYPES];
}
