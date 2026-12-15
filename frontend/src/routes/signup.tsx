import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/http";
import { plantpulse } from "@/lib/api/plantpulseClient";
import { loadBundles, type BundleSummary } from "@/lib/bundle";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create account — PlantPulse" },
      {
        name: "description",
        content: "Create a PlantPulse tenant for monitoring your groups and devices.",
      },
      { property: "og:title", content: "Create account — PlantPulse" },
      {
        property: "og:description",
        content: "Create a PlantPulse tenant for monitoring your groups and devices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Signup,
});

const FALLBACK_BUNDLES: BundleSummary[] = [
  {
    code: "PLANT_MONITORING",
    version: 1,
    name: "Plant monitoring (STP/WTP)",
    description: "Effluent and water quality analysers with PCB reporting",
    icon: "factory",
    terminology: {
      en: { group: { singular: "Site", plural: "Sites" } },
    },
  },
  {
    code: "FLEET",
    version: 1,
    name: "Fleet monitoring",
    description: "Vehicles and depots with numeric tracker metrics",
    icon: "truck",
    terminology: {
      en: { group: { singular: "Customer", plural: "Customers" } },
    },
  },
];

function Signup() {
  const [bundles, setBundles] = useState<BundleSummary[]>([]);
  const [bundlesError, setBundlesError] = useState<string | null>(null);
  const [bundlesLoading, setBundlesLoading] = useState(true);
  const [bundleType, setBundleType] = useState("");
  const [f, setF] = useState({
    companyName: "",
    firstName: "",
    lastName: "",
    emailAddress: "",
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [domain, setDomain] = useState<string | null>(null);
  const preview = f.companyName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);

  useEffect(() => {
    const ac = new AbortController();
    setBundlesLoading(true);
    loadBundles({ signal: ac.signal })
      .then((rows) => {
        setBundles(rows.length ? rows : FALLBACK_BUNDLES);
        setBundlesError(rows.length ? null : "Using offline bundle list");
        if (!bundleType && rows[0]) setBundleType(rows[0].code);
        else if (!bundleType) setBundleType(FALLBACK_BUNDLES[0]!.code);
      })
      .catch((e) => {
        if (ac.signal.aborted) return;
        setBundles(FALLBACK_BUNDLES);
        setBundlesError(
          e instanceof Error ? e.message : "Could not load bundles",
        );
        if (!bundleType) setBundleType(FALLBACK_BUNDLES[0]!.code);
      })
      .finally(() => {
        if (!ac.signal.aborted) setBundlesLoading(false);
      });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pick default once on load
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const d: Record<string, string> = {};
    if (!bundleType) d["bundleType"] = "Choose a product bundle";
    if (!f.companyName.trim()) d["companyName"] = "Company name is required";
    if (!f.firstName.trim()) d["firstName"] = "Required";
    if (!/^\S+@\S+\.\S+$/.test(f.emailAddress))
      d["emailAddress"] = "Enter a valid email address";
    setErr(d);
    if (Object.keys(d).length) return;

    setSubmitting(true);
    try {
      const res = await plantpulse.signup({
        companyName: f.companyName.trim(),
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        emailAddress: f.emailAddress.trim(),
        industryType: "Other",
        productCode: "PLANTPULSE",
        region: "ap-south-1",
        bundleType,
      });
      setDomain(
        res.domain ??
          preview + String(Math.floor(100 + Math.random() * 900)),
      );
    } catch (ex) {
      const message =
        ex instanceof ApiError
          ? ex.message
          : ex instanceof Error
            ? ex.message
            : "Signup failed";
      setErr({ form: message });
    } finally {
      setSubmitting(false);
    }
  };

  if (domain)
    return (
      <AuthFrame
        title="Check your inbox"
        sub="We sent an activation link to finish setting up your tenant."
      >
        <div className="rounded-md border border-border bg-card p-4 font-mono text-sm">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Tenant host
          </div>
          <div className="mt-1 text-primary">{domain}.plantpulse.app</div>
          <div className="mt-3 text-[10px] uppercase tracking-wider text-muted-foreground">
            Bundle
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{bundleType}</div>
          <div className="mt-3 text-[10px] uppercase tracking-wider text-muted-foreground">
            Response
          </div>
          <pre className="mt-1 text-xs text-muted-foreground">
            {JSON.stringify({ message: "signup.success", domain, bundleType }, null, 2)}
          </pre>
        </div>
        <Button asChild className="mt-6 w-full">
          <Link to="/activate" search={{ token: "demo-" + domain }}>
            Open activation link (demo)
          </Link>
        </Button>
      </AuthFrame>
    );

  const field = (k: keyof typeof f, label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={k}>{label}</Label>
      <Input
        id={k}
        value={f[k]}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
      />
      {err[k] && <p className="text-xs text-crit">{err[k]}</p>}
    </div>
  );

  return (
    <AuthFrame
      title="Create your account"
      sub="Product: PLANTPULSE · you become the Account Admin."
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <div className="space-y-2">
          <Label>Product bundle</Label>
          {bundlesLoading && (
            <p className="text-xs text-muted-foreground">Loading bundles…</p>
          )}
          {bundlesError && (
            <p className="text-xs text-warn" data-testid="signup-bundles-error">
              {bundlesError}
            </p>
          )}
          <div className="grid gap-2" data-testid="signup-bundle-picker">
            {bundles.map((b) => (
              <button
                key={b.code}
                type="button"
                data-testid={`signup-bundle-${b.code}`}
                onClick={() => setBundleType(b.code)}
                className={cn(
                  "rounded-md border px-3 py-2.5 text-left transition-colors",
                  bundleType === b.code
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted/40",
                )}
              >
                <div className="text-sm font-medium">{b.name}</div>
                {b.description && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {b.description}
                  </p>
                )}
                <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                  {b.code}
                </div>
              </button>
            ))}
          </div>
          {err["bundleType"] && (
            <p className="text-xs text-crit">{err["bundleType"]}</p>
          )}
        </div>

        {field("companyName", "Company name")}
        <p className="-mt-2 font-mono text-[11px] text-muted-foreground">
          → {preview || "yourcompany"}###.plantpulse.app
        </p>
        <div className="grid grid-cols-2 gap-3">
          {field("firstName", "First name")}
          {field("lastName", "Last name")}
        </div>
        {field("emailAddress", "Work email")}
        {err["form"] && (
          <p className="text-sm text-crit" role="alert">
            {err["form"]}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Creating…" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        Already have a tenant?{" "}
        <Link to="/" className="text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
