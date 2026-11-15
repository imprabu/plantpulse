import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { Radio, BarChart3, Cpu, FileText, LayoutDashboard, LogOut, MapPin, Settings, Users } from "lucide-react";
import { Brand, ThemeToggle } from "@/components/AuthFrame";
import { NativeSelect } from "@/components/pp";
import { useSession } from "@/lib/session";
import { ROLES, type RoleCode } from "@/lib/mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_console")({ ssr: false, component: Shell });

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/sites", label: "Sites", icon: MapPin },
  { to: "/devices", label: "Devices", icon: Cpu },
  { to: "/measurements", label: "Measurements", icon: BarChart3 },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/integrations", label: "Integrations", icon: Radio },
  { to: "/members", label: "Members", icon: Users },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function Shell() {
  const s = useSession();
  const nav = useNavigate();
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex h-14 items-center border-b border-sidebar-border px-4"><Brand /></div>
        <nav className="flex-1 space-y-0.5 p-2">
          {NAV.map(({ to, label, icon: I }) => (
            <Link key={to} to={to} className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              activeProps={{ className: "bg-sidebar-accent !text-sidebar-foreground font-medium shadow-[inset_2px_0_0_var(--primary)]" }}>
              <I className="size-4" />{label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3 text-xs">
          <div className="font-medium">{s.session.user}</div>
          <div className="text-muted-foreground">{s.session.email}</div>
          <button onClick={() => nav({ to: "/" })} className="mt-2 flex items-center gap-1.5 text-muted-foreground hover:text-foreground"><LogOut className="size-3" />Sign out</button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-14 flex-wrap items-center gap-2 border-b border-border bg-background/90 px-4 py-2 backdrop-blur md:h-14 md:flex-nowrap md:py-0">
          <div className="min-w-0 w-full md:w-auto">
            <div className="truncate text-sm font-medium">{s.tenant.companyName}</div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">{s.tenant.accountDomain}.plantpulse.app</div>
          </div>
          <div className="ml-auto flex w-full min-w-0 items-center gap-2 md:w-auto">
            <ThemeToggle />
            <NativeSelect aria-label="Site" value={s.siteFilter} onChange={(e) => s.setSiteFilter(e.target.value)} className="h-8 min-w-0 flex-1 max-w-48 text-xs">
              <option value="ALL">{s.session.scope === "ALL_SITES" ? "All sites" : `My sites (${s.sites.length})`}</option>
              {s.sites.map((x) => <option key={x.code} value={x.code}>{x.code} · {x.name}</option>)}
            </NativeSelect>
            <div className="flex items-center rounded-md border border-border p-0.5" role="radiogroup" aria-label="Role switcher">
              <span className="hidden px-2 font-mono text-[9px] uppercase tracking-wider text-muted-foreground lg:inline">View as</span>
              {(Object.keys(ROLES) as RoleCode[]).map((r) => (
                <button key={r} role="radio" aria-checked={s.role === r} onClick={() => s.setRole(r)}
                  className={cn("rounded px-2 py-1 text-xs", s.role === r ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {ROLES[r].name}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="flex gap-1 overflow-x-auto border-b border-border px-2 py-1 md:hidden">
          {NAV.map(({ to, label }) => <Link key={to} to={to} className="whitespace-nowrap rounded px-2 py-1 text-xs text-muted-foreground" activeProps={{ className: "bg-accent !text-foreground" }}>{label}</Link>)}
        </div>
        <div className="break-words border-b border-border bg-muted/40 px-4 py-1.5 font-mono text-[10px] text-muted-foreground">
          role=<span className="text-foreground">{s.role}</span> · siteScope=<span className="text-foreground">{s.session.scope}</span>
          {s.session.scope === "SELECTED" && <> [{s.session.siteCodes.join(", ")}]</>} · privileges={s.session.privileges.length}
        </div>
        <main className="flex-1 p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
