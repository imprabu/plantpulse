import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create account — PlantPulse" },
      { name: "description", content: "Create a PlantPulse tenant for monitoring your sites and devices." },
      { property: "og:title", content: "Create account — PlantPulse" },
      { property: "og:description", content: "Create a PlantPulse tenant for monitoring your sites and devices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Signup,
});

function Signup() {
  const [f, setF] = useState({ companyName: "", firstName: "", lastName: "", emailAddress: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [domain, setDomain] = useState<string | null>(null);
  const preview = f.companyName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const d: Record<string, string> = {};
    if (!f.companyName.trim()) d["companyName"] = "Company name is required";
    if (!f.firstName.trim()) d["firstName"] = "Required";
    if (!/^\S+@\S+\.\S+$/.test(f.emailAddress)) d["emailAddress"] = "Enter a valid email address";
    setErr(d);
    if (!Object.keys(d).length) setDomain(preview + Math.floor(100 + Math.random() * 900));
  };

  if (domain) return (
    <AuthFrame title="Check your inbox" sub="We sent an activation link to finish setting up your tenant.">
      <div className="rounded-md border border-border bg-card p-4 font-mono text-sm">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Tenant host</div>
        <div className="mt-1 text-primary">{domain}.plantpulse.app</div>
        <div className="mt-3 text-[10px] uppercase tracking-wider text-muted-foreground">Response</div>
        <pre className="mt-1 text-xs text-muted-foreground">{JSON.stringify({ message: "signup.success", domain }, null, 2)}</pre>
      </div>
      <Button asChild className="mt-6 w-full"><Link to="/activate" search={{ token: "demo-" + domain }}>Open activation link (demo)</Link></Button>
    </AuthFrame>
  );

  const field = (k: keyof typeof f, label: string) => (
    <div className="space-y-1.5"><Label htmlFor={k}>{label}</Label><Input id={k} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />{err[k] && <p className="text-xs text-crit">{err[k]}</p>}</div>
  );

  return (
    <AuthFrame title="Create your account" sub="Product: PLANTPULSE · you become the Account Admin.">
      <form onSubmit={submit} className="space-y-4">
        {field("companyName", "Company name")}
        <p className="-mt-2 font-mono text-[11px] text-muted-foreground">→ {preview || "yourcompany"}###.plantpulse.app</p>
        <div className="grid grid-cols-2 gap-3">{field("firstName", "First name")}{field("lastName", "Last name")}</div>
        {field("emailAddress", "Work email")}
        <Button type="submit" className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">Already have a tenant? <Link to="/" className="text-primary hover:underline">Sign in</Link></p>
    </AuthFrame>
  );
}
