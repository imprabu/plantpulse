import { useCallback, useEffect, useRef, useState } from "react";
import { plantpulse, type ClientCtx } from "@/lib/api/plantpulseClient";
import { ApiError, isUnauthorized } from "@/lib/api/http";
import type { BulkEntityType, BulkItemResult, BulkJob } from "@/lib/api/types";

const POLL_MS = 1500;
const TERMINAL = new Set(["SUCCEEDED", "PARTIAL", "FAILED"]);

export type BulkRunState =
  | { phase: "idle" }
  | { phase: "submitting"; action: string; count: number }
  | { phase: "running"; action: string; job: BulkJob }
  | {
      phase: "done";
      action: string;
      results: BulkItemResult[];
      jobId?: number;
    };

/**
 * Submits a bulk request and, when the server queues it, polls the job until it finishes.
 * {@code onFinished} receives per-item results either way.
 */
export function useBulkJob({
  entityType,
  ctx,
  onFinished,
  pollMs = POLL_MS,
}: {
  entityType: BulkEntityType;
  ctx: ClientCtx;
  onFinished: (action: string, results: BulkItemResult[]) => void;
  pollMs?: number;
}) {
  const [state, setState] = useState<BulkRunState>({ phase: "idle" });
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const finish = useCallback(
    (action: string, results: BulkItemResult[], jobId?: number) => {
      if (!alive.current) return;
      setState({ phase: "done", action, results, ...(jobId ? { jobId } : {}) });
      finishedRef.current(action, results);
    },
    [],
  );

  const poll = useCallback(
    (action: string, jobId: number) => {
      timer.current = setTimeout(async () => {
        if (!alive.current) return;
        try {
          const job = await plantpulse.getBulkJob(jobId, ctxRef.current);
          if (!alive.current) return;
          if (TERMINAL.has(job.status))
            finish(action, job.results ?? [], jobId);
          else {
            setState({ phase: "running", action, job });
            poll(action, jobId);
          }
        } catch (e) {
          if (isUnauthorized(e) || !alive.current) return;
          poll(action, jobId);
        }
      }, pollMs);
    },
    [finish, pollMs],
  );

  const run = useCallback(
    async (
      action: string,
      ids: number[],
      payload?: Record<string, unknown>,
    ) => {
      setState({ phase: "submitting", action, count: ids.length });
      try {
        const res = await plantpulse.submitBulk(
          { entityType, action, ids, ...(payload ? { payload } : {}) },
          ctxRef.current,
        );
        if (res.mode === "SYNC") {
          finish(action, res.results);
          return;
        }
        setState({
          phase: "running",
          action,
          job: {
            id: res.jobId,
            entityType,
            action,
            status: "QUEUED",
            total: ids.length,
            processed: 0,
            succeeded: 0,
            failed: 0,
            skipped: 0,
          },
        });
        poll(action, res.jobId);
      } catch (e) {
        if (!alive.current) return;
        setState({ phase: "idle" });
        throw e instanceof ApiError ? e : new Error("Bulk action failed");
      }
    },
    [entityType, finish, poll],
  );

  const dismiss = useCallback(() => setState({ phase: "idle" }), []);

  return { state, run, dismiss };
}
