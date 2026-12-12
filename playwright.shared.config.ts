import { availableParallelism } from "node:os";
import { getWorkbenchPort } from "./src/config/data-sync-state";
import { defineConfig, devices } from "@playwright/test";

const shared = process.env.MEDOTA2_SHARED_WEB === "1";
const port = shared
  ? getWorkbenchPort()
  : Number(process.env.MEDOTA2_TEST_WEB_PORT);
const artifacts = process.env.MEDOTA2_ARTIFACT_ROOT;
if (!artifacts || !Number.isInteger(port) || port < 1)
  throw new Error(
    "Use pnpm check or pnpm test:journeys so the runner supplies the environment.",
  );
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./tests/journeys",
  globalSetup: "./tests/helpers/warm-browser-server.ts",
  fullyParallel: shared && process.platform !== "win32",
  workers:
    shared && process.platform !== "win32"
      ? Math.min(2, availableParallelism())
      : 1,
  retries: 0,
  // Retries collect diagnostics; a flaky outcome must still block verification.
  failOnFlakyTests: true,
  outputDir: `${artifacts}/test-results`,
  reporter: [
    ["./tests/helpers/failure-reporter.ts"],
    ["list"],
    ["html", { open: "never", outputFolder: `${artifacts}/report` }],
  ],
  use: {
    baseURL,
    // Keep DOM snapshots and the failure screenshot without recording a filmstrip.
    trace: process.env.CI
      ? "retain-on-failure"
      : { mode: "retain-on-first-failure", screenshots: false },
    screenshot: "only-on-failure",
  },
  webServer:
    shared || process.env.MEDOTA2_FIXTURE_BROWSER_BATCH === "1"
      ? undefined
      : {
          command: `pnpm exec next dev --turbopack -H 127.0.0.1 -p ${port}`,
          url: `${baseURL}/heroes`,
          reuseExistingServer: false,
          timeout: 120_000,
          env: { MEDOTA2_PROCESS_ROLE: "web" },
        },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
