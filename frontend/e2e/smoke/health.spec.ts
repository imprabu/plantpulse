import { test, expect } from "@playwright/test";

test.describe("smoke", () => {
  test("sign-in page loads", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
    await expect(page.getByLabel(/email/i)).toBeVisible();
  });
});
