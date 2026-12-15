import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { createSiteWithDevice, uniqueCode } from "../fixtures/api";
import { tenantPath } from "../fixtures/seed";
import { routes, testIds } from "../fixtures/ids";

test.describe("Devices edit", () => {
  test("edit model/serial via flat dialog persists", async ({ page }) => {
    const deviceCode = uniqueCode("DE");
    const site = await createSiteWithDevice("DE", [deviceCode]);
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.deviceSearch(deviceCode)));
    await expect(page.getByTestId(testIds.deviceRow(deviceCode))).toBeVisible({
      timeout: 15_000,
    });

    await page.getByTestId(testIds.deviceLink(deviceCode)).click();
    await expect(page.getByTestId(testIds.deviceViewSheet)).toBeVisible();
    await page.getByTestId(testIds.deviceViewEdit).click();

    const dialog = page.getByTestId(testIds.deviceFormDialog);
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId(testIds.deviceFormCode)).toBeDisabled();
    await expect(page.getByTestId(testIds.deviceFormType)).toBeDisabled();
    await page.getByTestId(testIds.deviceFormModel).fill("Edited-model");
    await page.getByTestId(testIds.deviceFormSerial).fill("SN-EDIT");
    await page.getByTestId(testIds.deviceFormSubmit).click();
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15_000 });

    await page.getByTestId(testIds.devicesSearch).fill(deviceCode);
    const row = page.getByTestId(testIds.deviceRow(deviceCode));
    await expect(row).toContainText("Edited-model", { timeout: 15_000 });
    await expect(row).toContainText(site.code);
  });
});
