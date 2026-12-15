import { NEUTRAL_BUNDLE } from "./neutral";
import type { BundleSummary, LocaleTerminology, TermKey, TermPair } from "./types";

const TERM_KEYS: Array<{
  key: TermKey;
  singularPlaceholder: string;
  pluralPlaceholder: string;
}> = [
  { key: "group", singularPlaceholder: "group", pluralPlaceholder: "groups" },
  { key: "device", singularPlaceholder: "device", pluralPlaceholder: "devices" },
  { key: "metric", singularPlaceholder: "metric", pluralPlaceholder: "metrics" },
  { key: "groupKind", singularPlaceholder: "groupKind", pluralPlaceholder: "groupKinds" },
  { key: "deviceType", singularPlaceholder: "deviceType", pluralPlaceholder: "deviceTypes" },
  { key: "member", singularPlaceholder: "member", pluralPlaceholder: "members" },
  { key: "integration", singularPlaceholder: "integration", pluralPlaceholder: "integrations" },
  { key: "report", singularPlaceholder: "report", pluralPlaceholder: "reports" },
];

function asPair(raw: TermPair | string | undefined, fallbackKey: string): TermPair {
  if (raw && typeof raw === "object" && "singular" in raw) {
    return {
      singular: String(raw.singular ?? fallbackKey),
      plural: String(raw.plural ?? `${raw.singular ?? fallbackKey}s`),
    };
  }
  if (typeof raw === "string" && raw) {
    return { singular: raw, plural: `${raw}s` };
  }
  const neutral = NEUTRAL_BUNDLE.terminology.en?.[fallbackKey as TermKey];
  return asPair(neutral, fallbackKey);
}

function localeMap(bundle: BundleSummary | null | undefined): LocaleTerminology {
  const en = bundle?.terminology?.en ?? NEUTRAL_BUNDLE.terminology.en!;
  return en;
}

/**
 * Renders bundle terminology placeholders such as `{group}`, `{groups.lower}`.
 * Mirrors backend `TermRenderer`. Falls back to neutral Group/Device when
 * the bundle is missing or incomplete.
 */
export const TermRenderer = {
  render(bundle: BundleSummary | null | undefined, template: string | null | undefined): string {
    if (template == null) return "";
    const effective = bundle ?? NEUTRAL_BUNDLE;
    const en = localeMap(effective);
    let out = template;
    for (const { key, singularPlaceholder, pluralPlaceholder } of TERM_KEYS) {
      out = replaceTerm(out, en, key, singularPlaceholder, pluralPlaceholder);
    }
    if (en.dashboardTitle != null) {
      out = out.replaceAll("{dashboardTitle}", String(en.dashboardTitle));
    }
    if (en.appTagline != null) {
      out = out.replaceAll("{appTagline}", String(en.appTagline));
    }
    return out;
  },

  /** Look up a term pair (singular / plural), with neutral fallback. */
  pair(bundle: BundleSummary | null | undefined, key: TermKey): TermPair {
    const en = localeMap(bundle ?? NEUTRAL_BUNDLE);
    return asPair(en[key], key);
  },

  /** Convenience: singular or plural, optionally lowercased. */
  term(
    bundle: BundleSummary | null | undefined,
    key: TermKey,
    opts?: { plural?: boolean; lower?: boolean },
  ): string {
    const pair = TermRenderer.pair(bundle, key);
    let value = opts?.plural ? pair.plural : pair.singular;
    if (opts?.lower) value = value.toLowerCase();
    return value;
  },

  /** Resolve a stored phrase key (e.g. emptyGroups) then render placeholders. */
  phrase(
    bundle: BundleSummary | null | undefined,
    key: "dashboardTitle" | "appTagline" | "emptyGroups" | "emptyDevices",
  ): string {
    const effective = bundle ?? NEUTRAL_BUNDLE;
    const en = localeMap(effective);
    const raw = en[key];
    if (typeof raw !== "string" || !raw) {
      const fallback = NEUTRAL_BUNDLE.terminology.en?.[key];
      return typeof fallback === "string"
        ? TermRenderer.render(effective, fallback)
        : "";
    }
    return TermRenderer.render(effective, raw);
  },
};

function replaceTerm(
  template: string,
  enMap: LocaleTerminology,
  key: TermKey,
  singularPlaceholder: string,
  pluralPlaceholder: string,
): string {
  const { singular, plural } = asPair(enMap[key], key);
  let out = template;
  out = out.replaceAll(`{${singularPlaceholder}}`, singular);
  out = out.replaceAll(`{${pluralPlaceholder}}`, plural);
  out = out.replaceAll(`{${singularPlaceholder}.lower}`, singular.toLowerCase());
  out = out.replaceAll(`{${pluralPlaceholder}.lower}`, plural.toLowerCase());
  if (singularPlaceholder === "group") {
    out = out.replaceAll("{groups}", plural);
    out = out.replaceAll("{groups.lower}", plural.toLowerCase());
  }
  if (singularPlaceholder === "device") {
    out = out.replaceAll("{devices}", plural);
    out = out.replaceAll("{devices.lower}", plural.toLowerCase());
  }
  return out;
}
