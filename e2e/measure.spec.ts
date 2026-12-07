import { expect } from "@playwright/test";
import { testWithExample, collectErrors, test } from "./support/app";
import { fitView, modelScreenPoint, scanVisibleEdges, waitForCameraSettled } from "./support/model";

test("measures the body, a face, an edge and two targets", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await page.getByTestId("model-tool-measure").click();
  const measure = page.getByTestId("measure-popover");
  await expect(measure).toBeVisible();
  await fitView(page);
  const top = await modelScreenPoint(page, [18, 0, 12]);
  const front = await modelScreenPoint(page, [0, -20, 6]);

  // Whole body: exact volume, surface area and centre of mass.
  await expect(page.getByTestId("measure-volume")).toHaveText("26387.3 mm³");
  await expect(page.getByTestId("measure-area")).toHaveText("7401.1 mm²");
  await expect(page.getByTestId("measure-center")).toHaveText(
    "0, 0, 6 mm",
  );
  await expect(page.getByTestId("model-tool-measure")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("model-tool-select")).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // A face: exact area and perimeter; clicking it again removes the target.
  await page.mouse.click(top.x, top.y);
  await expect(page.getByTestId("measure-area")).toHaveText("2198.9 mm²");
  await expect(page.getByTestId("measure-perimeter")).toHaveText("250.3 mm");
  await expect(measure).toHaveAttribute("data-count", "1");
  await page.mouse.click(top.x, top.y);
  await expect(measure).toHaveAttribute("data-count", "0");
  await expect(page.getByTestId("measure-volume")).toBeVisible();

  // The hole's circular edge: arc length and radius.
  const edges = await scanVisibleEdges(page);
  const hole = edges.find((edge) => edge.length > 50 && edge.length < 51);
  expect(hole).toBeDefined();
  await page.mouse.click(hole!.x, hole!.y);
  await expect(page.getByTestId("measure-length")).toHaveText("50.3 mm");
  await expect(page.getByTestId("measure-radius")).toHaveText("8 mm");
  await page.getByTestId("measure-clear").click();

  // Two parallel vertical edges: minimum distance 60, angle 0.
  const verticals = edges.filter(
    (edge) =>
      Math.abs(edge.length - 12) < 0.6 &&
      Math.abs((edge.ref.hint?.midpoint?.[1] ?? 0) + 20) < 0.5,
  );
  expect(verticals.length).toBeGreaterThanOrEqual(2);
  await page.mouse.click(verticals[0]!.x, verticals[0]!.y);
  await page.mouse.click(verticals[1]!.x, verticals[1]!.y);
  await expect(page.getByTestId("measure-distance")).toHaveText("60 mm");
  await expect(page.getByTestId("measure-angle")).toHaveText("0°");
  await page.getByTestId("measure-clear").click();

  // Two planar faces: 90° and zero minimum distance (they meet).
  await page.mouse.click(top.x, top.y);
  await page.mouse.click(front.x, front.y);
  await expect(page.getByTestId("measure-angle")).toHaveText("90°");
  await expect(page.getByTestId("measure-distance")).toHaveText("0 mm");

  // A circular rim and the front face have clearance but no angle.
  await page.getByTestId("measure-clear").click();
  await page.mouse.click(hole!.x, hole!.y);
  await page.mouse.click(front.x, front.y);
  await expect(page.getByTestId("measure-distance")).toHaveText("12 mm");
  await expect(page.getByTestId("measure-angle")).toHaveCount(0);

  // Escape leaves measure mode and restores the select tool.
  await page.keyboard.press("Escape");
  await expect(measure).toHaveCount(0);
  await expect(page.getByTestId("model-tool-measure")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByTestId("model-tool-select")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(errors).toEqual([]);
});

test("ordinary face selection measures the perimeter, adjacent angle and plate thickness", async ({ app }) => {
  await fitView(app);
  await app.getByTestId("model-filter-faces").click();
  const top = await modelScreenPoint(app, [18, 0, 12]);
  const front = await modelScreenPoint(app, [0, -20, 6]);
  const value = (label: string) => app.locator(`[data-measurement="${label}"] .mono`);
  await app.mouse.click(top.x, top.y);
  await expect(value("Perimeter")).toHaveText("250.3 mm");
  await expect(app.getByTestId("start-shell")).toBeVisible();
  await app.keyboard.down("Shift");
  await app.mouse.click(front.x, front.y);
  await expect(value("Minimum distance")).toHaveText("0 mm");
  await expect(value("Angle")).toHaveText("90°");
  await expect(value("Perimeter")).toHaveCount(0);
  await app.mouse.click(front.x, front.y);
  await app.keyboard.up("Shift");
  await expect(value("Perimeter")).toHaveText("250.3 mm");

  // Turn the plate over while keeping the top face selected.
  await app.getByRole("button", { name: "XZ", exact: true }).click();
  await waitForCameraSettled(app);
  const canvas = app.locator("canvas.viewport-canvas");
  await canvas.focus();
  for (let i = 0; i < 5; i++) await app.keyboard.press("ArrowUp");
  await waitForCameraSettled(app);
  const bottom = await modelScreenPoint(app, [18, 0, 0]);
  await app.keyboard.down("Shift");
  await app.mouse.click(bottom.x, bottom.y);
  await app.keyboard.up("Shift");
  await expect(value("Minimum distance")).toHaveText("12 mm");
  await expect(value("Angle")).toHaveText("0°");
  await app.getByTestId("clear-face-selection").click();
  await expect(app.locator("[data-measurement]")).toHaveCount(0);
});

testWithExample("locating-plate")("selecting the two mounting holes distinguishes rim clearance from centre spacing", async ({ app }) => {
  await expect(app.getByTestId("body-health")).toContainText("2 bodies");
  await fitView(app);
  await app.getByRole("button", { name: "XY", exact: true }).click();
  await waitForCameraSettled(app);
  await app.getByTestId("model-filter-edges").click();
  const left = await modelScreenPoint(app, [-19, -2.5, 12]);
  const right = await modelScreenPoint(app, [19, -2.5, 12]);
  const value = (label: string) => app.locator(`[data-measurement="${label}"] .mono`);
  await app.mouse.click(left.x, left.y);
  await expect(value("Radius")).toHaveText("2.5 mm");
  await expect(value("Diameter")).toHaveText(/^5(?:\.0)? mm$/);
  await expect(app.getByTestId("body-selection-popover")).toContainText("15.7 mm");
  await app.keyboard.down("Shift");
  await app.mouse.click(right.x, right.y);
  await app.keyboard.up("Shift");
  await expect(value("Rim clearance")).toHaveText(/^33(?:\.0)? mm$/);
  await expect(value("Centre distance")).toHaveText(/^38(?:\.0)? mm$/);
  await expect(value("Angle")).toHaveCount(0);
  await expect(app.getByTestId("start-fillet")).toBeVisible();
});

testWithExample("bolt-circle-flange")("five top rims measure the bolt circle and the unselected station", async ({ app }) => {
  await fitView(app);
  const marked = app.locator(".timeline-item[data-geometry-origin] .step-name");
  const timeline = app.getByTestId("timeline");
  await timeline.locator('[data-feature-id="bolt-circle"] .body-trigger').click();
  await expect(marked).toHaveText(["Flange"]);
  await app.keyboard.press("Escape");
  await app.getByTestId("model-filter-faces").click();
  const wall = await modelScreenPoint(app, [11, 11 * Math.sqrt(3), 5]);
  await app.mouse.click(wall.x, wall.y);
  await expect(marked).toHaveText(["Bolt circle"]);
  await expect(timeline).toHaveAttribute("data-active-feature", "");
  await app.keyboard.press("Escape");
  await app.getByRole("button", { name: "XY", exact: true }).click();
  await waitForCameraSettled(app);
  await app.getByTestId("model-filter-edges").click();
  const diameter = app.locator('[data-measurement="Pitch-circle diameter"] .mono');
  const gaps = app.locator('[data-measurement="Angular gaps"] .mono');
  for (const mode of ["selection", "measure"]) {
    if (mode === "measure") await app.getByTestId("model-tool-measure").click();
    for (let station = 0; station < 5; station++) {
      const angle = 2 * Math.PI * station / 6;
      const point = await modelScreenPoint(app, [24 * Math.cos(angle), 24 * Math.sin(angle), 5]);
      if (mode === "selection" && station > 0) await app.keyboard.down("Shift");
      await app.mouse.click(point.x, point.y);
      await app.keyboard.up("Shift");
      await expect(marked).toHaveText(station === 0 ? ["Drill one hole"] : ["Drill one hole", "Bolt circle"]);
    }
    await expect(diameter).toHaveText("44 mm");
    await expect(gaps).toContainText("120°");
    await expect(gaps).toHaveText(/^(?:(?:60|120)° · ){4}(?:60|120)°$/);
    await app.keyboard.press("Escape");
    await expect(marked).toHaveCount(0);
  }
  await test.step("a new chamfer rim has its own origin", async () => {
    await app.getByTestId("model-filter-edges").click();
    const holeY = 11 * Math.sqrt(3);
    const rim = await modelScreenPoint(app, [13, holeY, 5]);
    const outer = await modelScreenPoint(app, [-30, 0, 5]);
    await app.mouse.click(rim.x, rim.y);
    await app.keyboard.down("Shift");
    await app.mouse.click(outer.x, outer.y);
    await app.keyboard.up("Shift");
    await expect(marked).toHaveText(["Flange", "Bolt circle"]);
    await app.keyboard.down("Shift");
    await app.mouse.click(outer.x, outer.y);
    await app.keyboard.up("Shift");
    await expect(marked).toHaveText(["Bolt circle"]);
    await app.getByTestId("start-chamfer").click();
    await app.getByTestId("chamfer-feature-distance").fill("1");
    await app.getByTestId("chamfer-feature-apply").click();
    const chamfer = timeline.locator('[data-feature-type="chamfer"]');
    await expect(chamfer).toHaveAttribute("data-status", "ok");
    await app.getByTestId("model-filter-edges").click();
    const newRim = await modelScreenPoint(app, [14, holeY, 5]);
    const chamferId = (await chamfer.getAttribute("data-feature-id"))!;
    const canvas = app.locator("canvas.viewport-canvas");
    await expect.poll(async () => {
      await app.mouse.move(newRim.x, newRim.y);
      return canvas.getAttribute("data-hover-edge-ref");
    }).toContain(chamferId);
    await app.mouse.click(newRim.x, newRim.y);
    await expect(chamfer).toHaveAttribute("data-geometry-origin", "true");
    await expect(marked).toHaveCount(1);
  });
});
