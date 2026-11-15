import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/lib/session";
import { ROLES, TENANT, type RoleCode } from "@/lib/mock";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign in — PlantPulse" },
      { name: "description", content: "Sign in to your PlantPulse monitoring console." },
      { property: "og:title", content: "Sign in — PlantPulse" },
      { property: "og:description", content: "Sign in to your PlantPulse monitoring console." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Login,
});

function Login() {
  const nav = useNavigate();
  const { setRole } = useSession();
  const [email, setEmail] = useState("priya@acme.io");
  const [pw, setPw] = useState("••••••••");
  const [err, setErr] = useState<Record<string, string>>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const d: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) d["emailAddress"] = "Enter a valid email address";
    if (!pw) d["password"] = "Password is required";
    setErr(d);
    if (Object.keys(d).length) return;
    const match = (Object.keys(ROLES) as RoleCode[]).find((r) => ROLES[r].email === email);
    setRole(match ?? "ACCOUNT_ADMIN");
    nav({ to: "/dashboard" });
  };

  return (
    <AuthFrame title="Sign in" sub={`Tenant: ${TENANT.accountDomain}.plantpulse.app`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5"><Label htmlFor="e">Email</Label><Input id="e" value={email} onChange={(e) => setEmail(e.target.value)} />{err["emailAddress"] && <p className="text-xs text-crit">{err["emailAddress"]}</p>}</div>
        <div className="space-y-1.5"><Label htmlFor="p">Password</Label><Input id="p" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />{err["password"] && <p className="text-xs text-crit">{err["password"]}</p>}</div>
        <Button type="submit" className="w-full">Sign in</Button>
      </form>
      <div className="mt-6 rounded-md border border-border p-3">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Demo accounts</p>
        <div className="space-y-1">
          {(Object.keys(ROLES) as RoleCode[]).map((r) => (
            <button key={r} type="button" onClick={() => setEmail(ROLES[r].email)} className="flex w-full justify-between rounded px-2 py-1 text-left text-sm hover:bg-accent">
              <span>{ROLES[r].email}</span><span className="font-mono text-[11px] text-muted-foreground">{r}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="mt-6 text-sm text-muted-foreground">New to PlantPulse? <Link to="/signup" className="text-primary hover:underline">Create an account</Link></p>
    </AuthFrame>
  );
}
