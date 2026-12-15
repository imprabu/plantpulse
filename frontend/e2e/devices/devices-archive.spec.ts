import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import {
  createSiteWithDevice,
  ownerApi,
  uniqueCode,
  type E2eSite,
} from "../fixtures/api";
import { tenantPath } from "../fixtures/seed";
import { api, routes, testIds } from "../fixtures/ids";

test.describe("Devices archive", () => {
  test("archive + restore confirm; cascade copy when group archived", async ({
    page,
  }) => {
    const deviceCode = uniqueCode("DA");
    const site = await createSiteWithDevice("DA", [deviceCode]);
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.deviceSearch(deviceCode)));
    await page.getByTestId(testIds.deviceLink(deviceCode)).click();
    await page.getByTestId(testIds.deviceViewArchive).click();
    await expect(page.getByTestId(testIds.deviceArchiveDialog)).toBeVisible();
    await page.getByTestId(testIds.deviceArchiveConfirm).click();
    await expect(page.getByTestId(testIds.deviceRow(deviceCode))).toHaveCount(0, {
      timeout: 15_000,
    });

    // Archive parent group so restore must cascade
    await ownerApi(api.groupArchive(site.id), { method: "POST" });

    await page.goto(tenantPath(routes.archiveDevices));
    await expect(
      page.getByTestId(testIds.archivedDeviceRow(deviceCode)),
    ).toBeVisible({ timeout: 15_000 });
    await page.getByTestId(testIds.archivedDeviceRestore(deviceCode)).click();
    const dialog = page.getByTestId(testIds.deviceRestoreDialog);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/will also restore/i);
    await expect(dialog).toContainText(site.code);
    await page.getByTestId(testIds.deviceRestoreConfirm).click();
    await expect(
      page.getByTestId(testIds.archivedDeviceRow(deviceCode)),
    ).toHaveCount(0, { timeout: 15_000 });

    const group = await ownerApi<E2eSite>(api.group(site.id));
    expect(group.status).toBe("ACTIVE");
  });
});
