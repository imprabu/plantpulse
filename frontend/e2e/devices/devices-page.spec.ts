import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { uniqueCode } from "../fixtures/api";
import { tenantPath } from "../fixtures/seed";
import { routes, testIds } from "../fixtures/ids";

test.describe("Devices page", () => {
  test("list loads; search URL; flat Add persists after reload", async ({
    page,
  }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.devices));
    await expect(page.getByTestId(testIds.devicesTable)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId(testIds.devicesCreate)).toBeVisible();

    const code = uniqueCode("DP");
    await page.getByTestId(testIds.devicesCreate).click();
    const dialog = page.getByTestId(testIds.deviceFormDialog);
    await expect(dialog).toBeVisible();
    // Flat form — no wizard step labels
    await expect(dialog.getByText(/credentials|verify|handshake/i)).toHaveCount(
      0,
    );
    await page.getByTestId(testIds.deviceFormCode).fill(code);
    await page.getByTestId(testIds.deviceFormModel).fill("E2E-model");
    await page.getByTestId(testIds.deviceFormSubmit).click();
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15_000 });

    await page.getByTestId(testIds.devicesSearch).fill(code);
    await expect(page).toHaveURL(new RegExp(`q=${code}`), { timeout: 10_000 });
    const row = page.getByTestId(testIds.deviceRow(code));
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row).toContainText("E2E-model");

    await page.reload();
    await page.getByTestId(testIds.devicesSearch).fill(code);
    await expect(page.getByTestId(testIds.deviceRow(code))).toBeVisible({
      timeout: 15_000,
    });
  });
});
