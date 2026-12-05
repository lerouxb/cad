import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { promisify } from "node:util";
import { setInterval, clearInterval } from "node:timers";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";

/* global document, window, navigator, requestAnimationFrame, indexedDB */
const output = "node_modules/.cache/cad/profile-dist";
const server = await preview({ build: { outDir: output }, preview: { host: "127.0.0.1", port: 0 } });
const url = server.resolvedUrls.local[0];
const run = promisify(execFile);

// Observe the existing worker protocol from the benchmark page only.
function observeKernel() {
  const events = [];
  window.profileEvents = events;
  const stamp = name => events.push([name, window.performance.now()]);
  document.addEventListener("click", event => {
    if (event.target.closest?.('[data-testid="example-wristle-fit"]')) stamp("open");
  }, true);
  window.Worker = class extends window.Worker {
    constructor(...args) {
      super(...args);
      this.addEventListener("message", ({ data }) => {
        if (data.type === "stepInspection") stamp("catalog");
        if (data.type === "progress") {
          if (data.message.startsWith("Reading STEP")) stamp("read");
          if (data.message.startsWith("Preparing STEP solid 1 ")) stamp("prepare");
          if (data.message.startsWith("Drawing solid 1 ")) stamp("mesh");
        }
        if (data.type === "result" && data.features.at(-1)?.featureId === "lid-recess") {
          stamp("result");
          const { sentAt, ...timings } = data.profile;
          window.meshTimings = { ...timings, deliveryMs: window.performance.timeOrigin + events.at(-1)[1] - sentAt };
          const cacheKey = data.features.at(-1).buildKey;
          const part = data.bodies.find(body => body.id.startsWith("output:reference/"));
          const ref = part.mesh.faceGroups.find(group => group.ref?.hint.area > 0).ref;
          const colors = data.features.find(feature => feature.featureId === "reference").importedColors;
          const request = (message, matches) => new Promise(resolve => {
            const receive = ({ data: result }) => {
              if (!matches(result)) return;
              this.removeEventListener("message", receive);
              resolve(result);
            };
            this.addEventListener("message", receive);
            this.postMessage(message);
          });
          window.checkDisplay = async () => {
            const pick = await request({ type: "measure", cacheKey, targets: [{ kind: "face", ref }], requestId: -1 },
              r => r.type === "measured" && r.requestId === -1);
            if (!pick.ok || Math.abs(pick.result.area - ref.hint.area) > 0.001) throw new Error("Unresolved display pick");
            const fits = [];
            for (const targetBodyId of ["case", "lid"]) {
              const fit = await request({ type: "checkFit", cacheKey, importId: "reference", targetBodyId, requestId: -2 },
                r => r.type === "fitChecked" && r.requestId === -2);
              if (!fit.result || fit.result.findings.some(f => f.kind !== "contact")) throw new Error("Unexpected enclosure interference");
              fits.push(fit.result);
            }
            return { area: pick.result.area, colors, fits };
          };
          window.checkMovedPart = async () => {
            const move = { kind: "move", targetBodyId: part.id, delta: [5, 0, 0], cacheKey: "profile-move", featureId: "profile-move" };
            const moved = await request({ type: "rebuild", gen: -3, features: [...this.profileFeatures, move] },
              r => (r.type === "result" || r.type === "error") && r.gen === -3);
            const after = moved.bodies.find(b => b.id === part.id);
            return { hits: moved.profile.cachedMeshes, dx: after.mesh.stats.bounds[0] - part.mesh.stats.bounds[0] };
          };
          const awaitView = () => {
            if (document.querySelector('[data-testid="mesh-stats"][data-built-through="lid-recess"]')) {
              requestAnimationFrame(() => stamp("present"));
            } else requestAnimationFrame(awaitView);
          };
          requestAnimationFrame(awaitView);
        }
      });
    }
    postMessage(data, ...args) {
      if (data.type === "inspectStep") stamp("inspect");
      if (data.type === "rebuild") {
        data.profileMesh = true;
        this.profileFeatures = data.features;
      }
      super.postMessage(data, ...args);
    }
  };
}

async function measure(page, session, action) {
  let peak = 0;
  let sampling;
  let memoryError;
  async function sample() {
    const { processInfo } = await session.send("SystemInfo.getProcessInfo");
    const ids = processInfo.map(p => p.id).join(",");
    const { stdout } = await run("ps", ["-o", "rss=", "-p", ids]);
    peak = Math.max(peak, stdout.trim().split(/\s+/).reduce((sum, rss) => sum + Number(rss), 0));
  }
  const timer = setInterval(() => {
    if (!sampling && !memoryError && process.platform !== "win32") {
      sampling = sample().catch(error => { memoryError = error; }).finally(() => { sampling = undefined; });
    }
  }, 250);
  try {
    await action();
    await page.waitForFunction(() => window.profileEvents.some(([name]) => name === "present"), undefined, { timeout: 90_000 });
    const events = Object.fromEntries(await page.evaluate(() => window.profileEvents));
    for (const key of ["read", "prepare", "mesh", "result"]) {
      if (!(key in events)) throw new Error("Missing worker marker: " + key);
    }
    const storage = await page.evaluate(async () => (await navigator.storage.estimate()).usageDetails?.indexedDB);
    return {
      ...await page.evaluate(() => window.meshTimings),
      totalMs: Math.round(events.present - (events.open ?? 0)),
      stepReadMs: Math.round((events.catalog ? events.catalog - events.inspect : 0) + events.prepare - events.read),
      buildSolidsMs: Math.round(events.mesh - events.prepare),
      meshSolidsMs: Math.round(events.result - events.mesh),
      presentMs: Math.round(events.present - events.result),
      peakBrowserRssMiB: peak && !memoryError ? Math.round(peak / 1024) : null,
      originIndexedDBKiB: storage === undefined ? null : Math.round(storage / 1024),
    };
  } finally {
    clearInterval(timer);
    await sampling;
  }
}

// Read the same two clocks and cache flags shown by the status-bar inspector.
async function stepReadings(page) {
  const toggle = page.getByRole("button", { name: "Rebuild timings" });
  await toggle.click();
  const panel = page.getByRole("dialog", { name: "Rebuild timings" });
  const last = panel.locator('[data-timing-step="lid-recess"] td').last();
  await expect(last).toHaveAttribute("data-ms", /.+/);
  const rows = await panel.locator("tbody tr").evaluateAll(rows => rows.map(row => {
    const read = cell => cell.hasAttribute("data-ms")
      ? { ms: Number(cell.dataset.ms), hit: cell.dataset.cacheHit === "true" } : null;
    return { name: row.cells[0].textContent, history: read(row.cells[1]), solid: read(row.cells[2]) };
  }));
  await toggle.click();
  return rows;
}

async function editSwitchSurround(page) {
  await page.getByTestId("feature-switch-land").locator(".step-drawing").click();
  await page.getByTestId("extrude-height").fill("2.38");
  await expect(page.getByTestId("feature-popover")).toHaveAttribute("data-preview-ready", "true");
  await page.getByTestId("feature-popover-apply").click();
  await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", "lid-recess");
  await expect(page.locator('.timeline-item[data-status="error"]')).toHaveCount(0);
  return stepReadings(page);
}

function medianSteps(samples) {
  return samples[0].map((row, i) => {
    function phase(key) {
      if (!row[key]) return null;
      const readings = samples.map(rows => rows[i][key]);
      return { ms: Number(readings.map(r => r.ms).sort((a,b) => a-b)[1].toFixed(1)),
        hits: readings.filter(r => r.hit).length };
    }
    return { name: row.name, history: phase("history"), solid: phase("solid") };
  });
}

try {
  const subset = await readFile("e2e/fixtures/wristle-fit-subset.step", "utf8");
  for (const count of [10, 152]) {
    const samples = [];
    for (let trial = 0; trial < 3; trial++) {
      const browser = await chromium.launch();
      try {
        const session = await browser.newBrowserCDPSession();
        const page = await browser.newPage();
        await page.addInitScript(observeKernel);
        // Substitute just the STEP asset. Both trials use the production example builder.
        if (count === 10) await page.route(/\/assets\/wristle-[^/]+\.js$/, route =>
          route.fulfill({ contentType: "application/javascript", body: "export default " + JSON.stringify(subset) }));
        await page.goto(url);
        await expect(page.getByTestId("mesh-stats")).toBeVisible({ timeout: 60_000 });
        await page.getByTestId("load-example").click();
        await page.getByText("Geometry studies", { exact: true }).click();
        const open = await measure(page, session, () => page.getByTestId("example-wristle-fit").click());
        await expect(page.getByTestId("feature-reference").locator(".body-count")).toContainText(String(count));
        const coldSteps = await stepReadings(page);
        const reopen = await measure(page, session, () => page.reload());
        await expect(page.getByTestId("feature-reference").locator(".body-count")).toContainText(String(count));
        expect(open.cachedMeshes).toBe(0);
        expect(reopen.cachedMeshes).toBe(count);
        const warmChecks = await page.evaluate(() => window.checkDisplay());
        expect(Object.keys(warmChecks.colors).length).toBeGreaterThan(0);
        await page.evaluate(() => new Promise((resolve, reject) => {
          const deleting = indexedDB.deleteDatabase("cad-import-display");
          deleting.onsuccess = () => resolve();
          deleting.onerror = () => reject(deleting.error);
        }));
        const evicted = await measure(page, session, () => page.reload());
        expect(evicted.cachedMeshes).toBe(0);
        expect(await page.evaluate(() => window.checkDisplay())).toEqual(warmChecks);
        if (trial === 0) {
          const moved = await page.evaluate(() => window.checkMovedPart());
          expect(moved.hits).toBe(count - 1);
          expect(moved.dx).toBeCloseTo(5, 4);
        }
        const editedSteps = await editSwitchSurround(page);
        samples.push({ open, reopen, evicted, coldSteps, editedSteps });
      } finally { await browser.close(); }
    }
    function medians(path) {
      return Object.fromEntries(Object.keys(samples[0][path]).map(key => {
        const values = samples.map(sample => sample[path][key]).sort((a, b) => a - b);
        return [key, values[1] === null ? null : Math.round(values[1])];
      }));
    }
    process.stdout.write(JSON.stringify({ solids: count, open: medians("open"), reopen: medians("reopen"), evicted: medians("evicted"),
      coldSteps: medianSteps(samples.map(s => s.coldSteps)), editedSteps: medianSteps(samples.map(s => s.editedSteps)) }, null, 2) + "\n");
  }
} finally { await server.close(); }
