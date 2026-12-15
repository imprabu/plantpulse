# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd frontend
npm i
npm run dev
```

Vite runs on **`:5173`** and proxies `/accounts` → PlantPulse **`:3000`** (HTTP local; HTTPS later via env). Start PlantPulse `bootRun` first.

**Local tenancy (subdomain only):** apex `http://localhost:5173` (discover / choose account); tenant console `http://{accountDomain}.localhost:5173` — no `?account=` query. The `X-PlantPulse-Account-Domain` header is a dev-proxy fallback for curl/scripts only; the browser never sends it.

### Playwright E2E

```sh
npx playwright install chromium
# API on :3000 + npm run dev (or let Playwright start Vite)
npm run test:e2e
```

Seed defaults: `owner@acmeplant.test` / `P@ssw0rd123`, domain `acmeplant`.

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
