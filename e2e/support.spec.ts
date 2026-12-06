import { expect } from "@playwright/test";
import { applyFeaturePreview, readyFeatureApply, toggleStepSuppression, test } from "./support/app";
import {
  volume,
  meshBounds,
  activeStepMeta,
  collectErrors,
} from "./support/app";
import {
  clickSketch,
  dragSketch,
} from "./support/sketch";
import {
  pickTopFace,
  pickSideFace,
  pickRightFace,
  findStagePoint,
  modelScreenPoint,
  fitView,
} from "./support/model";
import {
  clickGapAfterActive, openInsert,
  sketchOnPickedFace,
  sketchBossOnPickedFace,
} from "./support/workflow";
import { createExampleDocument } from "../src/core/doc/example";
import { EXAMPLE_PLATE, exampleBounds, examplePlateVolume } from "../src/core/doc/exampleMetrics";
import { addSketchFeature } from "../src/core/doc/selectors";
import type { ExtrudeFeature } from "../src/core/doc/types";


test("changes support between the model and the picker without creating a step until confirmed", async ({
  app: page,
}) => {
  await fitView(page);
  await openInsert(page, "sketch");
  const stepCount = await page.locator(".timeline-item").count();
  const row = page.getByTestId("support-value");
  const pick = page.getByTestId("support-pick");
  await expect(row).toHaveText("XY");
  await expect(page.getByTestId("support-xz")).toHaveCount(0);
  await pick.click();
  const top = await modelScreenPoint(page, [EXAMPLE_PLATE.width / 4, 0, EXAMPLE_PLATE.thickness]);
  await page.mouse.click(top.x, top.y);
  await expect(row).toContainText("planar");
  await expect(pick).toHaveText("pick");
  await pick.click();
  await page.getByTestId("support-xz").click();
  await expect(row).toHaveText("XZ");
  await expect(page.getByTestId("flip-face")).toHaveCount(0);
  await pick.click();
  await page.keyboard.press("Escape");
  await expect(row).toHaveText("XZ");
  await expect(pick).toHaveText("pick");
  await page.keyboard.press("Escape");
  await expect(row).toHaveCount(0);
  await expect(page.locator(".timeline-item")).toHaveCount(stepCount);
});

test("creates a sketch on the XZ world plane and joins an extrude", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await openInsert(page, "sketch");
  await expect(page.getByTestId("support-popover")).toBeVisible();
  const viewport = page.locator("canvas.viewport-canvas");
  await expect(viewport).toHaveAttribute("data-support-preview", "on");
  await expect(viewport).toHaveAttribute("data-body-dimmed", "on");
  await page.getByTestId("support-pick").click();
  await page.getByTestId("support-xz").click();
  await expect(page.getByTestId("support-popover")).toContainText(
    "world plane · XZ",
  );
  await page.getByTestId("new-sketch").click();
  await expect(activeStepMeta(page)).toContainText("XZ");
  await expect(viewport).toHaveAttribute("data-support-preview", "off");
  await expect(viewport).toHaveAttribute("data-body-dimmed", "off");

  // Centre the XZ boss on the plate's right edge. Half of its section
  // overlaps the plate and the other half adds material along world -Y.
  const halfWidth = EXAMPLE_PLATE.width / 2;
  const halfDepth = EXAMPLE_PLATE.height / 2;
  const radius = 5, length = 5;
  await page.getByTestId("tool-circle").click();
  await clickSketch(page, halfWidth, radius);
  await clickSketch(page, halfWidth + radius, radius);
  await page.keyboard.press("Escape");
  await page.getByTestId("finish-sketch").click();

  await page.getByTestId("new-extrude").click();
  await clickSketch(page, halfWidth + radius / 2, radius);
  await page.getByTestId("extrude-height").fill(String(length));
  await applyFeaturePreview(page, "extrude-apply");

  const added = Math.PI * radius ** 2 * length / 2;
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume() + added, -1);
  await expect.poll(() => meshBounds(page)).toBe(
    [-halfWidth, -halfDepth, 0, halfWidth + radius, halfDepth, EXAMPLE_PLATE.thickness].join(","),
  );
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );
  expect(errors).toEqual([]);
});


test("repairs a sketch-linked datum point and constructs a plane through three picked points", async ({ emptySketch: page }) => {
  await page.getByTestId("tool-point").click();
  await clickSketch(page, 10, 5);
  await clickSketch(page, 15, 20);
  await clickSketch(page, -10, 5);
  await page.keyboard.press("Escape");
  await clickSketch(page, 10, 5);
  await page.getByRole("button", { name: "Create datum point" }).click();
  const point = page.locator('[data-feature-type="datumPoint"]').first();
  const viewport = page.locator("canvas.viewport-canvas");
  await expect(viewport).toHaveAttribute("data-datum-points", /10,5,0/);
  await point.getByRole("button", { name: "Hide point" }).click();
  await expect(viewport).toHaveAttribute("data-datum-points", "[]");
  await point.getByRole("button", { name: "Show point" }).click();
  await point.locator(".step-name").click();
  await page.getByRole("button", { name: /· Point 2$/ }).click();
  await expect(page.getByLabel("Source sketch point")).toHaveValue("1");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(viewport).toHaveAttribute("data-datum-points", /15,20,0/);
  for (const index of [1, 3]) {
    await clickGapAfterActive(page);
    await page.getByRole("button", { name: "Datum point…" }).click();
    await page.getByLabel("Source sketch point").selectOption({ index });
    await page.getByRole("button", { name: "Apply", exact: true }).click();
  }
  await openInsert(page, "plane");
  await page.getByTestId("datum-kind-threePoints").click();
  await page.getByRole("button", { name: "Point 1", exact: true }).click();
  await page.getByRole("button", { name: "Point 2", exact: true }).click();
  await page.getByLabel("Datum point 3", { exact: true }).selectOption({ index: 2 });
  await expect(page.getByTestId("datum-draft-popover")).toContainText("Two points coincide");
  await expect(page.getByTestId("datum-apply")).toBeDisabled();
  await page.getByLabel("Datum point 3", { exact: true }).selectOption({ index: 3 });
  await expect(viewport).toHaveAttribute("data-support-preview", "on");
  await page.getByTestId("datum-apply").click();
  await expect(activeStepMeta(page)).toContainText("through 3 points");
});

test("creates an offset datum plane and sketches on it", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await openInsert(page, "plane");
  await expect(page.getByTestId("datum-draft-popover")).toBeVisible();
  await expect(page.getByTestId("datum-distance-slider")).toBeVisible();
  await page.getByTestId("datum-distance").fill("10");
  await page.getByTestId("datum-apply").click();

  const datum = page
    .locator('[data-feature-type="datum"]')
    .filter({ hasText: "Plane 2" });
  await expect(datum).toHaveCount(1);
  await expect(datum).toContainText("offset 10 mm");
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-datum-planes",
    "1",
  );

  await openInsert(page, "sketch");
  await page.getByTestId("support-pick").click();
  await expect(
    page
      .getByTestId("support-datum")
      .locator("option")
      .filter({ hasText: "Plane 2 · offset 10 mm" }),
  ).toHaveCount(1);
  await page.getByTestId("support-datum").selectOption({
    label: "Plane 2 · offset 10 mm",
  });
  await expect(page.getByTestId("support-popover")).toContainText(
    "datum plane · Plane 2",
  );
  await page.getByTestId("new-sketch").click();
  await expect(activeStepMeta(page)).toContainText("Datum · Plane 2");
  // A datum sketch has no supporting face, so the body that exists at this
  // step is projected as faint reference edges.
  await expect
    .poll(() => page.locator("[data-body-reference]").count())
    .toBeGreaterThan(0);

  const slice = page.getByRole("button", { name: "Slice at sketch plane" });
  await expect(slice).toHaveAttribute("aria-pressed", "false");
  await slice.click();
  await expect(page.locator("[data-sketch-section]")).toHaveAttribute("pointer-events", "none");
  await expect(page.locator("[data-sketch-section]")).toHaveAttribute("d", /M.+L/);

  // Plane-local (10, 10) is world (10, 10); the plane sits at z = 10.
  await page.getByTestId("tool-circle").click();
  await clickSketch(page, 10, 10);
  await clickSketch(page, 15, 10);
  await page.keyboard.press("Escape");
  await page.getByTestId("finish-sketch").click();
  await expect(page.locator("[data-sketch-section]")).toHaveCount(0);
  await page.locator('[data-feature-type="sketch"]').filter({ hasText: "Datum · Plane 2" }).locator(".step-drawing").click();
  await expect(slice).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("finish-sketch").click();
  await page.getByTestId("new-extrude").click();
  await clickSketch(page, 10, 10);
  await readyFeatureApply(page, "extrude-apply");
  await page.getByTestId("extrude-height").fill("5");
  await applyFeaturePreview(page, "extrude-apply");

  const plate = examplePlateVolume();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(plate + Math.PI * 5 * 5 * 3, -1);
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds(15));

  // Move the datum plane down: the boss follows, so two more millimetres of
  // the 5 mm cylinder are outside the 12 mm plate.
  await datum.click();
  await expect(page.getByTestId("datum-popover")).toBeVisible();
  await page.getByTestId("datum-distance").fill("8");
  await page.getByTestId("datum-popover-apply").click();
  // The datum sits before the boss, so select the end of the history to build
  // through the dependent extrude.
  await page.locator("[data-feature-id]").last().click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(plate + Math.PI * 5 * 5 * 1, -1);
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds(13));
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );
  expect(errors).toEqual([]);
});


test("picks a datum plane and starts a sketch on it", async ({ app: page }) => {
  const errors = collectErrors(page);
  await openInsert(page, "plane");
  await page.getByTestId("datum-distance").fill("10");
  await page.getByTestId("datum-apply").click();
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-datum-planes", "1");
  await fitView(page);

  const hover = await findStagePoint(page, "datum");
  await expect(canvas).toHaveAttribute("data-hover-kind", "datum");
  await page.mouse.click(hover.x, hover.y);
  await expect(page.getByTestId("body-pick")).toHaveAttribute(
    "data-kind",
    "datum",
  );
  const datumId = await page.getByTestId("body-pick").getAttribute("data-datum-id");
  expect(datumId).toBeTruthy();
  await page.getByRole("button", { name: "look at plane" }).click();
  await expect(page.locator(".navigation-cube [data-side]")).toHaveCount(1);

  await openInsert(page, "sketch");
  await expect(page.getByTestId("support-popover")).toContainText(
    "datum plane · Plane 2",
  );
  await page.getByTestId("new-sketch").click();
  await expect(activeStepMeta(page)).toContainText("Datum · Plane 2");
  expect(errors).toEqual([]);
});


test("creates a midplane between two offset planes", async ({ app: page }) => {
  const errors = collectErrors(page);
  await openInsert(page, "plane");
  await page.getByTestId("datum-distance").fill("2");
  await page.getByTestId("datum-apply").click();

  await openInsert(page, "plane");
  await page.getByTestId("datum-base").selectOption({ label: "Plane 2" });
  await page.getByTestId("datum-distance").fill("8");
  await page.getByTestId("datum-apply").click();

  await openInsert(page, "plane");
  await page.getByTestId("datum-kind-midplane").click();
  await page.getByTestId("datum-base").selectOption({ label: "Plane 2" });
  await page.getByTestId("datum-second").selectOption({ label: "Plane 3" });
  await page.getByTestId("datum-apply").click();

  const planes = page.locator('[data-feature-type="datum"]');
  await expect(planes).toHaveCount(4);
  await planes.filter({ hasText: "Plane 4" }).click();
  await expect(activeStepMeta(page)).toContainText("midplane");
  const midplaneOrigin = await page.evaluate(async () => {
    const doc = JSON.parse((await window.readSavedCad())!);
    const plane = doc.features.find(
      (feature: { type: string; name: string }) =>
        feature.type === "datum" && feature.name === "Plane 4",
    );
    return plane.frame.origin.map((value: number) => Math.round(value)).join(", ");
  });
  expect(midplaneOrigin).toBe("0, 0, 6");
  expect(errors).toEqual([]);
});


test("datum planes based on a face follow source body edits", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  const role = await page
    .getByTestId("body-pick")
    .getAttribute("data-ref-role");
  expect(role).toBeTruthy();

  await page.getByRole("button", { name: "Section here" }).click();
  await expect(page.getByLabel("Section plane", { exact: true }).locator("option:checked")).toHaveText("Selected planar face");
  await expect(page.getByLabel("Section offset in millimetres")).toHaveValue("0");
  await page.getByLabel("Section offset in millimetres").fill("-2");
  await expect(page.locator(".viewport-canvas")).not.toHaveAttribute("data-section-bodies", "[]");
  await page.getByRole("button", { name: "Close section" }).click();
  await pickTopFace(page);
  await page.getByRole("button", { name: "Datum plane…" }).click();
  await expect(page.getByTestId("datum-base").locator("option:checked")).toHaveText(`Face · ${role}`);
  await expect(page.getByTestId("datum-distance")).toHaveValue("0");
  await page.getByTestId("datum-apply").click();

  await openInsert(page, "sketch");
  await page.getByTestId("support-pick").click();
  await page.getByTestId("support-datum").selectOption({
    label: "Plane 2 · offset 0 mm",
  });
  await page.getByTestId("new-sketch").click();
  await page.getByTestId("tool-circle").click();
  await clickSketch(page, 10, 10);
  await clickSketch(page, 15, 10);
  await page.keyboard.press("Escape");
  await page.getByTestId("finish-sketch").click();
  await page.getByTestId("new-extrude").click();
  await clickSketch(page, 10, 10);
  await page.getByTestId("extrude-height").fill("5");
  await applyFeaturePreview(page, "extrude-apply");

  const boss = Math.PI * 5 * 5 * 5;
  const plate12 = examplePlateVolume();
  await expect.poll(() => volume(page)).toBeCloseTo(plate12 + boss, -1);
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds(17));

  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("extrude-height").fill("30");
  await page.getByTestId("feature-popover-apply").click();
  await page.locator("[data-feature-id]").last().click();

  const plate30 = examplePlateVolume(30);
  await expect.poll(() => volume(page)).toBeCloseTo(plate30 + boss, -1);
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds(35));

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const doc = JSON.parse((await window.readSavedCad())!);
        // The datum this test created is appended at the insert gap; the
        // example ships a hidden Midplane datum earlier in the history.
        const datum = [...doc.features]
          .reverse()
          .find((feature: { type: string }) => feature.type === "datum");
        return (
          datum?.frame?.origin?.map(
            (value: number) => Math.round(value * 1000) / 1000 || 0,
          ) ?? null
        );
      }),
    )
    .toEqual([0, 0, 30]);
  expect(errors).toEqual([]);
});


test("flips a face sketch support and keeps that side stable", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await openInsert(page, "sketch");
  await page.getByTestId("flip-face").click();
  await expect(page.getByTestId("support-popover")).toContainText(
    "planar face · flipped",
  );
  await page.getByTestId("new-sketch").click();

  const support = () =>
    page.evaluate(async () => {
      const raw = (await window.readSavedCad());
      if (!raw) return null;
      const doc = JSON.parse(raw);
      const sketch = [...doc.features]
        .reverse()
        .find(
          (feature: { type: string; support?: { kind: string } }) =>
            feature.type === "sketch" &&
            feature.support?.kind === "face" &&
            (feature as { name?: string }).name === "Sketch 3",
        );
      const frame = sketch?.support?.frame;
      return frame
        ? {
            ...frame,
            origin: frame.origin.map(
              (value: number) => Math.round(value * 1000) / 1000 || 0,
            ),
          }
        : null;
    });
  await expect
    .poll(async () => (await support())?.normal ?? null)
    .toEqual([0, 0, -1]);

  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("extrude-height").fill("30");
  await page.getByTestId("feature-popover-apply").click();

  await expect
    .poll(support)
    .toMatchObject({
      origin: [0, 0, 30],
      normal: [0, 0, -1],
      xAxis: [1, 0, 0],
      yAxis: [0, -1, 0],
    });
  expect(errors).toEqual([]);
});


test("shows and clears a lost face support", async ({ app: page }) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await sketchOnPickedFace(page);

  await page.getByTestId("timeline-extrude").click();
  await toggleStepSuppression(page);
  // Only features in the rendered prefix report lost support: move the cursor
  // past the face-supported sketch and the midplane.
  await page.locator("[data-feature-id]").last().click();
  // The example has face-supported features on both the top and bottom plate
  // faces, plus a midplane between them.
  await expect(page.getByTestId("timeline")).toHaveAttribute(
    "data-lost-supports",
    "2",
  );
  await page
    .locator('[data-feature-type="sketch"]')
    .filter({ hasText: "Sketch 3" })
    .click();
  await expect(page.getByTestId("timeline-detail")).toContainText(
    "lost · cached frame",
  );
  await expect(page.getByTestId("reselect-support")).toBeVisible();
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "error",
  );

  await page.getByTestId("timeline-extrude").click();
  await toggleStepSuppression(page);
  await page.locator("[data-feature-id]").last().click();
  await expect
    .poll(() => page.getByTestId("rebuild-status").getAttribute("data-status"))
    .toBe("ok");
  await page
    .locator('[data-feature-type="sketch"]')
    .filter({ hasText: "Sketch 3" })
    .click();
  await expect(page.getByTestId("timeline-detail")).not.toContainText(
    "lost · cached frame",
  );
  expect(errors).toEqual([]);
});


test("resolves a stale face role by geometric fallback", async ({ browser, baseURL }) => {
  const doc = createExampleDocument();
  const extrude = doc.features.find(
    (feature): feature is ExtrudeFeature => feature.type === "extrude",
  );
  if (!extrude) throw new Error("Example has no extrude");
  const withFace = addSketchFeature(doc, {
    name: "Recovered face sketch",
    support: {
      kind: "face",
      ref: {
        source: extrude.id,
        kind: "face",
        role: "extrude:missing-role",
        hint: {
          entityType: "face",
          surfaceType: "PLANE",
          normal: [0, 0, 1],
          centroid: [0, 0, 12],
          area: 2400 - Math.PI * 8 * 8,
        },
      },
      frame: {
        origin: [0, 0, 12],
        normal: [0, 0, 1],
        xAxis: [1, 0, 0],
        yAxis: [0, 1, 0],
      },
    },
  });

  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  await page.addInitScript((json) => {
    localStorage.setItem("cad.doc", json);
  }, JSON.stringify(withFace.doc));
  await page.goto("/");
  await expect(page.getByTestId("solver-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("kernel-status")).toContainText("ready", {
    timeout: 60_000,
  });
  await page
    .locator('[data-feature-type="sketch"]')
    .filter({ hasText: "Recovered face sketch" })
    .click();
  await expect(page.locator("[data-projection-id]").first()).toBeAttached();
  await expect(page.getByTestId("timeline-detail")).not.toContainText(
    "lost · cached frame",
  );
  await expect(page.getByTestId("timeline")).toHaveAttribute(
    "data-lost-supports",
    "0",
  );
  await context.close();
});


test("previews a datum plane while creating it", async ({ app: page }) => {
  const errors = collectErrors(page);
  const canvas = page.locator("canvas.viewport-canvas");
  await openInsert(page, "plane");
  await expect(canvas).toHaveAttribute("data-support-preview", "on");
  await expect(canvas).toHaveAttribute("data-body-dimmed", "on");
  await expect(canvas).toHaveAttribute(
    "data-support-preview-origin",
    "0.000,0.000,10.000",
  );

  await page.getByTestId("datum-distance").fill("25");
  await expect(canvas).toHaveAttribute(
    "data-support-preview-origin",
    "0.000,0.000,25.000",
  );

  await page.getByTestId("datum-apply").click();
  await expect(canvas).toHaveAttribute("data-datum-planes", "1");
  await expect(canvas).toHaveAttribute("data-support-preview", "off");
  await expect(canvas).toHaveAttribute("data-body-dimmed", "off");
  expect(errors).toEqual([]);
});


test("new steps insert after the selected step without its overlay", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const canvas = page.locator("canvas.viewport-canvas");
  await page.getByTestId("timeline-extrude").click();
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");

  await openInsert(page, "plane");
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "off");
  await expect(canvas).toHaveAttribute("data-support-preview", "on");
  await page.getByTestId("datum-apply").click();

  const rows = page.locator("[data-feature-id]");
  await expect(rows.nth(1)).toContainText("Extrude 1");
  await expect(rows.nth(2)).toHaveAttribute("data-feature-type", "datum");
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "off");

  // A sketch chosen while Extrude 1 is selected inserts before that new datum.
  await page.getByTestId("timeline-extrude").click();
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");
  await openInsert(page, "sketch");
  await expect(canvas).toHaveAttribute("data-sketch-overlay", "off");
  await page.getByTestId("new-sketch").click();
  await expect(rows.nth(2)).toHaveAttribute("data-feature-type", "sketch");
  await expect(rows.nth(3)).toHaveAttribute("data-feature-type", "datum");
  expect(errors).toEqual([]);
});


test("hides a datum plane without suppressing it", async ({ app: page }) => {
  const errors = collectErrors(page);
  await openInsert(page, "plane");
  await page.getByTestId("datum-distance").fill("10");
  await page.getByTestId("datum-apply").click();
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-datum-planes", "1");

  const datum = page
    .locator('[data-feature-type="datum"]')
    .filter({ hasText: "Plane 2" });
  await datum.click();
  await datum.getByTestId("toggle-datum-visibility").click();
  await expect(canvas).toHaveAttribute("data-datum-planes", "0");
  await expect(datum).toHaveAttribute("data-status", "ok");
  await expect(datum).toHaveClass(/is-hidden/);
  await expect(datum).toHaveAttribute("data-hidden", "true");

  // It is still a usable support while hidden.
  await openInsert(page, "sketch");
  await page.getByTestId("support-pick").click();
  await expect(page.getByTestId("support-datum")).toContainText("Plane 2");
  await page.getByTestId("support-cancel").click();

  await datum.click();
  await datum.getByTestId("toggle-datum-visibility").click();
  await expect(canvas).toHaveAttribute("data-datum-planes", "1");
  await expect(datum).not.toHaveClass(/is-hidden/);
  expect(errors).toEqual([]);
});


test("snaps a drawn line to a projected face boundary", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await sketchOnPickedFace(page);

  // The projected plate outline is a 60×40 rectangle centred on the face. Start
  // the line 0.5 mm inside the right edge; it must snap onto x = 30 and gain a
  // point-on-line constraint instead of rounding to the 5 mm grid.
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 29.5, 13.3);
  await clickSketch(page, 20, 13.3);
  await page.keyboard.press("Enter");

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const raw = (await window.readSavedCad());
        if (!raw) return null;
        const doc = JSON.parse(raw);
        const sketch = [...doc.features]
          .reverse()
          .find(
            (feature: { type: string; support?: { kind: string } }) =>
              feature.type === "sketch" &&
              feature.support?.kind === "face" &&
              (feature as { name?: string }).name === "Sketch 3",
          );
        const point = sketch?.sketch.points.find(
          (candidate: { x: number }) => candidate.x > 29.9,
        );
        const linked = sketch?.sketch.constraints.some(
          (constraint: { type: string; line?: string }) =>
            constraint.type === "pointOnLine" &&
            constraint.line?.startsWith("proj-"),
        );
        return point && linked ? [point.x, point.y] : null;
      }),
    )
    .not.toBeNull();

  const snapped = await page.evaluate(async () => {
    const doc = JSON.parse((await window.readSavedCad())!);
    const sketch = [...doc.features]
      .reverse()
      .find(
            (feature: { type: string; support?: { kind: string } }) =>
              feature.type === "sketch" &&
              feature.support?.kind === "face" &&
              (feature as { name?: string }).name === "Sketch 3",
          );
    return sketch.sketch.points.find(
      (candidate: { x: number }) => candidate.x > 29.9,
    ) as { x: number; y: number };
  });
  expect(snapped.x).toBeCloseTo(30, 3);
  // The auto horizontal constraint lets the solver settle a few hundredths of
  // a millimetre; the point is still off the 5 mm grid, proving edge snapping.
  expect(snapped.y).toBeCloseTo(13.3, 1);
  expect(errors).toEqual([]);
});


test("projects a side face as a closed rectangle", async ({ app: page }) => {
  const errors = collectErrors(page);
  await pickSideFace(page);
  await openInsert(page, "sketch");
  await page.getByTestId("new-sketch").click();

  // Every edge of the side face must be projected, not just the two that the
  // kernel happened to return first.
  await expect(page.locator("[data-projection-id]")).toHaveCount(4);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const raw = (await window.readSavedCad());
        if (!raw) return null;
        const doc = JSON.parse(raw);
        const sketch = [...doc.features]
          .reverse()
          .find(
            (feature: { type: string; support?: { kind: string } }) =>
              feature.type === "sketch" &&
              feature.support?.kind === "face" &&
              (feature as { name?: string }).name === "Sketch 3",
          );
        return sketch?.projections?.[0]?.loops?.[0]?.length ?? null;
      }),
    )
    .toBe(4);

  const corners = await page.evaluate(async () => {
    const doc = JSON.parse((await window.readSavedCad())!);
    const sketch = [...doc.features]
      .reverse()
      .find(
            (feature: { type: string; support?: { kind: string } }) =>
              feature.type === "sketch" &&
              feature.support?.kind === "face" &&
              (feature as { name?: string }).name === "Sketch 3",
          );
    return (sketch.projections[0].loops[0] as [number, number][])
      .map(([x, y]) => `${Math.round(x)},${Math.round(y)}`)
      .sort();
  });
  expect(corners).toEqual(["-30,-6", "-30,6", "30,-6", "30,6"]);
  expect(errors).toEqual([]);
});


test("dragging a projected edge point leaves the other endpoint fixed", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickRightFace(page);
  await openInsert(page, "sketch");
  await page.getByTestId("new-sketch").click();
  await expect(page.locator("[data-projection-id]")).toHaveCount(4);

  await page.getByTestId("tool-line").click();
  await clickSketch(page, -19, 1);
  await clickSketch(page, -12, -5);
  await page.keyboard.press("Enter");
  await page.getByTestId("tool-select").click();

  const points = () =>
    page.evaluate(async () => {
      const raw = (await window.readSavedCad());
      if (!raw) return null;
      const doc = JSON.parse(raw);
      const sketch = [...doc.features]
        .reverse()
        .find(
            (feature: { type: string; support?: { kind: string } }) =>
              feature.type === "sketch" &&
              feature.support?.kind === "face" &&
              (feature as { name?: string }).name === "Sketch 3",
          );
      const found = sketch?.sketch.points as
        | { x: number; y: number }[]
        | undefined;
      if (!found || found.length < 2) return null;
      const left = found.reduce((a, b) => (a.x < b.x ? a : b));
      const right = found.reduce((a, b) => (a.x > b.x ? a : b));
      return { left: { x: left.x, y: left.y }, right: { x: right.x, y: right.y } };
    });
  await expect.poll(points).not.toBeNull();
  const before = (await points())!;

  // Grab at the endpoint. The other endpoint is on a different projected edge
  // and must not drift with the solver's free variables.
  await dragSketch(page, [-12, -6], [-16, -6]);
  await expect.poll(async () => (await points())?.right.x ?? 0).toBeCloseTo(-16, 0);

  const after = (await points())!;
  expect(after.left.x).toBeCloseTo(before.left.x, 4);
  expect(after.left.y).toBeCloseTo(before.left.y, 4);
  expect(errors).toEqual([]);
});


test("extrudes a face sketch and keeps it attached when the source body changes", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await sketchBossOnPickedFace(page);

  const boss = Math.PI * 5 * 5 * 5;
  const plate12 = examplePlateVolume();
  await expect.poll(() => volume(page)).toBeCloseTo(plate12 + boss, -1);
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds(17));

  await expect(page.getByTestId("rebuild-status")).toHaveAttribute("data-status", "ok");

  // Make the source plate taller. The boss sketch has no own placement
  // dimensions: its frame comes from the live top face, so the boss must move
  // from z = 12 to z = 30 and keep its projected reference attached.
  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("extrude-height").fill("30");
  await page.getByTestId("feature-popover-apply").click();
  // The boss is downstream of the edited extrude; move the cursor to the end to
  // rebuild through it.
  await page.locator("[data-feature-id]").last().click();
  const plate30 = examplePlateVolume(30);
  await expect.poll(() => volume(page)).toBeCloseTo(plate30 + boss, -1);
  await expect.poll(() => meshBounds(page)).toBe(exampleBounds(35));
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );

  // Re-open the face sketch: its projected dashed references survived the
  // source change and are still fixed geometry in the new plane.
  await page
    .locator('[data-feature-type="sketch"]')
    .filter({ hasText: "Sketch 3" })
    .click();
  await expect(activeStepMeta(page)).toContainText("Face ·");
  await expect(page.locator("[data-projection-id]").first()).toBeAttached();
  expect(errors).toEqual([]);
});

test("previews a redefined sketch support, cancels, applies and undoes it", async ({ app: page }) => {
  const partBounds = await meshBounds(page);
  const initialVolume = await volume(page);
  const change = async () => {
    await page.getByTestId("timeline-sketch").getByTestId("step-menu-trigger").click();
    await page.getByTestId("change-sketch-support").click();
    await expect(page.getByTestId("support-value")).toHaveText("XY");
    await page.getByTestId("support-pick").click();
    await expect(page.getByTestId("support-datum")).toHaveCount(0);
    await page.getByTestId("support-xz").click();
    const canvas = page.locator("canvas.viewport-canvas");
    await expect(canvas).toHaveAttribute("data-sketch-overlay", "on");
    await expect(canvas).toHaveAttribute("data-sketch-frame", /"normal":\[0,-1,0\]/);
  };
  await change();
  await page.getByTestId("support-cancel").click();
  await expect.poll(() => meshBounds(page)).toBe(partBounds);
  await change();
  await page.getByTestId("new-sketch").click();
  await expect(page.getByTestId("timeline-sketch")).toContainText("XZ");
  await expect.poll(() => meshBounds(page)).not.toBe(partBounds);
  await expect.poll(() => volume(page)).toBeCloseTo(initialVolume, 2);
  await page.getByTestId("undo").click();
  await expect(page.getByTestId("timeline-sketch")).toContainText("XY");
  await expect.poll(() => meshBounds(page)).toBe(partBounds);
});

test("selects visible sketch profiles in model context and starts a feature from their owner", async ({ app: page }) => {
  const sketch = page.locator('[data-feature-type="sketch"]').filter({ hasText: "Mounting holes" });
  const id = (await sketch.getAttribute("data-feature-id"))!;
  const eye = sketch.getByTestId("toggle-sketch-visibility");
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-visible-sketches", new RegExp(id));
  await eye.click();
  await expect(canvas).not.toHaveAttribute("data-visible-sketches", new RegExp(id));
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(), -1);
  await eye.click();
  await fitView(page);
  await page.getByTestId("model-filter-profiles").click();
  const hole = await modelScreenPoint(page, [18, 0, EXAMPLE_PLATE.thickness]);
  await page.mouse.click(hole.x, hole.y);
  await expect(page.getByTestId("profile-popover")).toContainText("28.3");
  await expect(page.getByTestId("timeline")).toHaveAttribute("data-active-feature", "");
  const second = await modelScreenPoint(page, [-18, 0, EXAMPLE_PLATE.thickness]);
  await page.keyboard.down("Shift");
  await page.mouse.click(second.x, second.y);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("profile-popover")).toContainText("2 profiles");
  await page.getByRole("button", { name: "look at sketch" }).click();
  await expect(page.locator(".navigation-cube [data-side]")).toHaveCount(1);
  const initialHeight = Number(await canvas.getAttribute("data-visible-height"));
  await page.getByRole("button", { name: "frame selection" }).click();
  await expect.poll(async () => Number(await canvas.getAttribute("data-visible-height"))).toBeLessThan(initialHeight);
  await page.getByTestId("profile-extrude").click();
  await expect(page.getByTestId("extrude-profile-list")).toHaveAttribute("data-count", "2");
  await expect(page.getByTestId("timeline")).toHaveAttribute("data-active-sketch", id);
  await page.getByTestId("extrude-cancel").click();
  await expect(page.getByTestId("timeline")).toHaveAttribute("data-active-feature", "");
  await expect(canvas).toBeVisible();

  await sketch.click();
  await page.getByRole("button",{name:"curves",exact:true}).click();
  await clickSketch(page, 18, 3);
  await expect(page.getByTestId("selection-panel")).toContainText(/circle/i);
  await page.getByRole("button", {name:"Rectangular pattern", exact:true}).click();
  const form = page.getByTestId("sketch-layout-editor");
  await form.getByLabel("Direction").selectOption("y");
  await form.getByLabel("Spacing (mm)", { exact:true }).fill("8");
  await form.getByLabel("Rows").fill("2");
  await expect(page.locator('[data-layout-preview="true"] circle')).toHaveCount(5);
  await form.getByLabel("Rows").fill("1");
  await form.getByRole("button",{name:"Apply"}).click();
  const edit = page.getByRole("button",{name:"Edit Rectangular pattern 1"});
  await edit.click();
  await form.getByLabel("Count").fill("5");
  await form.getByRole("button",{name:"Cancel"}).click();
  await expect(page.locator('[data-layout-preview="false"] circle')).toHaveCount(2);
  await page.getByTestId("finish-sketch").click();
  await page.keyboard.press("Escape");
  await fitView(page);
  await page.getByTestId("model-filter-profiles").click();
  for (const y of [0,8,16]) {
    const at = await modelScreenPoint(page,[18,y,EXAMPLE_PLATE.thickness]);
    if (y) await page.keyboard.down("Shift");
    await page.mouse.click(at.x,at.y);
    if (y) await page.keyboard.up("Shift");
  }
  await expect(page.getByTestId("profile-popover")).toContainText("3 profiles");
  await page.getByTestId("profile-extrude").click();
  await page.getByTestId("extrude-operation-cut").click();
  await page.getByTestId("extrude-end").selectOption("throughAll");
  await applyFeaturePreview(page, "extrude-apply");
  const drilled = (radius:number) => examplePlateVolume() - 3*Math.PI*radius**2*EXAMPLE_PLATE.thickness;
  await expect.poll(()=>volume(page)).toBeCloseTo(drilled(3),0);
  await sketch.click();
  await edit.click();
  await form.getByLabel("Spacing (mm)", {exact:true}).fill("7");
  await form.getByRole("button",{name:"Apply"}).click();
  await expect(page.locator('[data-layout-preview="false"] circle').last()).toHaveAttribute("cy", "14");
  const source = await sketch.getAttribute("data-feature-id");
  const dimension = await page.evaluate(async id => {
    const f = JSON.parse((await window.readSavedCad())!).features.find((s:{id:string})=>s.id===id);
    return f.sketch.constraints.find((c:{circle:string})=>c.circle===f.sketch.layouts[0].source[0]).id as string;
  },source);
  await page.getByRole("button",{name:"dimensions",exact:true}).click();
  await page.locator(`[data-dimension-id="${dimension}"]`).dblclick();
  await expect(page.getByTestId("dimension-input")).toBeVisible();
  await page.getByTestId("dimension-input").fill("4");
  await page.getByTestId("dimension-input").press("Enter");
  await page.getByTestId("finish-sketch").click();
  await page.keyboard.press("Escape");
  await expect.poll(()=>volume(page)).toBeCloseTo(drilled(2),0);

});
