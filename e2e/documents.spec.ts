import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";
import { openCadFile, testWithExample, loadExample, resetExample, test } from "./support/app";
import {
  setSlider,
  volume,
  meshBounds,
  activeStepMeta,
  collectErrors,
} from "./support/app";
import {
  clickSketch,
  enterSketch,
} from "./support/sketch";
import { examplePlateVolume, exampleSolidPlateVolume } from "../src/core/doc/exampleMetrics";
import { createExampleDocument } from "../src/core/doc/example";
import { CURRENT_SCHEMA_VERSION } from "../src/core/doc/types";
import { multiFeatureDoc } from "./support/fixtures";


test("autosaves the document and reopens it", async ({ app: page }) => {
  await page.getByTestId("timeline-extrude").click();
  await setSlider(page.getByTestId("height-slider"), 20);
  await page.getByTestId("feature-popover-apply").click();
  const plate = examplePlateVolume(20);
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const raw = (await window.readSavedCad());
        if (!raw) return null;
        const doc = JSON.parse(raw);
        return doc.features.find(
          (feature: { type: string }) => feature.type === "extrude",
        )?.height;
      }),
    )
    .toBe(20);

  const stored = await page.evaluate(async () => {
    const raw = (await window.readSavedCad());
    return raw ? JSON.parse(raw) : null;
  });
  expect(stored?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);

  // A new document in the same context reads the saved part, migrates it, and
  // rebuilds the same solid.
  const second = await page.context().newPage();
  await second.goto("/");
  await expect(second.getByTestId("solver-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await expect(second.getByTestId("kernel-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await second.getByTestId("timeline-extrude").click();
  await expect(activeStepMeta(second)).toContainText("20 mm");
  await expect.poll(() => volume(second)).toBeCloseTo(plate, -1);
  // Both tabs opened the same revision. The first save wins and the stale
  // tab can keep its own edit as a separate document.
  await page.getByTestId("timeline-extrude").click();
  await setSlider(page.getByTestId("height-slider"), 12);
  await page.getByTestId("feature-popover-apply").click();
  await expect.poll(() => page.evaluate(async () => JSON.parse((await window.readSavedCad())!).features
    .find((f: { type: string }) => f.type === "extrude").height)).toBe(12);
  await setSlider(second.getByTestId("height-slider"), 18);
  await second.getByTestId("feature-popover-apply").click();
  await expect(second.getByRole("alert")).toContainText("Another tab");
  await second.getByTestId("file-menu").click();
  await second.getByTestId("copy-doc").click();
  await expect(second.getByTestId("doc-name")).toHaveText("Example copy");
  await page.reload();
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(12), -1);
  await second.reload();
  await expect.poll(() => volume(second)).toBeCloseTo(examplePlateVolume(18), -1);
  await second.close();
});


test("exports the current body as STL and STEP", async ({ app: page }) => {
  const errors = collectErrors(page);
  const triangles = Number(
    await page.getByTestId("mesh-stats").getAttribute("data-triangles"),
  );
  expect(triangles).toBeGreaterThan(0);

  // The export page reports the body and real checks before writing a file.
  await page.getByTestId("file-menu").click();
  await expect(page.getByTestId("open-export")).toBeEnabled();
  await page.getByTestId("open-export").click();
  const exportPage = page.getByTestId("export-page");
  await expect(exportPage).toBeVisible();
  await expect(page.getByTestId("export-page-body")).toHaveText(
    "1 body · 1 shell",
  );
  await expect(page.getByTestId("export-page-checks")).toContainText(
    "valid B-rep",
  );
  await expect(page.getByTestId("export-page-checks")).toHaveAttribute(
    "data-valid",
    "true",
  );
  await expect(page.getByTestId("export-page-fit")).toHaveAttribute(
    "data-fits",
    "true",
  );
  await expect(page.getByTestId("export-page-size")).toHaveText(
    `≈ ${Math.round((84 + 50 * triangles) / 1024)} KB`,
  );
  await expect(exportPage).toContainText("millimetres");
  await expect(exportPage).toContainText("1:1");

  const [stl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-page-stl").click(),
  ]);
  expect(stl.suggestedFilename()).toBe("Example.stl");
  const stlPath = await stl.path();
  if (!stlPath) throw new Error("No STL download path");
  const stlData = readFileSync(stlPath);
  // Binary STL: 80-byte header, uint32 triangle count, 50 bytes per triangle.
  expect(stlData.length).toBe(84 + 50 * stlData.readUInt32LE(80));
  expect(stlData.readUInt32LE(80)).toBe(triangles);
  // A successful export closes the page.
  await expect(exportPage).toHaveCount(0);

  await page.getByTestId("file-menu").click();
  await page.getByTestId("open-export").click();
  const [step] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-page-step").click(),
  ]);
  expect(step.suggestedFilename()).toBe("Example.step");
  const stepPath = await step.path();
  if (!stepPath) throw new Error("No STEP download path");
  const stepText = readFileSync(stepPath, "utf8");
  expect(stepText.startsWith("ISO-10303-21;")).toBe(true);
  expect(stepText).toContain("END-ISO-10303-21;");

  for (const theme of ["Day", "Night"]) {
    await page.getByRole("button", { name: theme + " appearance" }).click();
    const canvas = page.locator(".viewport-canvas");
    const screenshot = await canvas.screenshot();
    const size = await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height]);
    await page.getByTestId("file-menu").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Save model view as PNG" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("Example.png");
    const png = readFileSync((await download.path())!);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(size);
    const comparison = await page.evaluate(async ([view, saved]) => {
      async function sample(data: string) {
        const response = await fetch("data:image/png;base64," + data);
        const bitmap = await createImageBitmap(await response.blob());
        const context = new OffscreenCanvas(80, 60).getContext("2d")!;
        context.drawImage(bitmap, 0, 0, 80, 60);
        bitmap.close();
        // Compare the modelling area below the floating tools.
        return context.getImageData(5, 23, 70, 32).data;
      }
      const [a, b] = await Promise.all([sample(view), sample(saved)]);
      let differences = 0;
      const colours = new Set<number>();
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i]! - b[i]!) > 8) differences++;
        colours.add(b[i]!);
      }
      return { ratio: differences / (a.length / 4), tones: colours.size };
    }, [screenshot.toString("base64"), png.toString("base64")] as const);
    expect(comparison.ratio).toBeLessThan(0.02);
    expect(comparison.tones).toBeGreaterThan(5);
  }

  // The history cursor is the export source: the first sketch has no body yet.
  await page.getByTestId("timeline-sketch").click();
  await page.getByTestId("file-menu").click();
  await expect(page.getByTestId("open-export")).toBeDisabled();
  await expect(page.getByTestId("open-export")).toHaveAttribute(
    "title",
    /no body/,
  );
  expect(errors).toEqual([]);
});


test("downloads, renames and opens a .cad document", async ({ app: page }) => {
  await page.getByTestId("file-menu").click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("download-doc").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Example.cad");

  await page.getByTestId("file-menu").click();
  await page.getByTestId("rename-doc").click();
  await page.getByTestId("doc-rename-input").fill("Discarded");
  await page.locator(".doc-head").click({position: {x: 500, y: 5}});
  await page.getByTestId("file-menu").click();
  await expect(page.getByTestId("doc-rename-input")).toHaveCount(0);
  await page.getByTestId("rename-doc").click();
  await page.getByTestId("doc-rename-input").fill("Bracket");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("file-menu")).toContainText("Bracket.cad");

  const downloadedFile = await download.path();
  if (!downloadedFile) throw new Error("Missing .cad download");
  const input = page.getByTestId("file-open-input");
  await input.setInputFiles({ name: "broken.cad", mimeType: "application/json", buffer: Buffer.from("{") });
  await expect(page.getByRole("alert")).toContainText("valid .cad");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open .cad from disk…" }).click();
  await (await chooser).setFiles(downloadedFile);
  await expect(page.getByText("Already saved in this browser")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByTestId("doc-name")).toHaveText("Bracket");
  await input.setInputFiles(downloadedFile);
  await page.getByRole("button", { name: "Open as a separate copy" }).click();
  await expect(page.getByTestId("doc-name")).toHaveText("Example copy");
  await page.getByTestId("file-menu").click();
  await expect(page.getByTestId("recent-file-list")).toContainText("Bracket.cad");
  await input.setInputFiles(downloadedFile);
  await expect(page.getByTestId("file-menu-popover")).toContainText("Bracket.cad");
  await page.getByRole("button", { name: "Replace local version" }).click();
  await expect(page.getByTestId("doc-name")).toHaveText("Example");
  await page.getByTestId("file-menu").click();
  await expect(page.getByTestId("recent-file-list")).toContainText("Example copy.cad");
  await expect(page.getByTestId("recent-file-list")).not.toContainText("Bracket.cad");

  await openCadFile(page, {
    name: "part.cad",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(multiFeatureDoc())),
  });
  await expect(page.locator("[data-feature-id]")).toHaveCount(6);
  const expected = 80 * 40 * 12 - Math.PI * 8 * 8 * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);
});


test("reloading the example reuses its local file entry", async ({ page }) => {
  // This assertion counts library entries and requires a fresh browser library.
  await page.goto("/");
  await expect(page.getByTestId("solver-status")).toContainText("ready");
  await expect(page.getByTestId("kernel-status")).toContainText("ready");
  await expect(page.getByTestId("mesh-stats")).toBeVisible();
  await expect(page.getByTestId("file-menu")).toContainText("Mitre bishop");
  await expect(page.getByRole("button", { name: "Show sketch", exact: true })).toHaveCount(2);
  await loadExample(page);
  // The built-in example has a stable id, so a reload updates its local file
  // instead of piling up identical Example.cad rows.
  await page.getByTestId("timeline-sketch").click();
  await loadExample(page);
  await page.waitForTimeout(400);
  await loadExample(page);
  await page.waitForTimeout(400);
  await page.getByTestId("file-menu").click();
  await page.getByRole("button", { name: "All local files…" }).click();
  const rows = page.getByTestId("local-file-list").locator(".file-entry").filter({ has: page.getByText("Example.cad", { exact: true }) });
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Example.cad");
});


test("lists, copies and reopens local files", async ({ app: page }) => {
  await page.getByTestId("file-menu").click();
  await expect(page.getByRole("heading", { name: "In this browser" })).toBeVisible();
  // Switching documents immediately must flush the current edit before its autosave timer expires.
  await page.getByTestId("rename-doc").click();
  await page.getByTestId("doc-rename-input").fill("Bench");
  await page.getByTestId("doc-rename-input").press("Enter");
  await page.getByTestId("copy-doc").click();
  await expect(page.getByTestId("file-menu")).toContainText("Bench copy.cad");

  await page.getByTestId("file-menu").click();
  const recent = page.getByTestId("recent-file-list");
  await expect(recent).not.toContainText("Bench copy.cad");
  const actionFont = await page.getByTestId("rename-doc").evaluate(el => getComputedStyle(el).font);
  await expect(recent.getByText("Bench.cad", { exact: true })).toHaveCSS("font", actionFont);
  await expect(recent.locator(".file-row").filter({ hasText: "Bench.cad" }).locator(".file-row-meta")).toHaveText(/^\d+ steps?$/);
  await recent
    .getByText("Bench.cad", { exact: true })
    .click();
  await expect(page.getByTestId("file-menu")).toContainText("Bench.cad");

  // A non-current local file can be removed with an explicit confirm.
  await page.getByTestId("file-menu").click();
  await page.getByRole("button", { name: "All local files…" }).click();
  await expect(page.locator('.file-row[aria-current="true"]')).toContainText("Bench.cad");
  const copyRow = page
    .locator(".file-entry")
    .filter({ hasText: "Bench copy.cad" });
  await copyRow.getByRole("button", { name: "Remove Bench copy" }).click();
  await copyRow.getByRole("button", { name: "Cancel" }).click();
  await copyRow.getByRole("button", { name: "Remove Bench copy" }).click();
  await copyRow.getByRole("button", { name: "Confirm delete Bench copy" }).click();
  await expect(page.getByTestId("local-file-list")).not.toContainText(
    "Bench copy.cad",
  );
});


test("builds a cut and join from a saved multi-feature document", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  await page.addInitScript((json) => {
    const doc = JSON.parse(json);
    localStorage.setItem("cad.doc", json);
    localStorage.setItem(`cad.file.${doc.id}`, JSON.stringify({ ...doc, name: "Older autosave" }));
    localStorage.setItem("cad.files", JSON.stringify([{ id: doc.id, updatedAt: 123456 }]));
  }, JSON.stringify(multiFeatureDoc()));
  await page.goto("/");
  await expect(page.getByTestId("solver-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("kernel-status")).toContainText("ready", {
    timeout: 60_000,
  });

  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key === "cad.doc" || key.startsWith("cad.file")))).toEqual([]);
  await expect(page.getByTestId("doc-name")).toHaveText(multiFeatureDoc().name);
  // Union of the 0..60 plate and 40..80 extension, minus the Ø16 hole.
  const expected = 80 * 40 * 12 - Math.PI * 8 * 8 * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);
  await expect.poll(() => meshBounds(page)).toBe("0,0,0,80,40,12");
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );

  // The history lists the whole document, not just the first sketch/extrude.
  const timeline = page.getByTestId("timeline");
  await expect(page.locator("[data-feature-id]")).toHaveCount(6);
  const holeSketch = page.locator('[data-feature-id="sketch-2"]');
  const cut = page.locator('[data-feature-id="extrude-2"]');
  await expect(holeSketch).toContainText("Hole sketch");
  await expect(cut).toContainText("Cut 1");
  // Opening a document selects no step; the whole history is still built.
  await expect(timeline).toHaveAttribute("data-active-feature", "");

  // Selecting a later sketch edits that sketch; it does not silently take over
  // its consuming extrude. Select the extrude step for profile editing.
  await holeSketch.click();
  await expect(timeline).toHaveAttribute("data-active-feature", "sketch-2");
  await expect(timeline).toHaveAttribute("data-active-extrude", "");
  await expect(page.getByTestId("tool-select")).toBeVisible();

  // Double-click rename is an undoable feature edit, not a document swap.
  await holeSketch.dblclick();
  await expect(page.getByTestId("feature-rename")).toBeVisible();
  await page.getByTestId("feature-rename").fill("Hole profile");
  await page.keyboard.press("Enter");
  await expect(holeSketch).toContainText("Hole profile");
  // Select the end again: the sketch step is only a cursor, not a render mode.
  await page.locator('[data-feature-id="extrude-3"]').click();
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);

  // Reorder a downstream sketch before the base includes it; the order is valid.
  await expect(page.locator('[data-feature-id="sketch-3"]')).toHaveCSS(
    "user-select",
    "none",
  );
  await page
    .locator('[data-feature-id="sketch-3"] .step-drawing')
    .dragTo(page.getByTestId("insert-gap-start"));
  expect(
    await page.evaluate(() => window.getSelection()?.toString() ?? ""),
  ).toBe("");
  await expect(page.locator("[data-feature-id]").first()).toHaveAttribute(
    "data-feature-id",
    "sketch-3",
  );
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);

  await page.getByTestId("undo").click();
  await expect(page.locator("[data-feature-id]").first()).toHaveAttribute("data-feature-id", "sketch-1");
  await page.getByTestId("redo").click();
  await expect(page.locator("[data-feature-id]").first()).toHaveAttribute("data-feature-id", "sketch-3");

  await page.getByTestId("timeline-extrude").click();
  await expect(timeline).toHaveAttribute("data-active-feature", "extrude-1");
  await expect(page.getByTestId("feature-popover")).toBeVisible();

  // Selecting the base extrude scrubs the history to that step and pauses the
  // downstream cut and join. Selecting the last step builds through them again.
  await expect.poll(() => volume(page)).toBeCloseTo(exampleSolidPlateVolume(), -1);
  await expect(page.locator('[data-feature-id="extrude-2"]')).toHaveAttribute(
    "data-status",
    "paused",
  );
  await page.locator('[data-feature-id="extrude-3"]').click();
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);
  await expect(page.locator('[data-feature-id="extrude-2"]')).toHaveAttribute(
    "data-status",
    "ok",
  );
  await context.close();
});


test("reports a join with nothing to join instead of creating a body", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  const doc = multiFeatureDoc();
  const orphan = {
    ...doc,
    features: doc.features.map((feature) =>
      feature.id === "extrude-1" && feature.type === "extrude"
        ? { ...feature, operation: "join" as const }
        : feature,
    ),
  };
  await page.addInitScript((json) => {
    localStorage.setItem("cad.doc", json);
  }, JSON.stringify(orphan));
  await page.goto("/");
  await expect(page.getByTestId("kernel-status")).toContainText("error", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "error",
  );
  await expect(page.getByTestId("rebuild-status")).toContainText(
    "Nothing exists to join.",
  );
  await expect(page.locator('[data-feature-id="extrude-1"]')).toHaveAttribute(
    "data-status",
    "error",
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
  await context.close();
});

test("rebuilds downstream features after editing the first sketch", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  await page.addInitScript((json) => {
    localStorage.setItem("cad.doc", json);
  }, JSON.stringify(multiFeatureDoc()));
  await page.goto("/");
  await expect(page.getByTestId("solver-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("kernel-status")).toContainText("ready", {
    timeout: 60_000,
  });
  const expected = 80 * 40 * 12 - Math.PI * 8 * 8 * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);

  await page.getByTestId("timeline-sketch").click();
  await page.getByTestId("tool-circle").click();
  await page.getByTestId("grid-step").fill("5");
  await clickSketch(page, 10, 10);
  await clickSketch(page, 15, 10);
  await page.getByTestId("grid-auto").click();
  await page.keyboard.press("Escape");
  await page.getByTestId("finish-sketch").click();
  // Build through the rest of the history to see the downstream effect.
  await page.locator("[data-feature-id]").last().click();
  await expect.poll(() => volume(page)).not.toBeCloseTo(expected, -1);

  await page.getByTestId("undo").click();
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);
  await context.close();
});


test("switches and persists the appearance theme", async ({ app: page }) => {
  await page.getByTestId("theme-night").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await expect(page.locator(".doc-head")).toHaveCSS(
    "background-color",
    "rgb(21, 22, 23)",
  );

  await page.getByTestId("highlight-pink").click();
  await expect(page.locator("html")).toHaveAttribute("data-highlight", "pink");
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--marker")
          .trim(),
      ),
    )
    .toBe("#ff79c9");
  expect(
    await page.evaluate(() => ({
      mode: localStorage.getItem("cad.theme"),
      highlight: localStorage.getItem("cad.highlight"),
    })),
  ).toEqual({ mode: "night", highlight: "pink" });

  // Sketch ink follows the theme immediately.
  await enterSketch(page);
  await expect(page.locator("line[data-geometry-id]").first()).toHaveCSS(
    "stroke",
    "rgb(246, 247, 248)",
  );

  // A new document in the same context reads the saved appearance before React
  // paints, without reloading the warm worker page.
  const second = await page.context().newPage();
  await second.goto("/");
  await expect(second.locator("html")).toHaveAttribute("data-theme", "night");
  await expect(second.locator("html")).toHaveAttribute("data-highlight", "pink");
  await second.close();

  await page.getByTestId("theme-day").click();
  await page.getByTestId("highlight-yellow").click();
  await expect(page.locator(".doc-head")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
});

testWithExample("cathedral-radio")("opens and saves a v16 radio with all five grille cuts", async ({ app: page }) => {
  await expect(page.getByTestId("doc-name")).toHaveText("Cathedral radio");
  const cabinetVolume = (52 * 38 + Math.PI * 26 ** 2 / 2) * 18
    + 58 * 24 * 4 - 52 * 18 * 2 + 2 * Math.PI * 4.5 ** 2 * 4;
  const slotVolume = 18 * (5 * (2 * 25 + 2 * 29 + 33) + 5 * Math.PI * 2.5 ** 2);
  await expect.poll(() => volume(page)).toBeCloseTo(cabinetVolume - slotVolume, -1);

  // In this saved file the five-slot sketch is scaled by 1.00123. The
  // old solver/arrangement disagreed on one of its five boundary hashes.
  const expected = cabinetVolume - slotVolume * 1.00123 ** 2;
  await openCadFile(page, "src/core/sketch/__fixtures__/five-slot-grille-v16.cad.json");
  await expect.poll(() => volume(page)).toBeCloseTo(expected, 0);
  await page.getByTestId("file-menu").click();
  const downloading = page.waitForEvent("download");
  await page.getByTestId("download-doc").click();
  const file = await (await downloading).path();
  if (!file) throw new Error("The .cad download has no path");
  await resetExample(page);
  await openCadFile(page, { name: "Grille.cad", mimeType: "application/json", buffer: readFileSync(file) });
  await expect.poll(() => volume(page)).toBeCloseTo(expected, 0);
});

test("a v20 hidden plate keeps its mounting-face cut through a height edit and file round trip", async ({
  app: page,
}) => {
  const old = createExampleDocument();
  const creator = old.features.find((step) => step.type === "extrude")!;
  const cut = old.features.find((step) => step.type === "extrude" && step.operation === "cut")!;
  creator.bodyHidden = true;
  cut.suppressed = false;
  await openCadFile(page, {
    name: "Legacy plate.cad",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...old, schemaVersion: 20 })),
  });
  const step = page.getByTestId("timeline-extrude");
  await step.click();
  await expect(step.getByTestId("toggle-body-visibility")).toHaveAccessibleName("Show body");
  await page.getByTestId("extrude-height").fill("18");
  await page.getByTestId("feature-popover-apply").click();
  await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
  // This saved cut has an empty profile list. Legacy Auto selects one
  // material region from the two equal circles on the mounting face.
  expect(cut).toMatchObject({ regions: [] });
  const expected = examplePlateVolume(18) - Math.PI * 3 ** 2 * 18;
  await expect.poll(() => volume(page)).toBeCloseTo(expected, 1);
  const cutChip = page.locator(`[data-feature-id="${cut.id}"] .body-chip`);
  await expect(cutChip).toHaveAttribute("data-body-id", creator.id);
  await page.getByTestId("file-menu").click();
  const downloading = page.waitForEvent("download");
  await page.getByTestId("download-doc").click();
  const file = await (await downloading).path();
  if (!file) throw new Error("Missing migrated .cad download");
  await openCadFile(page, {
    name: "Migrated plate.cad",
    mimeType: "application/json",
    buffer: readFileSync(file),
  });
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-body-visible",
    "false",
  );
  await expect(cutChip).toHaveAttribute("data-body-id", creator.id);
  await expect.poll(() => volume(page)).toBeCloseTo(expected, 1);
});


test("a kernel runtime failure shows one readable diagnostic and clears on recovery", async ({ page }) => {
  const technical = "unknown function pointer with signature : 0";
  const workerScript = /\/kernel\.worker(?:\.ts|-[^/]+\.js)(?:\?|$)/;
  await page.route(workerScript, route => route.fulfill({
    contentType: "text/javascript",
    body: `self.onmessage = () => self.postMessage({type: "error", gen: 0, message: ${JSON.stringify(technical)}});`,
  }));
  await page.goto("/");
  const notice = page.getByRole("alert");
  await expect(notice).toContainText("The geometry kernel could not build the model.");
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute("data-status", "error");
  await expect(page.getByTestId("timeline-detail")).not.toContainText(technical);
  await expect(notice.getByText(technical, { exact: true })).toBeHidden();
  await notice.getByText("Technical details").click();
  await expect(notice.getByText(technical, { exact: true })).toBeVisible();
  await page.unroute(workerScript);
  await page.reload();
  await expect(page.getByTestId("body-health")).toContainText("valid B-rep");
  await expect(notice).toHaveCount(0);
});
