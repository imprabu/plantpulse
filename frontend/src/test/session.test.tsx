import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { SessionProvider, useSession } from "@/lib/session";
import { useSession as useSharedSession } from "@/lib/session-context";

afterEach(cleanup);

describe("Shared session provider", () => {
  it("connects the public session hook and the stable context to the same provider", () => {
    const { result } = renderHook(() => ({ publicSession: useSession(), sharedSession: useSharedSession() }), {
      wrapper: ({ children }: { children: ReactNode }) => <SessionProvider accountDomain="acmeplant">{children}</SessionProvider>,
    });
    expect(result.current.publicSession).toBe(result.current.sharedSession);
    expect(result.current.publicSession.tenant.accountDomain).toBe("acmeplant");
    // No mock seeds — empty until JWT + PlantPulse hydrate
    expect(result.current.publicSession.devices).toHaveLength(0);
    expect(result.current.publicSession.sites).toHaveLength(0);
  });

  it("keeps the shared context available when the provider switches accounts", () => {
    let domain = "acmeplant";
    const { result, rerender } = renderHook(() => useSharedSession(), {
      wrapper: ({ children }: { children: ReactNode }) => <SessionProvider accountDomain={domain}>{children}</SessionProvider>,
    });
    expect(result.current.sites).toHaveLength(0);
    domain = "riverbendwater";
    rerender();
    expect(result.current.tenant.accountDomain).toBe("riverbendwater");
    expect(result.current.sites).toHaveLength(0);
    expect(result.current.devices).toHaveLength(0);
  });
});
