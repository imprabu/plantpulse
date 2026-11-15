import { cn } from "@/lib/utils";
import type { DeviceStatus, DeviceType } from "@/lib/mock";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { Lock } from "lucide-react";

export function StatusBadge({ status }: { status: DeviceStatus | string }) {
  const cls = ["ACTIVE", "GOOD", "COMPLIANT", "MET", "SENT", "MAPPED", "SUCCESS"].includes(status) ? "text-ok border-ok/40 bg-ok/10"
    : ["STALE", "SUSPECT", "INVITED", "WARNING", "HALTED", "RETRYING"].includes(status) ? "text-warn border-warn/40 bg-warn/10"
    : ["OFFLINE", "NON-COMPLIANT", "BREACHED", "CRITICAL", "FAILED", "DEAD"].includes(status) ? "text-crit border-crit/40 bg-crit/10" : "text-muted-foreground border-border";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider", cls)}>
      <span className="size-1.5 rounded-full bg-current" />{status}
    </span>
  );
}

export function TypeBadge({ type }: { type: DeviceType }) {
  return <span className="inline-block rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-secondary-foreground">{type}</span>;
}

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export function Gate({ ok, priv, children }: { ok: boolean; priv: string; children: ReactNode }) {
  if (ok) return <>{children}</>;
  return <span title={`Requires ${priv}`} className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-1.5 font-mono text-[11px] text-muted-foreground"><Lock className="size-3" />{priv}</span>;
}

export function NativeSelect({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cn("h-9 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring", className)} />;
}

export const th = "px-3 py-2 text-left font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground";
export const td = "px-3 py-2.5 text-sm";

export function Panel({ title, right, children, className }: { title?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-md border border-border bg-card", className)}>
      {title && <div className="flex items-center justify-between border-b border-border px-4 py-2.5"><h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>{right}</div>}
      {children}
    </section>
  );
}

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name; a.click();
}

export const meta = (title: string, description: string) => ({
  meta: [
    { title: `${title} — PlantPulse` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} — PlantPulse` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
