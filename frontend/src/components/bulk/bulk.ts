import type { ReactNode } from "react";
import type { BulkItemResult } from "@/lib/api/types";

/** Mirrors {@code plantpulse.bulk.sync-threshold}; only drives the "runs in background" hint. */
export const BULK_SYNC_THRESHOLD = 5;

export type BulkFormValues = Record<string, unknown>;

export type BulkPayloadResult =
  { payload: Record<string, unknown> } | { error: string };

/** One bulk action offered by {@link BulkActionBar}; entity-specific, the bar itself is generic. */
export type BulkActionConfig = {
  /** Backend action code, e.g. ARCHIVE. */
  action: string;
  /** Privilege the backend requires for this action; callers hide actions the user lacks. */
  privilege?: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  title: (count: number) => string;
  description?: (count: number) => ReactNode;
  confirmLabel: string;
  initialForm?: () => BulkFormValues;
  renderForm?: (
    value: BulkFormValues,
    onChange: (patch: BulkFormValues) => void,
  ) => ReactNode;
  /** Defaults to an empty payload. */
  buildPayload?: (value: BulkFormValues) => BulkPayloadResult;
  /** Past-tense verb for the summary, e.g. "archived". */
  doneVerb: string;
};

export function allowedActions(
  actions: readonly BulkActionConfig[],
  can: (privilege: string) => boolean,
): BulkActionConfig[] {
  return actions.filter((a) => !a.privilege || can(a.privilege));
}

export type BulkSummary = {
  total: number;
  succeeded: number;
  skipped: number;
  failed: BulkItemResult[];
};

export function summarize(results: readonly BulkItemResult[]): BulkSummary {
  return {
    total: results.length,
    succeeded: results.filter((r) => r.status === "SUCCEEDED").length,
    skipped: results.filter((r) => r.status === "SKIPPED").length,
    failed: results.filter((r) => r.status === "FAILED"),
  };
}

/** Ids to drop from the selection after a run; failed items stay selected for a retry. */
export function settledIds(results: readonly BulkItemResult[]): number[] {
  return results.filter((r) => r.status !== "FAILED").map((r) => r.id);
}

export function summaryText(
  s: BulkSummary,
  verb: string,
  noun: { one: string; many: string },
): string {
  const n = (k: number) => `${k} ${k === 1 ? noun.one : noun.many}`;
  const parts = [`${n(s.succeeded)} ${verb}`];
  if (s.skipped) parts.push(`${s.skipped} skipped`);
  if (s.failed.length) parts.push(`${s.failed.length} failed`);
  return parts.join(", ");
}
