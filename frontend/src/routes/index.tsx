import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/lib/session";
import { accountByDomain, accountUrl, safeNextPath } from "@/lib/accounts";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { ApiError, resetUnauthorizedGuard } from "@/lib/api/http";
import type { RoleCode } from "@/lib/mock";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { reason?: string; next?: string } => ({
    ...(typeof s["reason"] === "string" ? { reason: s["reason"] } : {}),
    ...(typeof s["next"] === "string" ? { next: s["next"] } : {}),
  }),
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
  const { reason, next } = Route.useSearch();
  const { setRole, beginSignIn, setPendingSignIn, setAuthToken, accountDomain } = useSession();
  const account = accountByDomain(accountDomain ?? "");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const d: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) d["emailAddress"] = "Enter a valid email address";
    if (!pw) d["password"] = "Password is required";
    setErr(d);
    if (Object.keys(d).length) return;
    setBusy(true);
    try {
      if (accountDomain) {
        const res = await plantpulse.signin(email, { password: pw, accountDomain });
        resetUnauthorizedGuard();
        setAuthToken(res.jwtToken);
        beginSignIn(email);
        try {
          const session = await plantpulse.getSession({ token: res.jwtToken, accountDomain });
          const code = session.roleCode as RoleCode | undefined;
          if (code === "ACCOUNT_ADMIN" || code === "ADMIN" || code === "USER") setRole(code);
        } catch {
          /* refreshRegistry will set role */
        }
        setPw("");
        void nav({ href: safeNextPath(next) });
        return;
      }
      const discovered = await plantpulse.discoverSignin(email, pw);
      if (!discovered.accounts?.length) {
        setErr({ account: "No active accounts found for this email. Contact your account administrator." });
        return;
      }
      beginSignIn(email);
      setPendingSignIn({
        email: discovered.emailAddress,
        continuationToken: discovered.continuationToken,
        accounts: discovered.accounts,
      });
      setPw("");
      nav({ to: "/select-account" });
    } catch (ex) {
      const msg =
        ex instanceof ApiError
          ? "Invalid email or password."
          : "Unable to sign in. Check that PlantPulse API is running on :3000.";
      setErr({ account: msg });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title={account ? `Sign in to ${account.companyName}` : "Sign in"} sub={account ? accountUrl(account).replace("https://", "") : "Your PlantPulse account"}>
      {reason === "session_expired" && (
        <p role="status" data-testid="session-expired-banner" className="mb-4 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          Your session expired or was signed in elsewhere. Sign in again.
        </p>
      )}
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5"><Label htmlFor="e">Email</Label><Input id="e" value={email} onChange={(e) => setEmail(e.target.value)} />{err["emailAddress"] && <p className="text-xs text-crit">{err["emailAddress"]}</p>}</div>
        <div className="space-y-1.5"><Label htmlFor="p">Password</Label><Input id="p" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />{err["password"] && <p className="text-xs text-crit">{err["password"]}</p>}</div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        {err["account"] && <p role="alert" className="text-sm text-crit">{err["account"]}</p>}
      </form>
      <p className="mt-4 text-xs text-muted-foreground">Uses live PlantPulse /accounts APIs (local :3000 via Vite proxy). No mock tenants.</p>
      <p className="mt-6 text-sm text-muted-foreground">New to PlantPulse? <Link to="/signup" className="text-primary hover:underline">Create an account</Link></p>
    </AuthFrame>
  );
}
