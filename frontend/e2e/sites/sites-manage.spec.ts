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

test.describe("Sites management", () => {
  test("create, view, edit a site", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.groups));
    const code = uniqueCode("SM");

    await page.getByTestId(testIds.groupsCreate).click();
    await page.getByTestId(testIds.groupFormCode).fill(code);
    await page.getByTestId(testIds.groupFormName).fill("Managed site");
    await page.getByTestId(testIds.groupFormSubmit).click();
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15_000 });
    await page.getByTestId(testIds.groupsSearch).fill(code);
    const row = page.getByTestId(testIds.groupRow(code));
    await expect(row).toBeVisible({ timeout: 15_000 });

    const link = page.getByTestId(testIds.groupLink(code));
    await expect(link).toHaveAttribute("href", new RegExp(`view=${code}`));
    await link.click();
    await expect(page).toHaveURL(new RegExp(`view=${code}`));
    const sheet = page.getByTestId(testIds.groupViewSheet);
    await expect(sheet).toContainText(code);
    await expect(sheet).toContainText("Managed site");
    await page.goBack();
    await expect(sheet).toHaveCount(0);
    await expect(page).not.toHaveURL(/view=/);

    await link.click();
    await page.getByTestId(testIds.groupViewEdit).click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(page.getByTestId(testIds.groupFormCode)).toBeDisabled();
    await page.getByTestId(testIds.groupFormName).fill("Managed site renamed");
    await page.getByTestId(testIds.groupFormAddress).fill("12 Lake Road");
    await page.getByTestId(testIds.groupFormSubmit).click();
    await expect(row).toContainText("Managed site renamed", {
      timeout: 15_000,
    });
    await expect(row).toContainText("12 Lake Road");
  });

  test("archive cascades to devices and blocks new devices", async ({
    page,
  }) => {
    const site = await createSiteWithDevice("SA", ["GW-A1", "GW-A2"]);
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.groupSearch(site.code)));

    await page.getByTestId(testIds.groupLink(site.code)).click();
    await page.getByTestId(testIds.groupViewArchive).click();
    const dialog = page.getByTestId(testIds.groupArchiveDialog);
    await expect(dialog).toContainText("2 devices");
    await page.getByTestId(testIds.groupArchiveConfirm).click();
    await expect(page.getByTestId(testIds.groupRow(site.code))).toHaveCount(0, {
      timeout: 15_000,
    });
    const sheet = page.getByTestId(testIds.groupViewSheet);
    await expect(sheet).toContainText(/archived/i);
    await expect(page.getByTestId(testIds.groupViewEdit)).toHaveCount(0);
    await expect(page.getByTestId(testIds.groupViewRestore)).toBeVisible();

    const archived = await ownerApi<E2eSite[]>(
      `${api.groups}?status=ARCHIVED`,
    );
    expect(
      archived.find((s) => s.code === site.code)?.archivedDeviceCount,
    ).toBe(2);

    await expect(
      ownerApi(api.groupDevices(site.id), {
        body: { deviceCode: "GW-A3", deviceType: "GATEWAY" },
      }),
    ).rejects.toThrow(/error\.group\.archived/);

    await page.getByTestId(testIds.groupViewRestore).click();
    await expect(page.getByTestId(testIds.groupViewEdit)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId(testIds.groupRow(site.code))).toBeVisible();
  });

  test("a shared link opens the site sheet, even when the site is not on the current page", async ({
    page,
  }) => {
    const site = await createSiteWithDevice("SL", ["GW-L1"]);
    await loginAsOwner(page);
    await page.goto(
      tenantPath(`${routes.groups}?q=NO-SUCH-SITE&view=${site.code}`),
    );
    const sheet = page.getByTestId(testIds.groupViewSheet);
    await expect(sheet).toContainText(site.code, { timeout: 15_000 });
    await expect(page.getByTestId(testIds.groupViewArchive)).toBeVisible();

    await page.goto(tenantPath(`${routes.groups}?view=NO-SUCH-SITE-XYZ`));
    await expect(page).not.toHaveURL(/view=/, { timeout: 15_000 });
    await expect(sheet).toHaveCount(0);

    await ownerApi(api.groupArchive(site.id), { method: "POST" });
  });
});
