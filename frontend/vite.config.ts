// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const PLANTPULSE_API = process.env["VITE_PLANTPULSE_API_URL"] ?? "http://127.0.0.1:3000";
const TELEMETRY_INGEST = process.env["VITE_TELEMETRY_INGEST_URL"] ?? "http://127.0.0.1:3001";

function tenantFromHost(hostHeader: string | string[] | undefined): string | undefined {
  const host = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader)?.toLowerCase() ?? "";
  const bare = host.split(":")[0] ?? "";
  const m = /^([a-z0-9-]+)\.localhost$/.exec(bare);
  return m?.[1];
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    server: {
      host: true,
      port: 5173,
      proxy: {
        // People APIs → PlantPulse. Tenant from *.localhost Host; the
        // X-PlantPulse-Account-Domain header is a fallback for curl/scripts on a host without a subdomain.
        "/accounts": {
          target: PLANTPULSE_API,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq, req) => {
              const headerDomain = req.headers["x-plantpulse-account-domain"];
              const fromHeader = typeof headerDomain === "string" ? headerDomain : undefined;
              const domain = tenantFromHost(req.headers.host) ?? fromHeader;
              if (domain) {
                proxyReq.setHeader("Host", `${domain}.localhost:3000`);
              }
            });
          },
        },
        "/actuator": {
          target: PLANTPULSE_API,
          changeOrigin: true,
        },
        "/v1": {
          target: TELEMETRY_INGEST,
          changeOrigin: true,
        },
      },
    },
  },
});
