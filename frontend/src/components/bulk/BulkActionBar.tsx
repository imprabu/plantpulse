import { useState } from "react";
import { ListChecks, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ApiError } from "@/lib/api/http";
import type { ClientCtx } from "@/lib/api/plantpulseClient";
import type { BulkEntityType, BulkItemResult } from "@/lib/api/types";
import type { Selection } from "@/lib/selection";
import {
  BULK_SYNC_THRESHOLD,
  type BulkActionConfig,
  type BulkFormValues,
  settledIds,
  summarize,
  summaryText,
} from "./bulk";
import { BulkJobProgress } from "./BulkJobProgress";
import { useBulkJob } from "./useBulkJob";

/**
 * Selection toolbar + confirm dialogs for any entity with a backend bulk handler.
 * Entity specifics live in {@code actions}; selection survives paging (see {@code useSelection}).
 */
export function BulkActionBar({
  entityType,
  noun,
  selection,
  actions,
  ctx,
  onDone,
}: {
  entityType: BulkEntityType;
  noun: { one: string; many: string };
  selection: Selection<number>;
  actions: BulkActionConfig[];
  ctx: ClientCtx;
  onDone: (action: string, results: BulkItemResult[]) => void | Promise<void>;
}) {
  const [active, setActive] = useState<BulkActionConfig | null>(null);
  const [form, setForm] = useState<BulkFormValues>({});
  const [formError, setFormError] = useState<string | null>(null);

  const verbFor = (action: string) =>
    actions.find((a) => a.action === action)?.doneVerb ?? "processed";

  const { state, run, dismiss } = useBulkJob({
    entityType,
    ctx,
    onFinished: (action, results) => {
      selection.remove(settledIds(results));
      const s = summarize(results);
      const text = summaryText(s, verbFor(action), noun);
      if (s.failed.length) toast.warning(text);
      else toast.success(text);
      void onDone(action, results);
    },
  });

  const busy = state.phase === "submitting" || state.phase === "running";
  const count = selection.size;
  const background = count > BULK_SYNC_THRESHOLD;

  const open = (a: BulkActionConfig) => {
    setForm(a.initialForm?.() ?? {});
    setFormError(null);
    setActive(a);
  };

  const confirm = async () => {
    if (!active) return;
    const built = active.buildPayload
      ? active.buildPayload(form)
      : { payload: {} };
    if ("error" in built) {
      setFormError(built.error);
      return;
    }
    const action = active.action;
    setActive(null);
    try {
      await run(action, selection.ids, built.payload);
    } catch (e) {
      toast.error(
        e instanceof ApiError && e.message ? e.message : "Bulk action failed",
      );
    }
  };

  return (
    <>
      {count > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2"
          data-testid="bulk-bar"
        >
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium" data-testid="bulk-selected-count">
              {count} selected
              {selection.pagesTouched > 1
                ? ` (across ${selection.pagesTouched} pages)`
                : ""}
            </span>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7"
                  data-testid="bulk-review"
                >
                  <ListChecks className="size-3.5" />
                  Review
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-64 p-2"
                data-testid="bulk-review-list"
              >
                <ul className="max-h-64 space-y-0.5 overflow-y-auto">
                  {selection.entries.map(([id, e]) => (
                    <li
                      key={id}
                      className="flex items-center justify-between rounded px-1.5 py-0.5 text-xs hover:bg-muted"
                    >
                      <span className="font-mono">{e.label}</span>
                      <span className="flex items-center gap-1 text-muted-foreground">
                        p{e.page + 1}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-5"
                          aria-label={`Remove ${e.label}`}
                          data-testid={`bulk-review-remove-${e.label}`}
                          onClick={() => selection.remove([id])}
                        >
                          <X className="size-3" />
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
            <Button
              size="sm"
              variant="ghost"
              className="h-7"
              data-testid="bulk-clear"
              onClick={selection.clear}
            >
              Clear
            </Button>
            {background && (
              <span
                className="text-xs text-muted-foreground"
                data-testid="bulk-background-hint"
              >
                Will run in background
              </span>
            )}
          </div>
          <div className="flex gap-2">
            {actions.map((a) => (
              <Button
                key={a.action}
                size="sm"
                variant={a.destructive ? "outline" : "secondary"}
                className={a.destructive ? "text-crit" : undefined}
                disabled={busy}
                data-testid={`bulk-action-${a.action}`}
                onClick={() => open(a)}
              >
                {a.icon}
                {a.label}
              </Button>
            ))}
          </div>
        </div>
      )}

      <BulkJobProgress
        state={state}
        verb={verbFor}
        noun={noun}
        onDismiss={dismiss}
      />

      <Dialog
        open={active !== null}
        onOpenChange={(o) => !o && setActive(null)}
      >
        <DialogContent data-testid="bulk-dialog">
          {active && (
            <>
              <DialogHeader>
                <DialogTitle>{active.title(count)}</DialogTitle>
                {active.description && (
                  <DialogDescription>
                    {active.description(count)}
                  </DialogDescription>
                )}
              </DialogHeader>
              {active.renderForm?.(form, (patch) => {
                setFormError(null);
                setForm((f) => ({ ...f, ...patch }));
              })}
              {formError && (
                <p className="text-xs text-crit" data-testid="bulk-form-error">
                  {formError}
                </p>
              )}
              {background && (
                <p className="text-xs text-muted-foreground">
                  More than {BULK_SYNC_THRESHOLD} {noun.many} selected — this
                  runs as a background job and progress is shown above the
                  table.
                </p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setActive(null)}>
                  Cancel
                </Button>
                <Button
                  data-testid="bulk-confirm"
                  variant={active.destructive ? "destructive" : "default"}
                  onClick={() => void confirm()}
                >
                  {active.confirmLabel}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
