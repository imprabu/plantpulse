import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { PageHeader, Panel, meta } from "@/components/pp";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeviceFieldsPanel } from "@/components/settings/DeviceFieldsPanel";
import { RoleAccessPanel } from "@/components/settings/RoleAccessPanel";
import { UsersPanel } from "@/components/settings/UsersPanel";
import { plantpulse } from "@/lib/api/plantpulseClient";
import type { AccountInfo } from "@/lib/api/types";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_console/settings")({
  head: () => meta("Settings", "Account, roles, device fields and user management."),
  component: Settings,
});

function Settings() {
  const { can, session, role, authToken, accountDomain, bundle, bundleError } = useSession();
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);
  const accountOk = can("account.settings") || role === "ACCOUNT_ADMIN";
  const rolesOk = can("role.read") || can("role.manage") || can("account.settings") || role === "ACCOUNT_ADMIN";
  const fieldsOk = can("device.view") || can("device.provision");
  const usersOk = can("member.manage") || can("member.invite") || can("user.read") || can("user.invite") || role === "ACCOUNT_ADMIN";

  useEffect(() => {
    if (!authToken || !accountDomain) return;
    plantpulse
      .getAccountInfo({ token: authToken, accountDomain })
      .then((data) => {
        setInfo(data);
        setInfoError(null);
      })
      .catch(() => setInfoError("Could not load account info"));
  }, [authToken, accountDomain]);

  return (
    <>
      <PageHeader title="Settings" sub="PlantPulse IAM — live account data, no mock catalog." />
      <Tabs defaultValue="account">
        <TabsList className="mb-4">
          <TabsTrigger value="account" data-testid="settings-tab-account">Account</TabsTrigger>
          <TabsTrigger value="roles" data-testid="settings-tab-roles">Roles & access</TabsTrigger>
          <TabsTrigger value="device-fields" data-testid="settings-tab-device-fields">Device fields</TabsTrigger>
          <TabsTrigger value="users" data-testid="settings-tab-users">Users</TabsTrigger>
        </TabsList>

        <TabsContent value="account">
          <div className="grid min-w-0 gap-4 lg:grid-cols-2 [&_dd]:min-w-0 [&_dd]:break-words">
            <Panel title="Account">
              {!accountOk ? (
                <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Lock className="size-4" />Requires <code className="font-mono">account.settings</code>.</p>
              ) : infoError ? (
                <p className="p-4 text-sm text-crit">{infoError}</p>
              ) : (
                <dl className="grid grid-cols-[140px_1fr] gap-y-2 p-4 text-sm">
                  <dt className="text-muted-foreground">Company</dt>
                  <dd data-testid="settings-account-company">{info?.companyName ?? "…"}</dd>
                  <dt className="text-muted-foreground">Account domain</dt>
                  <dd className="font-mono text-xs" data-testid="settings-account-domain">{info?.domain ?? accountDomain}</dd>
                  <dt className="text-muted-foreground">Plan</dt>
                  <dd className="font-mono text-xs">{info?.plan ?? "—"}</dd>
                  <dt className="text-muted-foreground">Industry</dt>
                  <dd>{info?.industryType ?? "—"}</dd>
                  <dt className="text-muted-foreground">Product</dt>
                  <dd className="font-mono text-xs">{info?.productCode ?? "PLANTPULSE"}</dd>
                  <dt className="text-muted-foreground">Bundle</dt>
                  <dd className="font-mono text-xs" data-testid="settings-account-bundle">
                    {session.bundleType ?? bundle.code}
                    {session.bundleVersion != null ? ` · v${session.bundleVersion}` : bundle.version ? ` · v${bundle.version}` : ""}
                    {bundleError ? " · fallback" : ""}
                  </dd>
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="font-mono text-xs">{info?.status ?? "—"}</dd>
                </dl>
              )}
            </Panel>
            <Panel title="Your session">
              <dl className="grid grid-cols-[140px_1fr] gap-y-2 p-4 text-sm">
                <dt className="text-muted-foreground">User</dt>
                <dd>{session.user} · {session.email}</dd>
                <dt className="text-muted-foreground">roleCode</dt>
                <dd className="font-mono text-xs" data-testid="settings-session-role">{role}</dd>
                <dt className="text-muted-foreground">groupScope</dt>
                <dd className="font-mono text-xs">{session.scope}{session.scope === "SELECTED" && ` [${session.siteCodes.join(", ")}]`}</dd>
                <dt className="text-muted-foreground">privileges</dt>
                <dd className="flex flex-wrap gap-1" data-testid="settings-session-privileges">
                  {session.privileges.length
                    ? session.privileges.map((p) => <span key={p} className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-[10px]">{p}</span>)
                    : <span className="text-xs text-muted-foreground">None loaded</span>}
                </dd>
              </dl>
            </Panel>
          </div>
        </TabsContent>

        <TabsContent value="roles">
          {!rolesOk ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Lock className="size-4" />Requires role.read or account.settings.</p>
          ) : (
            <RoleAccessPanel />
          )}
        </TabsContent>

        <TabsContent value="device-fields">
          {!fieldsOk ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Lock className="size-4" />Requires device.view.</p>
          ) : (
            <DeviceFieldsPanel />
          )}
        </TabsContent>

        <TabsContent value="users">
          {!usersOk ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Lock className="size-4" />Requires member privileges.</p>
          ) : (
            <UsersPanel />
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
