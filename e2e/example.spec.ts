import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";
import { openCadFile, applyFeaturePreview, readyFeatureApply, testWithExample, loadExample, toggleStepSuppression, test } from "./support/app";
import {
  setSlider,
  volume,
  meshBounds,
  collectErrors,
} from "./support/app";
import {
  clickSketch,
  dragScreen,
  enterSketch,
} from "./support/sketch";
import {
  clickGapAfterActive,
  createSketch,
} from "./support/workflow";
import { fitView, modelScreenPoint } from "./support/model";
import { exampleBounds, examplePlateVolume, exampleSolidPlateVolume } from "../src/core/doc/exampleMetrics";


test("the sketch body reference follows the history cursor", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const references = page.locator("[data-body-reference]");

  // Editing the example's first sketch is before the first extrude: no body
  // exists at that step, so there is nothing to project. (The stage used to
  // keep the last built mesh in React state after clearing the viewport, so
  // this drew the *previous* document's body as construction-looking lines.)
  await page.getByTestId("timeline-sketch").click();
  await expect(references).toHaveCount(0);

  // A later world-plane sketch's prefix does have a body; its projected
  // outline is the example plate, not whatever happened to be on screen.
  // Insert after the extrude so the new sketch's prefix includes the body.
  await page.getByTestId("timeline-extrude").click();
  await createSketch(page);
  await expect(references.first()).toBeAttached();
  const box = await references.evaluateAll((lines) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const line of lines) {
      for (const key of ["x1", "x2"]) xs.push(Number(line.getAttribute(key)));
      for (const key of ["y1", "y2"]) ys.push(Number(line.getAttribute(key)));
    }
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  });
  expect(box.minX).toBeCloseTo(-30, 0);
  expect(box.maxX).toBeCloseTo(30, 0);
  expect(box.minY).toBeCloseTo(-20, 0);
  expect(box.maxY).toBeCloseTo(20, 0);

  // Loading the example resets the cursor to its first sketch and drops the
  // body with it, so no stale reference survives the document switch.
  await loadExample(page);
  await expect(references).toHaveCount(0);
  expect(errors).toEqual([]);
});


test("the dimensioned example drives an exact solid", async ({ app: page }) => {
  const errors = collectErrors(page);

  const stats = page.getByTestId("mesh-stats");
  await expect(stats).toBeVisible();
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds());
  await expect(stats).toHaveAttribute("data-faces", "7");

  const plate = examplePlateVolume();
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);

  // The stage foot reports the body's real health, not just its size.
  const health = page.getByTestId("body-health");
  await expect(health).toHaveAttribute("data-bodies", "1");
  await expect(health).toHaveAttribute("data-shells", "1");
  await expect(health).toHaveAttribute("data-valid", "true");
  await expect(health).toContainText("1 body · 1 shell · valid B-rep");

  await enterSketch(page);
  await expect(page.getByTestId("dof")).toContainText("Fully constrained");

  // A fully constrained sketch refuses to move.
  const corner = page.locator('[data-point-id="p1"]');
  const box = await corner.boundingBox();
  if (!box) throw new Error("Could not locate the sketch corner");
  await dragScreen(
    page,
    box.x + box.width / 2,
    box.y + box.height / 2,
    box.x + box.width / 2 + 45,
    box.y + box.height / 2 + 20,
  );

  // The sketch step is now the history cursor, so check the built body after
  // selecting the extrude it feeds.
  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);

  // Extrude height is an extrude-feature parameter, edited in the feature popover.
  await setSlider(page.getByTestId("height-slider"), 30);
  await page.getByTestId("feature-popover-apply").click();
  const taller = examplePlateVolume(30);
  await expect.poll(() => volume(page)).toBeCloseTo(taller, -1);

  // Drawing appends to the sketch instead of replacing it. A circle inside the
  // plate becomes another hole.
  await page.getByTestId("timeline-sketch").click();
  await page.getByTestId("tool-circle").click();
  // The two positions define a 5 mm radius regardless of the canvas height.
  await page.getByTestId("grid-step").fill("5");
  await clickSketch(page, 20, -10);
  await clickSketch(page, 25, -10);
  await page.getByTestId("grid-auto").click();

  // Build the extrude that consumes the edited sketch.
  await page.getByTestId("timeline-extrude").click();
  const withSecondHole = taller - Math.PI * 5 * 5 * 30;
  await expect.poll(() => volume(page)).toBeCloseTo(withSecondHole, -1);

  await page.keyboard.press("Control+z");
  await expect.poll(() => volume(page)).toBeCloseTo(taller, -1);

  expect(errors).toEqual([]);
});


test("selecting a step opens its editor instead of footer commands", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await page.getByTestId("timeline-extrude").click();
  await expect(page.getByTestId("feature-popover")).toBeVisible();

  // Edit, rename and profile selection no longer duplicate what selecting the
  // step (or double-clicking its name) already does.
  const detail = page.getByTestId("timeline-detail");
  await expect(detail).not.toContainText("select profiles");
  await expect(detail).not.toContainText("rename");
  await expect(page.getByTestId("edit-feature")).toHaveCount(0);
  await expect(detail.getByTestId("extrude-profiles")).toHaveCount(0);

  // Profiles are picked from the same form that edits the feature, and the
  // pick stays in the model with the preview visible.
  await page.getByTestId("popover-select-profiles").click();
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-profile-pick",
    "on",
  );
  await page.getByTestId("feature-popover-cancel").click();
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-profile-pick",
    "off",
  );
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);
  await expect(page.getByTestId("model-tool-select")).toBeEnabled();

  // A datum step opens its own editor the same way.
  const datum = page
    .locator('[data-feature-type="datum"]')
    .filter({ hasText: "Midplane" });
  await datum.click();
  await expect(page.getByTestId("datum-popover")).toBeVisible();
  await page.getByTestId("datum-popover-cancel").click();
  expect(errors).toEqual([]);
});


test("shows the sketch references and selected profile when editing an extrude", async ({
  app: page,
}) => {
  const canvas = page.locator("canvas.viewport-canvas");
  await page.getByTestId("timeline-extrude").click();
  await expect(page.getByTestId("feature-popover")).toBeVisible();
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");
  // Editing shows the same construction and axes as creating. Only the
  // selected plate region is filled, with the central hole left open.
  await expect(canvas).toHaveAttribute("data-sketch-reference-curves", "2");
  await expect(canvas).toHaveAttribute("data-sketch-fills", "1");
  // The sketch is real geometry on its plane: the body must occlude it rather
  // than the overlay always painting on top.
  await expect(canvas).toHaveAttribute("data-sketch-depth", "depth");

  await page.getByTestId("timeline-sketch").click();
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "off");
  await expect(page.locator("[data-region-id]")).toHaveCount(2);

  await page.getByTestId("timeline-extrude").click();
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");
  await expect(canvas).toHaveAttribute("data-sketch-reference-curves", "2");
  await expect(canvas).toHaveAttribute("data-sketch-fills", "1");
});


test("a background click keeps an extrude editor but cancels a datum editor", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const canvas = page.locator("canvas.viewport-canvas");
  const plate = examplePlateVolume();

  await page.getByTestId("timeline-extrude").click();
  await expect(page.getByTestId("feature-popover")).toBeVisible();
  await page.getByTestId("extrude-height").fill("30");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(30), -1);

  // The extrude preview owns the canvas: a background press is an orbit, not a
  // dismissal. The footer cancel still restores the feature baseline.
  await page.mouse.click(1100, 180);
  await expect(page.getByTestId("feature-popover")).toBeVisible();
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(30), -1);
  await page.getByTestId("feature-popover-cancel").click();
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);

  // The datum editor is not a preview surface; the background still cancels it.
  const datum = page
    .locator('[data-feature-type="datum"]')
    .filter({ hasText: "Midplane" });
  await datum.click();
  await expect(page.getByTestId("datum-popover")).toBeVisible();
  await page.mouse.click(1100, 180);
  await expect(page.getByTestId("datum-popover")).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-feature-highlight", "");
  expect(errors).toEqual([]);
});


test("cancelling an editor does not undo a suppression change", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const plate = examplePlateVolume();
  const pinVolume = Math.PI * 8 * 8 * 20;
  const pin = page
    .locator('[data-feature-type="extrude"]')
    .filter({ hasText: "Center pin" });

  // Select the suppressed pin, then unsuppress it from the step's own detail.
  await pin.click();
  await expect(page.getByTestId("feature-popover")).toBeVisible();
  await expect(pin).toHaveAttribute("data-status", "skipped");
  await toggleStepSuppression(page);
  await expect(pin).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pinVolume, -1);

  // Cancelling the parameter editor restores the form's parameters, not the
  // history actions taken while it was open. The footer is the cancel path;
  // the preview canvas background is an orbit surface.
  await page.getByTestId("feature-popover-cancel").click();
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);
  await expect(pin).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pinVolume, -1);
  await pin.getByTestId("step-menu-trigger").click();
  await expect(page.getByTestId("feature-suppress")).toHaveText("suppress");
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});


test("selecting a step scrubs the history and gaps insert steps", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const plate = examplePlateVolume();
  const pinVolume = Math.PI * 8 * 8 * 20;
  const pin = page
    .locator('[data-feature-type="extrude"]')
    .filter({ hasText: "Center pin" });

  // Build a downstream feature, then scrub back to the base extrude by
  // selecting it. There is no roll-back command.
  await pin.click();
  await toggleStepSuppression(page);
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pinVolume, -1);
  await expect(pin).toHaveAttribute("data-status", "ok");

  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);
  await expect(pin).toHaveAttribute("data-status", "paused");
  await expect(page.getByTestId("roll-back")).toHaveCount(0);
  await expect(page.getByTestId("roll-forward")).toHaveCount(0);

  // Selecting the downstream step builds through it again.
  await pin.click();
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pinVolume, -1);
  await expect(pin).toHaveAttribute("data-status", "ok");

  // The gap after the active step is the insert affordance, with a menu.
  await clickGapAfterActive(page);
  await expect(page.getByTestId("insert-sketch")).toBeVisible();
  await expect(page.getByTestId("insert-plane")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("insert-sketch")).toHaveCount(0);

  // A new sketch lands at that gap, not at the end of the timeline.
  await clickGapAfterActive(page);
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
  const pinPosition = await page
    .locator("[data-feature-id]")
    .evaluateAll(
      (nodes, id) =>
        nodes.findIndex((node) => node.getAttribute("data-feature-id") === id),
      await pin.getAttribute("data-feature-id"),
    );
  await expect(
    page.locator("[data-feature-id]").nth(pinPosition + 1),
  ).toHaveAttribute("data-feature-type", "sketch");
  expect(errors).toEqual([]);
});


test("clicking timeline paper clears the selected step and preserves scrolling", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const timeline = page.getByTestId("timeline");
  const canvas = page.locator("canvas.viewport-canvas");
  const track = page.locator(".timeline-track");
  const paper = {position:{x:4,y:3}};

  const sketchId = await page
    .getByTestId("timeline-sketch")
    .getAttribute("data-feature-id");
  await page.getByTestId("timeline-extrude").click();
  await expect(page.getByTestId("feature-popover")).toBeVisible();
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");

  const scroll = await track.evaluate(el => el.scrollLeft);
  await track.click(paper);
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  await expect(page.locator(".timeline-item.is-active")).toHaveCount(0);
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);
  expect(await track.evaluate(el => el.scrollLeft)).toBe(scroll);
  await expect(page.getByTestId("timeline-detail")).not.toContainText(
    "No step selected",
  );
  // The autosave/status note stays on the right even with no selected step.
  const detailBox = await page.getByTestId("timeline-detail").boundingBox();
  const statusBox = await page.getByTestId("rebuild-status").boundingBox();
  expect(detailBox && statusBox).toBeTruthy();
  if (detailBox && statusBox) {
    expect(statusBox.x).toBeGreaterThan(detailBox.x + detailBox.width / 2);
  }
  await expect(canvas).toHaveAttribute("data-feature-highlight", "");
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "off");

  await track.click(paper);
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  await page.getByTestId("timeline-sketch").click();
  await expect(timeline).toHaveAttribute("data-active-feature", sketchId!);
  expect(errors).toEqual([]);
});


test("opening a document starts with no step selected", async ({ app: page }) => {
  const errors = collectErrors(page);
  const timeline = page.getByTestId("timeline");
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  await expect(timeline).toHaveAttribute("data-active-extrude", "");
  await expect(page.locator(".timeline-item.is-active")).toHaveCount(0);
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);
  await expect(page.getByTestId("timeline-detail")).not.toContainText(
    "No step selected",
  );
  await expect(page.getByTestId("rebuild-status")).toBeVisible();
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(), -1);

  const track = page.locator(".timeline-track");
  await expect
    .poll(() =>
      track.evaluate(
        (element) =>
          Math.abs(
            element.scrollLeft + element.clientWidth - element.scrollWidth,
          ) <= 1,
      ),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});


test("Escape at rest clears the selected step", async ({ app: page }) => {
  const errors = collectErrors(page);
  const timeline = page.getByTestId("timeline");
  await page.getByTestId("timeline-sketch").click();
  await expect(timeline).toHaveAttribute("data-active-feature", /.+/);

  await page.keyboard.press("Escape");
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  await expect(page.locator(".timeline-item.is-active")).toHaveCount(0);
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);
  await expect(page.getByTestId("model-tool-select")).toBeVisible();

  const track = page.locator(".timeline-track");
  await expect
    .poll(() =>
      track.evaluate(
        (element) =>
          Math.abs(
            element.scrollLeft + element.clientWidth - element.scrollWidth,
          ) <= 1,
      ),
    )
    .toBe(true);

  // A second Escape is a no-op: there is no cursor left to clear.
  await page.keyboard.press("Escape");
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  expect(errors).toEqual([]);
});


test("the timeline scrolls sideways without a vertical scrollbar", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const original = page.viewportSize();
  await page.setViewportSize({ width: 1000, height: 720 });
  try {
    const metrics = await page.locator(".timeline-track").evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        overflowY: style.overflowY,
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      };
    });
    // A narrow viewport makes the six example steps overflow horizontally,
    // which is the case that used to compute overflow-y:auto as well and add a
    // vertical scrollbar to the timeline strip.
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
    expect(metrics.overflowY).toBe("hidden");
    expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);

    // A vertical wheel over the strip moves the real native scroll container
    // sideways; there is no second axis to scroll.
    const track = page.locator(".timeline-track");
    await track.hover();
    const before = await track.evaluate((element) => element.scrollLeft);
    await page.mouse.wheel(0, 400);
    await expect
      .poll(() => track.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(before);
  } finally {
    await page.locator(".timeline-track").evaluate((element) => {
      element.scrollLeft = 0;
    });
    if (original) await page.setViewportSize(original);
  }
  expect(errors).toEqual([]);
});


test("highlights the geometry an extrude step created", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const canvas = page.locator("canvas.viewport-canvas");
  const extrude = page.getByTestId("timeline-extrude");
  const extrudeId = await extrude.getAttribute("data-feature-id");

  // Selecting the step is explicit; loading starts with no cursor.
  await extrude.click();
  // The first extrude created the whole plate, so every face is highlighted,
  // and its source sketch overlay is still requested.
  await expect(canvas).toHaveAttribute("data-feature-highlight", extrudeId!);
  await expect(canvas).toHaveAttribute("data-feature-faces", "7");
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");
  await expect(canvas).toHaveAttribute("data-sketch-reference-curves", "2");

  // A sketch step is about the profile, not the solid it produced.
  await page.getByTestId("timeline-sketch").click();
  await expect(canvas).toHaveAttribute("data-feature-highlight", "");
  await expect(canvas).toHaveAttribute("data-feature-faces", "0");

  await extrude.click();
  await expect(canvas).toHaveAttribute("data-feature-highlight", extrudeId!);

  // A join highlights the faces it added: the pin's cap *and* its exposed
  // cylinder wall, not the plate it was fused into. The wall is several
  // hundred triangles, so this also catches a regression to cap-only.
  const pin = page
    .locator('[data-feature-type="extrude"]')
    .filter({ hasText: "Center pin" });
  await pin.click();
  const pinId = await pin.getAttribute("data-feature-id");
  await toggleStepSuppression(page);
  await expect(canvas).toHaveAttribute("data-feature-highlight", pinId!);
  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-feature-triangles")),
    )
    .toBeGreaterThan(300);
  expect(
    Number(await canvas.getAttribute("data-feature-faces")),
  ).toBeLessThan(7);
  expect(errors).toEqual([]);
});


test("switching from a datum editor to an extrude restores the overlays", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const canvas = page.locator("canvas.viewport-canvas");
  const midplane = page
    .locator('[data-feature-type="datum"]')
    .filter({ hasText: "Midplane" });

  await midplane.click();
  await expect(page.getByTestId("datum-popover")).toBeVisible();
  await expect(canvas).toHaveAttribute("data-feature-highlight", "");
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "off");

  const extrude = page.getByTestId("timeline-extrude");
  const extrudeId = await extrude.getAttribute("data-feature-id");
  await extrude.click();
  await expect(page.getByTestId("datum-popover")).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-feature-highlight", extrudeId!);
  await expect(canvas).toHaveAttribute("data-feature-faces", "7");
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");
  await expect(canvas).toHaveAttribute("data-sketch-reference-curves", "2");
  expect(errors).toEqual([]);
});


test("the example reuses one sketch for independent extruded regions", async ({
  app: page,
}) => {
  const errors = collectErrors(page);

  // The example ships a suppressed "Center pin": a second extrude from Sketch 1
  // that uses the central hole's void region instead of the plate's material.
  const pin = page
    .locator('[data-feature-type="extrude"]')
    .filter({ hasText: "Center pin" });
  await expect(pin).toHaveCount(1);
  // Loading starts with no cursor, so the suppressed pin is simply skipped
  // until it is selected explicitly.
  await expect(pin).toHaveAttribute("data-status", "skipped");

  await pin.click();
  await toggleStepSuppression(page);

  const plate = examplePlateVolume();
  const pinVolume = Math.PI * 8 * 8 * 20;
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pinVolume, -1);
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds(20));

  const readExtrudes = () =>
    page.evaluate(async () => {
      const doc = JSON.parse((await window.readSavedCad()) ?? "{}");
      return doc.features
        .filter((feature: { type: string }) => feature.type === "extrude")
        .map((feature: { name: string; regions: string[] }) => ({
          name: feature.name,
          regions: feature.regions,
        }));
    });
  const before: { name: string; regions: string[] }[] = await readExtrudes();
  expect(before.find((feature) => feature.name === "Extrude 1")?.regions).toEqual(
    [],
  );
  expect(before.find((feature) => feature.name === "Center pin")?.regions).toHaveLength(
    1,
  );

  // With two active extrudes consuming Sketch 1, region editing from the sketch
  // is ambiguous. It must not silently edit the first extrude.
  await page.getByTestId("timeline-sketch").click();
  await expect(page.getByTestId("timeline")).toHaveAttribute(
    "data-active-extrude",
    "",
  );
  await expect(page.getByTestId("extrude-profiles")).toHaveCount(0);

  await page.getByTestId("tool-select").click();
  await clickSketch(page, 10, 10);
  await clickSketch(page, 0, 5);
  await expect(await readExtrudes()).toEqual(before);
  await page.locator("[data-feature-id]").last().click();
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pinVolume, -1);

  expect(errors).toEqual([]);
});


test("selects a hole as its own extrusion profile", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  // The demo is a 60x40 plate with a centered Ø16 hole: both faces are profiles.
  await expect(page.locator("[data-region-id]")).toHaveCount(2);
  await expect(page.locator('[data-region-kind="void"]')).toHaveCount(1);

  await page.getByTestId("tool-select").click();

  // A new extrude starts empty: the profile must be chosen explicitly.
  await page.getByTestId("new-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-apply")).toBeDisabled();

  // Inside the hole but clear of its rim and the construction diagonal.
  await clickSketch(page, 0, 5);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect(page.getByTestId("extrude-profile-list")).toContainText("void");
  await readyFeatureApply(page, "extrude-apply");

  await applyFeaturePreview(page, "extrude-apply");
  // Join fills the existing Ø16 hole, so the plate becomes solid.
  await expect.poll(() => volume(page)).toBeCloseTo(exampleSolidPlateVolume(), -1);
  await expect(page.locator("[data-feature-id]")).toHaveCount(9);
  await expect(
    page.locator('[data-feature-type="extrude"]').last(),
  ).toContainText("Extrude 4");

  expect(errors).toEqual([]);
});


test("a polygon crossing the example keeps every profile selectable", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  // Keep the four vertices on a known grid and clear of the sketch axes:
  // this journey tests the regions around the plate and hole.
  await page.getByTestId("grid-step").fill("5");
  await page.getByTestId("tool-line").click();
  for (const [x, y] of [
    [-40, 5],
    [5, 30],
    [40, 10],
    [15, -30],
    [-40, 5],
  ] as const) {
    await clickSketch(page, x, y);
  }
  await page.keyboard.press("Escape");

  await expect(page.locator("[data-region-id]")).toHaveCount(10);
  await expect(page.locator('[data-region-kind="void"]')).toHaveCount(1);

  // The sketch step is the cursor, so measure the polygon-split base at the
  // extrude that consumes it, then return to the sketch to pick profiles.
  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeLessThan(24000);
  const before = await volume(page);
  await page.getByTestId("timeline-sketch").click();

  // Selecting the profile opens its popover; the feature chip starts the draft.
  await expect(page.getByTestId("extrude-apply")).toHaveCount(0);
  await clickSketch(page, -22, 5);
  await expect(page.getByTestId("profile-popover")).toBeVisible();
  await page.getByTestId("profile-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await readyFeatureApply(page, "extrude-apply");
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  // The central hole is still a selectable void profile through the
  // arrangement; the model pick adds it to the seeded base region.
  await clickSketch(page, 0, 5);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("2 selected");
  await expect(page.getByTestId("extrude-profile-list")).toContainText("void");
  await applyFeaturePreview(page, "extrude-apply");

  // Join fills the Ø16 hole with the new cylinder; the base region itself
  // changes because the polygon splits it, so compare against the pre-extrude
  // volume rather than the original plate.
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(before + Math.PI * 8 * 8 * 12, -1);
  await expect(page.locator("[data-feature-id]")).toHaveCount(9);
  await expect(
    page.locator('[data-feature-type="extrude"]').last(),
  ).toContainText("Extrude 4");
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );
  expect(errors).toEqual([]);
});


test("selects narrow profile slivers when a diamond crosses the example", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  // The diamond from the reported sketch: narrow slivers where a sketch-mode
  // click would otherwise hit a line's 12 px hit target first.
  await page.getByTestId("tool-line").click();
  for (const [x, y] of [
    [-40, -7.5],
    [-6, 28],
    [42, -7.5],
    [-8, -32],
    [-40, -7.5],
  ] as const) {
    await clickSketch(page, x, y);
  }
  await page.keyboard.press("Escape");

  await expect(page.locator("[data-region-id]")).toHaveCount(10);
  await expect(page.locator('[data-region-kind="void"]')).toHaveCount(1);
  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeLessThan(24000);
  const before = await volume(page);
  await page.getByTestId("timeline-sketch").click();

  // Profile mode raises the region hit layer above geometry, so the narrow
  // left sliver is selectable even though it lies next to a line.
  await page.getByTestId("new-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await clickSketch(page, -35, -7.5);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  // Replace the sliver with the central void, so the join only fills the hole.
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("extrude-profiles")).toHaveText("0 selected");
  await clickSketch(page, 0, 5);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect(page.getByTestId("extrude-profile-list")).toContainText("void");
  await applyFeaturePreview(page, "extrude-apply");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(before + Math.PI * 8 * 8 * 12, -1);
  expect(errors).toEqual([]);
});


test("the global clear resets the whole file to an empty document", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await expect(page.locator("[data-feature-id]")).toHaveCount(8);

  await page.getByTestId("clear-document").click();
  await expect(page.locator("[data-feature-id]")).toHaveCount(0);
  await expect(page.getByTestId("no-solid-message")).toContainText(
    "Start with a sketch",
  );
  await expect(page.getByTestId("timeline-extrude")).toHaveCount(0);
  await expect(page.getByTestId("timeline-detail")).not.toContainText(
    "No features",
  );
  await expect(page.getByTestId("rebuild-status")).toBeVisible();
  await expect(page.getByTestId("tool-select")).toBeHidden();

  // The leading gap starts the first step.
  await page.getByTestId("insert-gap-start").click();
  await page.getByTestId("insert-sketch").click();
  await expect(page.getByTestId("support-popover")).toBeVisible();
  // Creating the sketch is the fix; the empty-state callout must not sit
  // behind the support picker or the new sketch.
  await expect(page.getByTestId("no-solid-message")).toHaveCount(0);
  await page.getByTestId("new-sketch").click();
  await expect(page.getByTestId("no-solid-message")).toHaveCount(0);
  await expect(page.locator("[data-feature-id]")).toHaveCount(1);
  await expect(page.locator("[data-feature-id]").first()).toHaveAttribute(
    "data-feature-type",
    "sketch",
  );
  await expect(page.getByTestId("tool-select")).toBeVisible();

  // The blank sketch is immediately usable.
  await page.getByTestId("tool-circle").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 10, 0);
  await expect(page.locator("[data-region-id]")).toHaveCount(1);
  expect(errors).toEqual([]);
});


test("a finished hexagon stays a sketch until its profile is explicitly extruded", async ({
  emptySketch: page,
}) => {
  await page.getByTestId("tool-polygon").click();
  await page.getByLabel("Polygon sides").selectOption("6");
  await clickSketch(page, 0, 0);
  await clickSketch(page, 12, 0);
  await expect(page.locator("[data-region-id]")).toHaveCount(1);
  await page.getByTestId("finish-sketch").click();

  const hint = page.getByTestId("no-solid-message");
  await expect(hint).toContainText("Select a profile to see its actions.");
  await expect(page.getByTestId("mesh-stats")).toHaveCount(0);
  await expect(page.locator("[data-feature-type=extrude]")).toHaveCount(0);

  const inside = await modelScreenPoint(page, [2, 1, 0]);
  await page.mouse.click(inside.x, inside.y);
  await expect(page.getByTestId("profile-popover")).toBeVisible();
  await expect(hint).toBeHidden();
  await expect(page.getByTestId("extrude-draft-popover")).toBeHidden();
  await expect(page.locator("[data-feature-type=extrude]")).toHaveCount(0);

  await page.getByTestId("profile-extrude").click();
  await applyFeaturePreview(page, "extrude-apply");
  await expect(page.locator("[data-feature-type=extrude]")).toHaveCount(1);
  await expect.poll(() => volume(page)).toBeCloseTo(1.5 * Math.sqrt(3) * 12 ** 2 * 12, 0);
});


test("inserts a step at the very start from the leading gap", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const first = await page
    .locator("[data-feature-id]")
    .first()
    .getAttribute("data-feature-id");

  await page.getByTestId("insert-gap-start").click();
  await expect(page.getByTestId("insert-menu-head")).toContainText(
    "insert at the start",
  );
  await page.getByTestId("insert-plane").click();
  await page.getByTestId("datum-apply").click();

  await expect(page.locator("[data-feature-id]").first()).toHaveAttribute(
    "data-feature-type",
    "datum",
  );
  await expect(page.locator("[data-feature-id]").nth(1)).toHaveAttribute(
    "data-feature-id",
    first!,
  );
  await expect(page.getByTestId("timeline")).toHaveAttribute(
    "data-active-feature",
    /.+/,
  );
  expect(errors).toEqual([]);
});


test("rebuilds the reported circle-through-hole part without an invalid profile", async ({ browser, baseURL }) => {
  const doc = readFileSync(
    new URL(
      "../src/core/sketch/__fixtures__/circle-through-hole.cad.json",
      import.meta.url,
    ),
    "utf8",
  );
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  await page.addInitScript((json) => {
    localStorage.setItem("cad.doc", json);
  }, doc);
  await page.goto("/");
  await expect(page.getByTestId("solver-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("kernel-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("mesh-stats")).toBeVisible();
  await expect.poll(() => volume(page)).toBeGreaterThan(0);
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );
  // The old region id is invalid, so the engine visibly falls back instead of
  // sending an invalid profile to the kernel.
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "title",
    /stored region selection no longer exists/,
  );
  await context.close();
});

test("lifting a dependent step to the first insert explains the blocked drop", async ({
  app: page,
}) => {
  const timeline = page.getByTestId("timeline");
  const sketch = page.getByTestId("timeline-sketch");
  const extrude = page.getByTestId("timeline-extrude");
  const track = timeline.locator(".timeline-track");
  const bounds = () =>
    track
      .locator(".timeline-item")
      .evaluateAll((items) =>
        items.map((item) => [
          item.getBoundingClientRect().width,
          item.getBoundingClientRect().height,
        ]),
      );
  const sketchId = (await sketch.getAttribute("data-feature-id"))!;
  const before = await bounds();
  await sketch.locator(".step-drawing").click();
  await expect(timeline).toHaveAttribute("data-active-feature", sketchId);
  await expect.poll(bounds).toEqual(before);
  await track.evaluate((element) => {
    element.scrollLeft = 0;
  });
  const slot = await extrude.locator(".step-drawing").boundingBox();
  const start = page.getByTestId("insert-gap-start");
  const gap = await start.boundingBox();
  if (!slot || !gap) throw new Error("Expected the drawing and first insert to be visible");
  await page.mouse.move(slot.x + 15, slot.y + 15);
  await page.mouse.down();
  await page.mouse.move(gap.x + 8, gap.y + 13, { steps: 8 });
  await expect(start).toHaveAttribute("data-drop", "blocked");
  await expect(timeline.locator(".timeline-lift")).toContainText("Extrude 1 needs Sketch 1 first.");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(timeline.locator(".timeline-lift")).toHaveCount(0);
  await expect(timeline).toHaveAttribute("data-active-feature", sketchId);
  await expect(track.locator("[data-feature-id]").first()).toHaveAttribute(
    "data-feature-id",
    sketchId,
  );
});

test("groups adjacent drawings, edits the folded group, inserts and lifts out", async ({ app: page }) => {
  const sketch = page.getByTestId("timeline-sketch");
  const extrude = page.getByTestId("timeline-extrude");
  const group = page.locator(".timeline-group");
  const trackHeight = () => page.locator(".timeline-track").evaluate(el => el.getBoundingClientRect().height);
  const ungroupedHeight = await trackHeight();
  const sketchHeight = await sketch.evaluate(el => el.getBoundingClientRect().height);
  const dragTo = async (target: ReturnType<typeof page.locator>, liftOut = false) => {
    await sketch.scrollIntoViewIfNeeded();
    const slot = await sketch.locator(".step-drawing").boundingBox();
    if (!slot) throw new Error("Sketch drawing missing");
    await page.mouse.move(slot.x + 12, slot.y + 12);
    await page.mouse.down();
    await page.mouse.move(slot.x + 21, slot.y + 12, { steps: 3 });
    await expect(target).toBeVisible();
    const rect = await target.boundingBox();
    if (!rect) throw new Error("Drop target missing");
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 6 });
    await expect(target).toHaveAttribute("data-drop", "legal");
    if (liftOut) await expect(target).toContainText("Lift out");
    await page.mouse.up();
  };
  await dragTo(extrude);
  await expect(group.locator(".timeline-item")).toHaveCount(2);
  const groupedHeight = await trackHeight();
  expect(groupedHeight).toBeGreaterThan(ungroupedHeight);
  expect(await sketch.evaluate(el => el.getBoundingClientRect().height)).toBe(sketchHeight);
  await sketch.click();
  await group.getByRole("button", { name: "Collapse group" }).click();
  await expect(page.getByTestId("timeline")).toHaveAttribute("data-active-feature", "");
  await expect(group).toContainText("2 steps");
  await fitView(page);
  const top = await modelScreenPoint(page, [18, 0, 12]);
  await page.mouse.click(top.x, top.y);
  await expect(group.locator(".group-stack")).toContainText("1 origin");
  await expect(page.getByTestId("timeline")).toHaveAttribute("data-active-feature", "");
  await page.keyboard.press("Escape");
  await expect(group.locator(".geometry-origin-mark")).toHaveCount(0);
  expect(await trackHeight()).toBe(groupedHeight);
  await group.getByRole("button", { name: "Edit group Group", exact: true }).click();
  await page.getByRole("textbox", { name: "Group name" }).fill("Plate blank");
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await group.getByRole("button", { name: "Expand group" }).click();
  await group.getByTestId("insert-gap").click();
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
  await expect(group.locator(".timeline-item")).toHaveCount(3);
  await dragTo(group.locator(".group-lift"), true);
  await expect(group.locator(".timeline-item")).toHaveCount(2);
  await group.getByRole("button", { name: "Edit group Plate blank" }).click();
  await page.getByRole("button", { name: "Disband group" }).click();
  await expect(group).toHaveCount(0);
  expect(await trackHeight()).toBe(ungroupedHeight);
  await page.getByTestId("undo").click();
  await expect(group.locator(".timeline-item")).toHaveCount(2);
  expect(await trackHeight()).toBe(groupedHeight);
});

testWithExample("mitre-bishop")("sizes the bishop timeline to its labels and keeps the eye reachable", async ({ app: page }) => {
  const notch = page.locator('[data-feature-type="sketch"]').filter({ hasText: "Diagonal notch" });
  const first = page.getByTestId("timeline-sketch");
  const measure = async (step: typeof first) => {
    await step.scrollIntoViewIfNeeded();
    return step.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const label = el.querySelector(".chip-label .body-name")!;
      const eye = el.querySelector(".chip-eye")!;
      const box = eye.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return { width: rect.width, height: rect.height, truncated: label.scrollWidth > label.clientWidth + 1,
        eyeReachable: eye.contains(hit) };
    });
  };
  const short = await measure(notch);
  expect(short.width).toBeLessThan(145);
  expect(short.truncated).toBe(false);
  const longer = await measure(first);
  expect(longer.width).toBeGreaterThan(short.width);
  expect(longer.truncated).toBe(false);
  await first.locator(".step-drawing").click();
  expect(await measure(first)).toEqual(longer);
  expect(longer.eyeReachable).toBe(true);
  await first.getByRole("button", { name: "Show sketch" }).click();
  await expect(first.getByRole("button", { name: "Hide sketch" })).toBeVisible();
  await first.locator(".step-name").dblclick();
  await page.getByTestId("feature-rename").fill("A deliberately long sketch name that overflows the timeline");
  await page.getByTestId("feature-rename").press("Enter");
  const longest = await measure(first);
  expect(longest.truncated).toBe(true);
  expect(longest.width).toBeLessThanOrEqual(216);
  expect(longest.eyeReachable).toBe(true);
  await first.getByRole("button", { name: "Hide sketch" }).click();
  await expect(first.getByRole("button", { name: "Show sketch" })).toBeVisible();
});

test("body chip visibility follows the body across its history and survives opening the file", async ({ app: page }) => {
  const timeline = page.getByTestId("timeline");
  const creator = page.getByTestId("timeline-extrude").getByTestId("toggle-body-visibility");
  const reference = page.locator('[data-feature-type="fillet"]').first().getByTestId("toggle-body-visibility");
  const canvas = page.locator("canvas.viewport-canvas");
  await reference.click();
  await expect(canvas).toHaveAttribute("data-body-visible", "false");
  await expect(creator).toHaveAccessibleName("Show body");
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  await expect(page.getByTestId("timeline-sketch").getByRole("button", { name: "Hide sketch" })).toBeVisible();
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(), -1);
  // With the solid hidden, the base sketch behind it receives model picks.
  await fitView(page);
  const point = await modelScreenPoint(page, [15, 9, 0]);
  await page.mouse.click(point.x, point.y);
  await expect(page.getByTestId("profile-popover")).toBeVisible();
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  await page.keyboard.press("Escape");
  const saved = () => page.evaluate(() => window.readSavedCad());
  await expect.poll(saved).toContain('"bodyHidden":true');
  const json = await saved();
  await creator.click();
  await expect(reference).toHaveAccessibleName("Hide body");
  await expect(canvas).toHaveAttribute("data-body-visible", "true");
  await openCadFile(page, {
    name: "Hidden.cad", mimeType: "application/json", buffer: Buffer.from(json!),
  });
  await expect(canvas).toHaveAttribute("data-body-visible", "false");
  await reference.click();
  await expect(canvas).toHaveAttribute("data-body-visible", "true");
  await page.keyboard.press("Control+z");
  await expect(canvas).toHaveAttribute("data-body-visible", "false");
});
