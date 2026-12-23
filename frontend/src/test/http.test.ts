import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  ApiError,
  isUnauthorized,
  resetUnauthorizedGuard,
  setUnauthorizedHandler,
} from "@/lib/api/http";
import { safeNextPath, signInUrl } from "@/lib/accounts";

function onHost(hostname: string) {
  vi.spyOn(window, "location", "get").mockReturnValue({
    ...window.location,
    hostname,
  } as Location);
}

describe("apiRequest tenancy", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects a request for a different tenant than the host", async () => {
    onHost("acmeplant.localhost");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      apiRequest("/accounts/session", { accountDomain: "riverbendwater" }),
    ).rejects.toMatchObject({
      code: "tenant_mismatch",
    });
    await expect(
      apiRequest("/accounts/session", { accountDomain: "riverbendwater" }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps ingest /v1 on the console origin instead of the PlantPulse API URL", async () => {
    onHost("acmeplant.localhost");
    vi.stubEnv("VITE_PLANTPULSE_API_URL", "http://127.0.0.1:3000");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/v1/measurements/latest?accountId=1&groupId=3", {
      token: "user-jwt",
    });
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "/v1/measurements/latest?accountId=1&groupId=3",
    );
  });

  it("sends no tenant header when the domain matches the host", async () => {
    onHost("acmeplant.localhost");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/accounts/session", { accountDomain: "acmeplant" });
    const headers = fetchMock.mock.calls[0]![1].headers as Record<
      string,
      string
    >;
    expect(headers["X-PlantPulse-Account-Domain"]).toBeUndefined();
  });
});

describe("apiRequest 401 handling", () => {
  const unauthorized = () =>
    new Response(JSON.stringify({ code: "error.unauthorized" }), {
      status: 401,
    });

  afterEach(() => {
    setUnauthorizedHandler(null);
    resetUnauthorizedGuard();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("notifies once for parallel 401s on authenticated requests", async () => {
    onHost("acmeplant.localhost");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => unauthorized()),
    );
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    const calls = [
      "/accounts/groups",
      "/accounts/devices",
      "/accounts/members",
    ].map((p) =>
      apiRequest(p, { token: "dead", accountDomain: "acmeplant" }).catch(
        (e: unknown) => e,
      ),
    );
    const errors = await Promise.all(calls);
    expect(errors.every(isUnauthorized)).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not notify for sign-in failures or requests without a token", async () => {
    onHost("acmeplant.localhost");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => unauthorized()),
    );
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    await apiRequest("/accounts/signin", {
      body: {},
      token: "x",
      accountDomain: "acmeplant",
    }).catch(() => undefined);
    await apiRequest("/accounts/session", { accountDomain: "acmeplant" }).catch(
      () => undefined,
    );
    expect(handler).not.toHaveBeenCalled();
  });

  it("re-arms after resetUnauthorizedGuard", async () => {
    onHost("acmeplant.localhost");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => unauthorized()),
    );
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    await apiRequest("/accounts/session", { token: "a" }).catch(
      () => undefined,
    );
    resetUnauthorizedGuard();
    await apiRequest("/accounts/session", { token: "b" }).catch(
      () => undefined,
    );
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe("sign-in redirect helpers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("safeNextPath keeps internal console paths only", () => {
    expect(safeNextPath("/devices?site=PLANT-01")).toBe(
      "/devices?site=PLANT-01",
    );
    expect(safeNextPath("//evil.com/x")).toBe("/dashboard");
    expect(safeNextPath("https://evil.com")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.com")).toBe("/dashboard");
    expect(safeNextPath("/")).toBe("/dashboard");
    expect(safeNextPath("/auth/handoff")).toBe("/dashboard");
    expect(safeNextPath(undefined)).toBe("/dashboard");
  });

  it("signInUrl targets the tenant host with reason and next", () => {
    vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      hostname: "acmeplant.localhost",
      port: "5173",
    } as Location);
    expect(signInUrl("acmeplant", "/devices")).toBe(
      "http://acmeplant.localhost:5173/?reason=session_expired&next=%2Fdevices",
    );
    expect(signInUrl("acmeplant", "/dashboard")).toBe(
      "http://acmeplant.localhost:5173/?reason=session_expired",
    );
    expect(signInUrl(undefined, "/devices")).toBe("http://localhost:5173/");
  });
});
