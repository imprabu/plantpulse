import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { accountContext, apexOrigin, parseHandoffHash } from "@/lib/accounts";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { ApiError } from "@/lib/api/http";
import { useSession } from "@/lib/session";
import type { RoleCode } from "@/lib/mock";

export const Route = createFileRoute("/auth/handoff")({
  ssr: false,
  component: AuthHandoff,
});

function AuthHandoff() {
  const { setAuthToken, setRole, beginSignIn } = useSession();
  const [message, setMessage] = useState("Completing sign-in…");

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const domain = accountContext(window.location.hostname);
      const payload = parseHandoffHash(window.location.hash);
      if (!domain || !payload) {
        window.location.replace(`${apexOrigin()}/?error=handoff`);
        return;
      }
      try {
        const res = await plantpulse.signin(payload.email, {
          continuationToken: payload.continuationToken,
          accountDomain: domain,
        });
        if (cancelled) return;
        setAuthToken(res.jwtToken);
        beginSignIn(payload.email);
        try {
          const session = await plantpulse.getSession({ token: res.jwtToken, accountDomain: domain });
          const code = session.roleCode as RoleCode | undefined;
          if (code === "ACCOUNT_ADMIN" || code === "ADMIN" || code === "USER") setRole(code);
        } catch {
          /* registry hydrate sets role */
        }
        window.history.replaceState(null, "", "/dashboard");
        window.location.assign("/dashboard");
      } catch (ex) {
        if (cancelled) return;
        const detail = ex instanceof ApiError ? "signin" : "unknown";
        setMessage("Sign-in handoff failed. Redirecting…");
        window.location.replace(`${apexOrigin()}/?error=handoff_${detail}`);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [beginSignIn, setAuthToken, setRole]);

  return (
    <AuthFrame title="Opening account" sub={message}>
      <p className="text-sm text-muted-foreground">One moment while we finish sign-in on this host.</p>
    </AuthFrame>
  );
}
