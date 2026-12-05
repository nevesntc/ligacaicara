import { defineConfig, devices } from "@playwright/test";

/**
 * Testes ponta a ponta. Rodam contra o servidor de produção local (`next start`)
 * com um Postgres de teste (no CI, um container de serviço do GitHub Actions).
 * Com E2E_RUNTIME=workers rodam contra o Worker da Cloudflare simulado
 * localmente (`wrangler dev`, depois de `npm run cf:build`), que é o mesmo
 * runtime da produção.
 */
const workers = process.env.E2E_RUNTIME === "workers";
const PORT = Number(process.env.E2E_PORT ?? (workers ? 8790 : 3100));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    locale: "pt-BR",
  },
  projects: [
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: workers
      ? `npx wrangler dev --port ${PORT} --env="" --show-interactive-dev-session=false`
      : `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
