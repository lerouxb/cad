import { expect, type Page } from "@playwright/test";
import { applyFeaturePreview, readyFeatureApply, collectErrors, test, volume } from "./support/app";
import {
  fitView,
  plateFacePoint,
  pickRightFace,
  scanVisibleEdges,
  waitForCameraSettled,
} from "./support/model";
import {
  clickSketch,
  dragSketch,
  enterSketch,
  sketchPoint,
} from "./support/sketch";
import { sketchOnPickedFace } from "./support/workflow";
import {
  examplePlateVolume,
  exampleSolidPlateVolume,
} from "../src/core/doc/exampleMetrics";

/** The unit vector from the orbit target to the camera. */
async function cameraDirection(page: Page): Promise<[number, number, number]> {
  const camera = (
    await page
      .locator("canvas.viewport-canvas")
      .getAttribute("data-camera")
  )!
    .split(",")
    .map(Number);
  const direction: [number, number, number] = [
    camera[0]! - camera[3]!,
    camera[1]! - camera[4]!,
    camera[2]! - camera[5]!,
  ];
  const length = Math.hypot(...direction);
  return direction.map((value) => value / length) as [
    number,
    number,
    number,
  ];
}

test("a blend form forces the edges filter and restores all", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await fitView(page);
  const edges = await scanVisibleEdges(page);
  expect(edges.length).toBeGreaterThan(0);
  const [edge] = edges;
  await page.mouse.click(edge!.x, edge!.y);
  await expect(page.getByTestId("body-selection-popover")).toBeVisible();
  await page.getByTestId("start-fillet").click();

  await expect(page.getByTestId("fillet-feature-popover")).toBeVisible();
  await expect(page.getByTestId("model-filter-edges")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("model-filter-all")).toBeDisabled();
  await expect(page.getByTestId("model-filter-faces")).toBeDisabled();
  await expect(page.getByTestId("fillet-feature-edges")).toHaveText(
    "1 selected",
  );

  // A face click is filtered out: it must not replace the edge input.
  const facePoint = await plateFacePoint(page);
  await page.mouse.click(facePoint.x, facePoint.y);
  await expect(page.getByTestId("fillet-feature-edges")).toHaveText(
    "1 selected",
  );

  await page.getByTestId("fillet-feature-cancel").click();
  await expect(page.getByTestId("fillet-feature-popover")).toHaveCount(0);
  await expect(page.getByTestId("model-filter-all")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("model-filter-all")).toBeEnabled();
  expect(errors).toEqual([]);
});

test("an extrude form lists its profiles and removes one", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await page.getByTestId("clear-document").click();
  await page.getByTestId("insert-gap-start").click();
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-40, -20], [-10, 20]);
  await dragSketch(page, [10, -20], [40, 20]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();

  await clickSketch(page, -25, -10);
  await page.getByTestId("profile-extrude").click();
  await page.keyboard.down("Shift");
  await clickSketch(page, 25, -10);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("extrude-profiles")).toHaveText("2 selected");
  await expect(
    page.getByTestId("extrude-profile-list").locator(".selection-item"),
  ).toHaveCount(2);

  await page.getByTestId("extrude-remove-profile-1").click();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect(
    page.getByTestId("extrude-profile-list").locator(".selection-item"),
  ).toHaveCount(1);
  await readyFeatureApply(page, "extrude-apply");
  await page.getByTestId("extrude-cancel").click();
  expect(errors).toEqual([]);
});

test("a new extrude draft opens and picks in the model", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await clickSketch(page, -20, 10);
  await page.getByTestId("profile-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("model-tool-select")).toBeVisible();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect(page.getByTestId("mesh-stats")).toBeVisible();
  // The draft overlay carries the sketch's fixed X/Y references as quiet
  // dashed lines; the model step overlay does not.
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-sketch-reference-curves",
    "2",
  );
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-draft-plane",
    "on",
  );

  // The preview owns the canvas, so the ordinary pick tools are a read-only
  // row. Their shortcuts are inert too: `m` must not open measure behind the
  // draft, and `b` must not arm a marquee over the preview.
  await expect(page.getByTestId("model-tool-select")).toBeDisabled();
  await expect(page.getByTestId("model-tool-box")).toBeDisabled();
  await expect(page.getByTestId("model-tool-measure")).toBeDisabled();
  await expect(page.getByTestId("model-filter-all")).toBeDisabled();
  await page.keyboard.press("m");
  await page.keyboard.press("b");
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("model-tool-box")).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  await page.getByTestId("draft-look-at-sketch").click();
  await waitForCameraSettled(page);
  // The preset stays on the model; the form is still open and the tools stay
  // locked. The profile row itself enters the model pick — there is no stage
  // switch back to the sketch.
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(page.getByTestId("model-tool-select")).toBeVisible();
  await expect(page.getByTestId("model-tool-select")).toBeDisabled();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await page.getByTestId("popover-select-profiles").click();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("done");
  await expect(canvas).toHaveAttribute("data-profile-pick", "on");
  await expect(page.getByTestId("model-tool-select")).toBeEnabled();
  await expect(page.getByTestId("draft-pick-in-sketch")).toHaveCount(0);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await page.getByTestId("popover-select-profiles").click();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("pick");
  await expect(page.getByTestId("model-tool-select")).toBeVisible();
  await expect(page.getByTestId("model-tool-select")).toBeDisabled();

  await page.getByTestId("extrude-cancel").click();
  await expect(page.getByTestId("tool-select")).toBeVisible();
  expect(errors).toEqual([]);
});

test("picks and clears draft profiles on the model", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("new-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-apply")).toBeDisabled();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("pick");
  await fitView(page);

  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-sketch-fills", "0");
  await page.getByTestId("popover-select-profiles").click();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("done");
  await expect(canvas).toHaveAttribute("data-profile-pick", "on");
  // Every face is washed while picking (the plate and its void disk) and the
  // preview ghosts so the fills are readable.
  await expect(canvas).toHaveAttribute("data-sketch-fills", "2");
  await expect(canvas).toHaveAttribute("data-body-dimmed", "on");
  const box = (await canvas.boundingBox())!;
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  // Hover resolves the same face under the cursor and clears off the sketch.
  await page.mouse.move(center.x, center.y);
  await expect(canvas).toHaveAttribute("data-profile-hover", /^reg-/);
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.08);
  await expect(canvas).toHaveAttribute("data-profile-hover", "");

  // The default plate is centred on its hole, so the canvas centre resolves to
  // the void profile. A plain click toggles it in.
  await page.mouse.click(center.x, center.y);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect(page.getByTestId("extrude-profile-list")).toContainText(
    "Profile 1",
  );
  await readyFeatureApply(page, "extrude-apply");

  // Shift adds rather than toggling, so the same profile stays selected.
  await page.keyboard.down("Shift");
  await page.mouse.click(center.x, center.y);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  // The model form offers the same bulk helpers; All takes the material plate
  // and Voids takes the disk, so their areas distinguish the classes.
  await expect(page.getByTestId("extrude-profile-assist")).toBeVisible();
  await page.getByTestId("extrude-all-regions").click();
  await expect(page.getByTestId("extrude-profile-list")).toContainText(
    "2,198.9",
  );
  await page.getByTestId("extrude-all-voids").click();
  await expect(page.getByTestId("extrude-profile-list")).toContainText("201.1");

  // Delete clears the profile set and keeps the form open.
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("extrude-profiles")).toHaveText("0 selected");
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-apply")).toBeDisabled();

  // Enter is `done` while picking, not apply.
  await page.mouse.click(center.x, center.y);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("pick");
  await expect(canvas).toHaveAttribute("data-profile-pick", "off");
  await expect(canvas).toHaveAttribute("data-extrude-handle", "on");
  await expect(canvas).toHaveAttribute("data-body-dimmed", "off");
  await expect(canvas).toHaveAttribute("data-sketch-fills", "1");
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  // The model tool row also offers the quiet `done`.
  await page.getByTestId("popover-select-profiles").click();
  await expect(page.getByTestId("draft-profile-done")).toBeVisible();
  await page.getByTestId("draft-profile-done").click();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("pick");
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();

  // Box and lasso select regions in bulk on the sketch plane. The box is a
  // window: the void disk is fully inside it. The lasso encloses the hole, so
  // it touches both the plate (a point in the material) and the void.
  await page.getByTestId("popover-select-profiles").click();
  await page.getByTestId("model-tool-box").click();
  const halfX = box.height * 0.1;
  const halfY = box.height * 0.1;
  await page.mouse.move(center.x - halfX, center.y - halfY);
  await page.mouse.down();
  await page.mouse.move(center.x + halfX, center.y + halfY, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect(page.getByTestId("extrude-profile-list")).toContainText("201.1");

  await page.getByTestId("model-tool-lasso").click();
  const lassoX = box.height * 0.2;
  const lassoY = box.height * 0.2;
  await page.mouse.move(center.x - lassoX, center.y - lassoY);
  await page.mouse.down();
  for (const [dx, dy] of [
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    await page.mouse.move(center.x + dx * lassoX, center.y + dy * lassoY, {
      steps: 4,
    });
  }
  await page.mouse.up();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("2 selected");
  await page.getByTestId("model-tool-select").click();

  // Escape exits the pick first and only cancels on the second press.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("pick");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("extrude-draft-popover")).toHaveCount(0);
  await expect(page.getByTestId("tool-select")).toBeVisible();
  expect(errors).toEqual([]);
});

test("drags the on-geometry extrude height arrow", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await clickSketch(page, -20, 10);
  await page.getByTestId("profile-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-extrude-handle", "on");
  await waitForCameraSettled(page);
  const initial = Number(
    await canvas.getAttribute("data-extrude-handle-height"),
  );
  expect(initial).toBeCloseTo(12, 5);
  await expect
    .poll(async () => (await canvas.getAttribute("data-extrude-handle-tip")) ?? "")
    .not.toBe("");
  const parse = (raw: string | null): { x: number; y: number } => {
    const [x, y] = (raw ?? "").split(",").map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error(`Invalid screen point: ${raw}`);
    }
    return { x: x!, y: y! };
  };
  const tip = parse(await canvas.getAttribute("data-extrude-handle-tip"));
  const base = parse(await canvas.getAttribute("data-extrude-handle-base"));
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const length = Math.hypot(dx, dy);
  const target = {
    x: base.x + dx * ((length + 90) / length),
    y: base.y + dy * ((length + 90) / length),
  };
  await page.mouse.move(tip.x, tip.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 10 });
  await expect.poll(() => volume(page)).toBeGreaterThan(examplePlateVolume() + 1);
  await page.mouse.up();

  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-extrude-handle-height")),
    )
    .toBeGreaterThan(initial);
  await expect
    .poll(async () => Number(await page.getByTestId("extrude-height").inputValue()))
    .toBeGreaterThan(initial);

  // A symmetric extrude has no single distance, so the arrow goes away.
  await page.getByTestId("extrude-symmetric").click();
  await expect(canvas).toHaveAttribute("data-extrude-handle", "off");
  await page.getByTestId("extrude-two-sides").click();
  await page.getByTestId("extrude-height").fill("14");
  await page.getByTestId("extrude-reverse-height").fill("5");
  const dragSide = async (side: "tip" | "reverse-tip") => {
    await waitForCameraSettled(page);
    const tip = parse(await canvas.getAttribute("data-extrude-handle-" + side));
    const base = parse(await canvas.getAttribute("data-extrude-handle-base"));
    await page.mouse.move(tip.x, tip.y);
    await page.mouse.down();
    await page.mouse.move(tip.x + (tip.x - base.x) * 0.4, tip.y + (tip.y - base.y) * 0.4, { steps: 4 });
    await page.mouse.up();
  };
  await dragSide("reverse-tip");
  const back = await page.getByTestId("extrude-reverse-height").inputValue();
  expect(Number(back)).toBeGreaterThan(5);
  await expect(page.getByTestId("extrude-height")).toHaveValue("14");
  await applyFeaturePreview(page, "extrude-apply");
  await page.locator('[data-feature-type="extrude"]').last().locator(".step-drawing").click();
  await dragSide("tip");
  expect(Number(await page.getByTestId("extrude-height").inputValue())).toBeGreaterThan(14);
  await expect(page.getByTestId("extrude-reverse-height")).toHaveValue(back);
  await page.getByTestId("feature-popover-apply").click();
  await page.reload();
  await page.locator('[data-feature-type="extrude"]').last().locator(".step-drawing").click();
  await expect(page.getByTestId("extrude-two-sides")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("extrude-reverse-height")).toHaveValue(back);
  await page.getByTestId("feature-popover-cancel").click();
  expect(errors).toEqual([]);
});

test("picks regions on an existing extrude editor", async ({ app: page }) => {
  const errors = collectErrors(page);
  const plate = examplePlateVolume();
  const solid = exampleSolidPlateVolume();
  await page.getByTestId("timeline-extrude").click();
  await expect(page.getByTestId("feature-popover")).toBeVisible();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("pick");
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-extrude-handle", "on");
  await fitView(page);

  await page.getByTestId("popover-select-profiles").click();
  await expect(page.getByTestId("popover-select-profiles")).toHaveText("done");
  await expect(canvas).toHaveAttribute("data-extrude-handle", "off");
  // Look normal to the plane so the canvas centre ray hits the sketch origin
  // (the hole) rather than a point beyond the offset body centre.
  await page.getByTestId("draft-look-at-sketch").click();
  await waitForCameraSettled(page);
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  // The first plain click replaces the derived auto set with the hole void.
  // All then includes the plate, filling the hole in the existing feature and
  // rebuilding the preview live.
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(Math.PI * 8 * 8 * 12, -1);
  // All takes the material plate; Shift on the centre void adds it back.
  await page.getByTestId("extrude-all-regions").click();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await page.keyboard.down("Shift");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("extrude-profiles")).toHaveText("2 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(solid, -1);

  // Cancel restores the regions as they were when the editor opened.
  await page.getByTestId("feature-popover-cancel").click();
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("picks the revolve axis on the model", async ({ app: page }) => {
  const errors = collectErrors(page);
  await page.getByTestId("clear-document").click();
  await page.getByTestId("insert-gap-start").click();
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();
  await clickSketch(page, 15, 5);
  await page.getByTestId("profile-revolve").click();
  await page.getByTestId("revolve-axis-pick").click();
  await expect(page.getByTestId("revolve-axis")).toContainText("pick one");
  await fitView(page);
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-extrude-handle", "off");
  // Every user line and both X/Y references are candidates in the model.
  await expect(canvas).toHaveAttribute(
    "data-sketch-axis-candidates",
    /[1-9]/,
  );
  await expect(canvas).toHaveAttribute("data-draft-axis", "off");
  await page.getByTestId("draft-look-at-sketch").click();
  await waitForCameraSettled(page);

  // Above the origin on the Y reference; the X reference is far away. The
  // hovered candidate is emphasized and published for the test.
  const hover = await sketchPoint(page, 0, 5);
  await page.mouse.move(hover.x, hover.y);
  await expect(canvas).toHaveAttribute("data-axis-hover", "ref:y");
  const away = await sketchPoint(page, 5, 12);
  await page.mouse.move(away.x, away.y);
  await expect(canvas).toHaveAttribute("data-axis-hover", "");
  await page.mouse.move(hover.x, hover.y);
  await page.mouse.click(hover.x, hover.y);
  await expect(page.getByTestId("revolve-axis")).toContainText("Y axis");
  await expect(canvas).toHaveAttribute("data-axis-pick", "off");
  await expect(canvas).toHaveAttribute("data-draft-axis", "on");

  // A partial angle draws the end profile and angle arc; 360 hides them.
  const full = 6000 * Math.PI;
  await expect(canvas).toHaveAttribute("data-revolve-end", "off");
  await page.getByTestId("revolve-angle-90").click();
  await expect(canvas).toHaveAttribute("data-revolve-end", "on");
  await expect.poll(() => volume(page)).toBeCloseTo(full / 4, -1);

  // Drag the arc knob to the opposite side of the axis: 180°.
  await expect(canvas).toHaveAttribute("data-angle-handle", "on");
  await expect
    .poll(async () => (await canvas.getAttribute("data-angle-handle-tip")) ?? "")
    .not.toBe("");
  const parse = (raw: string | null): { x: number; y: number } => {
    const [x, y] = (raw ?? "").split(",").map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error(`Invalid screen point: ${raw}`);
    }
    return { x: x!, y: y! };
  };
  const knob = parse(await canvas.getAttribute("data-angle-handle-tip"));
  const opposite = parse(
    await canvas.getAttribute("data-angle-handle-opposite"),
  );
  await page.mouse.move(knob.x, knob.y);
  await page.mouse.down();
  await page.mouse.move(opposite.x, opposite.y, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(async () =>
      Number(await page.getByTestId("revolve-angle").inputValue()),
    )
    .toBeGreaterThan(160);
  await expect
    .poll(async () =>
      Number(await page.getByTestId("revolve-angle").inputValue()),
    )
    .toBeLessThan(200);
  await expect.poll(() => volume(page)).toBeCloseTo(full / 2, -1);

  await page.getByTestId("revolve-angle-360").click();
  await expect(canvas).toHaveAttribute("data-revolve-end", "off");
  await expect(canvas).toHaveAttribute("data-angle-handle", "off");
  await expect.poll(() => volume(page)).toBeCloseTo(full, -1);
  await applyFeaturePreview(page, "revolve-apply");
  await expect(page.locator('[data-feature-type="revolve"]')).toHaveAttribute(
    "data-status",
    "ok",
  );
  expect(errors).toEqual([]);
});

test("a face sketch draft frames the view on its plane", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickRightFace(page);
  await sketchOnPickedFace(page);
  await page.getByTestId("tool-circle").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 5, 0);
  await page.keyboard.press("Escape");
  await page.getByTestId("finish-sketch").click();
  await page.getByTestId("new-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("model-tool-select")).toBeVisible();
  await waitForCameraSettled(page);

  // The right (+X) face frame is x = +Y, y = +Z, normal = +X. The oblique
  // drafting direction therefore points to (0.75, 0.9, -1.15): the camera sits
  // on the face's side and below the sketch, not at the canned world iso
  // (0.9, -1.15, 0.75), which looks at the face from above and would make the
  // plane read edge-on from the wrong side.
  expect((await cameraDirection(page))[2]).toBeLessThan(-0.4);

  // `look at sketch` is a view preset, not a stage switch: the camera turns
  // normal to the face while the draft and the locked tool row stay put.
  await page.getByTestId("draft-look-at-sketch").click();
  await waitForCameraSettled(page);
  const [normalX, normalY, normalZ] = await cameraDirection(page);
  expect(normalX).toBeGreaterThan(0.95);
  expect(Math.abs(normalY)).toBeLessThan(0.1);
  expect(Math.abs(normalZ)).toBeLessThan(0.1);
  await expect(page.getByTestId("model-tool-select")).toBeVisible();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();

  // Fit returns to the oblique drafting view from the normal preset; it is
  // not the canned world iso while a draft is open.
  await page.getByRole("button", { name: "Fit view" }).click();
  await waitForCameraSettled(page);
  expect((await cameraDirection(page))[2]).toBeLessThan(-0.4);

  await page.getByTestId("extrude-cancel").click();
  await expect(page.getByTestId("tool-select")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a background click or orbit does not dismiss a model draft", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await clickSketch(page, -20, 10);
  await page.getByTestId("profile-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("model-tool-select")).toBeVisible();

  // The canvas is the preview surface: a click and a drag are orbit gestures,
  // not a dismissal. The footer cancel remains the exit.
  await page.mouse.click(1000, 400);
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await page.mouse.move(1000, 400);
  await page.mouse.down();
  await page.mouse.move(900, 440, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("extrude-draft-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  await page.getByTestId("extrude-cancel").click();
  await expect(page.getByTestId("tool-select")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a revolve form lists profiles and Escape exits the axis pick first", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await page.getByTestId("clear-document").click();
  await page.getByTestId("insert-gap-start").click();
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();
  await clickSketch(page, 15, 5);
  await page.getByTestId("profile-revolve").click();

  await expect(page.getByTestId("revolve-profiles")).toHaveText("1 selected");
  await expect(
    page.getByTestId("revolve-profile-list").locator(".selection-item"),
  ).toHaveCount(1);
  // A new draft opens on the model, so the row offers the model pick.
  await expect(page.getByTestId("revolve-select-profiles")).toHaveText("pick");

  await page.getByTestId("revolve-axis-pick").click();
  await expect(page.getByTestId("revolve-axis-pick")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The axis pick is a model point mode now; the axis row stays the readout.
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-axis-pick",
    "on",
  );
  await expect(page.getByTestId("draft-profile-done")).toBeVisible();

  // First Escape leaves the form in place and only exits the pick.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("revolve-popover")).toBeVisible();
  await expect(page.getByTestId("revolve-axis-pick")).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // The next Escape cancels the draft.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("revolve-popover")).toHaveCount(0);
  expect(errors).toEqual([]);
});
