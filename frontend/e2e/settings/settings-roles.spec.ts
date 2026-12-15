import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { tenantPath } from "../fixtures/seed";

test.describe("Settings Roles", () => {
  test("TC-SET-03 system roles + TC-SET-04 custom role", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath("/settings"));
    await page.getByTestId("settings-tab-roles").click();

    const list = page.getByTestId("settings-role-list");
    await expect(list).toBeVisible({ timeout: 15_000 });
    await expect(list.getByRole("button", { name: /ACCOUNT_ADMIN/ })).toBeVisible();
    await expect(list.getByRole("button", { name: /^ADMIN\b/ })).toBeVisible();
    await expect(list.getByRole("button", { name: /^USER\b/ })).toBeVisible();

    await list.getByRole("button", { name: /ACCOUNT_ADMIN/ }).click();
    await expect(page.getByTestId("settings-role-privileges")).toBeVisible();
    await expect(page.getByText(/SYSTEM · read-only/i)).toBeVisible();

    const code = `E2E_OPS_${Date.now().toString().slice(-6)}`;
    await page.getByTestId("settings-role-create").click();
    await page.getByLabel(/^Code$/i).fill(code);
    await page.getByLabel(/^Name$/i).fill(`E2E Ops ${code}`);
    await page.getByRole("button", { name: /^Create$/i }).click();

    await expect(list.getByRole("button", { name: new RegExp(code) })).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await page.getByTestId("settings-tab-roles").click();
    await expect(page.getByTestId("settings-role-list").getByRole("button", { name: new RegExp(code) })).toBeVisible({
      timeout: 15_000,
    });
  });
});

