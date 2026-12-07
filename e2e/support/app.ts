import {
  test as base,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
import type { ExampleId } from "../../src/core/doc/examples";
import { examplePlateVolume } from "../../src/core/doc/exampleMetrics";

declare global {
  interface Window { readSavedCad(): Promise<string | null>; }
}

function installLibraryReader() {
  window.readSavedCad = async () => {
    const id = sessionStorage.getItem("cad.active");
    if (!id) return null;
    return new Promise((resolve, reject) => {
      const open = indexedDB.open("cad-library");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const req = db.transaction("documents").objectStore("documents").get(id);
        req.onsuccess = () => { db.close(); resolve(req.result ? JSON.stringify(req.result) : null); };
        req.onerror = () => { db.close(); reject(req.error); };
      };
    });
  };
}

/** Restore the supplied file, explicitly replacing its earlier local version on a round trip. */
export async function openCadFile(page: Page, file: Parameters<Locator["setInputFiles"]>[0]): Promise<void> {
  const trigger = page.getByTestId("file-menu");
  if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
  await page.getByTestId("file-open-input").setInputFiles(file);
  const replace = page.getByRole("button", { name: "Replace local version", exact: true });
  const closed = trigger.and(page.locator('[aria-expanded="false"]'));
  const error = page.getByTestId("file-read-error");
  await closed.or(replace).or(error).first().waitFor();
  if (await error.isVisible()) throw new Error(await error.innerText());
  if (await replace.isVisible()) await replace.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
}

/**
 * Reuse one app page per worker. A fresh page per test re-downloads and
 * re-instantiates the solver and OCCT WASM, which dominates the suite.
 */
export const test = base.extend<{ app: Page; emptySketch: Page; startingExample: ExampleId | null }, { warmPage: Page }>({
  startingExample: ["plate", { option: true }],
  app: async ({ warmPage, startingExample }, runTest) => {
    await resetExample(warmPage, startingExample);
    await runTest(warmPage);
  },
  emptySketch: async ({ warmPage }, runTest) => {
    await resetExample(warmPage, null);
    await warmPage.getByTestId("file-menu").click();
    await warmPage.getByTestId("new-file").click();
    await expect(warmPage.getByTestId("tool-select")).toBeVisible();
    await runTest(warmPage);
  },
  warmPage: [
    async ({ browser }, use, workerInfo) => {
      const context = await browser.newContext({
        baseURL: workerInfo.project.use.baseURL,
        viewport: { width: 1280, height: 720 },
      });
      await context.addInitScript(installLibraryReader);
      const page = await context.newPage();
      await page.goto("/");
      await Promise.all(["solver", "kernel"].map(async engine => {
        const status = page.getByTestId(`${engine}-status`).and(page.locator(".ready, .error"));
        await status.waitFor({ timeout: 60_000 });
        const failure = await status.evaluate(badge => badge.classList.contains("error")
          ? badge.getAttribute("title") || badge.textContent : null);
        if (failure) throw new Error(`${engine} startup failed: ${failure}`);
      }));
      await use(page);
      await context.close();
    },
    { scope: "worker" },
  ],
});

export { expect };

/** Select a starting document for individual tests. A null example leaves loading to the test. */
export function testWithExample(startingExample: ExampleId | null) {
  return test.extend({ startingExample });
}

/** Reset the shared page's preferences and wait for the requested example to build. */
export async function resetExample(page: Page, id: ExampleId | null = "plate"): Promise<void> {
  await page.evaluate(() => {
    const click = (testId: string): void => {
      document
        .querySelector<HTMLElement>(`[data-testid="${testId}"]`)
        ?.click();
    };
    click("theme-day");
    click("highlight-yellow");
    const snap = document.querySelector<HTMLElement>(
      '[data-testid="snap-toggle"]',
    );
    if (snap?.textContent?.includes("off")) snap.click();
    click("grid-auto");
    if (document.querySelector('[data-testid="file-menu-popover"]')) {
      click("file-menu");
    }
    if (document.querySelector('[data-testid="example-menu"]')) {
      click("load-example");
    }
  });
  if (id === null) return;
  await loadExample(page, id);
  if (id === "plate") await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(), -1);
  else await expect(page.getByTestId("mesh-stats")).toBeVisible();
  await expect(page.getByTestId("timeline")).toHaveAttribute(
    "data-active-feature",
    "",
  );
}

/** Open the header example menu and load one by id. */
export async function loadExample(
  page: Page,
  id: string = "plate",
): Promise<void> {
  await page.getByTestId("load-example").click();
  const item = page.getByTestId(`example-${id}`);
  if (!(await item.isVisible())) await page.getByText("Geometry studies", { exact: true }).click();
  await item.click();
  await expect(page.getByTestId("example-menu")).toBeHidden();
}

/** Stop on the diagnostic for this feature and input revision, even if Apply stays disabled. */
export async function readyFeatureApply(page: Page, testId: string): Promise<Locator> {
  const button = page.getByTestId(testId);
  const dialog = page.getByRole("dialog").filter({ has: button });
  const failed = dialog.and(page.locator("[data-preview-error]"));
  const ready = dialog.and(page.locator('[data-preview-ready="true"]')).getByTestId(testId).and(page.locator(":enabled"));
  await ready.or(failed).first().waitFor({ state: "visible", timeout: 15_000 });
  const message = await dialog.getAttribute("data-preview-error");
  if (message) throw new Error(`${await dialog.getAttribute("aria-label")}: ${message}`);
  return button;
}

export async function applyFeaturePreview(page: Page, testId: string): Promise<void> {
  const button = await readyFeatureApply(page, testId);
  await button.click();
}

/** Set a range input the way a user would, through React's onChange. */
export async function setSlider(
  locator: Locator,
  value: number,
): Promise<void> {
  await locator.evaluate((element, next) => {
    const input = element as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    setter?.call(input, String(next));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

export async function toggleStepSuppression(page: Page): Promise<void> {
  await page.locator(".timeline-item.is-active").getByTestId("step-menu-trigger").click();
  await page.getByTestId("feature-suppress").click();
}

export async function volume(page: Page): Promise<number> {
  return Number(
    await page.getByTestId("mesh-stats").getAttribute("data-volume"),
  );
}

/** Rounded mesh bounds as a compact string, tolerating tessellation error. */
export async function meshBounds(page: Page): Promise<string> {
  const raw = await page.getByTestId("mesh-stats").getAttribute("data-bbox");
  if (!raw) throw new Error("No mesh bounds");
  return raw
    .split(",")
    .map((value) => Number(Number(value).toFixed(1)))
    .join(",");
}

/** Meta line of the selected timeline step (the step block is the readout). */
export function activeStepMeta(page: Page) {
  return page.locator('[data-feature-id][aria-pressed="true"] .tree-meta');
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}
