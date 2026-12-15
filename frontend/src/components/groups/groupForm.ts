export const GROUP_TIMEZONES = [
  "Asia/Kolkata",
  "Europe/Amsterdam",
  "Europe/London",
  "America/New_York",
  "Asia/Singapore",
  "UTC",
];

export type GroupFormValues = {
  code: string;
  name: string;
  timezone: string;
  kind: string;
  address: string;
  description: string;
};

export const emptyGroupForm = (kind = ""): GroupFormValues => ({
  code: "",
  name: "",
  timezone: "Asia/Kolkata",
  kind,
  address: "",
  description: "",
});

export function validateGroupForm(
  f: GroupFormValues,
  opts: { existingCodes?: string[]; codeLocked?: boolean },
) {
  const err: Record<string, string> = {};
  if (!opts.codeLocked) {
    if (!/^[A-Z0-9-]{3,20}$/.test(f.code))
      err["code"] = "3–20 chars, A–Z 0–9 and dashes";
    else if (opts.existingCodes?.includes(f.code))
      err["code"] = "Group code already exists";
  }
  if (!f.name.trim()) err["name"] = "Name is required";
  if (!f.kind) err["kind"] = "Kind is required";
  return err;
}

/** PlantPulse serializes OffsetDateTime as epoch seconds (with fraction); ISO strings are accepted too. */
export function parseApiDate(v?: string | number | null): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = typeof v === "number" ? new Date(v * 1000) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(v?: string | number | null) {
  const d = parseApiDate(v);
  return d
    ? d.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";
}

export function daysUntil(v?: string | number | null) {
  const d = parseApiDate(v);
  return d
    ? Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86_400_000))
    : null;
}
