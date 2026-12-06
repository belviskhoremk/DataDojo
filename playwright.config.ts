import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. The runtimes (Pyodide, webR) load from their CDNs, so these
 * tests need network access the first time; the service worker caches them later.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 300_000,
  expect: { timeout: 120_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5181",
    trace: "retain-on-failure",
    acceptDownloads: true,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx vite --port 5181 --strictPort --bypass-lock",
    url: "http://localhost:5181",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
