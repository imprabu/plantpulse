import { test, expect, type Page } from "@playwright/test";
import { SEED, tenantBaseURL, tenantPath } from "../fixtures/seed";

test.describe.configure({ mode: "serial" });

function countAccountRequests(page: Page) {
  const counter = { n: 0 };
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/accounts/")) counter.n++;
  });
  return counter;
}

const signInPage = new RegExp(
  `^${tenantBaseURL().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/\\?reason=session_expired`,
);

test.describe("Session expiry", () => {
  test("invalid token on a console page redirects to tenant sign-in without looping", async ({
    page,
  }) => {
    await page.goto(tenantPath("/"));
    await page.evaluate(() =>
      window.sessionStorage.setItem("pp_jwt", "not-a-valid-jwt"),
    );
    const requests = countAccountRequests(page);

    await page.goto(tenantPath("/devices"));
    await expect(page).toHaveURL(signInPage, { timeout: 15_000 });
    expect(new URL(page.url()).searchParams.get("next")).toBe("/devices");
    await expect(page.getByTestId("session-expired-banner")).toBeVisible();

    await page.waitForTimeout(2_000);
    expect(requests.n).toBeLessThanOrEqual(5);
    expect(
      await page.evaluate(() => window.sessionStorage.getItem("pp_jwt")),
    ).toBeNull();
  });

  test("console without a token redirects to tenant sign-in", async ({
    page,
  }) => {
    await page.goto(tenantPath("/groups"));
    await expect(page).toHaveURL(signInPage, { timeout: 15_000 });
    expect(new URL(page.url()).searchParams.get("next")).toBe("/groups");
  });

  test("signing in again returns to the original page", async ({ page }) => {
    await page.goto(tenantPath("/?reason=session_expired&next=%2Fdevices"));
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/email/i).fill(SEED.ownerEmail);
    await page.getByLabel(/password/i).fill(SEED.ownerPassword);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/devices$/, { timeout: 15_000 });
    await expect(page.getByText(/role=/i)).toBeVisible({ timeout: 15_000 });
  });
});
