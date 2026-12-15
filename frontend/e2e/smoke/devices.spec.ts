import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { uniqueCode } from "../fixtures/api";
import { tenantPath } from "../fixtures/seed";
import { routes, testIds } from "../fixtures/ids";

test.describe("smoke devices", () => {
  test("devices list + flat add create ephemeral device", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath(routes.devices));
    await expect(page.getByTestId(testIds.devicesTable)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId(testIds.devicesCreate)).toBeVisible();

    const code = uniqueCode("SMK");
    await page.getByTestId(testIds.devicesCreate).click();
    const dialog = page.getByTestId(testIds.deviceFormDialog);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/step|credentials|verify/i)).toHaveCount(0);
    await page.getByTestId(testIds.deviceFormCode).fill(code);
    await page.getByTestId(testIds.deviceFormSubmit).click();
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15_000 });
    await page.getByTestId(testIds.devicesSearch).fill(code);
    await expect(page.getByTestId(testIds.deviceRow(code))).toBeVisible({
      timeout: 15_000,
    });
  });
});
