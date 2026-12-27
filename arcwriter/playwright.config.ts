import { defineConfig } from "@playwright/test";

// Con E2E_SUPABASE=1 se compila contra Supabase (exporta NEXT_PUBLIC_SUPABASE_*).
const cloud = !!process.env.E2E_SUPABASE;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: cloud ? "cloud.spec.ts" : "*local.spec.ts",
  use: { baseURL: "http://localhost:3100", viewport: { width: 1440, height: 900 } },
  webServer: {
    command: "npm run build && npm run start -- -p 3100",
    url: "http://localhost:3100",
    timeout: 240_000,
    reuseExistingServer: false,
  },
});
