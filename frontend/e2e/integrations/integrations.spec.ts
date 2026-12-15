import { test, expect } from "@playwright/test";
import { tenantPath } from "../fixtures/seed";

test.describe("integrations", () => {
  test.skip(!process.env.E2E_AUTH_READY, "Requires integrations wire");

  test("connections tab loads from PlantPulse", async ({ page }) => {
    await page.goto(tenantPath("/integrations"));
    await expect(page.getByText(/integration|connection|connector/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("delivery ledger skipped without ingest", async () => {
    test.skip(!process.env.INGEST_URL, "Ledger E2E needs plantpulse-telemetry-ingest /v1");
  });
});
