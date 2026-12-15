import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { createSiteWithDevice, uniqueCode } from "../fixtures/api";
import { tenantPath } from "../fixtures/seed";
import { routes, testIds } from "../fixtures/ids";

test.describe("Devices bulk", () => {
  test("select rows → ARCHIVE bulk", async ({ page }) => {
    const prefix = uniqueCode("DB");
    const aCode = `${prefix}-A`;
    const bCode = `${prefix}-B`;
    await createSiteWithDevice(`${prefix}A`, [aCode]);
    await createSiteWithDevice(`${prefix}B`, [bCode]);

    await loginAsOwner(page);
    await page.goto(tenantPath(`${routes.devices}?q=${prefix}`));
    await expect(page.getByTestId(testIds.deviceRow(aCode))).toBeVisible({
      timeout: 15_000,
    });
    await page.getByTestId(testIds.deviceSelect(aCode)).click();
    await page.getByTestId(testIds.deviceSelect(bCode)).click();
    await expect(page.getByTestId("bulk-selected-count")).toHaveText(
      "2 selected",
    );

    await page.getByTestId(testIds.bulkActionArchive).click();
    await expect(page.getByTestId(testIds.bulkDialog)).toContainText(
      /Archive 2 devices/i,
    );
    await page.getByTestId(testIds.bulkConfirm).click();
    await expect(page.getByTestId(testIds.bulkSummary)).toHaveText(
      /2 devices archived/i,
      { timeout: 15_000 },
    );
    await expect(page.getByTestId(testIds.deviceRow(aCode))).toHaveCount(0);
    await expect(page.getByTestId(testIds.deviceRow(bCode))).toHaveCount(0);
  });
});
