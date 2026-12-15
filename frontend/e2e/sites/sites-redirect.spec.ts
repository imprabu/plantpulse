import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { tenantPath } from "../fixtures/seed";
import { routes } from "../fixtures/ids";

/**
 * Phase 4: /sites redirects to /groups while preserving ?view= and other search params.
 */
test.describe("Group route redirect", () => {
  test("sites path redirects to groups and preserves view/q", async ({
    page,
  }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath(`/sites?view=PLANT-01&q=PLANT`));
    await expect(page).toHaveURL(/\/groups/);
    await expect(page).toHaveURL(/view=PLANT-01/);
    await expect(page).toHaveURL(/q=PLANT/);
    await expect(page).not.toHaveURL(/\/sites(\?|$)/);

    await page.goto(tenantPath(routes.groups));
    await expect(page).toHaveURL(/\/groups/);
  });
});
