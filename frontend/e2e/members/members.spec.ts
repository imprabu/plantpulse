import { test, expect } from "@playwright/test";
import { tenantPath } from "../fixtures/seed";

test.describe("members", () => {
  test.skip(!process.env.E2E_AUTH_READY, "Requires members wire");

  test("members page loads", async ({ page }) => {
    await page.goto(tenantPath("/members"));
    await expect(page.getByText(/member|invite|role/i).first()).toBeVisible({ timeout: 15_000 });
  });
});
