import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Device, Member, RoleCode, Site } from "./mock";
import { plantpulse } from "./api/plantpulseClient";
import { setUnauthorizedHandler } from "./api/http";
import { isPublicPath, signInUrl } from "./accounts";
import { mapDevice, mapMember, mapSite } from "./api/mappers";
import {
  NEUTRAL_BUNDLE,
  TermRenderer,
  resolveAccountBundle,
  type BundleSummary,
  type TermKey,
} from "./bundle";
import {
  SessionCtx,
  type Ctx,
  type PendingSignIn,
  type SessionInfo,
} from "./session-context";

const TOKEN_KEY = "pp_jwt";

const EMPTY_SESSION: SessionInfo = {
  name: "Signed out",
  privileges: [],
  scope: "SELECTED",
  siteCodes: [],
  user: "",
  email: "",
};

function emptyBag(domain: string) {
  return {
    domain,
    sites: [] as Site[],
    devices: [] as Device[],
    members: [] as Member[],
  };
}

function asRole(code?: string | null): RoleCode {
  if (code === "ACCOUNT_ADMIN" || code === "ADMIN" || code === "USER")
    return code;
  return "USER";
}

export function SessionProvider({
  children,
  accountDomain,
}: {
  children: ReactNode;
  accountDomain?: string | undefined;
}) {
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [pendingSignIn, setPendingSignIn] = useState<PendingSignIn | null>(
    null,
  );
  const [authToken, setAuthTokenState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.sessionStorage.getItem(TOKEN_KEY);
  });
  const [role, setRoleState] = useState<RoleCode>("USER");
  const [sessionInfo, setSessionInfo] = useState<SessionInfo>(EMPTY_SESSION);
  const [bundle, setBundle] = useState<BundleSummary>(NEUTRAL_BUNDLE);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [tenant, setTenant] = useState({
    companyName: accountDomain ?? "PlantPulse",
    accountDomain: accountDomain ?? "",
  });
  const [siteFilter, setSiteFilter] = useState("ALL");
  const [data, setData] = useState(() => emptyBag(accountDomain ?? ""));
  const [registryLoading, setRegistryLoading] = useState(false);
  const [registryError, setRegistryError] = useState<string | null>(null);

  useEffect(() => {
    setData((previous) =>
      previous.domain === (accountDomain ?? "")
        ? previous
        : emptyBag(accountDomain ?? ""),
    );
    setSiteFilter("ALL");
    if (accountDomain) {
      setTenant((t) =>
        t.accountDomain === accountDomain
          ? t
          : { companyName: accountDomain, accountDomain },
      );
    }
  }, [accountDomain]);

  const setAuthToken = useCallback((token: string | null) => {
    setAuthTokenState(token);
    if (typeof window !== "undefined") {
      if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    }
  }, []);

  const clearSignIn = useCallback(() => {
    setPendingEmail(null);
    setPendingSignIn(null);
    setAuthToken(null);
    setRoleState("USER");
    setSessionInfo(EMPTY_SESSION);
    setBundle(NEUTRAL_BUNDLE);
    setBundleError(null);
    setSiteFilter("ALL");
    setData(emptyBag(accountDomain ?? ""));
    setRegistryError(null);
  }, [accountDomain, setAuthToken]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSignIn();
      const { pathname, search } = window.location;
      if (isPublicPath(pathname)) return;
      window.location.replace(signInUrl(accountDomain, pathname + search));
    });
    return () => setUnauthorizedHandler(null);
  }, [accountDomain, clearSignIn]);

  const setSites = useCallback(
    (sitesNext: Site[]) => setData((prev) => ({ ...prev, sites: sitesNext })),
    [],
  );
  const addSite = useCallback(
    (s: Site) => setData((prev) => ({ ...prev, sites: [...prev.sites, s] })),
    [],
  );
  const setDevices = useCallback(
    (devicesNext: Device[]) =>
      setData((prev) => ({ ...prev, devices: devicesNext })),
    [],
  );
  const addDevices = useCallback(
    (d: Device[]) =>
      setData((prev) => ({ ...prev, devices: [...prev.devices, ...d] })),
    [],
  );
  const setMembers = useCallback(
    (membersNext: Member[]) =>
      setData((prev) => ({ ...prev, members: membersNext })),
    [],
  );
  const addMember = useCallback(
    (m: Member) =>
      setData((prev) => ({ ...prev, members: [...prev.members, m] })),
    [],
  );

  const refreshRegistry = useCallback(async () => {
    if (!authToken || !accountDomain) {
      setData(emptyBag(accountDomain ?? ""));
      setSessionInfo(EMPTY_SESSION);
      setBundle(NEUTRAL_BUNDLE);
      setBundleError(null);
      setRegistryError(null);
      return;
    }
    setRegistryLoading(true);
    setRegistryError(null);
    const ctx = { token: authToken, accountDomain };
    try {
      const session = await plantpulse.getSession(ctx);
      const nextRole = asRole(session.roleCode);
      setRoleState(nextRole);
      const scopeMode =
        session.groupScope?.mode === "ALL_GROUPS" ||
        nextRole === "ACCOUNT_ADMIN"
          ? "ALL_GROUPS"
          : "SELECTED";
      const displayName =
        [session.firstName, session.lastName].filter(Boolean).join(" ") ||
        session.emailAddress ||
        "";
      setSessionInfo({
        name: session.roleName || nextRole,
        privileges: session.privileges ?? [],
        scope: scopeMode,
        siteCodes: session.groupScope?.groupCodes ?? [],
        user: displayName,
        email: session.emailAddress ?? "",
        ...(session.bundleType ? { bundleType: session.bundleType } : {}),
        ...(session.bundleVersion != null
          ? { bundleVersion: session.bundleVersion }
          : {}),
        ...(session.accountId != null
          ? { accountId: String(session.accountId) }
          : {}),
      });
      setTenant({
        companyName: session.companyName || accountDomain,
        accountDomain: session.accountDomain || accountDomain,
      });

      const [{ bundle: nextBundle, error: nextBundleError }, siteRows, kindRows, deviceRows, memberRows] =
        await Promise.all([
          resolveAccountBundle(session.bundleType, {
            token: authToken,
            accountDomain,
          }),
          plantpulse.listGroups(ctx),
          plantpulse.listGroupKinds(ctx).catch(() => []),
          plantpulse.listDevices({}, ctx).catch(() => []),
          plantpulse.listMembers(ctx).catch(() => []),
        ]);
      setBundle(nextBundle);
      setBundleError(nextBundleError);
      const kindLabel = Object.fromEntries(
        kindRows.map((k) => [k.code, k.label]),
      );
      setData({
        domain: accountDomain,
        sites: siteRows.map((s) => mapSite(s, kindLabel[s.kind ?? ""])),
        devices: deviceRows.map(mapDevice),
        members: memberRows.map(mapMember),
      });
    } catch (e) {
      setRegistryError(
        e instanceof Error ? e.message : "Failed to load PlantPulse registry",
      );
      setBundle(NEUTRAL_BUNDLE);
      setBundleError(null);
      setData(emptyBag(accountDomain));
    } finally {
      setRegistryLoading(false);
    }
  }, [authToken, accountDomain]);

  useEffect(() => {
    void refreshRegistry();
  }, [refreshRegistry]);

  const scoped = useMemo(() => {
    const sites =
      sessionInfo.scope === "ALL_GROUPS"
        ? data.sites
        : data.sites.filter(
            (s) =>
              sessionInfo.siteCodes.length === 0 ||
              sessionInfo.siteCodes.includes(s.code),
          );
    const codes = new Set(sites.map((s) => s.code));
    const scopedDevices = data.devices.filter((d) => codes.has(d.siteCode));
    const members =
      sessionInfo.scope === "ALL_GROUPS"
        ? data.members
        : data.members.filter((m) =>
            m.siteCodes === "ALL"
              ? false
              : m.siteCodes.some((c) => codes.has(c)),
          );
    return { sites, scopedDevices, members };
  }, [data, sessionInfo.scope, sessionInfo.siteCodes]);

  const filteredDevices = useMemo(
    () =>
      siteFilter === "ALL"
        ? scoped.scopedDevices
        : scoped.scopedDevices.filter((d) => d.siteCode === siteFilter),
    [scoped.scopedDevices, siteFilter],
  );

  const setRole = useCallback((r: RoleCode) => {
    setRoleState(r);
    setSiteFilter("ALL");
  }, []);

  const can = useCallback(
    (p: string) => {
      if (sessionInfo.privileges.includes(p)) return true;
      // Alias pairs (legacy user.* ↔ HLD member.*)
      const aliases: Record<string, string[]> = {
        "member.invite": ["user.invite"],
        "member.manage": ["user.update"],
        "user.invite": ["member.invite"],
        "user.update": ["member.manage"],
        "user.read": ["member.manage", "member.invite"],
      };
      for (const alt of aliases[p] ?? []) {
        if (sessionInfo.privileges.includes(alt)) return true;
      }
      if (role === "ACCOUNT_ADMIN") {
        if (
          p === "account.settings" ||
          p === "member.invite.admin" ||
          p === "role.manage" ||
          p === "role.read"
        ) {
          return true;
        }
      }
      return false;
    },
    [sessionInfo.privileges, role],
  );

  const beginSignIn = useCallback(
    (email: string) => setPendingEmail(email.trim().toLowerCase()),
    [],
  );

  const t = useCallback(
    (template: string) => TermRenderer.render(bundle, template),
    [bundle],
  );
  const term = useCallback(
    (key: TermKey, opts?: { plural?: boolean; lower?: boolean }) =>
      TermRenderer.term(bundle, key, opts),
    [bundle],
  );

  const value = useMemo<Ctx>(
    () => ({
      tenant,
      accountDomain,
      pendingEmail,
      pendingSignIn,
      authToken,
      registryLoading,
      registryError,
      beginSignIn,
      setPendingSignIn,
      setAuthToken,
      clearSignIn,
      refreshRegistry,
      role,
      setRole,
      session: sessionInfo,
      bundle,
      bundleError,
      t,
      term,
      can,
      siteFilter,
      setSiteFilter,
      sites: scoped.sites,
      allSites: data.sites,
      addSite,
      setSites,
      scopedDevices: scoped.scopedDevices,
      devices: filteredDevices,
      addDevices,
      setDevices,
      members: scoped.members,
      addMember,
      setMembers,
    }),
    [
      tenant,
      accountDomain,
      pendingEmail,
      pendingSignIn,
      authToken,
      registryLoading,
      registryError,
      beginSignIn,
      setAuthToken,
      clearSignIn,
      refreshRegistry,
      role,
      setRole,
      sessionInfo,
      bundle,
      bundleError,
      t,
      term,
      can,
      siteFilter,
      scoped,
      data.sites,
      filteredDevices,
      addSite,
      setSites,
      addDevices,
      setDevices,
      addMember,
      setMembers,
    ],
  );

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}
