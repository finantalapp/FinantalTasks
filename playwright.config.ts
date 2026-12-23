import { defineConfig } from "@playwright/test";

// Expects a freshly reset local stack (npm run db:reset) and a finished build.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  workers: 1,
  use: { baseURL: "http://localhost:3000", trace: "off", screenshot: "only-on-failure" },
  webServer: { command: "npm run start", url: "http://localhost:3000/login", reuseExistingServer: !process.env.CI },
});
