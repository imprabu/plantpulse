import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { tenantPath } from "../fixtures/seed";
import { routes, testIds } from "../fixtures/ids";

test.describe("UC devices", () => {
  test("devices list supports group filter control", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.devices));
    await expect(page.getByTestId(testIds.devicesTable)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("devices-group-filter")).toBeVisible();
  });
});
