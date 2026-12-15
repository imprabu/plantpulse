import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { tenantPath } from "../fixtures/seed";

test.describe("Settings no-mock guard", () => {
  test("TC-SET-01b no SignalProfile / fake pilot plan", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath("/settings"));
    await expect(page.getByTestId("settings-tab-account")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("SignalProfile")).toHaveCount(0);
    await expect(page.getByText("Pilot · 4 sites")).toHaveCount(0);
  });
});
