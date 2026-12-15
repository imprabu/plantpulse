import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { SEED, tenantPath } from "../fixtures/seed";

test.describe("Settings Users", () => {
  test("TC-SET-06 users list + TC-SET-07 invite + TC-SET-08 members parity", async ({ page }) => {
    test.setTimeout(60_000);
    await loginAsOwner(page);
    await page.goto(tenantPath("/settings"));
    await page.getByTestId("settings-tab-users").click();

    const table = page.getByTestId("settings-users-table");
    await expect(table).toBeVisible({ timeout: 15_000 });
    await expect(table.getByText(SEED.ownerEmail)).toBeVisible();
    await expect(table.getByText("ACCOUNT_ADMIN").first()).toBeVisible();
    await expect(table.getByText("ALL_GROUPS").first()).toBeVisible();

    const email = `e2e.user.${Date.now()}@example.test`;
    await page.getByTestId("settings-user-invite").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.locator("#invite-email").fill(email);
    await dialog.locator("#invite-name").fill("E2E User");
    await dialog.getByRole("checkbox").first().click();
    await dialog.getByRole("button", { name: /Send invite/i }).click();
    await expect(table.getByText(email)).toBeVisible({ timeout: 20_000 });

    await page.goto(tenantPath("/members"));
    await expect(page.getByTestId("settings-users-table").getByText(SEED.ownerEmail)).toBeVisible({
      timeout: 15_000,
    });
  });
});
