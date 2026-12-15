import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { tenantPath } from "../fixtures/seed";

test.describe("Settings Device fields", () => {
  test("TC-SET-05 create and deactivate TEXT field", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath("/settings"));
    await page.getByTestId("settings-tab-device-fields").click();

    await expect(page.getByTestId("settings-device-field-table")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/TEXT \d+\/10/)).toBeVisible();

    const key = `e2e_notes_${Date.now().toString().slice(-6)}`;
    await page.getByTestId("settings-device-field-create").click();
    await page.getByLabel(/^Key$/i).fill(key);
    await page.getByLabel(/^Label$/i).fill(`E2E Notes ${key}`);
    await page.getByRole("button", { name: /^Create$/i }).click();

    const row = page.getByTestId(`device-field-${key}`);
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.getByText("TEXT")).toBeVisible();

    await row.getByRole("button", { name: /Deactivate/i }).click();
    await expect(row.getByText("No").first()).toBeVisible({ timeout: 10_000 });
  });
});
