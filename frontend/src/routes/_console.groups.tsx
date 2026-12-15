import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, Pencil, Plus, Power, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import {
  Gate,
  NativeSelect,
  PageHeader,
  Panel,
  StatusBadge,
  meta,
  td,
  th,
} from "@/components/pp";
import { BulkActionBar } from "@/components/bulk/BulkActionBar";
import { GroupFormFields } from "@/components/groups/GroupFormFields";
import { allowedActions } from "@/components/bulk/bulk";
import {
  GROUP_BULK_NOUN,
  operationalStatusLabel,
  groupBulkActions,
} from "@/components/groups/groupBulkActions";
import {
  emptyGroupForm,
  formatDate,
  validateGroupForm,
  type GroupFormValues,
} from "@/components/groups/groupForm";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PAGE_SIZES, PaginationBar } from "@/components/ui/pagination-bar";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSession } from "@/lib/session";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { ApiError, isUnauthorized } from "@/lib/api/http";
import {
  GROUP_OPERATIONAL_STATUSES,
  type GroupDto,
  type GroupKind,
  type GroupOperationalStatus,
  type GroupPageItem,
} from "@/lib/api/types";
import { useSelection } from "@/lib/selection";
import { mapDevice, mapGroup } from "@/lib/api/mappers";
import { cn } from "@/lib/utils";

/**
 * `view` is the code of the site open in the detail sheet, so it can be linked, refreshed and closed with Back.
 * `status` filters by operational status.
 */
type GroupsSearch = {
  page?: number;
  size?: number;
  q?: string;
  status?: GroupOperationalStatus | undefined;
  view?: string | undefined;
};

const DEFAULT_PAGE_SIZE = 20;

export const Route = createFileRoute("/_console/groups")({
  validateSearch: (s: Record<string, unknown>): GroupsSearch => {
    const page = Number(s["page"]);
    const size = Number(s["size"]);
    const q = typeof s["q"] === "string" ? s["q"].trim() : "";
    const view = typeof s["view"] === "string" ? s["view"].trim() : "";
    const status = (GROUP_OPERATIONAL_STATUSES as readonly unknown[]).includes(
      s["status"],
    )
      ? (s["status"] as GroupOperationalStatus)
      : undefined;
    return {
      ...(Number.isInteger(page) && page > 0 ? { page } : {}),
      ...((PAGE_SIZES as readonly number[]).includes(size) &&
      size !== DEFAULT_PAGE_SIZE
        ? { size }
        : {}),
      ...(q ? { q } : {}),
      ...(status ? { status } : {}),
      ...(view ? { view } : {}),
    };
  },
  head: () =>
    meta(
      "Groups",
      "Group registry with codes, timezones, status and device counts.",
    ),
  component: Groups,
});

const errorMessage = (e: unknown, fallback: string) =>
  e instanceof ApiError && e.message ? e.message : fallback;

function Groups() {
  const {
    scopedDevices,
    can,
    setSites,
    setDevices,
    allSites,
    authToken,
    accountDomain,
    t,
    term,
  } = useSession();
  const ctx = useMemo(
    () => ({ token: authToken, accountDomain }),
    [authToken, accountDomain],
  );
  const search = Route.useSearch();
  const page = search.page ?? 0;
  const size = search.size ?? DEFAULT_PAGE_SIZE;
  const q = search.q ?? "";
  const statusFilter = search.status;
  const viewCode = search.view ?? "";
  const navigate = useNavigate({ from: Route.fullPath });
  const setSearch = useCallback(
    (patch: GroupsSearch) =>
      void navigate({
        search: (prev: GroupsSearch) => {
          const next = { ...prev, ...patch };
          return Object.fromEntries(
            Object.entries(next).filter(
              ([k, v]) =>
                v !== undefined &&
                v !== "" &&
                !(k === "page" && v === 0) &&
                !(k === "size" && v === DEFAULT_PAGE_SIZE),
            ),
          ) as GroupsSearch;
        },
        replace: true,
      }),
    [navigate],
  );
  const [qInput, setQInput] = useState(q);
  /** Rows, total and paging always describe the same response, so selection never mixes pages. */
  const [loaded, setLoaded] = useState<{
    items: GroupPageItem[];
    total: number;
    page: number;
    size: number;
  }>({ items: [], total: 0, page, size });
  const { items: rows, total } = loaded;
  const loadSeq = useRef(0);
  const [kinds, setKinds] = useState<GroupKind[]>([]);
  const [loading, setLoading] = useState(true);
  const selection = useSelection<number>(accountDomain);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<GroupFormValues>(emptyGroupForm());
  const patchForm = (patch: Partial<GroupFormValues>) =>
    setForm((prev) => ({ ...prev, ...patch }));
  const [newKindLabel, setNewKindLabel] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});

  const [viewing, setViewing] = useState<GroupDto | null>(null);
  const [viewNonce, setViewNonce] = useState(0);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const closeView = useCallback(
    () => setSearch({ view: undefined }),
    [setSearch],
  );
  const [editing, setEditing] = useState<GroupDto | null>(null);
  const [archiving, setArchiving] = useState<GroupDto | null>(null);
  const [busy, setBusy] = useState(false);

  const kindLabel = (code?: string) =>
    kinds.find((k) => k.code === code)?.label ?? code ?? "";
  const devicesAt = (code: string) =>
    scopedDevices.filter((d) => d.siteCode === code);

  const loadPage = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const res = await plantpulse.listGroupsPage(
        { page, size, q, operationalStatus: statusFilter },
        ctx,
      );
      if (seq !== loadSeq.current) return;
      if (res.items.length === 0 && page > 0 && res.totalElements > 0) {
        setSearch({ page: Math.max(0, res.totalPages - 1) });
        return;
      }
      setLoaded({ items: res.items, total: res.totalElements, page, size });
    } catch (e) {
      if (seq === loadSeq.current && !isUnauthorized(e))
        toast.error("Could not load groups from PlantPulse");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [ctx, page, size, q, statusFilter, setSearch]);

  /** Kinds plus the session's full site/device lists (used by other pages and the view sheet). */
  const loadShared = useCallback(async () => {
    try {
      const kindsReq = plantpulse.listGroupKinds(ctx);
      void kindsReq.then(setKinds, () => undefined);
      const [siteRows, kindRows, devices] = await Promise.all([
        plantpulse.listGroups(ctx),
        kindsReq,
        plantpulse.listDevices({}, ctx).catch(() => []),
      ]);
      const labels = Object.fromEntries(kindRows.map((k) => [k.code, k.label]));
      setSites(siteRows.map((s) => mapGroup(s, labels[s.kind ?? ""])));
      setDevices(devices.map(mapDevice));
    } catch (e) {
      if (!isUnauthorized(e)) toast.error("Could not load group kinds");
    }
  }, [ctx, setSites, setDevices]);

  const reload = async () => {
    await Promise.all([loadPage(), loadShared()]);
  };

  useEffect(() => {
    void loadShared();
  }, [loadShared]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  useEffect(() => {
    setQInput(q);
  }, [q]);

  /** The linked site may be on another page or archived, so it is always fetched by code. */
  useEffect(() => {
    if (!viewCode) {
      setViewing(null);
      return;
    }
    let cancelled = false;
    setViewing((prev) =>
      prev?.code === viewCode
        ? prev
        : (rowsRef.current.find((r) => r.code === viewCode) ?? null),
    );
    plantpulse.getGroup(viewCode, ctx).then(
      (site) => {
        if (!cancelled) setViewing(site);
      },
      (e: unknown) => {
        if (cancelled || isUnauthorized(e)) return;
        toast.error(errorMessage(e, `Group ${viewCode} not found`));
        closeView();
      },
    );
    return () => {
      cancelled = true;
    };
  }, [viewCode, viewNonce, ctx, closeView]);

  useEffect(() => {
    if (qInput.trim() === q) return;
    const t = setTimeout(() => setSearch({ q: qInput.trim(), page: 0 }), 300);
    return () => clearTimeout(t);
  }, [qInput, q, setSearch]);

  useEffect(() => {
    const first = kinds[0]?.code;
    if (first) setForm((f) => (f.kind ? f : { ...f, kind: first }));
  }, [kinds]);

  const addCustomKind = async () => {
    if (!newKindLabel.trim()) return;
    const code = newKindLabel
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    try {
      const created = await plantpulse.createGroupKind(
        { code, label: newKindLabel.trim() },
        ctx,
      );
      setKinds((k) => [...k, created]);
      setForm((prev) => ({ ...prev, kind: created.code }));
      setNewKindLabel("");
      toast.success("Custom kind added");
    } catch {
      toast.error("Could not add kind (admin only)");
    }
  };

  const openCreate = () => {
    setForm(emptyGroupForm(kinds[0]?.code ?? ""));
    setErr({});
    setCreateOpen(true);
  };

  const openEdit = (s: GroupDto) => {
    setForm({
      code: s.code,
      name: s.name,
      timezone: s.timezone ?? "UTC",
      kind: s.kind ?? "",
      address: s.address ?? "",
      description: s.description ?? "",
    });
    setErr({});
    setEditing(s);
  };

  const submitCreate = async () => {
    // The kind <select> displays the first option while state is still empty.
    const values = { ...form, kind: form.kind || kinds[0]?.code || "" };
    const d = validateGroupForm(values, {
      existingCodes: allSites.map((s) => s.code),
    });
    setErr(d);
    if (Object.keys(d).length) return;
    setBusy(true);
    try {
      await plantpulse.createGroup(
        {
          code: values.code,
          name: values.name.trim(),
          kind: values.kind,
          timezone: values.timezone,
          address: values.address || undefined,
          description: values.description || undefined,
        },
        ctx,
      );
      toast.success(`Group ${values.code} created`);
      setCreateOpen(false);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e, "Create group failed"));
    } finally {
      setBusy(false);
    }
  };

  const submitEdit = async () => {
    if (!editing) return;
    const d = validateGroupForm(form, { codeLocked: true });
    setErr(d);
    if (Object.keys(d).length) return;
    setBusy(true);
    try {
      await plantpulse.updateGroup(
        editing.id,
        {
          name: form.name.trim(),
          kind: form.kind,
          timezone: form.timezone,
          address: form.address,
          description: form.description,
        },
        ctx,
      );
      toast.success(`Group ${editing.code} updated`);
      setEditing(null);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e, "Update group failed"));
    } finally {
      setBusy(false);
    }
  };

  const confirmArchive = async () => {
    if (!archiving) return;
    setBusy(true);
    try {
      const res = await plantpulse.archiveGroup(archiving.id, ctx);
      const n = res.affectedDeviceCount ?? 0;
      toast.success(
        `Group ${archiving.code} archived${n ? ` with ${n} device${n === 1 ? "" : "s"}` : ""}`,
      );
      setArchiving(null);
      setViewNonce((n) => n + 1);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e, "Archive group failed"));
    } finally {
      setBusy(false);
    }
  };

  const restoreViewing = async () => {
    if (!viewing) return;
    setBusy(true);
    try {
      const res = await plantpulse.restoreGroup(viewing.id, ctx);
      const n = res.affectedDeviceCount ?? 0;
      toast.success(
        `Group ${viewing.code} restored${n ? ` with ${n} device${n === 1 ? "" : "s"}` : ""}`,
      );
      setViewNonce((v) => v + 1);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e, "Restore group failed"));
    } finally {
      setBusy(false);
    }
  };

  const changeViewingStatus = async (next: GroupOperationalStatus) => {
    if (!viewing) return;
    setBusy(true);
    try {
      await plantpulse.changeGroupStatus(viewing.id, next, ctx);
      toast.success(
        `Group ${viewing.code} marked ${operationalStatusLabel(next).toLowerCase()}`,
      );
      setViewNonce((v) => v + 1);
      await loadPage();
    } catch (e) {
      toast.error(errorMessage(e, "Status change failed"));
    } finally {
      setBusy(false);
    }
  };

  const canEdit = can("group.update");
  const canStatus = can("group.status");
  const canArchive = can("group.archive");
  const archiveCount = archiving ? devicesAt(archiving.code).length : 0;
  const bulkActions = useMemo(
    () => allowedActions(groupBulkActions(kinds), can),
    [kinds, can],
  );
  const canSelect = bulkActions.length > 0;
  const selectableRows = rows
    .filter((s) => (s.status ?? "ACTIVE") === "ACTIVE")
    .map((s) => ({ id: Number(s.id), label: s.code }));
  const pageState = selection.pageState(selectableRows.map((r) => r.id));
  const columns = canSelect ? 8 : 7;
  const viewingArchived = (viewing?.status ?? "ACTIVE") !== "ACTIVE";
  const viewingOpStatus: GroupOperationalStatus =
    viewing?.operationalStatus ?? "ACTIVE";
  const emptyText = (() => {
    const which = statusFilter
      ? operationalStatusLabel(statusFilter).toLowerCase()
      : "";
    const noun = which ? `${which} groups` : "groups";
    return q ? `No ${noun} match “${q}”.` : `No ${noun}.`;
  })();

  return (
    <>
      <PageHeader
        title={term("group", { plural: true })}
        sub={t("Any location that hosts {devices.lower}.")}
      >
        {canArchive && (
          <Button
            asChild
            size="sm"
            variant="outline"
            data-testid="groups-view-archived"
          >
            <Link to="/archive" search={{ tab: "groups" }}>
              <Archive className="size-4" />
              View archived
            </Link>
          </Button>
        )}
        <Gate ok={can("group.create")} priv="group.create">
          <Button size="sm" data-testid="groups-create" onClick={openCreate}>
            <Plus className="size-4" />
            {t("Create {group.lower}")}
          </Button>
        </Gate>
      </PageHeader>
      <Panel>
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-8 pl-7 text-sm"
              placeholder="Search code or name"
              aria-label={t("Search {groups.lower}")}
              data-testid="groups-search"
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
            />
          </div>
          <NativeSelect
            className="h-8 w-40 text-sm"
            aria-label="Filter by status"
            data-testid="groups-status-filter"
            value={statusFilter ?? ""}
            onChange={(e) =>
              setSearch({
                status: (e.target.value || undefined) as
                  GroupOperationalStatus | undefined,
                page: 0,
              })
            }
          >
            <option value="">All statuses</option>
            {GROUP_OPERATIONAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {operationalStatusLabel(s)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {canSelect && (
          <BulkActionBar
            entityType="GROUP"
            noun={GROUP_BULK_NOUN}
            selection={selection}
            actions={bulkActions}
            ctx={ctx}
            onDone={reload}
          />
        )}
        <div className="overflow-x-auto">
          <table className="w-full" data-testid="groups-table">
            <thead className="border-b border-border">
              <tr>
                {canSelect && (
                  <th className={cn(th, "w-8")}>
                    <Checkbox
                      aria-label="Select all groups on this page"
                      data-testid="groups-select-page"
                      disabled={selectableRows.length === 0}
                      checked={
                        pageState === "all"
                          ? true
                          : pageState === "some"
                            ? "indeterminate"
                            : false
                      }
                      onCheckedChange={(c) =>
                        selection.setPage(
                          selectableRows,
                          loaded.page,
                          c === true,
                        )
                      }
                    />
                  </th>
                )}
                <th className={th}>Code</th>
                <th className={th}>Name</th>
                <th className={th}>Kind</th>
                <th className={th}>Address</th>
                <th className={th}>Timezone</th>
                <th className={th}>Status</th>
                <th className={cn(th, "text-right")}>Devices</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td className={td} colSpan={columns}>
                    Loading…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    className={cn(td, "text-muted-foreground")}
                    colSpan={columns}
                  >
                    {emptyText}
                  </td>
                </tr>
              ) : (
                rows.map((s) => (
                  <tr
                    key={s.code}
                    className="hover:bg-muted/40"
                    data-testid={`group-row-${s.code}`}
                    data-selected={selection.has(Number(s.id)) || undefined}
                  >
                    {canSelect && (
                      <td className={cn(td, "w-8")}>
                        <Checkbox
                          aria-label={`Select ${s.code}`}
                          data-testid={`group-select-${s.code}`}
                          disabled={(s.status ?? "ACTIVE") !== "ACTIVE"}
                          checked={selection.has(Number(s.id))}
                          onCheckedChange={(c) =>
                            selection.toggle(
                              { id: Number(s.id), label: s.code },
                              loaded.page,
                              c === true,
                            )
                          }
                        />
                      </td>
                    )}
                    <td className={cn(td, "font-mono text-xs")}>
                      <Link
                        from={Route.fullPath}
                        to="."
                        search={(prev: GroupsSearch) => ({
                          ...prev,
                          view: s.code,
                        })}
                        className="rounded-sm text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Open group ${s.code}`}
                        data-testid={`group-link-${s.code}`}
                      >
                        {s.code}
                      </Link>
                    </td>
                    <td className={td}>{s.name}</td>
                    <td className={cn(td, "text-muted-foreground")}>
                      {kindLabel(s.kind)}
                    </td>
                    <td className={cn(td, "text-muted-foreground text-xs")}>
                      {s.address || "—"}
                    </td>
                    <td className={cn(td, "font-mono text-xs")}>
                      {s.timezone}
                    </td>
                    <td className={td} data-testid={`group-status-${s.code}`}>
                      <StatusBadge status={s.operationalStatus ?? "ACTIVE"} />
                    </td>
                    <td
                      className={cn(
                        td,
                        "text-right font-mono text-xs tabular-nums",
                      )}
                    >
                      {s.deviceCount ?? devicesAt(s.code).length}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={loaded.page}
          size={loaded.size}
          total={total}
          onPage={(p) => setSearch({ page: p })}
          onSize={(n) => setSearch({ size: n, page: 0 })}
        />
      </Panel>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create group</DialogTitle>
          </DialogHeader>
          <GroupFormFields
            value={form}
            onChange={patchForm}
            kinds={kinds}
            errors={err}
            customKind={
              canEdit
                ? {
                    label: newKindLabel,
                    onLabelChange: setNewKindLabel,
                    onAdd: addCustomKind,
                  }
                : undefined
            }
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              data-testid="group-form-submit"
              disabled={busy || kinds.length === 0}
              onClick={submitCreate}
            >
              Create group
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit group {editing?.code}</DialogTitle>
          </DialogHeader>
          <GroupFormFields
            value={form}
            onChange={patchForm}
            kinds={kinds}
            errors={err}
            codeLocked
            customKind={{
              label: newKindLabel,
              onLabelChange: setNewKindLabel,
              onAdd: addCustomKind,
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              data-testid="group-form-submit"
              disabled={busy}
              onClick={submitEdit}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={viewCode !== ""} onOpenChange={(o) => !o && closeView()}>
        <SheetContent className="overflow-y-auto" data-testid="group-view-sheet">
          {!viewing ? (
            <SheetHeader>
              <SheetTitle className="font-mono">{viewCode}</SheetTitle>
              <SheetDescription>Loading…</SheetDescription>
            </SheetHeader>
          ) : (
            <>
              <SheetHeader>
                <SheetTitle className="font-mono">{viewing.code}</SheetTitle>
                <SheetDescription>{viewing.name}</SheetDescription>
              </SheetHeader>
              <dl className="mt-6 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Status</dt>
                <dd
                  className="flex flex-wrap gap-1.5"
                  data-testid="group-view-status"
                >
                  <StatusBadge status={viewingOpStatus} />
                  {viewingArchived && <StatusBadge status="ARCHIVED" />}
                </dd>
                <dt className="text-muted-foreground">Kind</dt>
                <dd>{kindLabel(viewing.kind) || "—"}</dd>
                <dt className="text-muted-foreground">Timezone</dt>
                <dd className="font-mono text-xs">{viewing.timezone}</dd>
                <dt className="text-muted-foreground">Address</dt>
                <dd>{viewing.address || "—"}</dd>
                <dt className="text-muted-foreground">Description</dt>
                <dd className="whitespace-pre-wrap">
                  {viewing.description || "—"}
                </dd>
                <dt className="text-muted-foreground">Created</dt>
                <dd>{formatDate(viewing.createdAt)}</dd>
                <dt className="text-muted-foreground">Updated</dt>
                <dd>{formatDate(viewing.updatedAt)}</dd>
              </dl>
              <h3 className="mt-6 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Devices ({devicesAt(viewing.code).length})
              </h3>
              <ul
                className="mt-2 space-y-1 text-sm"
                data-testid="group-view-devices"
              >
                {devicesAt(viewing.code).length === 0 ? (
                  <li className="text-muted-foreground">No devices.</li>
                ) : (
                  devicesAt(viewing.code).map((d) => (
                    <li key={d.id} className="font-mono text-xs">
                      {d.name}
                    </li>
                  ))
                )}
              </ul>
              {canArchive && viewingArchived && (
                <div className="mt-6 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="group-view-restore"
                    disabled={busy}
                    onClick={() => void restoreViewing()}
                  >
                    <RotateCcw className="size-3.5" />
                    Restore
                  </Button>
                </div>
              )}
              {!viewingArchived && (canEdit || canStatus || canArchive) && (
                <div className="mt-6 flex flex-wrap gap-2">
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="group-view-edit"
                      onClick={() => {
                        const s = viewing;
                        closeView();
                        openEdit(s);
                      }}
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>
                  )}
                  {canStatus && (
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="group-view-toggle-status"
                      disabled={busy}
                      onClick={() =>
                        void changeViewingStatus(
                          viewingOpStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                        )
                      }
                    >
                      <Power className="size-3.5" />
                      {viewingOpStatus === "ACTIVE"
                        ? "Mark inactive"
                        : "Mark active"}
                    </Button>
                  )}
                  {canArchive && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-crit"
                      data-testid="group-view-archive"
                      onClick={() => setArchiving(viewing)}
                    >
                      <Archive className="size-3.5" />
                      Archive
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={archiving !== null}
        onOpenChange={(o) => !o && setArchiving(null)}
      >
        <AlertDialogContent data-testid="group-archive-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive group {archiving?.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              {archiveCount > 0
                ? `${archiveCount} device${archiveCount === 1 ? "" : "s"} at this group will also be archived and stop being served to telemetry ingest.`
                : "This group has no active devices."}{" "}
              You can restore it from the Archive within 30 days; after that it
              is permanently deleted with all its devices.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="group-archive-confirm"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmArchive();
              }}
            >
              Archive group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
