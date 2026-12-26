import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchLastSeen,
  fetchLatestMeasurements,
  fetchMeasurementSeries,
} from "@/lib/api/telemetryClient";

describe("telemetryClient auth", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends Bearer and cookies on latest measurements", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchLatestMeasurements(
      { groupId: "3", deviceId: "12", groupCode: "PLANT-01" },
      { token: "user-jwt", accountDomain: "acmeplant" },
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/v1/measurements/latest?");
    expect(url).not.toContain("accountId=");
    expect(url).toContain("groupId=3");
    expect(init.credentials).toBe("include");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe(
      "Bearer user-jwt",
    );
  });

  it("sends Bearer on series and last-seen", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      const body = String(url).includes("/last-seen")
        ? { devices: [] }
        : { points: [] };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchMeasurementSeries(
      {
        groupId: "3",
        start: "2026-12-22T00:00:00Z",
        end: "2026-12-23T00:00:00Z",
        metrics: ["cod", "ph"],
      },
      { token: "series-jwt" },
    );
    await fetchLastSeen(
      { groupCodes: ["PLANT-01", "PLANT-02"] },
      { token: "health-jwt" },
    );

    const seriesUrl = fetchMock.mock.calls[0]![0] as string;
    const seriesInit = fetchMock.mock.calls[0]![1] as RequestInit;
    const lastSeenUrl = fetchMock.mock.calls[1]![0] as string;
    const lastSeenInit = fetchMock.mock.calls[1]![1] as RequestInit;
    expect(seriesUrl).not.toContain("accountId=");
    expect(
      (seriesInit.headers as Record<string, string>)["Authorization"],
    ).toBe("Bearer series-jwt");
    expect(lastSeenUrl).toContain("/v1/status/last-seen?");
    expect(lastSeenUrl).not.toContain("accountId=");
    expect(lastSeenUrl).toContain("groupCodes=PLANT-01%2CPLANT-02");
    expect(
      (lastSeenInit.headers as Record<string, string>)["Authorization"],
    ).toBe("Bearer health-jwt");
  });
});
