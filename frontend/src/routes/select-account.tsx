import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Building2, Check } from "lucide-react";
import { useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { Panel, meta } from "@/components/pp";
import { accountUrl, handoffUrl, toChooserAccounts } from "@/lib/accounts";
import { ROLES, type RoleCode } from "@/lib/mock";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/select-account")({
  head: () => meta("Choose account", "Choose an active PlantPulse account to open its monitoring console."),
  component: AccountChooser,
});

function AccountChooser() {
  const { pendingSignIn, clearSignIn } = useSession();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const memberships = pendingSignIn ? toChooserAccounts(pendingSignIn.accounts) : [];
  const membership = memberships.find((item) => item.account.accountDomain === selected);

  const continueToAccount = () => {
    if (!membership || !pendingSignIn) return;
    setBusy(true);
    // Hop to tenant host with continuation token in hash — JWT must land on that origin.
    window.location.assign(
      handoffUrl(membership.account.accountDomain, {
        email: pendingSignIn.email,
        continuationToken: pendingSignIn.continuationToken,
      }),
    );
  };

  return (
    <AuthFrame title="Choose an account" sub={pendingSignIn?.email ?? "Sign in to view your active accounts."}>
      {memberships.length ? <>
        <div className="mb-4 flex items-center justify-between font-mono text-[10px] uppercase text-muted-foreground">
          <span>Active accounts</span><span>{memberships.length} available</span>
        </div>
        <div className="grid gap-3" role="radiogroup" aria-label="Active accounts">
          {memberships.map(({ account, role }) => (
            <Panel key={account.accountDomain} className={cn("overflow-hidden", selected === account.accountDomain && "border-primary")}>
              <Button variant="ghost" role="radio" aria-checked={selected === account.accountDomain} aria-label={account.companyName}
                onClick={() => setSelected(account.accountDomain)} className="h-auto w-full justify-start whitespace-normal rounded-none p-4 text-left">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent text-primary"><Building2 className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{account.companyName}</span>
                  <span className="mt-1 block break-all font-mono text-[10px] text-muted-foreground">{account.accountDomain}.plantpulse.app</span>
                  <span className="mt-2 block text-xs text-muted-foreground">{(ROLES[role as RoleCode]?.name ?? role)} <span className="mx-1 text-border">/</span> <span className="text-ok">Active</span></span>
                </span>
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", selected === account.accountDomain ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                  {selected === account.accountDomain && <Check className="size-3" />}
                </span>
              </Button>
            </Panel>
          ))}
        </div>
        {membership && <div className="mt-4 break-all font-mono text-[10px] text-muted-foreground">{accountUrl(membership.account)}/dashboard</div>}
        <Button className="mt-4 w-full" disabled={!membership || busy} onClick={continueToAccount}>
          {busy ? "Continuing…" : <>Continue <ArrowRight /></>}
        </Button>
      </> : <p className="text-sm text-muted-foreground">Your sign-in has expired. Sign in again to continue.</p>}
      <Button asChild variant="link" className="mt-4 px-0"><Link to="/" onClick={clearSignIn}><ArrowLeft />Back to sign in</Link></Button>
    </AuthFrame>
  );
}
