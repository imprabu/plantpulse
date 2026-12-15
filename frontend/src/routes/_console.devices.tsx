import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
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
import { allowedActions } from "@/components/bulk/bulk";
import { DeviceFormDialog } from "@/components/devices/DeviceFormDialog";
import {
  DEVICE_BULK_NOUN,
  deviceBulkActions,
} from "@/components/devices/deviceBulkActions";
import {
  deviceTypesFromBundle,
  emptyDeviceForm,
  type DeviceFormValues,
} from "@/components/devices/deviceForm";
import { formatDate } from "@/components/groups/groupForm";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSession } from "@/lib/session";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { ApiError, isUnauthorized } from "@/lib/api/http";
import type {
  DeviceCustomFieldDef,
  DeviceDto,
  DeviceIoMappingDto,
  DeviceStatusFilter,
} from "@/lib/api/types";
import { useSelection } from "@/lib/selection";
import { mapDevice } from "@/lib/api/mappers";
import { cn } from "@/lib/utils";

type DevicesSearch = {
  page?: number;
  size?: number;
  q?: string;
  group?: string | undefined;
  type?: string | undefined;
  status?: DeviceStatusFilter | undefined;
  view?: string | undefined;
};

const DEFAULT_PAGE_SIZE = 20;
const STATUS_FILTERS = ["ACTIVE", "ARCHIVED"] as const;

export const Route = createFileRoute("/_console/devices")({
  validateSearch: (s: Record<string, unknown>): DevicesSearch => {
    const page = Number(s["page"]);
    const size = Number(s["size"]);
    const q = typeof s["q"] === "string" ? s["q"].trim() : "";
    const group = typeof s["group"] === "string" ? s["group"].trim() : "";
    const type = typeof s["type"] === "string" ? s["type"].trim() : "";
    const view = typeof s["view"] === "string" ? s["view"].trim() : "";
    const status = (STATUS_FILTERS as readonly unknown[]).includes(s["status"])
      ? (s["status"] as DeviceStatusFilter)
      : undefined;
    return {
      ...(Number.isInteger(page) && page > 0 ? { page } : {}),
      ...((PAGE_SIZES as readonly number[]).includes(size) &&
      size !== DEFAULT_PAGE_SIZE
        ? { size }
        : {}),
      ...(q ? { q } : {}),
      ...(group ? { group } : {}),
      ...(type ? { type } : {}),
      ...(status ? { status } : {}),
      ...(view ? { view } : {}),
    };
  },
  head: () =>
    meta(
      "Devices",
      "Device registry with codes, types, groups and archive lifecycle.",
    ),
  component: Devices,
});

const errorMessage = (e: unknown, fallback: string) =>
  e instanceof ApiError && e.message ? e.message : fallback;

function Devices() {
  const {
    can,
    setDevices,
    sites,
    allSites,
    authToken,
    accountDomain,
    t,
    term,
    bundle,
  } = useSession();
  const ctx = useMemo(
    () => ({ token: authToken, accountDomain }),
    [authToken, accountDomain],
  );
  const search = Route.useSearch();
  const page = search.page ?? 0;
  const size = search.size ?? DEFAULT_PAGE_SIZE;
  const q = search.q ?? "";
  const groupFilter = search.group ?? "";
  const typeFilter = search.type ?? "";
  const statusFilter = search.status;
  const viewCode = search.view ?? "";
  const navigate = useNavigate({ from: Route.fullPath });
  const setSearch = useCallback(
    (patch: DevicesSearch) =>
      void navigate({
        search: (prev: DevicesSearch) => {
          const next = { ...prev, ...patch };
          return Object.fromEntries(
            Object.entries(next).filter(
              ([k, v]) =>
                v !== undefined &&
                v !== "" &&
                !(k === "page" && v === 0) &&
                !(k === "size" && v === DEFAULT_PAGE_SIZE),
            ),
          ) as DevicesSearch;
        },
        replace: true,
      }),
    [navigate],
  );

  const [qInput, setQInput] = useState(q);
  const [loaded, setLoaded] = useState<{
    items: DeviceDto[];
    total: number;
    page: number;
    size: number;
  }>({ items: [], total: 0, page, size });
  const { items: rows, total } = loaded;
  const loadSeq = useRef(0);
  const [loading, setLoading] = useState(true);
  const selection = useSelection<number>(accountDomain);

  const [fieldDefs, setFieldDefs] = useState<DeviceCustomFieldDef[]>([]);
  const [allDeviceRows, setAllDeviceRows] = useState<DeviceDto[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [formDevice, setFormDevice] = useState<DeviceDto | null>(null);
  const [formDefaults, setFormDefaults] = useState<
    Partial<DeviceFormValues> | undefined
  >();
  const [lockGroup, setLockGroup] = useState(false);

  const [viewing, setViewing] = useState<DeviceDto | null>(null);
  const [viewNonce, setViewNonce] = useState(0);
  const [ioMappings, setIoMappings] = useState<DeviceIoMappingDto[]>([]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const closeView = useCallback(
    () => setSearch({ view: undefined }),
    [setSearch],
  );

  const [archiving, setArchiving] = useState<DeviceDto | null>(null);
  const [restoring, setRestoring] = useState<DeviceDto | null>(null);
  const [restoringNeedsGroup, setRestoringNeedsGroup] = useState(false);
  const [busy, setBusy] = useState(false);

  const deviceTypes = useMemo(
    () => deviceTypesFromBundle(bundle.deviceTypes),
    [bundle.deviceTypes],
  );
  const typeLabel = (code?: string) =>
    deviceTypes.find((t) => t.code === code)?.label ?? code ?? "";

  const activeGroups = useMemo(
    () =>
      allSites
        .filter((s) => (s.status ?? "ACTIVE") === "ACTIVE")
        .map((s) => ({ id: s.id, code: s.code, name: s.name })),
    [allSites],
  );

  const openRestore = async (d: DeviceDto) => {
    setRestoring(d);
    setRestoringNeedsGroup(false);
    try {
      const g = await plantpulse.getGroup(d.groupCode, ctx);
      setRestoringNeedsGroup((g.status ?? "ACTIVE") === "ARCHIVED");
    } catch {
      // fall back to short confirm if group lookup fails
      setRestoringNeedsGroup(false);
    }
  };

  const loadPage = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const res = await plantpulse.listDevicesPage(
        {
          page,
          size,
          q,
          groupCode: groupFilter || undefined,
          deviceType: typeFilter || undefined,
          status: statusFilter ?? "ACTIVE",
        },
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
        toast.error("Could not load devices from PlantPulse");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [ctx, page, size, q, groupFilter, typeFilter, statusFilter, setSearch]);

  const loadShared = useCallback(async () => {
    try {
      const [devices, fields] = await Promise.all([
        plantpulse.listDevices({}, ctx).catch(() => [] as DeviceDto[]),
        plantpulse.listDeviceCustomFields(ctx).catch(() => [] as DeviceCustomFieldDef[]),
      ]);
      setAllDeviceRows(devices);
      setDevices(devices.map(mapDevice));
      setFieldDefs(fields);
    } catch (e) {
      if (!isUnauthorized(e)) toast.error("Could not load device catalog");
    }
  }, [ctx, setDevices]);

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

  useEffect(() => {
    if (qInput.trim() === q) return;
    const t = setTimeout(() => setSearch({ q: qInput.trim(), page: 0 }), 300);
    return () => clearTimeout(t);
  }, [qInput, q, setSearch]);

  useEffect(() => {
    if (!viewCode) {
      setViewing(null);
      setIoMappings([]);
      return;
    }
    let cancelled = false;
    setViewing((prev) =>
      prev?.deviceCode === viewCode
        ? prev
        : (rowsRef.current.find((r) => r.deviceCode === viewCode) ?? null),
    );
    plantpulse.getDevice(viewCode, ctx).then(
      (device) => {
        if (!cancelled) setViewing(device);
      },
      (e: unknown) => {
        if (cancelled || isUnauthorized(e)) return;
        toast.error(errorMessage(e, `Device ${viewCode} not found`));
        closeView();
      },
    );
    plantpulse.listDeviceIoMappings(viewCode, ctx).then(
      (rows) => {
        if (!cancelled) setIoMappings(rows);
      },
      () => {
        if (!cancelled) setIoMappings([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [viewCode, viewNonce, ctx, closeView]);

  const openCreate = (defaults?: Partial<DeviceFormValues>, lock = false) => {
    setFormMode("create");
    setFormDevice(null);
    setFormDefaults(
      defaults ??
        emptyDeviceForm({
          groupId: activeGroups[0]?.id ?? "",
          deviceType: deviceTypes[0]?.code ?? "",
        }),
    );
    setLockGroup(lock);
    setFormOpen(true);
  };

  const openEdit = (d: DeviceDto) => {
    setFormMode("edit");
    setFormDevice(d);
    setFormDefaults(undefined);
    setLockGroup(false);
    setFormOpen(true);
  };

  const confirmArchive = async () => {
    if (!archiving) return;
    setBusy(true);
    try {
      await plantpulse.archiveDevice(archiving.id, ctx);
      toast.success(`Device ${archiving.deviceCode} archived`);
      setArchiving(null);
      setViewNonce((n) => n + 1);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e, "Archive device failed"));
    } finally {
      setBusy(false);
    }
  };

  const confirmRestore = async () => {
    if (!restoring) return;
    setBusy(true);
    try {
      const res = await plantpulse.restoreDevice(restoring.id, ctx);
      if (res.parentGroupRestored) {
        const n = res.affectedDeviceCount ?? 0;
        toast.success(
          `Device ${restoring.deviceCode} restored; ${term("group").toLowerCase()} ${res.groupCode ?? restoring.groupCode} restored${n ? ` with ${n} device${n === 1 ? "" : "s"}` : ""}`,
        );
      } else {
        toast.success(`Device ${restoring.deviceCode} restored`);
      }
      setRestoring(null);
      setRestoringNeedsGroup(false);
      setViewNonce((n) => n + 1);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e, "Restore device failed"));
    } finally {
      setBusy(false);
    }
  };

  const canProvision = can("device.provision");
  const bulkActions = useMemo(
    () => allowedActions(deviceBulkActions(), can),
    [can],
  );
  const canSelect = bulkActions.length > 0 && (statusFilter ?? "ACTIVE") === "ACTIVE";
  const selectableRows = rows
    .filter((d) => (d.status ?? "ACTIVE") === "ACTIVE")
    .map((d) => ({ id: Number(d.id), label: d.deviceCode }));
  const pageState = selection.pageState(selectableRows.map((r) => r.id));
  const columns = canSelect ? 7 : 6;
  const viewingArchived = (viewing?.status ?? "ACTIVE") !== "ACTIVE";

  const emptyText = (() => {
    const which =
      statusFilter === "ARCHIVED"
        ? "archived"
        : statusFilter === "ACTIVE"
          ? "active"
          : "";
    const noun = which
      ? `${which} ${term("device", { plural: true, lower: true })}`
      : term("device", { plural: true, lower: true });
    return q ? `No ${noun} match “${q}”.` : `No ${noun}.`;
  })();

  const parentDeviceList = useMemo(
    () =>
      allDeviceRows.map((d) => ({
        id: String(d.id),
        label: d.deviceCode,
        groupId: String(d.groupId),
      })),
    [allDeviceRows],
  );

  return (
    <>
      <PageHeader
        title={term("device", { plural: true })}
        sub={t("Anything that sends signals under a {group.lower}.")}
      >
        {canProvision && (
          <Button
            asChild
            size="sm"
            variant="outline"
            data-testid="devices-view-archived"
          >
            <Link to="/archive" search={{ tab: "devices" }}>
              <Archive className="size-4" />
              View archived
            </Link>
          </Button>
        )}
        <Gate ok={canProvision} priv="device.provision">
          <Button
            size="sm"
            data-testid="devices-create"
            onClick={() => openCreate()}
          >
            <Plus className="size-4" />
            {t("Add {device.lower}")}
          </Button>
        </Gate>
      </PageHeader>
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-8 pl-7 text-sm"
              placeholder="Search code, model or serial"
              aria-label={t("Search {devices.lower}")}
              data-testid="devices-search"
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
            />
          </div>
          <NativeSelect
            className="h-8 w-44 text-sm"
            aria-label={t("Filter by {group.lower}")}
            data-testid="devices-group-filter"
            value={groupFilter}
            onChange={(e) =>
              setSearch({ group: e.target.value || undefined, page: 0 })
            }
          >
            <option value="">{t("All {groups.lower}")}</option>
            {sites.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            className="h-8 w-40 text-sm"
            aria-label="Filter by type"
            data-testid="devices-type-filter"
            value={typeFilter}
            onChange={(e) =>
              setSearch({ type: e.target.value || undefined, page: 0 })
            }
          >
            <option value="">All types</option>
            {deviceTypes.map((dt) => (
              <option key={dt.code} value={dt.code}>
                {dt.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            className="h-8 w-36 text-sm"
            aria-label="Filter by status"
            data-testid="devices-status-filter"
            value={statusFilter ?? "ACTIVE"}
            onChange={(e) =>
              setSearch({
                status: (e.target.value || undefined) as
                  | DeviceStatusFilter
                  | undefined,
                page: 0,
              })
            }
          >
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </NativeSelect>
        </div>
        {canSelect && (
          <BulkActionBar
            entityType="DEVICE"
            noun={DEVICE_BULK_NOUN}
            selection={selection}
            actions={bulkActions}
            ctx={ctx}
            onDone={reload}
          />
        )}
        <div className="overflow-x-auto">
          <table className="w-full" data-testid="devices-table">
            <thead className="border-b border-border">
              <tr>
                {canSelect && (
                  <th className={cn(th, "w-8")}>
                    <Checkbox
                      aria-label="Select all devices on this page"
                      data-testid="devices-select-page"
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
                <th className={th}>Type</th>
                <th className={th}>{term("group")}</th>
                <th className={th}>Model</th>
                <th className={th}>Serial</th>
                <th className={th}>Status</th>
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
                rows.map((d) => (
                  <tr
                    key={String(d.id)}
                    className="hover:bg-muted/40"
                    data-testid={`device-row-${d.deviceCode}`}
                    data-selected={
                      selection.has(Number(d.id)) || undefined
                    }
                  >
                    {canSelect && (
                      <td className={cn(td, "w-8")}>
                        <Checkbox
                          aria-label={`Select ${d.deviceCode}`}
                          data-testid={`device-select-${d.deviceCode}`}
                          disabled={(d.status ?? "ACTIVE") !== "ACTIVE"}
                          checked={selection.has(Number(d.id))}
                          onCheckedChange={(c) =>
                            selection.toggle(
                              {
                                id: Number(d.id),
                                label: d.deviceCode,
                              },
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
                        search={(prev: DevicesSearch) => ({
                          ...prev,
                          view: d.deviceCode,
                        })}
                        className="rounded-sm text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Open device ${d.deviceCode}`}
                        data-testid={`device-link-${d.deviceCode}`}
                      >
                        {d.deviceCode}
                      </Link>
                    </td>
                    <td className={cn(td, "text-muted-foreground")}>
                      {typeLabel(d.deviceType)}
                    </td>
                    <td className={cn(td, "font-mono text-xs text-primary")}>
                      {d.groupCode}
                    </td>
                    <td className={td}>{d.model || "—"}</td>
                    <td className={cn(td, "font-mono text-xs")}>
                      {d.serial || "—"}
                    </td>
                    <td className={td} data-testid={`device-status-${d.deviceCode}`}>
                      <StatusBadge status={d.status ?? "ACTIVE"} />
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

      <DeviceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        mode={formMode}
        device={formDevice}
        defaults={formDefaults}
        lockGroup={lockGroup}
        groups={activeGroups}
        devices={parentDeviceList}
        deviceTypes={deviceTypes}
        fieldDefs={fieldDefs}
        ctx={ctx}
        onSaved={async () => {
          await reload();
        }}
      />

      <Sheet open={viewCode !== ""} onOpenChange={(o) => !o && closeView()}>
        <SheetContent className="overflow-y-auto" data-testid="device-view-sheet">
          {!viewing ? (
            <SheetHeader>
              <SheetTitle className="font-mono">{viewCode}</SheetTitle>
              <SheetDescription>Loading…</SheetDescription>
            </SheetHeader>
          ) : (
            <>
              <SheetHeader>
                <SheetTitle className="font-mono">
                  {viewing.deviceCode}
                </SheetTitle>
                <SheetDescription>
                  {typeLabel(viewing.deviceType)} · {viewing.groupCode}
                </SheetDescription>
              </SheetHeader>
              <dl className="mt-6 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Status</dt>
                <dd data-testid="device-view-status">
                  <StatusBadge status={viewing.status ?? "ACTIVE"} />
                </dd>
                <dt className="text-muted-foreground">Type</dt>
                <dd>{typeLabel(viewing.deviceType)}</dd>
                <dt className="text-muted-foreground">{term("group")}</dt>
                <dd className="font-mono text-xs">{viewing.groupCode}</dd>
                <dt className="text-muted-foreground">Model</dt>
                <dd>{viewing.model || "—"}</dd>
                <dt className="text-muted-foreground">Serial</dt>
                <dd className="font-mono text-xs">{viewing.serial || "—"}</dd>
                <dt className="text-muted-foreground">Parent</dt>
                <dd className="font-mono text-xs">
                  {viewing.parentDeviceId != null
                    ? allDeviceRows.find(
                        (d) => String(d.id) === String(viewing.parentDeviceId),
                      )?.deviceCode ?? String(viewing.parentDeviceId)
                    : "—"}
                </dd>
                <dt className="text-muted-foreground">Created</dt>
                <dd>{formatDate(viewing.createdAt)}</dd>
                <dt className="text-muted-foreground">Updated</dt>
                <dd>{formatDate(viewing.updatedAt)}</dd>
                {viewingArchived && (
                  <>
                    <dt className="text-muted-foreground">Archived</dt>
                    <dd>{formatDate(viewing.archivedAt)}</dd>
                  </>
                )}
              </dl>
              {ioMappings.length > 0 && (
                <>
                  <h3 className="mt-6 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    IO mappings ({ioMappings.length})
                  </h3>
                  <ul
                    className="mt-2 space-y-1 text-sm"
                    data-testid="device-view-io"
                  >
                    {ioMappings.map((m) => (
                      <li
                        key={`${m.internalKey}-${m.deviceMetricParameter}`}
                        className="font-mono text-xs"
                      >
                        {m.deviceMetricParameter} → {m.internalKey}
                        {m.unit ? ` (${m.unit})` : ""}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {canProvision && viewingArchived && (
                <div className="mt-6 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="device-view-restore"
                    disabled={busy}
                    onClick={() => void openRestore(viewing)}
                  >
                    <RotateCcw className="size-3.5" />
                    Restore
                  </Button>
                </div>
              )}
              {canProvision && !viewingArchived && (
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="device-view-edit"
                    onClick={() => {
                      const d = viewing;
                      closeView();
                      openEdit(d);
                    }}
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="device-view-add-child"
                    onClick={() => {
                      const d = viewing;
                      closeView();
                      openCreate(
                        {
                          groupId: String(d.groupId),
                          deviceType: deviceTypes[0]?.code ?? "",
                          parentDeviceId: String(d.id),
                        },
                        true,
                      );
                    }}
                  >
                    <Plus className="size-3.5" />
                    Add child
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-crit"
                    data-testid="device-view-archive"
                    onClick={() => setArchiving(viewing)}
                  >
                    <Archive className="size-3.5" />
                    Archive
                  </Button>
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
        <AlertDialogContent data-testid="device-archive-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Archive device {archiving?.deviceCode}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This device will stop being served to telemetry ingest. You can
              restore it from the Archive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="device-archive-confirm"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmArchive();
              }}
            >
              Archive device
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={restoring !== null}
        onOpenChange={(o) => {
          if (!o) {
            setRestoring(null);
            setRestoringNeedsGroup(false);
          }
        }}
      >
        <AlertDialogContent data-testid="device-restore-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Restore device {restoring?.deviceCode}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {restoringNeedsGroup
                ? `Restoring this device will also restore ${term("group").toLowerCase()} ${restoring?.groupCode}. Other devices archived with that ${term("group").toLowerCase()} may be restored too.`
                : "The device will become active again and be served to telemetry ingest."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="device-restore-confirm"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmRestore();
              }}
            >
              Restore device
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
