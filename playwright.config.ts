import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";

// O app dos testes sobe com o Supabase LOCAL (.env.teste.local). As variáveis
// do processo têm prioridade sobre o .env.local (nuvem) no next dev.
const ambienteTeste: Record<string, string> = {};
config({ path: ".env.teste.local", quiet: true, processEnv: ambienteTeste });

/**
 * E2E contra o app local e o Supabase local, numa porta exclusiva (3610) e com
 * pasta de build própria (.next-e2e). Assim o dev server da porta 3600 (ligado
 * à nuvem) pode continuar no ar: os testes nunca o reaproveitam.
 */
const PORTA_E2E = 3610;
const BASE_E2E = `http://localhost:${PORTA_E2E}`;
Object.assign(ambienteTeste, { NEXT_PUBLIC_SITE_URL: BASE_E2E, CJJ_DIST_DIR: ".next-e2e" });
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  globalSetup: "./e2e/apoio/preparar.ts",
  globalTeardown: "./e2e/apoio/limpar.ts",
  use: {
    baseURL: BASE_E2E,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "notebook", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
    {
      name: "tablet",
      use: { ...devices["Desktop Chrome"], viewport: { width: 800, height: 1334 }, hasTouch: true, isMobile: true },
      grep: /@responsivo/,
    },
    { name: "celular", use: { ...devices["Pixel 7"] }, grep: /@responsivo|@celular/ },
  ],
  webServer: {
    command: `npx next dev --webpack -p ${PORTA_E2E}`,
    url: `${BASE_E2E}/login`,
    reuseExistingServer: false,
    env: ambienteTeste,
    timeout: 180_000,
  },
});
