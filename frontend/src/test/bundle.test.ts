import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NEUTRAL_BUNDLE,
  TermRenderer,
  loadBundle,
  loadBundles,
  type BundleSummary,
} from "@/lib/bundle";

const plant: BundleSummary = {
  code: "PLANT_MONITORING",
  version: 1,
  name: "Plant monitoring",
  terminology: {
    en: {
      group: { singular: "Site", plural: "Sites" },
      device: { singular: "Device", plural: "Devices" },
      emptyGroups: "No {groups.lower} yet",
    },
  },
};

const fleet: BundleSummary = {
  code: "FLEET",
  version: 1,
  name: "Fleet",
  terminology: {
    en: {
      group: { singular: "Customer", plural: "Customers" },
      device: { singular: "Vehicle", plural: "Vehicles" },
    },
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("TermRenderer", () => {
  it("renders plant Site terms", () => {
    const out = TermRenderer.render(
      plant,
      "No {groups.lower} yet — manage {group} access",
    );
    expect(out).toContain("sites");
    expect(out).toContain("Site");
    expect(out).not.toContain("{group}");
  });

  it("renders fleet Customer / Vehicle terms", () => {
    const out = TermRenderer.render(
      fleet,
      "Assign {devices.lower} to a {group}",
    );
    expect(out.toLowerCase()).toContain("vehicle");
    expect(out.toLowerCase()).toContain("customer");
  });

  it("uses neutral Group/Device when bundle is missing", () => {
    expect(TermRenderer.term(null, "group")).toBe("Group");
    expect(TermRenderer.term(undefined, "group", { plural: true })).toBe(
      "Groups",
    );
    expect(TermRenderer.term(NEUTRAL_BUNDLE, "device")).toBe("Device");
    expect(
      TermRenderer.render(null, "All {groups.lower}"),
    ).toBe("All groups");
  });

  it("resolves empty-state phrases", () => {
    expect(TermRenderer.phrase(plant, "emptyGroups")).toBe("No sites yet");
    expect(TermRenderer.phrase(null, "emptyGroups")).toBe("No groups yet");
  });
});

describe("loadBundles / loadBundle", () => {
  it("loads the public catalog", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify([plant, fleet]),
      })),
    );
    const rows = await loadBundles();
    expect(rows).toHaveLength(2);
    expect(rows[0]?.code).toBe("PLANT_MONITORING");
  });

  it("loads one bundle by code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        expect(String(url)).toContain("/accounts/bundles/FLEET");
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify(fleet),
        };
      }),
    );
    const b = await loadBundle("FLEET");
    expect(b.code).toBe("FLEET");
    expect(TermRenderer.term(b, "group", { plural: true })).toBe("Customers");
  });
});
