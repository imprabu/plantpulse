import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { OWNER_TOKEN_FILE, SEED, tenantPath } from "./seed";

/** Apex discover → select-account UI path (then handoff to tenant host). */
export async function signInPreview(page: Page, email = SEED.ownerEmail, password = SEED.ownerPassword) {
  await page.goto("http://localhost:5173/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
}

/**
 * Owner console session for Settings IAM e2e against live PlantPulse.
 * Reuses the JWT from global-setup: signing in per worker would revoke the other workers' sessions.
 */
export async function loginAsOwner(page: Page) {
  const token = (await readFile(OWNER_TOKEN_FILE, "utf8").catch(() => "")).trim();
  expect(token, `missing ${OWNER_TOKEN_FILE}; global-setup owner signin failed`).toBeTruthy();

  await page.goto(tenantPath("/dashboard"));
  await page.evaluate((jwt) => {
    window.sessionStorage.setItem("pp_jwt", jwt);
  }, token);
  await page.reload();
  await expect(page).toHaveURL(/dashboard/, { timeout: 15_000 });
  await expect(page.getByText(/role=/i)).toBeVisible({ timeout: 15_000 });
}
