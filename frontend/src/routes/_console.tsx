import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Archive, Radio, BarChart3, Cpu, FileText, LayoutDashboard, LogOut, MapPin, Settings, Users } from "lucide-react";
import { Brand, ThemeToggle } from "@/components/AuthFrame";
import { NativeSelect } from "@/components/pp";
import { useEffect, useRef } from "react";
import { apexOrigin, signInUrl } from "@/lib/accounts";
import { useSession } from "@/lib/session";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_console")({ ssr: false, component: Shell });

function Shell() {
  const s = useSession();
  const groupLabel = s.term("group", { plural: true });
  const deviceLabel = s.term("device", { plural: true });
  const NAV = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/groups", label: groupLabel, icon: MapPin },
    { to: "/devices", label: deviceLabel, icon: Cpu },
    { to: "/measurements", label: "Measurements", icon: BarChart3, priv: "measurement.read" as const },
    { to: "/reports", label: s.term("report", { plural: true }), icon: FileText },
    { to: "/integrations", label: s.term("integration", { plural: true }), icon: Radio },
    { to: "/members", label: s.term("member", { plural: true }), icon: Users },
    { to: "/archive", label: "Archive", icon: Archive, priv: "group.archive" as const },
    { to: "/settings", label: "Settings", icon: Settings },
  ];
  const nav = NAV.filter((n) => !("priv" in n) || s.can(n.priv));
  const signedOut = !s.authToken;
  const signingOut = useRef(false);
  useEffect(() => {
    if (!signedOut || signingOut.current) return;
    const { pathname, search } = window.location;
    window.location.replace(signInUrl(s.accountDomain, pathname + search));
  }, [signedOut, s.accountDomain]);
  const { queryClient } = Route.useRouteContext();
  const signOut = async () => {
    signingOut.current = true;
    await queryClient.cancelQueries();
    queryClient.clear();
    s.clearSignIn();
    window.location.assign(`${apexOrigin()}/`);
  };
  if (signedOut) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground" data-testid="console-redirecting">
        Redirecting to sign in…
      </div>
    );
  }
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex h-14 items-center border-b border-sidebar-border px-4"><Brand /></div>
        <nav className="flex-1 space-y-0.5 p-2">
          {nav.map(({ to, label, icon: I }) => (
            <Link key={to} to={to} className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              activeProps={{ className: "bg-sidebar-accent !text-sidebar-foreground font-medium shadow-[inset_2px_0_0_var(--primary)]" }}>
              <I className="size-4" />{label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3 text-xs">
          <div className="font-medium">{s.session.user || "—"}</div>
          <div className="text-muted-foreground">{s.session.email || (s.authToken ? "…" : "Not signed in")}</div>
          <Button variant="ghost" size="sm" onClick={signOut} className="mt-2 px-0 text-muted-foreground"><LogOut className="size-3" />Sign out</Button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-14 flex-wrap items-center gap-2 border-b border-border bg-background/90 px-4 py-2 backdrop-blur md:h-14 md:flex-nowrap md:py-0">
          <div className="min-w-0 w-full md:w-auto">
            <div className="truncate text-sm font-medium">{s.tenant.companyName || "PlantPulse"}</div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">{s.tenant.accountDomain ? `${s.tenant.accountDomain}.plantpulse.app` : "sign in for tenant"}</div>
          </div>
          <div className="ml-auto flex w-full min-w-0 items-center gap-2 md:w-auto">
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out" title="Sign out" className="shrink-0 md:hidden"><LogOut /></Button>
            <NativeSelect aria-label={s.term("group")} value={s.siteFilter} onChange={(e) => s.setSiteFilter(e.target.value)} className="h-8 min-w-0 flex-1 max-w-48 text-xs">
              <option value="ALL">{s.session.scope === "ALL_GROUPS" ? s.t("All {groups.lower}") : s.t(`My {groups.lower} (${s.sites.length})`)}</option>
              {s.sites.map((x) => <option key={x.code} value={x.code}>{x.code} · {x.name}</option>)}
            </NativeSelect>
            <div className="rounded-md border border-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {s.role}
            </div>
          </div>
        </header>
        <div className="flex gap-1 overflow-x-auto border-b border-border px-2 py-1 md:hidden">
          {nav.map(({ to, label }) => <Link key={to} to={to} className="whitespace-nowrap rounded px-2 py-1 text-xs text-muted-foreground" activeProps={{ className: "bg-accent !text-foreground" }}>{label}</Link>)}
        </div>
        <div className="break-words border-b border-border bg-muted/40 px-4 py-1.5 font-mono text-[10px] text-muted-foreground">
          {s.registryLoading ? "Loading PlantPulse registry…" : s.registryError ? `Registry error: ${s.registryError}` : (
            <>
              role=<span className="text-foreground">{s.role}</span> · groupScope=<span className="text-foreground">{s.session.scope}</span>
              {s.session.scope === "SELECTED" && <> [{s.session.siteCodes.join(", ") || "none"}]</>} · privileges={s.session.privileges.length}
              {" · "}{s.term("group", { plural: true, lower: true })}={s.allSites.length} · {s.term("device", { plural: true, lower: true })}={s.scopedDevices.length}
              {s.bundleError && <> · <span className="text-warn">bundle fallback</span></>}
            </>
          )}
        </div>
        <main className="min-w-0 flex-1 bg-muted/30 p-4 md:p-6"><div className="mx-auto w-full min-w-0 max-w-[1600px]"><Outlet /></div></main>
      </div>
    </div>
  );
}
