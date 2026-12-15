import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { createSiteWithDevice, ownerApi } from "../fixtures/api";
import { tenantPath } from "../fixtures/seed";
import { api, routes, testIds } from "../fixtures/ids";

type E2eDevice = { id: string; deviceCode: string; status: string };

test.describe("Archive view", () => {
  test("lists archived group with deletes-on date and restores it with its devices", async ({ page }) => {
    const site = await createSiteWithDevice("AV", ["GW-R1", "GW-R2"]);
    const devices0 = await ownerApi<E2eDevice[]>(`/accounts/devices?groupId=${site.id}`);
    const solo = devices0.find((d) => d.deviceCode === "GW-R2");
    await ownerApi(`/accounts/devices/${solo!.id}`, { method: "PATCH", body: { status: "ARCHIVED" } });
    await ownerApi(api.groupArchive(site.id), { method: "POST" });

    await loginAsOwner(page);
    await page.goto(tenantPath(routes.groups));
    await page.getByTestId(testIds.groupsViewArchived).click();
    await expect(page).toHaveURL(/\/archive\?tab=groups/);

    const row = page.getByTestId(testIds.archivedGroupRow(site.code));
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row).toContainText(/in (29|30)d/);
    await expect(row.locator("td").nth(4)).toHaveText("1");

    await page.getByTestId(testIds.archivedGroupRestore(site.code)).click();
    await expect(page.getByTestId(testIds.groupRestoreDialog)).toContainText("1 device archived with this group");
    await page.getByTestId(testIds.groupRestoreConfirm).click();
    await expect(row).toHaveCount(0, { timeout: 15_000 });

    const devices = await ownerApi<E2eDevice[]>(`/accounts/devices?groupId=${site.id}&includeArchived=true`);
    const status = Object.fromEntries(devices.map((d) => [d.deviceCode, d.status]));
    expect(status).toEqual({ "GW-R1": "ACTIVE", "GW-R2": "ARCHIVED" });

    await page.goto(tenantPath(routes.groupSearch(site.code)));
    await expect(page.getByTestId(testIds.groupRow(site.code))).toBeVisible({ timeout: 15_000 });
  });

  test("archive nav entry and empty-safe tab", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath("/archive"));
    await expect(page.getByRole("heading", { name: "Archive" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId(testIds.archiveTabGroups)).toBeVisible();
    await expect(page.getByTestId(testIds.archiveGroupsTable)).toBeVisible();
  });
});
