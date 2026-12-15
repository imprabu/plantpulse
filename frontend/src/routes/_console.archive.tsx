import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArchiveRestore } from "lucide-react";
import { toast } from "sonner";
import { Gate, PageHeader, Panel, meta, td, th } from "@/components/pp";
import { daysUntil, formatDate } from "@/components/groups/groupForm";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/lib/session";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { ApiError, isUnauthorized } from "@/lib/api/http";
import type { DeviceDto, GroupDto } from "@/lib/api/types";
import { mapDevice, mapGroup } from "@/lib/api/mappers";
import { cn } from "@/lib/utils";

const TABS = ["groups", "devices"] as const;
type ArchiveTab = (typeof TABS)[number];

export const Route = createFileRoute("/_console/archive")({
  validateSearch: (s: Record<string, unknown>): { tab: ArchiveTab } => ({
    tab: TABS.includes(s["tab"] as ArchiveTab)
      ? (s["tab"] as ArchiveTab)
      : "groups",
  }),
  head: () =>
    meta(
      "Archive",
      "Archived groups and devices — restore within the retention window before permanent deletion.",
    ),
  component: ArchivePage,
});

function ArchivePage() {
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { can, t, term } = useSession();

  return (
    <>
      <PageHeader
        title="Archive"
        sub={t(
          "Archived {groups.lower} and {devices.lower} — restore within the retention window before permanent deletion.",
        )}
      />
      <Gate ok={can("group.archive") || can("device.provision")} priv="group.archive">
        <Tabs
          value={tab}
          onValueChange={(v) =>
            void navigate({ search: { tab: v as ArchiveTab } })
          }
        >
          <TabsList>
            <TabsTrigger value="groups" data-testid="archive-tab-groups">
              {term("group", { plural: true })}
            </TabsTrigger>
            <TabsTrigger value="devices" data-testid="archive-tab-devices">
              {term("device", { plural: true })}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="groups" className="mt-4">
            <ArchivedGroups />
          </TabsContent>
          <TabsContent value="devices" className="mt-4">
            <ArchivedDevices />
          </TabsContent>
        </Tabs>
      </Gate>
    </>
  );
}

function ArchivedGroups() {
  const { authToken, accountDomain, setSites, setDevices } = useSession();
  const ctx = { token: authToken, accountDomain };
  const [rows, setRows] = useState<GroupDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState<GroupDto | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      setRows(await plantpulse.listGroups(ctx, { status: "ARCHIVED" }));
    } catch (e) {
      if (!isUnauthorized(e)) toast.error("Could not load archived groups");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, accountDomain]);

  const refreshRegistry = async () => {
    const [active, devices] = await Promise.all([
      plantpulse.listGroups(ctx),
      plantpulse.listDevices({}, ctx).catch(() => []),
    ]);
    setSites(active.map((s) => mapGroup(s)));
    setDevices(devices.map(mapDevice));
  };

  const confirmRestore = async () => {
    if (!restoring) return;
    setBusy(true);
    try {
      const res = await plantpulse.restoreGroup(restoring.id, ctx);
      const n = res.affectedDeviceCount ?? 0;
      toast.success(
        `Group ${restoring.code} restored${n ? ` with ${n} device${n === 1 ? "" : "s"}` : ""}`,
      );
      setRestoring(null);
      await Promise.all([reload(), refreshRegistry().catch(() => undefined)]);
    } catch (e) {
      toast.error(
        e instanceof ApiError && e.message ? e.message : "Restore group failed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <div className="overflow-x-auto">
        <table className="w-full" data-testid="archive-groups-table">
          <thead className="border-b border-border">
            <tr>
              <th className={th}>Code</th>
              <th className={th}>Name</th>
              <th className={th}>Archived</th>
              <th className={th}>Deletes on</th>
              <th className={cn(th, "text-right")}>Devices</th>
              <th className={cn(th, "text-right")}>Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td className={td} colSpan={6}>
                  Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  className={cn(td, "text-muted-foreground")}
                  colSpan={6}
                  data-testid="archive-groups-empty"
                >
                  No archived groups.
                </td>
              </tr>
            ) : (
              rows.map((s) => {
                const left = daysUntil(s.purgeAt);
                return (
                  <tr
                    key={s.code}
                    className="hover:bg-muted/40"
                    data-testid={`archived-group-row-${s.code}`}
                  >
                    <td className={cn(td, "font-mono text-xs text-primary")}>
                      {s.code}
                    </td>
                    <td className={td}>{s.name}</td>
                    <td className={cn(td, "text-xs text-muted-foreground")}>
                      {formatDate(s.archivedAt)}
                    </td>
                    <td className={cn(td, "text-xs")}>
                      {formatDate(s.purgeAt)}
                      {left !== null && (
                        <span
                          className={cn(
                            "ml-2 font-mono text-[10px]",
                            left <= 7 ? "text-crit" : "text-muted-foreground",
                          )}
                        >
                          {left === 0 ? "today" : `in ${left}d`}
                        </span>
                      )}
                    </td>
                    <td
                      className={cn(
                        td,
                        "text-right font-mono text-xs tabular-nums",
                      )}
                    >
                      {s.archivedDeviceCount ?? 0}
                    </td>
                    <td className={cn(td, "text-right")}>
                      <Button
                        size="sm"
                        variant="outline"
                        data-testid={`archived-group-restore-${s.code}`}
                        onClick={() => setRestoring(s)}
                      >
                        <ArchiveRestore className="size-3.5" />
                        Restore
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={restoring !== null}
        onOpenChange={(o) => !o && setRestoring(null)}
      >
        <AlertDialogContent data-testid="group-restore-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Restore group {restoring?.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              {(restoring?.archivedDeviceCount ?? 0) > 0
                ? `${restoring?.archivedDeviceCount} device${restoring?.archivedDeviceCount === 1 ? "" : "s"} archived with this group will be restored too.`
                : "No devices were archived with this group."}{" "}
              Devices that were archived individually stay archived.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="group-restore-confirm"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmRestore();
              }}
            >
              Restore group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

function ArchivedDevices() {
  const { authToken, accountDomain, setDevices, term, can } = useSession();
  const ctx = useMemo(
    () => ({ token: authToken, accountDomain }),
    [authToken, accountDomain],
  );
  const [rows, setRows] = useState<DeviceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState<DeviceDto | null>(null);
  const [needsGroup, setNeedsGroup] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const page = await plantpulse.listDevicesPage(
        { page: 0, size: 100, status: "ARCHIVED" },
        ctx,
      );
      setRows(page.items);
    } catch (e) {
      if (!isUnauthorized(e)) toast.error("Could not load archived devices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, accountDomain]);

  const refreshRegistry = async () => {
    const devices = await plantpulse.listDevices({}, ctx).catch(() => []);
    setDevices(devices.map(mapDevice));
  };

  const openRestore = async (d: DeviceDto) => {
    setRestoring(d);
    setNeedsGroup(false);
    try {
      const g = await plantpulse.getGroup(d.groupCode, ctx);
      setNeedsGroup((g.status ?? "ACTIVE") === "ARCHIVED");
    } catch {
      setNeedsGroup(false);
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
      setNeedsGroup(false);
      await Promise.all([reload(), refreshRegistry().catch(() => undefined)]);
    } catch (e) {
      toast.error(
        e instanceof ApiError && e.message ? e.message : "Restore device failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const groupTerm = term("group").toLowerCase();

  return (
    <Panel>
      <div className="overflow-x-auto">
        <table className="w-full" data-testid="archive-devices-table">
          <thead className="border-b border-border">
            <tr>
              <th className={th}>Code</th>
              <th className={th}>Type</th>
              <th className={th}>{term("group")}</th>
              <th className={th}>Archived</th>
              <th className={cn(th, "text-right")}>Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td className={td} colSpan={5}>
                  Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  className={cn(td, "text-muted-foreground")}
                  colSpan={5}
                  data-testid="archive-devices-empty"
                >
                  No archived devices.
                </td>
              </tr>
            ) : (
              rows.map((d) => (
                <tr
                  key={String(d.id)}
                  className="hover:bg-muted/40"
                  data-testid={`archived-device-row-${d.deviceCode}`}
                >
                  <td className={cn(td, "font-mono text-xs text-primary")}>
                    {d.deviceCode}
                  </td>
                  <td className={cn(td, "font-mono text-xs")}>{d.deviceType}</td>
                  <td className={cn(td, "font-mono text-xs")}>{d.groupCode}</td>
                  <td className={cn(td, "text-xs text-muted-foreground")}>
                    {formatDate(d.archivedAt)}
                  </td>
                  <td className={cn(td, "text-right")}>
                    {can("device.provision") && (
                      <Button
                        size="sm"
                        variant="outline"
                        data-testid={`archived-device-restore-${d.deviceCode}`}
                        onClick={() => void openRestore(d)}
                      >
                        <ArchiveRestore className="size-3.5" />
                        Restore
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={restoring !== null}
        onOpenChange={(o) => {
          if (!o) {
            setRestoring(null);
            setNeedsGroup(false);
          }
        }}
      >
        <AlertDialogContent data-testid="device-restore-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Restore device {restoring?.deviceCode}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {needsGroup
                ? `Restoring this device will also restore ${groupTerm} ${restoring?.groupCode}. Other devices archived with that ${groupTerm} may be restored too.`
                : "The device will be set back to active."}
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
    </Panel>
  );
}
