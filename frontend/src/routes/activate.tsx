import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/activate")({
  validateSearch: (s: Record<string, unknown>) => ({ token: typeof s["token"] === "string" ? s["token"] : "" }),
  head: () => ({
    meta: [
      { title: "Activate account — PlantPulse" },
      { name: "description", content: "Set your password to activate your PlantPulse account." },
      { property: "og:title", content: "Activate account — PlantPulse" },
      { property: "og:description", content: "Set your password to activate your PlantPulse account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Activate,
});

function Activate() {
  const { token } = Route.useSearch();
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const d: Record<string, string> = {};
    if (pw.length < 8) d["password"] = "At least 8 characters";
    if (pw !== pw2) d["confirm"] = "Passwords do not match";
    setErr(d);
    if (Object.keys(d).length) return;
    toast.success("Account activated. Sign in to continue.");
    nav({ to: "/" });
  };

  return (
    <AuthFrame title="Activate your account" sub="Set a password to finish setting up your tenant.">
      <p className="mb-4 rounded-md border border-border bg-card px-3 py-2 font-mono text-[11px] text-muted-foreground">token={token || "—"}</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5"><Label htmlFor="p">Password</Label><Input id="p" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />{err["password"] && <p className="text-xs text-crit">{err["password"]}</p>}</div>
        <div className="space-y-1.5"><Label htmlFor="p2">Confirm password</Label><Input id="p2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} />{err["confirm"] && <p className="text-xs text-crit">{err["confirm"]}</p>}</div>
        <Button type="submit" className="w-full">Activate</Button>
      </form>
    </AuthFrame>
  );
}
