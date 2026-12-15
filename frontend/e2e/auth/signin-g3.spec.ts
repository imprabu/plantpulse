import { test, expect } from "@playwright/test";
import { SEED } from "../fixtures/seed";

test.describe("G3 sign-in", () => {
  test("apex discover → select-account (seed owner)", async ({ page }) => {
    await page.goto("http://localhost:5173/");
    // Clicking before hydration triggers a native form submit (GET /?) instead of discover.
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/email/i).fill(SEED.ownerEmail);
    await page.getByLabel(/password/i).fill(SEED.ownerPassword);
    await page.getByRole("button", { name: /sign in/i }).click();
    // Discover lands on chooser; Continue hops to {domain}.localhost /auth/handoff → dashboard
    await expect(page).toHaveURL(/select-account/, { timeout: 15_000 });
  });
});
