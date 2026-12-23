import { createContext, useContext } from "react";
import type { Device, Member, RoleCode, Site } from "./mock";
import type { DiscoverAccount } from "./api/types";
import type { BundleSummary, TermKey } from "./bundle";

export interface PendingSignIn {
  email: string;
  continuationToken: string;
  accounts: DiscoverAccount[];
}

export type SessionInfo = {
  name: string;
  privileges: string[];
  scope: "ALL_GROUPS" | "SELECTED";
  siteCodes: string[];
  user: string;
  email: string;
  bundleType?: string;
  bundleVersion?: number;
  accountId?: string;
};

export interface Ctx {
  tenant: { companyName: string; accountDomain: string };
  accountDomain: string | undefined;
  pendingEmail: string | null;
  pendingSignIn: PendingSignIn | null;
  authToken: string | null;
  registryLoading: boolean;
  registryError: string | null;
  beginSignIn: (email: string) => void;
  setPendingSignIn: (pending: PendingSignIn | null) => void;
  setAuthToken: (token: string | null) => void;
  clearSignIn: () => void;
  refreshRegistry: () => Promise<void>;
  role: RoleCode;
  setRole: (r: RoleCode) => void;
  session: SessionInfo;
  /** Resolved vertical bundle; neutral Group/Device when missing or failed. */
  bundle: BundleSummary;
  bundleError: string | null;
  /** Fill `{group}` / `{groups.lower}` (and peers) from the account bundle. */
  t: (template: string) => string;
  /** Singular/plural term lookup. */
  term: (key: TermKey, opts?: { plural?: boolean; lower?: boolean }) => string;
  can: (priv: string) => boolean;
  siteFilter: string;
  setSiteFilter: (s: string) => void;
  sites: Site[];
  allSites: Site[];
  addSite: (s: Site) => void;
  setSites: (sites: Site[]) => void;
  devices: Device[];
  scopedDevices: Device[];
  addDevices: (d: Device[]) => void;
  setDevices: (devices: Device[]) => void;
  members: Member[];
  addMember: (m: Member) => void;
  setMembers: (members: Member[]) => void;
}

export const SessionCtx = createContext<Ctx | null>(null);

export function useSession() {
  const c = useContext(SessionCtx);
  if (!c) throw new Error("SessionProvider missing");
  return c;
}
