import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { OWNER_TOKEN_FILE, SEED, tenantPath } from "./fixtures/seed";

/** PlantPulse keeps one active session per user, so workers must share a single sign-in. */
async function signInOwnerOnce() {
  await rm(OWNER_TOKEN_FILE, { force: true });
  const res = await fetch(tenantPath("/accounts/signin"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailAddress: SEED.ownerEmail, password: SEED.ownerPassword }),
  });
  if (!res.ok) {
    throw new Error(`owner signin returned ${res.status}: ${await res.text()}`);
  }
  const { jwtToken } = (await res.json()) as { jwtToken?: string };
  if (!jwtToken) throw new Error("owner signin returned no jwtToken");
  await mkdir(dirname(OWNER_TOKEN_FILE), { recursive: true });
  await writeFile(OWNER_TOKEN_FILE, jwtToken, "utf8");
}

async function globalSetup() {
  const apiHealth = process.env.PLAYWRIGHT_API_HEALTH ?? "http://127.0.0.1:3000/actuator/health";
  try {
    const res = await fetch(apiHealth);
    if (!res.ok) {
      throw new Error(`PlantPulse health returned ${res.status}`);
    }
    await signInOwnerOnce();
  } catch (err) {
    console.warn(
      `[playwright] PlantPulse API not reachable at ${apiHealth}. ` +
        `Start bootRun on :3000 for full E2E. Continuing smoke-only where possible. (${err})`,
    );
  }
}

export default globalSetup;
