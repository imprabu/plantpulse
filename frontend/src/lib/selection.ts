import { useCallback, useEffect, useMemo, useState } from "react";

/** A selected row, remembered with the page it was picked on so selections survive paging. */
export type SelectionEntry = { label: string; page: number };
export type SelectionKey = string | number;
export type SelectionMap<K extends SelectionKey = SelectionKey> = ReadonlyMap<
  K,
  SelectionEntry
>;
export type SelectableRow<K extends SelectionKey = SelectionKey> = {
  id: K;
  label: string;
};
export type PageSelectionState = "none" | "some" | "all";

export function toggleSelection<K extends SelectionKey>(
  map: SelectionMap<K>,
  row: SelectableRow<K>,
  page: number,
  checked: boolean,
): Map<K, SelectionEntry> {
  const next = new Map(map);
  if (checked) next.set(row.id, { label: row.label, page });
  else next.delete(row.id);
  return next;
}

export function setPageSelection<K extends SelectionKey>(
  map: SelectionMap<K>,
  rows: readonly SelectableRow<K>[],
  page: number,
  checked: boolean,
): Map<K, SelectionEntry> {
  const next = new Map(map);
  for (const row of rows) {
    if (checked) {
      if (!next.has(row.id)) next.set(row.id, { label: row.label, page });
    } else next.delete(row.id);
  }
  return next;
}

export function pageSelectionState<K extends SelectionKey>(
  map: SelectionMap<K>,
  ids: readonly K[],
): PageSelectionState {
  if (ids.length === 0) return "none";
  const selected = ids.filter((id) => map.has(id)).length;
  if (selected === 0) return "none";
  return selected === ids.length ? "all" : "some";
}

export function removeFromSelection<K extends SelectionKey>(
  map: SelectionMap<K>,
  ids: Iterable<K>,
): Map<K, SelectionEntry> {
  const next = new Map(map);
  for (const id of ids) next.delete(id);
  return next;
}

export function pagesTouched(map: SelectionMap): number {
  return new Set([...map.values()].map((e) => e.page)).size;
}

/**
 * Cross-page selection for paged tables. Changing page/size/search keeps the selection;
 * changing {@code resetKey} (e.g. the account) clears it.
 */
export function useSelection<K extends SelectionKey = SelectionKey>(
  resetKey?: unknown,
) {
  const [map, setMap] = useState<Map<K, SelectionEntry>>(() => new Map());

  useEffect(() => {
    setMap(new Map());
  }, [resetKey]);

  const toggle = useCallback(
    (row: SelectableRow<K>, page: number, checked: boolean) =>
      setMap((m) => toggleSelection(m, row, page, checked)),
    [],
  );
  const setPage = useCallback(
    (rows: readonly SelectableRow<K>[], page: number, checked: boolean) =>
      setMap((m) => setPageSelection(m, rows, page, checked)),
    [],
  );
  const remove = useCallback(
    (ids: Iterable<K>) => setMap((m) => removeFromSelection(m, ids)),
    [],
  );
  const clear = useCallback(() => setMap(new Map()), []);
  const pageState = useCallback(
    (ids: readonly K[]) => pageSelectionState(map, ids),
    [map],
  );

  return useMemo(
    () => ({
      map: map as SelectionMap<K>,
      size: map.size,
      ids: [...map.keys()],
      entries: [...map.entries()],
      pagesTouched: pagesTouched(map),
      has: (id: K) => map.has(id),
      toggle,
      setPage,
      pageState,
      remove,
      clear,
    }),
    [map, toggle, setPage, pageState, remove, clear],
  );
}

export type Selection<K extends SelectionKey = SelectionKey> = ReturnType<
  typeof useSelection<K>
>;
