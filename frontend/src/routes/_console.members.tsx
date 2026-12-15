import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, meta } from "@/components/pp";
import { UsersPanel } from "@/components/settings/UsersPanel";

export const Route = createFileRoute("/_console/members")({
  head: () => meta("Members", "Team directory with roles and site scopes; invite new members."),
  component: Members,
});

function Members() {
  return (
    <>
      <PageHeader title="Members" sub="Same directory as Settings → Users (PlantPulse live data)." />
      <UsersPanel />
    </>
  );
}
