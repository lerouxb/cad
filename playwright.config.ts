import { defineConfig, devices } from "@playwright/test";

const fullRun = Boolean(process.env.CAD_E2E_CHECKPOINT);
const port = fullRun ? 4174 : 4173;
const baseURL = `http://127.0.0.1:${port}`;
// A full pass sees one bundle, even if a focused fix triggers HMR on the dev server.
const bundleDir = "node_modules/.cache/cad/e2e-dist";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results/focused",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  // Four warm pages saturate a typical dev machine without starving the WASM
  // builds; CI keeps one worker because its runners have fewer cores. The suite
  // is CPU-bound, so more workers past this point only add WASM instances.
  workers: process.env.CI ? 1 : 4,
  reporter: [["list"]],
  use: {
    baseURL,
    // The app fixture creates its own worker-scoped context to keep the solver
    // and OCCT WASM warm, so Playwright's per-test trace option does not apply
    // to it. Add tracing in that fixture when debugging a failure.
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: fullRun
      ? `npm run bundle -- --outDir ${bundleDir} && npm run preview -- --outDir ${bundleDir} --host 127.0.0.1 --port ${port} --strictPort`
      : `npm run dev -- --port ${port} --host 127.0.0.1`,
    url: baseURL,
    reuseExistingServer: !fullRun && !process.env.CI,
    timeout: 180_000,
  },
});
