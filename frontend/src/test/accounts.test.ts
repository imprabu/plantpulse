import { describe, expect, it } from "vitest";
import { accountContext, activeMemberships, handoffUrl, parseHandoffHash, signInDecision } from "@/lib/accounts";

describe("Account-aware sign-in", () => {
  it("shows account selection for subdomainless sign-in", () => {
    expect(signInDecision("priya@acme.io", accountContext("plantpulse.com")).kind).toBe("choose");
    expect(activeMemberships("priya@acme.io").map((item) => item.account.accountDomain)).toEqual(["acmeplantmonitoring886", "riverbendwater"]);
  });
  it("skips account selection on the exact account subdomain", () => {
    const decision = signInDecision("priya@acme.io", accountContext("acmeplantmonitoring886.plantpulse.app"));
    expect(decision.kind).toBe("direct");
    if (decision.kind !== "direct") throw new Error("Expected direct sign-in");
    expect(decision.membership.account.accountDomain).toBe("acmeplantmonitoring886");
  });
  it("resolves tenancy from hostname only", () => {
    expect(accountContext("acmeplantmonitoring886.plantpulse.app")).toBe("acmeplantmonitoring886");
    expect(accountContext("localhost")).toBeUndefined();
    expect(accountContext("acmeplant.localhost")).toBe("acmeplant");
  });
  it("denies account access without an active membership", () => {
    expect(signInDecision("arjun@acme.io", "riverbendwater").kind).toBe("denied");
    expect(activeMemberships("unknown@example.com")).toEqual([]);
  });
  it("does not treat apex/preview hosts as account subdomains", () => {
    expect(accountContext("plant-pulse-hq.lovable.app")).toBeUndefined();
    expect(accountContext("evil.example")).toBeUndefined();
  });
  it("round-trips handoff hash payload", () => {
    const url = handoffUrl("acmeplant", { email: "a@b.co", continuationToken: "tok" });
    expect(url).toContain("acmeplant.localhost");
    expect(url).toContain("/auth/handoff#pp=");
    const hash = url.split("#")[1]!;
    expect(parseHandoffHash(hash)).toEqual({ email: "a@b.co", continuationToken: "tok" });
  });
});
