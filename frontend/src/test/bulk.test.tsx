import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  pageSelectionState,
  pagesTouched,
  removeFromSelection,
  setPageSelection,
  toggleSelection,
  useSelection,
} from "@/lib/selection";
import {
  allowedActions,
  settledIds,
  summarize,
  summaryText,
} from "@/components/bulk/bulk";
import {
  buildGroupModifyPayload,
  buildGroupStatusPayload,
  groupBulkActions,
} from "@/components/groups/groupBulkActions";
import {
  buildDeviceModifyPayload,
  deviceBulkActions,
} from "@/components/devices/deviceBulkActions";
import { names } from "@/test/names";
import type { BulkItemResult } from "@/lib/api/types";

const rows = (ids: number[]) => ids.map((id) => ({ id, label: `S-${id}` }));

describe("selection helpers", () => {
  it("keeps selections from other pages when a page is toggled", () => {
    let m = setPageSelection(new Map(), rows([1, 2, 3]), 0, true);
    m = setPageSelection(m, rows([11, 12]), 1, true);
    expect([...m.keys()]).toEqual([1, 2, 3, 11, 12]);
    expect(pagesTouched(m)).toBe(2);

    m = setPageSelection(m, rows([11, 12]), 1, false);
    expect([...m.keys()]).toEqual([1, 2, 3]);
    expect(pagesTouched(m)).toBe(1);
  });

  it("reports none, some and all for the current page", () => {
    const m = toggleSelection(new Map(), { id: 2, label: "S-2" }, 0, true);
    expect(pageSelectionState(m, [1, 2, 3])).toBe("some");
    expect(pageSelectionState(m, [2])).toBe("all");
    expect(pageSelectionState(m, [4, 5])).toBe("none");
    expect(pageSelectionState(m, [])).toBe("none");
  });

  it("does not move an item to a new page when re-selected via page select", () => {
    let m = toggleSelection(new Map(), { id: 1, label: "S-1" }, 0, true);
    m = setPageSelection(m, rows([1, 2]), 3, true);
    expect(m.get(1)?.page).toBe(0);
    expect(m.get(2)?.page).toBe(3);
  });

  it("removes given ids only", () => {
    const m = removeFromSelection(setPageSelection(new Map(), rows([1, 2, 3]), 0, true), [1, 3]);
    expect([...m.keys()]).toEqual([2]);
  });

  it("useSelection clears when the reset key changes", () => {
    const { result, rerender } = renderHook(({ k }) => useSelection<number>(k), {
      initialProps: { k: "acme" },
    });
    act(() => result.current.setPage(rows([1, 2]), 0, true));
    expect(result.current.size).toBe(2);
    rerender({ k: "acme" });
    expect(result.current.size).toBe(2);
    rerender({ k: "other" });
    expect(result.current.size).toBe(0);
  });
});

describe("bulk summary", () => {
  const results: BulkItemResult[] = [
    { id: 1, label: "A", status: "SUCCEEDED" },
    { id: 2, label: "B", status: "SKIPPED", error: "Already archived" },
    { id: 3, label: "C", status: "FAILED", error: "Not allowed for this site" },
    { id: 4, label: "D", status: "SUCCEEDED" },
  ];

  it("counts statuses and keeps failed items selected", () => {
    const s = summarize(results);
    expect(s.succeeded).toBe(2);
    expect(s.skipped).toBe(1);
    expect(s.failed.map((f) => f.id)).toEqual([3]);
    expect(settledIds(results)).toEqual([1, 2, 4]);
    expect(summaryText(s, "archived", { one: "group", many: "groups" })).toBe(
      "2 groups archived, 1 skipped, 1 failed",
    );
    expect(summaryText(summarize(results.slice(0, 1)), "archived", { one: "group", many: "groups" })).toBe(
      "1 group archived",
    );
  });
});

describe("group modify payload", () => {
  it("sends only ticked fields", () => {
    expect(
      buildGroupModifyPayload({
        applyKind: false,
        kind: "STP",
        applyTimezone: true,
        timezone: "Asia/Kolkata",
        applyAddress: true,
        address: "  12 Lake Road ",
      }),
    ).toEqual({ payload: { timezone: "Asia/Kolkata", address: "12 Lake Road" } });
  });

  it("allows clearing the address and rejects an empty change", () => {
    expect(buildGroupModifyPayload({ applyAddress: true, address: "" })).toEqual({
      payload: { address: "" },
    });
    expect(buildGroupModifyPayload({ applyKind: false })).toEqual({
      error: "Select at least one field to change",
    });
    expect(buildGroupModifyPayload({ applyAddress: true, address: "x".repeat(513) })).toHaveProperty("error");
  });
});

describe("group status and privileges", () => {
  it("builds a status payload only for known statuses", () => {
    expect(buildGroupStatusPayload({ status: "INACTIVE" })).toEqual({
      payload: { status: "INACTIVE" },
    });
    expect(buildGroupStatusPayload({ status: "PAUSED" })).toEqual({
      error: "Choose a status",
    });
  });

  it("offers only the bulk actions the user holds a privilege for", () => {
    const actions = groupBulkActions([]);
    const held = new Set([`${names.privPrefix}.status`]);
    expect(
      allowedActions(actions, (p) => held.has(p)).map((a) => a.action),
    ).toEqual(["STATUS"]);
    expect(allowedActions(actions, () => false)).toEqual([]);
    expect(
      allowedActions(actions, () => true).map((a) => a.privilege),
    ).toEqual([
      `${names.privPrefix}.status`,
      `${names.privPrefix}.archive`,
      `${names.privPrefix}.update`,
    ]);
  });
});

describe("device modify payload", () => {
  it("mirrors group toggle behaviour for model/serial/parent", () => {
    expect(
      buildDeviceModifyPayload({
        applyModel: true,
        model: "X",
        applySerial: true,
        serial: "",
        applyParent: false,
      }),
    ).toEqual({ payload: { model: "X", serial: null } });
    expect(deviceBulkActions().map((a) => a.action)).toEqual([
      "ARCHIVE",
      "MODIFY",
    ]);
  });
});
