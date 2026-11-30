import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const resume = args[0] === "--resume";
if (args.length !== Number(resume)) {
  throw new Error("Run a focused spec or grep with npm run e2e -- <filter>.");
}

const checkpoint = resolve("node_modules/.cache/cad/e2e-passed.txt");
const options = ["--max-failures=1", "--forbid-only", "--output=test-results/full",
  "--reporter=list," + fileURLToPath(new URL("./passed-tests.mjs", import.meta.url))];
if (resume && existsSync(checkpoint)) {
  options.push("--test-list-invert", checkpoint);
} else {
  mkdirSync(dirname(checkpoint), { recursive: true });
  writeFileSync(checkpoint, "");
}
const run = spawnSync(process.execPath, [fileURLToPath(import.meta.resolve("@playwright/test/cli")), "test", ...options], {
  stdio: "inherit", env: { ...process.env, CAD_E2E_CHECKPOINT: checkpoint },
});
if (run.error) throw run.error;
if (run.status === 0) rmSync(checkpoint);
process.exitCode = run.status ?? 1;
