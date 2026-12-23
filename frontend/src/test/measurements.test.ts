import { describe, expect, it } from "vitest";
import type { BundleSummary } from "@/lib/bundle";
import {
  dashboardLatestMetricKeys,
  defaultMetricKeys,
  labelsForDevice,
  parseIsoDurationMs,
  seriesWindow,
  worstHealth,
} from "@/lib/measurements";

const plant: BundleSummary = {
  code: "PLANT_MONITORING",
  version: 1,
  name: "Plant",
  terminology: {},
  metrics: [
    { key: "cod", label: "COD", unit: "mg/L" },
    { key: "ph", label: "pH", unit: "pH" },
    { key: "bod", label: "BOD", unit: "mg/L" },
  ],
  measurements: { defaultMetrics: ["cod", "ph"], defaultRange: "PT24H" },
  dashboard: {
    widgets: [{ type: "latestValues", metrics: ["cod", "bod", "ph"] }],
  },
};

describe("measurement helpers", () => {
  it("parses PT24H and falls back when the duration is invalid", () => {
    expect(parseIsoDurationMs("PT24H")).toBe(24 * 60 * 60 * 1000);
    expect(parseIsoDurationMs("nope")).toBe(24 * 60 * 60 * 1000);
  });

  it("uses bundle default metrics and dashboard latest widgets", () => {
    expect(defaultMetricKeys(plant)).toEqual(["cod", "ph"]);
    expect(dashboardLatestMetricKeys(plant)).toEqual(["cod", "bod", "ph"]);
  });

  it("builds a default series window from the bundle range", () => {
    const now = Date.parse("2026-12-23T12:00:00Z");
    expect(seriesWindow(plant, now)).toEqual({
      start: "2026-12-22T12:00:00.000Z",
      end: "2026-12-23T12:00:00.000Z",
    });
  });

  it("hides disabled IO mappings and keeps bundle labels", () => {
    const labels = labelsForDevice(plant, [
      {
        deviceMetricParameter: "COD",
        internalKey: "cod",
        ingestColumn: "cod",
        unit: "mg/L",
        enabled: true,
      },
      {
        deviceMetricParameter: "BOD",
        internalKey: "bod",
        ingestColumn: "bod",
        enabled: false,
      },
    ]);
    expect(labels.map((row) => row.key)).toEqual(["cod", "ph"]);
    expect(labels[0]).toMatchObject({ label: "COD", unit: "mg/L" });
  });

  it("ranks OFFLINE worse than STALE and ACTIVE", () => {
    expect(worstHealth(["ACTIVE", "STALE", "OFFLINE"])).toBe("OFFLINE");
    expect(worstHealth(["ACTIVE", "STALE"])).toBe("STALE");
  });
});
