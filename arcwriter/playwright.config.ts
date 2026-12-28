import { defineConfig } from "@playwright/test";

// Con E2E_SUPABASE=1 se compila contra Supabase (exporta NEXT_PUBLIC_SUPABASE_*).
const cloud = !!process.env.E2E_SUPABASE;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: cloud ? "cloud.spec.ts" : "*local.spec.ts",
  use: { baseURL: "http://localhost:3100", viewport: { width: 1440, height: 900 } },
  webServer: [
    // Imita la API de Claude: las pruebas nunca llaman al servicio real ni gastan dinero.
    { command: "node tests/fixtures/fake-anthropic.mjs", url: "http://localhost:3199/last", reuseExistingServer: false },
    {
      command: "npm run build && npm run start -- -p 3100",
      url: "http://localhost:3100",
      timeout: 240_000,
      reuseExistingServer: false,
      env: {
        AI_ENABLED: "true", AI_ALLOW_LOCAL: "true", AI_MONTHLY_BUDGET_USD: "10", AI_USAGE_FILE: ".data/e2e-usage.json",
        AI_ALLOWED_EMAILS: "autorizada@example.com",
        ANTHROPIC_BASE_URL: "http://localhost:3199", ANTHROPIC_API_KEY: "clave-falsa-de-prueba", ANTHROPIC_AUTH_TOKEN: "",
      },
    },
  ],
});
