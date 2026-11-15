import { describe, expect, it } from "vitest";
import { SEED_DEVICES } from "@/lib/mock";
import { canManage, matches, payloadFor, seedDeliveries, seedIntegrations, slotStart, validateIntegration } from "@/lib/integrations";

describe("Integration prototype", () => {
  const items = seedIntegrations();
  const pcb = items[0];
  const rest = items[1];
  const device = SEED_DEVICES.find(d => d.id === "an-01");
  it("seeds valid connector configurations", () => {
    for (const i of items) expect(validateIntegration(i, SEED_DEVICES)).toBeNull();
  });
  it("keeps PCB payload aligned and free of secrets", () => {
    if (!pcb || !device) throw new Error("Missing seed");
    const t = Date.UTC(2026, 9, 14, 12, 7);
    const payload = payloadFor(pcb, device, t);
    const json = JSON.stringify(payload);
    expect(json).toContain(String(slotStart(t)));
    expect(json).toContain('"parameter":"cod"');
    expect(json).not.toMatch(/token|signature|secret|so2_abs/);
  });
  it("limits site-admin management and correctly binds devices", () => {
    if (!pcb || !rest || !device) throw new Error("Missing seed");
    expect(canManage(pcb, "ADMIN", ["PLANT-01"])).toBe(true);
    expect(canManage(rest, "ADMIN", ["PLANT-01"])).toBe(false);
    expect(canManage(pcb, "USER", ["PLANT-01"])).toBe(false);
    expect(matches(pcb, device)).toBe(true);
    expect(matches(rest, device)).toBe(false);
  });
  it("requires credentials and checks optional coordinates", () => {
    if (!pcb) throw new Error("Missing seed");
    expect(validateIntegration({ ...pcb, publicKeySet: false }, SEED_DEVICES)).toMatch(/RSA/);
    expect(validateIntegration({ ...pcb, latitude: "91" }, SEED_DEVICES)).toMatch(/Latitude/);
    expect(validateIntegration({ ...pcb, endpoint: "http://example.com" }, SEED_DEVICES)).toMatch(/HTTPS/);
  });
  it("does not remove past attempts when a connection is halted", () => {
    const t = Date.UTC(2026, 9, 14, 12);
    const before = seedDeliveries(items, SEED_DEVICES, t);
    const after = seedDeliveries(items.map(i => ({ ...i, pushStatus: "HALTED" })), SEED_DEVICES, t);
    expect(after).toEqual(before);
  });
});