import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { summarize, summaryText } from "./bulk";
import type { BulkRunState } from "./useBulkJob";

/** Inline status for a bulk run: spinner/progress while running, then a summary with failures. */
export function BulkJobProgress({
  state,
  verb,
  noun,
  onDismiss,
}: {
  state: BulkRunState;
  verb: (action: string) => string;
  noun: { one: string; many: string };
  onDismiss: () => void;
}) {
  if (state.phase === "idle") return null;

  if (state.phase === "submitting") {
    return (
      <div
        className="flex items-center gap-2 border-b border-border px-4 py-2 text-xs text-muted-foreground"
        data-testid="bulk-progress"
        data-phase="submitting"
      >
        <Loader2 className="size-3.5 animate-spin" />
        Processing {state.count} {state.count === 1 ? noun.one : noun.many}…
      </div>
    );
  }

  if (state.phase === "running") {
    const { job } = state;
    const pct = job.total ? Math.round((job.processed / job.total) * 100) : 0;
    return (
      <div
        className="space-y-1.5 border-b border-border px-4 py-2 text-xs"
        data-testid="bulk-progress"
        data-phase="running"
        data-job-id={job.id}
      >
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin" />
            Running in background (job #{job.id}) — {job.status.toLowerCase()}
          </span>
          <span
            className="font-mono tabular-nums"
            data-testid="bulk-progress-count"
          >
            {job.processed} / {job.total}
          </span>
        </div>
        <Progress value={pct} />
      </div>
    );
  }

  const summary = summarize(state.results);
  return (
    <div
      className="space-y-1.5 border-b border-border px-4 py-2 text-xs"
      data-testid="bulk-progress"
      data-phase="done"
      data-failed={summary.failed.length}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          data-testid="bulk-summary"
          className={summary.failed.length ? "text-warn" : "text-ok"}
        >
          {summaryText(summary, verb(state.action), noun)}
          {state.jobId ? ` (job #${state.jobId})` : ""}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="size-6"
          aria-label="Dismiss"
          data-testid="bulk-summary-dismiss"
          onClick={onDismiss}
        >
          <X className="size-3.5" />
        </Button>
      </div>
      {summary.failed.length > 0 && (
        <ul className="space-y-0.5" data-testid="bulk-failures">
          {summary.failed.map((f) => (
            <li key={f.id} className="font-mono text-[11px] text-crit">
              {f.label ?? `#${f.id}`}: {f.error ?? "failed"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
