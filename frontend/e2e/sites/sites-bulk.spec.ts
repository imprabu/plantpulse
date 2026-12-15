import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { createSiteWithDevice, ownerApi, uniqueCode, type E2eSite } from "../fixtures/api";
import { tenantPath } from "../fixtures/seed";
import { api, routes, testIds } from "../fixtures/ids";

type SitePage = { items: (E2eSite & { timezone: string })[]; totalElements: number };

async function createSites(prefix: string, count: number) {
  const sites: E2eSite[] = [];
  for (let i = 1; i <= count; i++) {
    const code = `${prefix}-${String(i).padStart(2, "0")}`;
    sites.push(
      await ownerApi<E2eSite>(api.groups, {
        body: { code, name: `Bulk ${code}`, kind: "STP", timezone: "UTC" },
      }),
    );
  }
  return sites;
}

async function workerUp() {
  try {
    const res = await fetch("http://127.0.0.1:8081/actuator/health");
    return res.ok;
  } catch {
    return false;
  }
}

test.describe("Groups bulk actions", () => {
  test("bulk archive of 2 groups runs inline and cascades to devices", async ({ page }) => {
    const prefix = uniqueCode("BA");
    const a = await createSiteWithDevice(`${prefix}A`, ["GW-B1"]);
    const b = await createSiteWithDevice(`${prefix}B`, ["GW-B2", "GW-B3"]);

    await loginAsOwner(page);
    await page.goto(tenantPath(`${routes.groups}?q=${prefix}`));
    await page.getByTestId(testIds.groupSelect(a.code)).click();
    await page.getByTestId(testIds.groupSelect(b.code)).click();
    await expect(page.getByTestId("bulk-selected-count")).toHaveText("2 selected");
    await expect(page.getByTestId("bulk-background-hint")).toHaveCount(0);

    await page.getByTestId("bulk-action-ARCHIVE").click();
    await expect(page.getByTestId(testIds.bulkDialog)).toContainText("Archive 2 groups?");
    await page.getByTestId(testIds.bulkConfirm).click();

    await expect(page.getByTestId(testIds.bulkSummary)).toHaveText("2 groups archived", { timeout: 15_000 });
    await expect(page.getByTestId(testIds.groupRow(a.code))).toHaveCount(0);
    await expect(page.getByTestId(testIds.groupRow(b.code))).toHaveCount(0);
    await expect(page.getByTestId("bulk-bar")).toHaveCount(0);

    const archived = await ownerApi<E2eSite[]>(`${api.groups}?status=ARCHIVED`);
    const byCode = Object.fromEntries(archived.map((s) => [s.code, s.archivedDeviceCount]));
    expect(byCode[a.code]).toBe(1);
    expect(byCode[b.code]).toBe(2);
  });

  test("selection survives paging and more than 5 groups run as a background job", async ({ page }) => {
    test.skip(!(await workerUp()), "Background bulk jobs need the JobRunr worker (bootRunWorker)");
    const prefix = uniqueCode("BM");
    const sites = await createSites(prefix, 14);
    const code = (n: number) => `${prefix}-${String(n).padStart(2, "0")}`;
    const picked = [1, 2, 3, 11, 12, 13, 14].map(code);

    try {
      await loginAsOwner(page);
      await page.goto(tenantPath(`${routes.groups}?q=${prefix}&size=10`));
      await expect(page.getByTestId("pagination-range")).toHaveText("Showing 1–10 of 14", {
        timeout: 15_000,
      });
      for (const c of picked.slice(0, 3)) await page.getByTestId(testIds.groupSelect(c)).click();
      await expect(page.getByTestId("bulk-selected-count")).toHaveText("3 selected");

      await page.getByTestId("pagination-next").click();
      await expect(page.getByTestId("pagination-range")).toHaveText("Showing 11–14 of 14");
      await page.getByTestId(testIds.groupsSelectPage).click();
      await expect(page.getByTestId("bulk-selected-count")).toHaveText(
        "7 selected (across 2 pages)",
      );
      await expect(page.getByTestId("bulk-background-hint")).toBeVisible();

      await page.getByTestId("pagination-prev").click();
      await expect(page.getByTestId(testIds.groupSelect(code(1)))).toBeChecked();
      await expect(page.getByTestId(testIds.groupSelect(code(4)))).not.toBeChecked();

      await page.getByTestId("bulk-review").click();
      const review = page.getByTestId("bulk-review-list");
      for (const c of picked) await expect(review).toContainText(c);
      await page.keyboard.press("Escape");

      await page.getByTestId("bulk-action-MODIFY").click();
      await page.getByTestId(testIds.bulkConfirm).click();
      await expect(page.getByTestId("bulk-form-error")).toHaveText("Select at least one field to change");
      await page.getByTestId("bulk-timezone").selectOption("Asia/Kolkata");
      await page.getByTestId(testIds.bulkConfirm).click();

      await expect(page.getByTestId("bulk-progress")).toBeVisible();
      await expect(page.getByTestId(testIds.bulkSummary)).toContainText("7 groups updated", {
        timeout: 60_000,
      });
      await expect(page.getByTestId(testIds.bulkSummary)).toContainText("job #");
      await expect(page.getByTestId("bulk-bar")).toHaveCount(0);

      const listed = await ownerApi<SitePage>(`${api.groups}/page?q=${prefix}&size=50`);
      const tz = Object.fromEntries(listed.items.map((s) => [s.code, s.timezone]));
      for (let n = 1; n <= 14; n++) {
        expect(tz[code(n)], code(n)).toBe(picked.includes(code(n)) ? "Asia/Kolkata" : "UTC");
      }
    } finally {
      await ownerApi("/accounts/bulk-jobs", {
        body: { entityType: "GROUP", action: "ARCHIVE", ids: sites.map((s) => s.id) },
      }).catch(() => undefined);
    }
  });
});
