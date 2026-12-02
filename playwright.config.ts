import { availableParallelism, totalmem } from "node:os";
import { defineConfig, devices } from "@playwright/test";

const fullRun = Boolean(process.env.CAD_E2E_CHECKPOINT || process.env.CI);
const port = fullRun ? 4174 : 4173;
const baseURL = `http://127.0.0.1:${port}`;
// A full pass sees one bundle, even if a focused fix triggers HMR on the dev server.
const bundleDir = "node_modules/.cache/cad/e2e-dist";
const cpus = availableParallelism();
const defaultWorkers = cpus >= 10 && totalmem() >= 16 * 1024 ** 3 ? 6 : Math.min(cpus, 4);
const localWorkers = Number(process.env.CAD_E2E_WORKERS ?? defaultWorkers);
if (!Number.isSafeInteger(localWorkers) || localWorkers < 1) {
  throw new Error("CAD_E2E_WORKERS must be a positive integer.");
}

export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results/focused",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  // Each browser worker keeps a warm solver and geometry kernel.
  workers: process.env.CI ? 1 : localWorkers,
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
    // These servers have dedicated ports and may coexist with the user’s Vite session.
    command: fullRun
      ? `npm run bundle -- --outDir ${bundleDir} && npm run preview -- --outDir ${bundleDir} --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`
      : `npm run dev -- --port ${port} --host 127.0.0.1 --strictPort --bypass-lock`,
    url: baseURL,
    reuseExistingServer: !fullRun && !process.env.CI,
    timeout: 180_000,
  },
});
