import type { ReactNode } from "react";
import { Activity, Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className="grid size-8 place-items-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

export function Brand({ large }: { large?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-7 place-items-center rounded-sm bg-primary text-primary-foreground"><Activity className="size-4" /></span>
      <span className={large ? "text-2xl font-semibold tracking-tight" : "font-semibold tracking-tight"}>PlantPulse</span>
    </div>
  );
}

export function AuthFrame({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-sidebar p-10 lg:flex">
        <Brand large />
        <div className="relative z-10 max-w-md">
          <p className="font-mono text-[11px] uppercase tracking-widest text-primary">Operational monitoring</p>
          <h2 className="mt-3 text-4xl font-semibold leading-tight tracking-tight">Every device that sends a signal, on one console.</h2>
          <p className="mt-4 text-muted-foreground">Water analysers, gateways, servers, test harnesses — profile-driven telemetry, scoped by site and role.</p>
        </div>
        <div className="relative z-10 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-border bg-border font-mono text-xs">
          {[["ACTIVE", "142", "text-ok"], ["STALE", "6", "text-warn"], ["OFFLINE", "2", "text-crit"]].map(([k, v, c]) => (
            <div key={k} className="bg-sidebar p-3"><div className={c}>● {k}</div><div className="mt-1 text-2xl text-foreground">{v}</div></div>
          ))}
        </div>
        <svg className="absolute inset-x-0 top-1/3 h-48 w-full text-primary/15" viewBox="0 0 400 100" preserveAspectRatio="none">
          <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points="0,60 40,58 60,30 75,80 90,50 140,52 170,48 185,15 200,85 215,50 270,52 300,45 320,60 400,55" />
        </svg>
      </aside>
      <main className="relative flex items-center justify-center p-6">
        <div className="absolute right-4 top-4"><ThemeToggle /></div>
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Brand /></div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">{sub}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
