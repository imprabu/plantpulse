import { test, expect } from "@playwright/test";
import { tenantPath } from "../fixtures/seed";

test.describe("G4+G6 groups", () => {
  test.skip(!process.env.E2E_AUTH_READY, "Requires G3 wired + seed session");

  test("groups page shows kind and device counts", async ({ page }) => {
    await page.goto(tenantPath("/"));
    // Placeholder journey — expand when console auth storageState exists
    await page.goto(tenantPath("/groups"));
    await expect(page.getByText(/groups|kind|devices/i).first()).toBeVisible({ timeout: 15_000 });
  });
});
