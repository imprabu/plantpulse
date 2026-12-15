import { test, expect } from "@playwright/test";
import { loginAsOwner } from "../fixtures/auth";
import { SEED, tenantPath } from "../fixtures/seed";

test.describe("Settings Account", () => {
  test("TC-SET-01 Account live + TC-SET-02 session privileges", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(tenantPath("/settings"));
    await expect(page.getByTestId("settings-tab-account")).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("settings-tab-account").click();

    await expect(page.getByTestId("settings-account-company")).toContainText(/Acme/i, { timeout: 15_000 });
    await expect(page.getByTestId("settings-account-domain")).toContainText(SEED.accountDomain);

    await expect(page.getByTestId("settings-session-role")).toContainText(/ACCOUNT_ADMIN|ADMIN|USER/);
    const priv = page.getByTestId("settings-session-privileges");
    await expect(priv).toBeVisible();
    // At least one privilege chip or ACCOUNT_ADMIN fallback path
    const text = await priv.innerText();
    expect(text.length).toBeGreaterThan(3);
  });
});
