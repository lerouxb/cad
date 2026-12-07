import { createDocument } from "../src/core/doc/create";
import { addCircle, addPolyline, addRectangle, addRegularPolygon, addSlot, emptySketch } from "../src/core/sketch/create";
import { expect } from "@playwright/test";
import { applyFeaturePreview, openCadFile, readyFeatureApply, test, testWithExample } from "./support/app";
import {
  volume,
  collectErrors,
} from "./support/app";
import {
  sketchPoint,
  clickSketch,
  dblclickSketch,
  dragSketch,
  lassoSketch,
  enterSketch,
  readProfileRect,
  settleSketch,
} from "./support/sketch";
import { waitForCameraSettled } from "./support/model";


testWithExample(null)("selects only the outside half of a slotted hexagon", async ({ app: page }) => {
  const radius = 11.8, edgeY = radius * Math.sqrt(3) / 2;
  const hex = addRegularPolygon(emptySketch(), { point: [0, 0] }, { point: [radius, 0] }, 6);
  const slot = addSlot(hex, { point: [0, -4.5] }, { point: [0, 5.3] }, 4);
  const sketch = addPolyline(slot, [{ point: [0, -edgeY] }, { point: [0, edgeY] }], false);
  await openCadFile(page, { name: "Slot section.cad", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(createDocument(sketch))) });
  await enterSketch(page);
  await expect(page.locator("[data-region-id]")).toHaveCount(4);
  await page.getByTestId("zoom-select").selectOption("100");
  await clickSketch(page, 6, 3);
  const selected = page.locator('[data-region-id][fill-opacity="0.55"]');
  await expect(selected).toHaveCount(1);
  expect(await selected.evaluate((path: SVGGeometryElement) => path.isPointInFill(new DOMPoint(1, 0)))).toBe(false);
  await page.getByTestId("profile-extrude").click();
  await applyFeaturePreview(page, "extrude-apply");
  const area = 0.75 * Math.sqrt(3) * radius ** 2 - (2 * 9.8 + 2 * Math.PI);
  await expect.poll(() => volume(page)).toBeCloseTo(area * 12, 1);
});

test("the sketch filter row limits what select can pick", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await expect(page.getByTestId("sketch-filter-all")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const filters = page
    .locator(".tool-options")
    .filter({ has: page.getByTestId("sketch-filter-all") });
  await expect(filters.locator(".tool-kicker")).toHaveAttribute(
    "title",
    "Everything can be picked",
  );
  await expect(filters).not.toContainText("picked");
  const selection = page.getByTestId("selection-panel");

  // Curves: a line midpoint selects the line.
  await page.getByTestId("sketch-filter-curves").click();
  await clickSketch(page, 0, -20);
  await expect(selection).toHaveAttribute("data-count", "1");
  await expect(selection).toContainText("Line");

  // Points: the same click is ignored, then a point selects.
  await page.getByTestId("sketch-filter-points").click();
  await clickSketch(page, 0, -20);
  await expect(selection).toHaveCount(0);
  await clickSketch(page, 30, -20);
  await expect(selection).toHaveAttribute("data-count", "1");
  await expect(selection).toContainText("Point");

  // Dimensions: the label is editable; other filters leave it inert.
  await page.getByTestId("sketch-filter-dimensions").click();
  await page.locator("[data-dimension-id]").first().dblclick();
  await expect(page.getByTestId("dimension-input")).toBeVisible();
  await page.keyboard.press("Escape");

  // The row is contextual: a tool without options collapses it.
  await page.getByTestId("tool-line").click();
  await expect(page.getByTestId("sketch-filter-all")).toHaveCount(0);
  await page.getByTestId("tool-select").click();
  await expect(page.getByTestId("sketch-filter-all")).toBeVisible();
  expect(errors).toEqual([]);
});


test("selects, multi-selects, and deletes sketch geometry", async ({ app: page }) => {
  const errors = collectErrors(page);

  const stats = page.getByTestId("mesh-stats");
  await expect(stats).toBeVisible();
  const initialVolume = await volume(page);
  expect(initialVolume).toBeGreaterThan(0);

  await enterSketch(page);
  const panel = page.getByTestId("selection-panel");

  // The demo's bottom edge runs from (-30, -20) to (30, -20).
  await clickSketch(page, 0, -20);
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Line");
  await expect(panel).toContainText("60 mm");

  await page.keyboard.press("Delete");
  await expect(panel).toHaveCount(0);
  // The hole circle is still a closed region, so deleting the plate's edges
  // leaves only the circle as a profile.
  await expect(page.locator("[data-region-id]")).toHaveCount(1);

  await page.keyboard.press("Control+z");
  await expect(page.locator("[data-region-id]")).toHaveCount(2);

  // Shift-click adds the right edge to the selection.
  await clickSketch(page, 0, -20);
  await page.keyboard.down("Shift");
  await clickSketch(page, 30, 0);
  await page.keyboard.up("Shift");
  await expect(panel).toHaveAttribute("data-count", "2");
  await expect(panel).toContainText("2 selected");

  // The leader still points to the first edge after adding the second and zooming.
  const dot = page.locator('[data-leader="sketch"] circle');
  await page.getByTestId("zoom-select").selectOption("50");
  const midpoint = await sketchPoint(page, 0, -20);
  await expect.poll(async () => Math.hypot(
    Number(await dot.getAttribute("cx")) - midpoint.x,
    Number(await dot.getAttribute("cy")) - midpoint.y,
  )).toBeLessThan(1);

  await page.getByTestId("delete-selection").click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("[data-region-id]")).toHaveCount(1);

  await page.keyboard.press("Control+z");
  await expect(page.locator("[data-region-id]")).toHaveCount(2);
  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeCloseTo(initialVolume, -1);

  expect(errors).toEqual([]);
});


test("creates, edits and deletes parametric dimensions", async ({ emptySketch: page }) => {
  const errors = collectErrors(page);
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-40, -30], [40, 30]);
  await page.keyboard.press("Escape");

  const before = await readProfileRect(page);
  const height = before.maxY - before.minY;
  const width = before.maxX - before.minX;
  expect(width * height * 12).toBeGreaterThan(0);
  await expect(page.getByTestId("dof")).toContainText("4 DOF");

  await page.getByTestId("tool-select").click();
  // Pick the two parallel side walls away from their midpoint constraint badges.
  await clickSketch(page, before.minX, before.minY + height * 0.25);
  await page.keyboard.down("Shift");
  await clickSketch(page, before.maxX, before.minY + height * 0.25);
  await page.keyboard.up("Shift");
  await page.getByTestId("tool-dimension").click();
  await expect(page.getByTestId("reference-toggle")).toBeVisible();
  await clickSketch(page, (before.minX + before.maxX) / 2 + 10, before.minY + 14);

  const widthLabel = page
    .locator("[data-dimension-id]")
    .filter({ hasText: String(Math.round(width)) });
  await expect(widthLabel).toBeVisible();
  await expect(page.getByTestId("dof")).toContainText("3 DOF");

  await widthLabel.dblclick();
  await page.getByTestId("dimension-input").fill("100");
  await page.getByTestId("dimension-input").press("Enter");

  const resized = await readProfileRect(page);
  expect(resized.maxX - resized.minX).toBeCloseTo(100, 0);
  expect(resized.maxY - resized.minY).toBeCloseTo(height, 0);

  // The other wall pair can report a reference gap without constraining it.
  await clickSketch(page, resized.minX + 25, resized.minY);
  await page.keyboard.down("Shift");
  await clickSketch(page, resized.minX + 25, resized.maxY);
  await page.keyboard.up("Shift");
  await page.getByTestId("tool-dimension").click();
  await expect(page.getByTestId("reference-toggle")).toBeVisible();
  await page.getByTestId("reference-toggle").click();
  await clickSketch(page, resized.maxX + 14, (resized.minY + resized.maxY) / 2 + 10);
  await expect(page.getByTestId("dof")).toContainText("3 DOF");
  await expect(page.locator("[data-dimension-id]")).toHaveCount(2);

  // Deleting the driving dimension frees the width again.
  await page.locator("[data-dimension-id]").filter({ hasText: "100" }).dblclick();
  await page.getByTestId("dimension-delete").click();
  await expect(page.getByTestId("dof")).toContainText("4 DOF");
  await expect(page.locator("[data-dimension-id]")).toHaveCount(1);

  expect(errors).toEqual([]);
});


test("double-clicking a dimension in a multi-selection makes it sole", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  const dimensions = page.locator("[data-dimension-id]");
  await expect(dimensions).toHaveCount(3);
  const width = dimensions.filter({ hasText: /^60$/ });
  const height = dimensions.filter({ hasText: /^40$/ });
  await width.click();
  await page.keyboard.down("Shift");
  await height.click();
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-panel")).toHaveAttribute(
    "data-count",
    "2",
  );

  // The edit target is the subject: opening the inline editor collapses the
  // pair to the one dimension (SELECTION O3) instead of editing inside a set.
  await width.dblclick();
  await expect(page.getByTestId("dimension-input")).toBeVisible();
  await expect(page.getByTestId("selection-panel")).toHaveAttribute(
    "data-count",
    "1",
  );
  await expect(page.locator("[data-selection-id]")).toHaveCount(1);
  await expect(page.locator("[data-selection-id]")).toHaveAttribute(
    "data-selection-id",
    "dim-width",
  );

  await page.getByTestId("dimension-input").press("Escape");
  await expect(page.getByTestId("dimension-input")).toHaveCount(0);
  expect(errors).toEqual([]);
});


test("commits a dimension kind change with Enter and locks reference values", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  const width = page
    .locator("[data-dimension-id]")
    .filter({ hasText: /^60$/ })
    .first();
  await expect(width).toBeVisible();
  await width.dblclick();
  await expect(page.getByTestId("dimension-kind-driving")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByTestId("dimension-kind-reference").click();
  await expect(page.getByTestId("dimension-kind-reference")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // There is no apply button. Enter commits; an outside click cancels (D4).
  await page.keyboard.press("Enter");
  const reference = page
    .locator("[data-dimension-id]")
    .filter({ hasText: "(60)" });
  await expect(reference).toHaveCount(1);
  await expect(page.getByTestId("dof")).toContainText("1 DOF");

  // A reference value is a measurement, not an editable field.
  await reference.dblclick();
  await expect(page.getByTestId("dimension-kind-reference")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("dimension-readout")).toHaveText("(60)");
  await expect(page.getByTestId("dimension-input")).toHaveCount(0);
  await page.getByTestId("dimension-kind-driving").click();
  await page.keyboard.press("Enter");
  await expect(
    page.locator("[data-dimension-id]").filter({ hasText: /^60$/ }),
  ).toHaveCount(1);
  await expect(page.getByTestId("dof")).toContainText("Fully constrained");

  expect(errors).toEqual([]);
});


test("a reference readout formats the same measurement as its label", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  // A length just under a display boundary: 56.2499 reads 56.2, while rounding
  // it to "56.25" first and then to one decimal would read 56.3.
  await page.getByTestId("tool-line").click();
  await clickSketch(page, -28, 0);
  await clickSketch(page, 0, 0);
  await page.keyboard.press("Enter");
  await page.getByTestId("tool-select").click();
  // 75 % along the line, away from the H badge on its midpoint.
  await clickSketch(page, -7, 0);
  await page.getByTestId("tool-dimension").click();
  await clickSketch(page, -14, 14);

  const label = page.locator("[data-dimension-id]").first();
  await expect(label).toBeVisible();
  await label.dblclick();
  await page.getByTestId("dimension-input").fill("56.2499");
  await page.getByTestId("dimension-input").press("Enter");
  const driving = page
    .locator("[data-dimension-id]")
    .filter({ hasText: /^56\.2$/ });
  await expect(driving).toHaveCount(1);

  // The editor seeds its driving field at two decimals, but the reference
  // readout is a display of the measurement and must match the label exactly.
  // It used to re-round the seeded "56.25" and show (56.3) next to a 56.2
  // label.
  await driving.dblclick();
  await expect(page.getByTestId("dimension-input")).toHaveValue("56.25");
  await page.getByTestId("dimension-kind-reference").click();
  await expect(page.getByTestId("dimension-readout")).toHaveText("(56.2)");
  await expect(page.getByTestId("dimension-input")).toHaveCount(0);

  // Escape leaves the driving dimension (and the geometry) untouched.
  await page.keyboard.press("Escape");
  await expect(driving).toHaveCount(1);
  expect(errors).toEqual([]);
});


test("applies constraints and construction from the floating bar", async ({ emptySketch: page }) => {
  const errors = collectErrors(page);
  await page.getByTestId("tool-line").click();

  // Two separate, deliberately non-axis-aligned lines (8 DOF total).
  await clickSketch(page, -40, -25);
  await dblclickSketch(page, 40, -15);
  await clickSketch(page, -40, 20);
  await dblclickSketch(page, 40, 10);
  await page.keyboard.press("Escape");

  await clickSketch(page, 0, -20);
  await page.keyboard.down("Shift");
  await clickSketch(page, 0, 15);
  await page.keyboard.up("Shift");

  await expect(page.getByTestId("selection-panel")).toHaveAttribute("data-count", "2");
  await expect(page.getByTestId("dof")).toContainText("8 DOF");

  await page.getByTestId("constraint-perpendicular").click();
  await expect(page.getByTestId("dof")).toContainText("7 DOF");
  // One constraint, one mark group (a right-angle square or a badge pair).
  await expect(page.locator('[data-constraint-type="perpendicular"]')).toHaveCount(1);

  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("dof")).toContainText("8 DOF");
  await expect(page.locator('[data-constraint-type="perpendicular"]')).toHaveCount(0);

  // Construction geometry: the same selection is still active.
  await page.getByTestId("toggle-construction").click();
  await expect(page.getByTestId("toggle-construction")).toContainText("Make normal");

  expect(errors).toEqual([]);
});


test("finishes an open line with Enter and cancels with Escape", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  await page.getByTestId("tool-line").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 30, 0);
  await page.keyboard.press("Enter");

  const lines = page.locator("line[data-geometry-id]");
  await expect(lines).toHaveCount(1);
  await expect(page.getByTestId("tool-line")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.keyboard.press("Enter");
  await expect(lines).toHaveCount(1);

  // A lone draft point is cancelled, not committed.
  await clickSketch(page, 0, 10);
  await page.keyboard.press("Escape");
  await expect(lines).toHaveCount(1);

  expect(errors).toEqual([]);
});


test("drags a line as a whole", async ({ emptySketch: page }) => {
  const errors = collectErrors(page);
  await page.getByTestId("tool-line").click();
  await clickSketch(page, -40, -20);
  await dblclickSketch(page, 40, 20);
  await page.keyboard.press("Escape");

  const readLine = () =>
    page.locator("[data-geometry-id]").evaluate((element) => ({
      x1: Number(element.getAttribute("x1")),
      y1: Number(element.getAttribute("y1")),
      x2: Number(element.getAttribute("x2")),
      y2: Number(element.getAttribute("y2")),
    }));

  const before = await readLine();
  await dragSketch(page, [0, 0], [20, 10]);
  const after = await readLine();

  expect(after.x1 - before.x1).toBeCloseTo(20, 0);
  expect(after.y1 - before.y1).toBeCloseTo(10, 0);
  expect(after.x2 - before.x2).toBeCloseTo(20, 0);
  expect(after.y2 - before.y2).toBeCloseTo(10, 0);

  expect(errors).toEqual([]);
});


test("draws a three-point arc and drags it", async ({ emptySketch: page }) => {
  const errors = collectErrors(page);
  await page.getByTestId("tool-arc").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 40, 10);
  await clickSketch(page, 20, 20);
  await page.keyboard.press("Escape");

  const path = page.locator("[data-geometry-id]");
  await expect(path).toHaveCount(1);
  const before = await path.getAttribute("d");
  expect(before).toContain("A");

  await dragSketch(page, [20, 20], [30, 25]);
  const after = await page.locator("[data-geometry-id]").getAttribute("d");
  expect(after).not.toBe(before);

  expect(errors).toEqual([]);
});


test("rounds a rectangle corner with a parametric fillet", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  await page.getByTestId("clear-sketch").click();
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-40, -30], [40, 30]);
  await page.keyboard.press("Escape");

  // Select the left and bottom edges away from their midpoint badges.
  await clickSketch(page, -40, -10);
  await page.keyboard.down("Shift");
  await clickSketch(page, -20, -30);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-panel")).toHaveAttribute("data-count", "2");

  await page.getByTestId("open-fillet").click();

  await expect(page.getByTestId("fillet-radius-slider")).toBeVisible();
  await page.getByTestId("fillet-radius").fill("10");
  await page.getByTestId("constraint-fillet").click();

  await expect(page.locator("[data-geometry-id]")).toHaveCount(5);
  await expect(page.locator('[data-constraint-type="tangent"]')).toHaveCount(2);

  await page.getByTestId("timeline-extrude").click();
  const cut = 10 * 10 - Math.PI * 10 * 10 / 4;
  await expect.poll(() => volume(page)).toBeCloseTo((80 * 60 - cut) * 12, -1);

  const roundedVolume = await volume(page);
  // Cut the opposite corner of the same outline. The existing extrusion must
  // follow the chamfer, including an edit to its driving setback dimension.
  await enterSketch(page);
  await clickSketch(page, 40, 12);
  await page.keyboard.down("Shift");
  await clickSketch(page, 20, 30);
  await page.keyboard.up("Shift");
  await page.getByRole("button", { name: "Chamfer…" }).click();
  const setback = page.getByLabel("Chamfer setback", { exact: true }).last();
  await setback.fill("100");
  await expect(page.getByTestId("constraint-fillet")).toBeDisabled();
  await setback.fill("10");
  await setback.press("Enter");
  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeLessThan(roundedVolume - 500);
  const chamferedVolume = await volume(page);
  // Mouse placement and a second solve can move an underconstrained rectangle
  // slightly. The right-triangle cut should remove approximately 600 mm³.
  expect(Math.abs(roundedVolume - chamferedVolume - 600)).toBeLessThan(25);
  await enterSketch(page);
  // Keep the label editable even where its text overlaps the chamfer endpoint's pick radius.
  const dimension = page.locator("[data-dimension-id]").filter({ hasText: /^10(?:\.0)?$/ });
  const endpoint = await sketchPoint(page, 30, 30);
  await dimension.hover();
  await page.mouse.down();
  await page.mouse.move(endpoint.x, endpoint.y, { steps: 4 });
  await page.mouse.up();
  await dimension.dblclick();
  await page.getByTestId("dimension-input").fill("8");
  await page.getByTestId("dimension-input").press("Enter");
  await page.getByTestId("timeline-extrude").click();
  await expect(page.getByTestId("timeline-extrude")).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).not.toBeCloseTo(chamferedVolume, -1);
  expect(errors).toEqual([]);
});


test("drives an angle dimension and a radius dimension", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  await page.getByTestId("clear-sketch").click();
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 0, 0);
  await dblclickSketch(page, 60, 0);
  await clickSketch(page, 0, 0);
  await dblclickSketch(page, 50, 30);
  await page.keyboard.press("Escape");

  await page.getByTestId("tool-select").click();
  await clickSketch(page, 45, 0);
  await page.keyboard.down("Shift");
  await clickSketch(page, 25, 15);
  await page.keyboard.up("Shift");
  await page.getByTestId("tool-dimension").click();
  await expect(page.getByTestId("reference-toggle")).toBeVisible();
  await clickSketch(page, 20, 45);

  const angleLabel = page.locator("[data-dimension-id]").filter({ hasText: "°" });
  await expect(angleLabel).toHaveCount(1);
  await angleLabel.dblclick();
  await expect(page.locator(".dim-editor .dim-unit")).toHaveText("°");
  await page.getByTestId("dimension-input").fill("45");
  await page.getByTestId("dimension-input").press("Enter");
  await expect(page.locator("[data-dimension-id]").filter({ hasText: "45°" })).toHaveCount(1);

  // Moving the label does not change the measurement.
  const box = await page.locator("[data-dimension-id]").first().boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 30, {
      steps: 6,
    });
    await page.mouse.up();
  }
  const movedBox = await page.locator("[data-dimension-id]").first().boundingBox();
  expect(movedBox).not.toBeNull();
  if (box && movedBox) {
    expect(
      Math.hypot(movedBox.x - box.x, movedBox.y - box.y),
    ).toBeGreaterThan(5);
  }
  await expect(page.locator("[data-dimension-id]").filter({ hasText: "45°" })).toHaveCount(1);

  // Radius dimensions display and edit the radius, not the diameter.
  await page.getByTestId("clear-sketch").click();
  await page.getByTestId("tool-circle").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 20, 0);
  await page.keyboard.press("Escape");

  await page.getByTestId("tool-select").click();
  await clickSketch(page, 20, 0);
  await page.getByTestId("dimension-radius").click();
  await expect(page.getByTestId("reference-toggle")).toBeVisible();
  await clickSketch(page, 40, 10);
  const radiusLabel = page.locator("[data-dimension-id]").filter({ hasText: "R" });
  await expect(radiusLabel).toHaveCount(1);
  await radiusLabel.dblclick();
  await page.getByTestId("dimension-input").fill("25");
  await page.getByTestId("dimension-input").press("Enter");
  await expect(page.locator("[data-dimension-id]").filter({ hasText: "R 25" })).toHaveCount(1);

  // Radius/diameter labels are draggable without changing the measurement.
  const radiusBox = await radiusLabel.boundingBox();
  expect(radiusBox).not.toBeNull();
  if (radiusBox) {
    await page.mouse.move(
      radiusBox.x + radiusBox.width / 2,
      radiusBox.y + radiusBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      radiusBox.x + radiusBox.width / 2 - 30,
      radiusBox.y + radiusBox.height / 2 + 20,
      { steps: 6 },
    );
    await page.mouse.up();
  }
  const movedRadius = await radiusLabel.boundingBox();
  expect(movedRadius).not.toBeNull();
  if (radiusBox && movedRadius) {
    expect(
      Math.hypot(movedRadius.x - radiusBox.x, movedRadius.y - radiusBox.y),
    ).toBeGreaterThan(5);
  }
  await expect(page.locator("[data-dimension-id]").filter({ hasText: "R 25" })).toHaveCount(1);

  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeCloseTo(Math.PI * 25 * 25 * 12, -1);

  expect(errors).toEqual([]);
});


test("drags dimension labels along a line and by radial distance", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  // A linear label can move toward either endpoint, not only sideways.
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 0, 0);
  await dblclickSketch(page, 60, 0);
  await page.keyboard.press("Escape");

  await page.getByTestId("tool-select").click();
  await clickSketch(page, 45, 0);
  await page.getByTestId("tool-dimension").click();
  await expect(page.getByTestId("reference-toggle")).toBeVisible();
  await clickSketch(page, 30, 15);

  const lengthLabel = page
    .locator("[data-dimension-id]")
    .filter({ hasText: "60" });
  await expect(lengthLabel).toHaveCount(1);
  const before = await lengthLabel.boundingBox();
  if (!before) throw new Error("Could not locate the length label");
  await page.mouse.move(
    before.x + before.width / 2,
    before.y + before.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    before.x + before.width / 2 + 60,
    before.y + before.height / 2,
    { steps: 8 },
  );
  await page.mouse.up();
  const after = await lengthLabel.boundingBox();
  if (!after) throw new Error("Could not locate the moved length label");
  expect(after.x).toBeGreaterThan(before.x + 10);
  await expect(lengthLabel).toHaveCount(1);

  // A radial label can move outward along its leader, not only around the arc.
  await page.getByTestId("clear-sketch").click();
  await page.getByTestId("tool-circle").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 20, 0);
  await page.keyboard.press("Escape");

  await page.getByTestId("tool-select").click();
  await clickSketch(page, 20, 0);
  await page.getByTestId("dimension-radius").click();
  await expect(page.getByTestId("reference-toggle")).toBeVisible();
  await clickSketch(page, 40, 10);

  const radiusLabel = page.locator("[data-dimension-id]").filter({ hasText: "R" });
  await expect(radiusLabel).toHaveCount(1);
  const center = await sketchPoint(page, 0, 0);
  const radiusBefore = await radiusLabel.boundingBox();
  if (!radiusBefore) throw new Error("Could not locate the radius label");
  const distanceBefore = Math.hypot(
    radiusBefore.x + radiusBefore.width / 2 - center.x,
    radiusBefore.y + radiusBefore.height / 2 - center.y,
  );
  await page.mouse.move(
    radiusBefore.x + radiusBefore.width / 2,
    radiusBefore.y + radiusBefore.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    radiusBefore.x + radiusBefore.width / 2 + 80,
    radiusBefore.y + radiusBefore.height / 2,
    { steps: 8 },
  );
  await page.mouse.up();
  const radiusAfter = await radiusLabel.boundingBox();
  if (!radiusAfter) throw new Error("Could not locate the moved radius label");
  const distanceAfter = Math.hypot(
    radiusAfter.x + radiusAfter.width / 2 - center.x,
    radiusAfter.y + radiusAfter.height / 2 - center.y,
  );
  expect(distanceAfter).toBeGreaterThan(distanceBefore + 10);
  await expect(radiusLabel).toHaveCount(1);

  expect(errors).toEqual([]);
});


test("snaps a line to existing sketch edges, not just the grid", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  // Start just inside the plate's left edge and finish just inside the right
  // edge. The Y positions are deliberately off the 5 mm grid.
  await page.getByTestId("tool-line").click();
  await clickSketch(page, -29.5, -6.7);
  await clickSketch(page, 29.5, 6.7);
  await page.keyboard.press("Enter");

  const read = () =>
    page.evaluate(async () => {
    const doc = JSON.parse((await window.readSavedCad())!);
    const sketch = doc.features[0].sketch;
    const points = sketch.points.filter(
      (point: { y: number }) =>
        Math.abs(point.y + 6.7) < 0.6 || Math.abs(point.y - 6.7) < 0.6,
    );
    const constraints = sketch.constraints.filter(
      (constraint: { type: string; point?: string }) =>
        constraint.type === "pointOnLine" &&
        points.some((point: { id: string }) => point.id === constraint.point),
    );
    return {
      points: points.map((point: { x: number; y: number }) => ({
        x: point.x,
        y: point.y,
      })),
      constraints: constraints.length,
    };
    });

  await expect.poll(async () => (await read()).points.length).toBe(2);
  const result = await read();
  expect(result.constraints).toBe(2);
  const sorted = [...result.points].sort((a, b) => a.x - b.x);
  expect(sorted[0]!.x).toBeCloseTo(-30, 2);
  expect(sorted[0]!.y).toBeCloseTo(-6.7, 1);
  expect(sorted[1]!.x).toBeCloseTo(30, 2);
  expect(sorted[1]!.y).toBeCloseTo(6.7, 1);
  expect(errors).toEqual([]);
});


test("dragging a snapped line leaves its support box alone", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-20, -10], [20, 10]);
  await page.keyboard.press("Escape");

  // A line snapped from the top edge to the right edge.
  await page.getByTestId("tool-line").click();
  await clickSketch(page, -5, 10.5);
  await clickSketch(page, 19.5, 3);
  await page.keyboard.press("Enter");
  await page.getByTestId("tool-select").click();

  const read = () =>
    page.evaluate(async () => {
      const doc = JSON.parse((await window.readSavedCad())!);
      const sketch = doc.features[0].sketch;
      return sketch.points.map((point: { id: string; x: number; y: number }) => ({
        id: point.id,
        x: point.x,
        y: point.y,
      }));
    });

  type Point = { id: string; x: number; y: number };
  await expect.poll(async () => (await read()).length).toBe(6);
  const before = (await read()) as Point[];
  // The rectangle creates its four corners first; the snapped line follows.
  const box = before.slice(0, 4);
  const line = before.slice(4);
  expect(line).toHaveLength(2);
  const midX = (line[0]!.x + line[1]!.x) / 2;
  const midY = (line[0]!.y + line[1]!.y) / 2;

  await dragSketch(page, [midX, midY], [midX + 5, midY]);

  await expect
    .poll(async () => {
      const after = (await read()) as Point[];
      return box.every((corner) => {
        const moved = after.find((point) => point.id === corner.id);
        return (
          moved !== undefined &&
          Math.hypot(moved.x - corner.x, moved.y - corner.y) < 0.02
        );
      });
    })
    .toBe(true);

  const lineAfter = ((await read()) as Point[]).filter((point) =>
    line.some((end) => end.id === point.id),
  );
  // The snapped endpoints slid along the box edges instead of resizing it.
  expect(lineAfter.some((point) => Math.abs(point.y - 10) < 0.05)).toBe(true);
  expect(lineAfter.some((point) => Math.abs(point.x - 20) < 0.05)).toBe(true);
  const slope = (points: Point[]) =>
    (points[1]!.y - points[0]!.y) / (points[1]!.x - points[0]!.x);
  expect(slope(lineAfter)).toBeCloseTo(slope(line), 1);

  // The same support-freeze rule applies to a single endpoint drag.
  const top = lineAfter.find((point) => Math.abs(point.y - 10) < 0.05)!;
  await dragSketch(page, [top.x, top.y], [top.x + 3, top.y]);
  await expect
    .poll(async () => {
      const after = (await read()) as Point[];
      return box.every((corner) => {
        const moved = after.find((point) => point.id === corner.id);
        return (
          moved !== undefined &&
          Math.hypot(moved.x - corner.x, moved.y - corner.y) < 0.02
        );
      });
    })
    .toBe(true);
  await expect
    .poll(async () => {
      const endpoint = ((await read()) as Point[]).find(
        (point) => point.id === top.id,
      );
      return endpoint?.x ?? Number.NEGATIVE_INFINITY;
    })
    .toBeGreaterThan(top.x + 1);
  const draggedEndpoint = ((await read()) as Point[]).find(
    (point) => point.id === top.id,
  )!;
  expect(draggedEndpoint.y).toBeCloseTo(10, 1);
  expect(errors).toEqual([]);
});


test("snaps to a line crossing and constrains both lines", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  // Two crossing lines, then a third line starting at their intersection.
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 20, 20);
  await page.keyboard.press("Enter");
  await clickSketch(page, 0, 20);
  await clickSketch(page, 20, 0);
  await page.keyboard.press("Enter");
  await clickSketch(page, 10, 10);
  await clickSketch(page, 30, 10);
  await page.keyboard.press("Enter");

  const read = () =>
    page.evaluate(async () => {
      const doc = JSON.parse((await window.readSavedCad())!);
      const sketch = doc.features[0].sketch;
      const start = sketch.points.find(
        (point: { x: number; y: number }) =>
          Math.hypot(point.x - 10, point.y - 10) < 0.2,
      );
      if (!start) return null;
      const constraints = sketch.constraints.filter(
        (constraint: { type: string; point?: string }) =>
          constraint.type === "pointOnLine" && constraint.point === start.id,
      );
      return {
        start: { x: start.x, y: start.y },
        lines: [...new Set(constraints.map((c: { line: string }) => c.line))],
      };
    });

  await expect.poll(async () => (await read())?.lines.length ?? 0).toBe(2);
  const result = await read();
  expect(result).not.toBeNull();
  expect(result!.start.x).toBeCloseTo(10, 1);
  expect(result!.start.y).toBeCloseTo(10, 1);
  expect(result!.lines).toHaveLength(2);
  expect(errors).toEqual([]);
});


test("makes two opposite edges symmetric about a centreline", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  // An off-centre rectangle and an anchored centreline through the origin.
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-20, -10], [10, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 0, 20);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();

  // Two opposite vertical edges, then the centreline last.
  await clickSketch(page, -20, 5);
  await page.keyboard.down("Shift");
  await clickSketch(page, 10, 5);
  await clickSketch(page, 0, 15);
  await page.keyboard.up("Shift");

  const chip = page.getByTestId("constraint-symmetric");
  await expect(chip).toBeVisible();
  await chip.click();

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const doc = JSON.parse((await window.readSavedCad())!);
        const sketch = doc.features.find(
          (feature: { type: string }) => feature.type === "sketch",
        );
        return sketch.sketch.constraints.filter(
          (constraint: { type: string }) => constraint.type === "symmetric",
        ).length;
      }),
    )
    .toBe(2);

  const midpoints = await page.evaluate(async () => {
    const doc = JSON.parse((await window.readSavedCad())!);
    const sketch = doc.features.find(
      (feature: { type: string }) => feature.type === "sketch",
    );
    const points = new Map(
      sketch.sketch.points.map((point: { id: string }) => [point.id, point]),
    );
    return sketch.sketch.constraints
      .filter((constraint: { type: string }) => constraint.type === "symmetric")
      .map((constraint: { a: string; b: string }) => {
        const a = points.get(constraint.a) as { x: number; y: number };
        const b = points.get(constraint.b) as { x: number; y: number };
        return { midX: (a.x + b.x) / 2, dy: a.y - b.y };
      });
  });
  expect(midpoints).toHaveLength(2);
  for (const pair of midpoints) {
    expect(pair.midX).toBeCloseTo(0, 2);
    expect(pair.dy).toBeCloseTo(0, 2);
  }
  expect(errors).toEqual([]);
});


test("removes an applied constraint from the line selection", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  // A free line, clear of the demo geometry and the axes.
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 2, -10);
  await clickSketch(page, 27, -15);
  await page.keyboard.press("Enter");
  await page.getByTestId("tool-select").click();
  await clickSketch(page, 14.5, -12.5);

  const chip = page.getByTestId("constraint-horizontal");
  await expect(chip).not.toHaveClass(/is-on/);
  await chip.click();
  await expect(chip).toHaveClass(/is-on/);
  await chip.click();
  await expect(chip).not.toHaveClass(/is-on/);
  expect(errors).toEqual([]);
});


test("clears a conflict when a conflicting constraint is released", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("tool-select").click();
  // The right edge, clear of the X axis and the corner points.
  await clickSketch(page, 30, -10);

  const horizontal = page.getByTestId("constraint-horizontal");
  await horizontal.click();
  await expect(page.getByTestId("dof")).toContainText("Conflicting constraints");
  await expect(horizontal).toHaveClass(/is-on/);
  await horizontal.click();
  await expect(page.getByTestId("dof")).not.toContainText("Conflicting constraints");
  await expect(horizontal).not.toHaveClass(/is-on/);
  expect(errors).toEqual([]);
});


test("clicking outside a selection clears it before selecting a profile", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("tool-select").click();

  await clickSketch(page, 0, 20);
  await expect(page.getByTestId("selection-panel")).toHaveCount(1);

  // A filled region is outside the selected line: the first click deselects
  // the line and selects the profile family; it does not start a feature.
  await clickSketch(page, 20, -10);
  await expect(page.getByTestId("selection-panel")).toHaveCount(0);
  await expect(page.getByTestId("profile-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-draft-popover")).toHaveCount(0);

  // The profile's feature chip starts the draft with that region.
  await page.getByTestId("profile-extrude").click();
  await expect(page.getByTestId("extrude-draft-popover")).toHaveCount(1);

  // An empty model pick is a no-op and keeps the selected profile; Delete is
  // the explicit clear. Only the footer cancel leaves the operation.
  await clickSketch(page, 40, 10);
  await expect(page.getByTestId("extrude-draft-popover")).toHaveCount(1);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await readyFeatureApply(page, "extrude-apply");
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("extrude-apply")).toBeDisabled();
  await page.getByTestId("extrude-cancel").click();
  await expect(page.getByTestId("extrude-draft-popover")).toHaveCount(0);
  await expect(page.getByTestId("tool-select")).toBeVisible();

  expect(errors).toEqual([]);
});


test("filleting the demo's diagonal corner keeps the diagonal and symmetry anchors", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);

  // The demo is centred on the origin. Filleting its bottom-left corner is the
  // interesting case: the construction diagonal and two symmetry anchors use
  // that point.
  await clickSketch(page, 0, -20);
  await page.keyboard.down("Shift");
  await clickSketch(page, -30, 0);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-panel")).toHaveAttribute("data-count", "2");

  await page.getByTestId("open-fillet").click();

  await page.getByTestId("fillet-radius").fill("5");
  await page.getByTestId("constraint-fillet").click();

  // The old corner stays as a construction intersection, so no re-anchor
  // prompt is needed and the demo remains fully constrained.
  await expect(page.getByTestId("dof")).toContainText("Fully constrained");

  const diagonal = page.locator('[data-geometry-id="diagonal"]');
  await expect(diagonal).toHaveCount(1);
  const ends = await diagonal.evaluate((element) => [
    [Number(element.getAttribute("x1")), Number(element.getAttribute("y1"))],
    [Number(element.getAttribute("x2")), Number(element.getAttribute("y2"))],
  ]);
  expect(
    ends.some(
      ([x, y]) =>
        Math.abs(x! + 30) < 1e-6 && Math.abs(y! + 20) < 1e-6,
    ),
  ).toBe(true);

  expect(errors).toEqual([]);
});


test("edits a point's x/y to exact values", async ({ emptySketch: page }) => {
  const errors = collectErrors(page);

  await page.getByTestId("tool-line").click();
  await clickSketch(page, -40, -20);
  await dblclickSketch(page, 40, 20);
  await page.keyboard.press("Escape");

  await clickSketch(page, 40, 20);
  const coordinates = page.getByTestId("point-position");
  await expect(coordinates).toBeVisible();
  const editorClearance = () => coordinates.evaluate(editor => {
    const fields = editor.getBoundingClientRect();
    const dialog = document.querySelector('[data-testid="selection-panel"]')!.getBoundingClientRect();
    return Math.max(dialog.left - fields.right, fields.left - dialog.right,
      dialog.top - fields.bottom, fields.top - dialog.bottom);
  });
  await expect.poll(editorClearance).toBeGreaterThanOrEqual(5);
  await page.getByTestId("zoom-select").selectOption("50");
  const viewport = page.viewportSize()!;
  try {
    await page.setViewportSize({ width: 440, height: viewport.height });
    await settleSketch(page);
    await expect.poll(editorClearance).toBeGreaterThanOrEqual(5);
    await page.getByTestId("point-x").click();
    await page.getByTestId("point-x").fill("60");
    await page.getByTestId("point-y").click();
    await page.getByTestId("point-y").fill("30");
    await page.getByTestId("point-y").press("Enter");
  } finally {
    await page.setViewportSize(viewport);
  }

  const ends = await page.locator("[data-geometry-id]").evaluate((element) => [
    [
      Number(element.getAttribute("x1")),
      Number(element.getAttribute("y1")),
    ],
    [
      Number(element.getAttribute("x2")),
      Number(element.getAttribute("y2")),
    ],
  ]);
  expect(ends).toEqual(
    expect.arrayContaining([
      [60, 30],
      [-40, -20],
    ]),
  );
  expect(errors).toEqual([]);
});


test("places, selects and undoes standalone sketch points", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  await page.getByTestId("tool-point").click();
  await clickSketch(page, 10, 10);
  await clickSketch(page, 40, 30);
  await expect(page.locator('[data-standalone="true"]')).toHaveCount(2);

  await page.getByTestId("tool-select").click();
  await clickSketch(page, 10, 10);
  await expect(page.getByTestId("selection-panel")).toContainText("Point");
  await expect(page.getByTestId("point-position")).toBeVisible();

  await page.getByTestId("undo").click();
  await expect(page.locator('[data-standalone="true"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});


test("uses an adaptive or free-form sketch grid", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-sketch-overlay",
    "off",
  );

  const grid = page.getByTestId("grid-step");
  const autoStep = Number(await grid.inputValue());
  expect(autoStep).toBeGreaterThan(0);
  await expect(page.getByTestId("grid-scale")).toBeVisible();
  await expect(page.getByTestId("grid-scale")).not.toContainText("mm");

  await grid.fill("5");
  await expect(grid).toHaveValue("5");
  await page.getByTestId("grid-auto").click();

  const snap = page.getByTestId("snap-toggle");
  await expect(snap).toContainText("snap on");
  await snap.click();
  await expect(snap).toContainText("snap off");

  // A large zoom-out resolves a new adaptive step and keeps the input valid.
  await page.mouse.move(720, 420);
  await page.mouse.wheel(0, 600);
  await expect
    .poll(async () => Number(await grid.inputValue()))
    .toBeGreaterThan(0);

  const canvas = page.locator("svg.sketch-canvas");
  const fitted = await canvas.getAttribute("viewBox");
  await page.getByTestId("zoom-select").selectOption("200");
  await expect.poll(async () => canvas.getAttribute("viewBox")).not.toBe(fitted);
  await page.getByTestId("zoom-select").selectOption("fit");
  expect(errors).toEqual([]);
});


test("reports live zoom and has no dead view labels", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  const zoom = page.getByTestId("zoom-select");
  await expect(page.getByText("front ortho")).toHaveCount(0);

  await page.mouse.move(720, 420);
  await page.mouse.wheel(0, 600);
  await expect
    .poll(async () => Number(await zoom.inputValue()))
    .toBeLessThan(100);
  await expect(zoom).not.toHaveValue("fit");

  await zoom.selectOption("200");
  await expect(zoom).toHaveValue("200");
  await zoom.selectOption("fit");
  await expect(zoom).toHaveValue("100");
  expect(errors).toEqual([]);
});


test("a live line draft owns Enter even when a control kept focus", async ({
  emptySketch: page,
}) => {
  await page.getByTestId("tool-line").click();

  // Draw a two-point segment, then put focus on a control that has a native
  // Enter action. The draft must commit; the control must not fire.
  await clickSketch(page, -30, 0);
  await clickSketch(page, 0, 0);
  await page.getByTestId("clear-sketch").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-geometry-id]")).toHaveCount(1);
  await expect(page.getByTestId("tool-line")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await clickSketch(page, 10, 10);
  await clickSketch(page, 40, 10);
  await page.getByTestId("tool-line").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-geometry-id]")).toHaveCount(2);
});


test("uses the fixed origin and X axis as references", async ({ emptySketch: page }) => {
  const errors = collectErrors(page);

  await page.getByTestId("tool-line").click();
  await clickSketch(page, 10, 10);
  await dblclickSketch(page, 50, 10);
  await page.keyboard.press("Escape");

  // Coincident with the origin.
  await clickSketch(page, 10, 10);
  await page.keyboard.down("Shift");
  await clickSketch(page, 0, 0);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-panel")).toHaveAttribute("data-count", "2");
  await expect(page.getByTestId("selection-panel")).toContainText("Origin");
  // These same two points can instead share only one coordinate.
  await expect(page.getByTestId("constraint-horizontal")).toBeEnabled();
  await page.getByTestId("constraint-vertical").click();
  await expect(page.locator('[data-constraint-type="vertical"]')).not.toHaveCount(0);
  await page.getByTestId("undo").click();
  await page.keyboard.press("Escape");
  await clickSketch(page, 10, 10);
  await page.keyboard.down("Shift");
  await clickSketch(page, 0, 0);
  await page.keyboard.up("Shift");
  await page.getByTestId("constraint-coincident").click();

  const afterOrigin = await page.locator("[data-geometry-id]").evaluate((element) => [
    [Number(element.getAttribute("x1")), Number(element.getAttribute("y1"))],
    [Number(element.getAttribute("x2")), Number(element.getAttribute("y2"))],
  ]);
  expect(
    afterOrigin.some(([x, y]) => Math.abs(x!) < 1e-6 && Math.abs(y!) < 1e-6),
  ).toBe(true);

  // Constrain the other endpoint to the X axis. Start from a clean sketch:
  // undoing only the coincidence would leave the first line behind.
  await page.getByTestId("clear-sketch").click();
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 10, 10);
  await dblclickSketch(page, 50, 10);
  await page.keyboard.press("Escape");
  await clickSketch(page, 10, 10);
  await page.keyboard.down("Shift");
  await clickSketch(page, 30, 0);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-panel")).toContainText("X axis");
  await page.getByTestId("constraint-pointOnLine").click();

  const afterAxis = await page.locator("[data-geometry-id]").evaluate((element) => [
    [Number(element.getAttribute("x1")), Number(element.getAttribute("y1"))],
    [Number(element.getAttribute("x2")), Number(element.getAttribute("y2"))],
  ]);
  expect(afterAxis.every(([, y]) => Math.abs(y!) < 1e-6)).toBe(true);

  expect(errors).toEqual([]);
});


test("deleting a mixed selection reports the skipped references", async ({
  emptySketch: page,
}) => {
  const errors = collectErrors(page);

  await page.getByTestId("tool-line").click();
  await clickSketch(page, 10, 10);
  await dblclickSketch(page, 50, 10);
  await page.keyboard.press("Escape");

  await clickSketch(page, 20, 10);
  await page.keyboard.down("Shift");
  await clickSketch(page, 0, 0);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-panel")).toContainText("Origin");

  // SELECTION O9: the user object goes, the fixed reference stays, and the
  // status line says what was skipped.
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("delete-notice")).toContainText(
    "1 user object · 1 reference skipped",
  );
  await expect(page.locator("[data-geometry-id]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Enter during IME composition does not commit an inline editor", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  const width = page
    .locator("[data-dimension-id]")
    .filter({ hasText: /^60$/ });
  await width.first().dblclick();
  await expect(page.getByTestId("dimension-input")).toBeVisible();

  // MODES §7: the Enter that confirms a composition belongs to the input
  // method; it must not close the editor or commit the value.
  await page.evaluate(() => {
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(page.getByTestId("dimension-input")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("dimension-input")).toHaveCount(0);

  await page.getByTestId("clear-sketch").click();
  await page.getByTestId("tool-line").click();
  await clickSketch(page, -40, -20);
  await dblclickSketch(page, 40, 20);
  await page.keyboard.press("Escape");
  await clickSketch(page, 40, 20);
  await expect(page.getByTestId("point-position")).toBeVisible();
  await page.getByTestId("point-x").fill("60");
  await page.getByTestId("point-x").dispatchEvent("keydown", {
    key: "Enter",
    isComposing: true,
  });
  await expect(page.getByTestId("point-position")).toBeVisible();
  const end = await page.locator("[data-geometry-id]").evaluate((element) => [
    Number(element.getAttribute("x2")),
    Number(element.getAttribute("y2")),
  ]);
  expect(end).toEqual([40, 20]);
  await page.getByTestId("point-x").press("Enter");
  await expect
    .poll(async () =>
      page.locator("[data-geometry-id]").evaluate((element) => [
        Number(element.getAttribute("x2")),
        Number(element.getAttribute("y2")),
      ]),
    )
    .toEqual([60, 20]);

  expect(errors).toEqual([]);
});

test("box-selects profile regions", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("clear-sketch").click();

  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-40, -20], [-10, 20]);
  await dragSketch(page, [10, -20], [40, 20]);
  await page.keyboard.press("Escape");

  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("popover-select-profiles").click();
  // The box is an axis-aligned screen box; look normal so the projected
  // sketch rectangle is not skewed by the oblique drafting view.
  await page.getByTestId("draft-look-at-sketch").click();
  await waitForCameraSettled(page);
  await page.getByTestId("model-tool-box").click();
  await dragSketch(page, [-45, -25], [45, 25]);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("2 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(2 * 30 * 40 * 12, -1);

  // Replacing the selection with a box around one profile.
  await page.getByTestId("model-tool-box").click();
  await dragSketch(page, [-45, -25], [-9, 25]);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(30 * 40 * 12, -1);
  expect(errors).toEqual([]);
});


test("lasso-selects profile regions", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("clear-sketch").click();

  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-40, -20], [-10, 20]);
  await dragSketch(page, [10, -20], [40, 20]);
  await page.keyboard.press("Escape");

  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("popover-select-profiles").click();
  await page.getByTestId("model-tool-lasso").click();
  await lassoSketch(page, [
    [-50, -30],
    [50, -30],
    [50, 30],
    [-50, 30],
  ]);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("2 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(2 * 30 * 40 * 12, -1);

  // A lasso that only touches the right profile's top-right corner selects it.
  await page.getByTestId("model-tool-lasso").click();
  await lassoSketch(page, [
    [35, 15],
    [45, 15],
    [45, 25],
    [35, 25],
  ]);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(30 * 40 * 12, -1);

  // An empty lasso is a no-op; it must not fall back to the largest profile.
  await page.getByTestId("model-tool-lasso").click();
  await lassoSketch(page, [
    [-5, 30],
    [5, 30],
    [5, 40],
    [-5, 40],
  ]);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  expect(errors).toEqual([]);
});


test("splits a circle crossed by a line into selectable halves", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("clear-sketch").click();

  await page.getByTestId("tool-circle").click();
  await clickSketch(page, 0, 0);
  await clickSketch(page, 20, 0);
  await page.getByTestId("tool-line").click();
  await clickSketch(page, -30, 0);
  await clickSketch(page, 30, 0);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");

  await expect(page.locator("[data-region-id]")).toHaveCount(2);
  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("popover-select-profiles").click();
  // Top half, clear of the axes and the chord.
  await clickSketch(page, 10, 10);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  const halfCylinder = (Math.PI * 20 * 20 * 12) / 2;
  await expect.poll(() => volume(page)).toBeCloseTo(halfCylinder, -1);

  await page.getByTestId("timeline-sketch").click();
  await clickSketch(page, -14, -14);
  await page.getByTestId("tool-trim").click();
  await clickSketch(page, -14, -14);
  await expect(page.locator("[data-region-id]")).toHaveCount(1);
  await expect(page.locator("path[data-geometry-id]")).toHaveCount(1);
  await expect(page.locator("[data-dimension-id]").filter({ hasText: "40" })).toBeVisible();
  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeCloseTo(halfCylinder, -1);
  await page.keyboard.press("Control+z");
  await page.getByTestId("timeline-sketch").click();
  await expect(page.locator("[data-region-id]")).toHaveCount(2);
  await expect(page.locator("circle[data-geometry-id]")).toHaveCount(1);
  expect(errors).toEqual([]);
});


test("splits crossing diagonals into four selectable regions", async ({ app: page }) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("clear-sketch").click();

  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-40, -20], [40, 20]);
  await page.keyboard.press("Escape");

  await page.getByTestId("tool-line").click();
  await clickSketch(page, -40, -20);
  await clickSketch(page, 40, 20);
  await page.keyboard.press("Enter");
  await clickSketch(page, -40, 20);
  await clickSketch(page, 40, -20);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");

  await expect(page.locator("[data-region-id]")).toHaveCount(4);

  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("popover-select-profiles").click();
  await clickSketch(page, 20, -15);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");

  // Each triangle is half of an 80x40 half-rectangle.
  await expect.poll(() => volume(page)).toBeCloseTo((80 * 40 * 12) / 4, -1);

  expect(errors).toEqual([]);
});


testWithExample(null)("trims a split segment and rebuilds the profile", async ({ app: page }) => {
  const errors = collectErrors(page);
  // Start at exact model coordinates so subpixel pointer placement cannot
  // change the volume expected after splitting the divider.
  const rectangle = addRectangle(emptySketch(), [-40, -20], [40, 20]);
  const divided = addPolyline(rectangle, [{ point: [0, -20] }, { point: [0, 20] }], false);
  divided.constraints = divided.points.map(p => ({ id: "fix-" + p.id, type: "fix", point: p.id }));
  await openCadFile(page, { name: "Divided plate.cad", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(createDocument(divided, { height: 12 }))) });
  await enterSketch(page);

  await expect(page.locator("[data-region-id]")).toHaveCount(2);

  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("popover-select-profiles").click();
  await clickSketch(page, 20, 10);
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(40 * 40 * 12, -1);

  await page.getByTestId("timeline-sketch").click();
  await clickSketch(page, 0, 10);
  const countBefore = await page.locator("[data-geometry-id]").count();
  const regionsBefore = await page.locator("[data-region-id]").evaluateAll(nodes =>
    nodes.map(n => n.getAttribute("data-region-id")).sort());
  await page.getByTestId("split-edge").click();
  await clickSketch(page, 0, 10);
  await expect(page.locator("[data-geometry-id]")).toHaveCount(countBefore + 1);
  expect(await page.locator("[data-region-id]").evaluateAll(nodes =>
    nodes.map(n => n.getAttribute("data-region-id")).sort())).toEqual(regionsBefore);
  await page.getByTestId("timeline-extrude").click();
  await expect(page.getByTestId("extrude-profiles")).toHaveText("1 selected");
  await expect.poll(() => volume(page)).toBeCloseTo(40 * 40 * 12, -1);
  await page.keyboard.press("Control+z");
  await page.getByTestId("timeline-sketch").click();
  await expect(page.locator("[data-geometry-id]")).toHaveCount(countBefore);
  await clickSketch(page, 0, 10);
  await page.getByTestId("tool-trim").click();
  await clickSketch(page, 0, 10);
  await expect(page.locator("[data-region-id]")).toHaveCount(1);

  await page.getByTestId("timeline-extrude").click();
  await expect.poll(() => volume(page)).toBeCloseTo(80 * 40 * 12, -2);

  await page.keyboard.press("Control+z");
  await expect.poll(() => volume(page)).toBeCloseTo(40 * 40 * 12, -1);

  expect(errors).toEqual([]);
});

test("wheel events between sketch paints accumulate around the pointer", async ({ app: page }) => {
  await enterSketch(page);
  const sketch = page.locator("svg.sketch-canvas");
  const before = await sketch.evaluate((svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect();
    const clientX = Math.round(rect.left + rect.width * 0.37);
    const clientY = Math.round(rect.top + rect.height * 0.63);
    const world = new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    const width = svg.viewBox.baseVal.width;
    for (let index = 0; index < 4; index++) {
      svg.dispatchEvent(new WheelEvent("wheel", { deltaY: -40, clientX, clientY, cancelable: true }));
    }
    return { width, x: world.x, y: world.y, clientX, clientY };
  });
  await expect.poll(() => sketch.evaluate((svg: SVGSVGElement) => svg.viewBox.baseVal.width))
    .toBeCloseTo(before.width * Math.exp(-160 * 0.0015), 3);
  const after = await sketch.evaluate((svg: SVGSVGElement, point) => {
    const screen = new DOMPoint(point.x, point.y).matrixTransform(svg.getScreenCTM()!);
    return { x: screen.x, y: screen.y };
  }, before);
  expect(after.x).toBeCloseTo(before.clientX, 2);
  expect(after.y).toBeCloseTo(before.clientY, 2);
});

test("drawing a vertical diameter snaps both endpoints onto the circumference", async ({ app: page }) => {
  await enterSketch(page);
  await page.getByTestId("tool-line").click();
  await clickSketch(page, 0.2, 8.1);
  await clickSketch(page, -0.2, -7.9);
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(async () => {
    const doc = JSON.parse((await window.readSavedCad())!);
    const sketch = doc.features[0].sketch;
    const line = sketch.curves.at(-1);
    return [line.a, line.b].map(id => sketch.constraints.some(
      (c: { type: string; point?: string; circle?: string }) => c.type === "pointOnCircle" && c.point === id && c.circle === "hole",
    ));
  })).toEqual([true, true]);
});

test("a line from an off-axis circle centre reuses the centre and constrains its rim endpoint", async ({ app: page }) => {
  const x = 12, y = 9, radius = 5;
  const doc = createDocument(addCircle(emptySketch(), { point: [x, y] }, radius));
  await openCadFile(page, {
    name: "Circle.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect(page.locator(".timeline-item")).toHaveCount(1);
  await enterSketch(page);
  await page.getByTestId("tool-line").click();
  await clickSketch(page, x + 0.1, y + 0.1);
  await clickSketch(page, x + 0.2, y + radius + 0.1);
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(async () => {
    const sketch = JSON.parse((await window.readSavedCad())!).features[0].sketch;
    const line = sketch.curves.at(-1), circle = sketch.curves.at(-2);
    return { endpoints: [line.type, line.a === circle?.center], onCircle: sketch.constraints.some(
      (c: { type: string; point?: string; circle?: string }) =>
        c.type === "pointOnCircle" && c.point === line.b && c.circle === circle.id,
    ) };
  })).toEqual({ endpoints: ["line", true], onCircle: true });
});
