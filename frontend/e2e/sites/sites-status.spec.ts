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

type StatusSite = E2eSite & { status: string; operationalStatus: string };

test.describe("Site status", () => {
  test("mark a site inactive from its sheet and filter by status", async ({
    page,
  }) => {
    const site = await createSiteWithDevice(uniqueCode("ST"), ["GW-S1"]);
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.groupSearch(site.code)));
    await expect(page.getByTestId(testIds.groupStatus(site.code))).toHaveText(
      "ACTIVE",
    );

    await page.getByTestId(testIds.groupLink(site.code)).click();
    const toggle = page.getByTestId(testIds.groupViewToggleStatus);
    await expect(toggle).toHaveText("Mark inactive");
    await toggle.click();
    await expect(page.getByTestId(testIds.groupViewStatus)).toHaveText(
      "INACTIVE",
      {
        timeout: 15_000,
      },
    );
    await expect(toggle).toHaveText("Mark active");
    await expect(page.getByTestId(testIds.groupViewArchive)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId(testIds.groupStatus(site.code))).toHaveText(
      "INACTIVE",
    );

    const filter = page.getByTestId(testIds.groupsStatusFilter);
    await filter.selectOption("ACTIVE");
    await expect(page).toHaveURL(/status=ACTIVE/);
    await expect(page.getByTestId(testIds.groupRow(site.code))).toHaveCount(0);
    await filter.selectOption("INACTIVE");
    await expect(page.getByTestId(testIds.groupRow(site.code))).toBeVisible();

    const fresh = await ownerApi<StatusSite>(api.group(site.code));
    expect(fresh.status).toBe("ACTIVE");
    expect(fresh.operationalStatus).toBe("INACTIVE");
    const devices = await ownerApi<{ status: string }[]>(
      `/accounts/devices?groupId=${site.id}`,
    );
    expect(devices.map((d) => d.status)).toEqual(["ACTIVE"]);

    await ownerApi(api.groupArchive(site.id), { method: "POST" });
  });

  test("bulk status change, and archived sites keep their status but cannot change it", async ({
    page,
  }) => {
    const prefix = uniqueCode("BS");
    const a = await createSiteWithDevice(`${prefix}A`, ["GW-T1"]);
    const b = await createSiteWithDevice(`${prefix}B`, ["GW-T2"]);
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.groupSearch(prefix)));

    await page.getByTestId(testIds.groupSelect(a.code)).click();
    await page.getByTestId(testIds.groupSelect(b.code)).click();
    await page.getByTestId(testIds.bulkActionStatus).click();
    await expect(page.getByTestId(testIds.bulkDialog)).toContainText(
      "Change status of 2 groups",
    );
    await page.getByTestId(testIds.bulkStatus).selectOption("INACTIVE");
    await page.getByTestId(testIds.bulkConfirm).click();
    await expect(page.getByTestId(testIds.bulkSummary)).toHaveText(
      "2 groups updated",
      { timeout: 15_000 },
    );
    await expect(page.getByTestId(testIds.groupStatus(a.code))).toHaveText(
      "INACTIVE",
    );
    await expect(page.getByTestId(testIds.groupStatus(b.code))).toHaveText(
      "INACTIVE",
    );

    await ownerApi(api.groupArchive(a.id), { method: "POST" });
    await page.goto(tenantPath(routes.groupView(a.code)));
    await expect(page.getByTestId(testIds.groupViewStatus)).toHaveText(
      "INACTIVEARCHIVED",
      { timeout: 15_000 },
    );
    await expect(page.getByTestId(testIds.groupViewToggleStatus)).toHaveCount(
      0,
    );
    await expect(page.getByTestId(testIds.groupViewRestore)).toBeVisible();
    await expect(
      ownerApi(api.groupStatus(a.id), {
        body: { status: "ACTIVE" },
      }),
    ).rejects.toThrow(/error\.group\.archived/);

    await ownerApi(api.groupArchive(b.id), { method: "POST" });
  });
});
