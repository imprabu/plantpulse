import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { ROLES, SEED_DEVICES, SEED_MEMBERS, SEED_SITES, TENANT, type Device, type Member, type RoleCode, type Site } from "./mock";

interface Ctx {
  tenant: typeof TENANT;
  role: RoleCode;
  setRole: (r: RoleCode) => void;
  session: (typeof ROLES)[RoleCode];
  can: (priv: string) => boolean;
  siteFilter: string; // "ALL" or site code
  setSiteFilter: (s: string) => void;
  sites: Site[]; // scoped to session
  allSites: Site[];
  addSite: (s: Site) => void;
  devices: Device[]; // scoped + filtered by site selector
  scopedDevices: Device[]; // scoped only
  addDevices: (d: Device[]) => void;
  members: Member[];
  addMember: (m: Member) => void;
}

const SessionCtx = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<RoleCode>("ACCOUNT_ADMIN");
  const [siteFilter, setSiteFilter] = useState("ALL");
  const [allSites, setSites] = useState<Site[]>(SEED_SITES);
  const [allDevices, setDevices] = useState<Device[]>(SEED_DEVICES);
  const [members, setMembers] = useState<Member[]>(SEED_MEMBERS);

  const value = useMemo<Ctx>(() => {
    const session = ROLES[role];
    const sites = session.scope === "ALL_SITES" ? allSites : allSites.filter((s) => session.siteCodes.includes(s.code));
    const codes = new Set(sites.map((s) => s.code));
    const scopedDevices = allDevices.filter((d) => codes.has(d.siteCode));
    return {
      tenant: TENANT, role, session,
      setRole: (r) => { setRoleState(r); setSiteFilter("ALL"); },
      can: (p) => session.privileges.includes(p),
      siteFilter, setSiteFilter,
      sites, allSites,
      addSite: (s) => setSites((x) => [...x, s]),
      scopedDevices,
      devices: siteFilter === "ALL" ? scopedDevices : scopedDevices.filter((d) => d.siteCode === siteFilter),
      addDevices: (d) => setDevices((x) => [...x, ...d]),
      members: session.scope === "ALL_SITES" ? members : members.filter((m) => m.siteCodes === "ALL" ? false : m.siteCodes.some((c) => codes.has(c))),
      addMember: (m) => setMembers((x) => [...x, m]),
    };
  }, [role, siteFilter, allSites, allDevices, members]);

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession() {
  const c = useContext(SessionCtx);
  if (!c) throw new Error("SessionProvider missing");
  return c;
}
