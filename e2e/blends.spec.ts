import { expect, type Page } from "@playwright/test";
import { openCadFile, toggleStepSuppression, test } from "./support/app";
import {
  setSlider,
  volume,
  collectErrors,
} from "./support/app";
import {
  addVisibleEdges, pickTopFace, scanVisibleEdges,
  modelScreenPoint,
  fitView,
  waitForCameraSettled,
} from "./support/model";
import type { EdgeRefLike } from "./support/model";
import { createExampleDocumentById } from "../src/core/doc/examples";
import { examplePlateVolume } from "../src/core/doc/exampleMetrics";


/** Cross-section area removed by a constant-radius fillet on one corner. */
function filletRemoved(radius: number, height: number): number {
  return 4 * (radius * radius - (Math.PI * radius * radius) / 4) * height;
}

/**
 * Select the plate's four vertical edges and create a constant-radius fillet
 * from the selection popover. No single perspective view exposes all four
 * edges, so select the visible ones, orbit, and add the rest (selection is by
 * stable ref, so it survives the orbit).
 */
async function createPlateFillet(page: Page, radius = 2) {
  await fitView(page);
  const isVerticalPlateEdge = (ref: EdgeRefLike): boolean =>
    Math.abs((ref.hint?.length ?? 0) - 12) < 0.6 &&
    Math.abs((ref.hint?.midpoint?.[2] ?? 0) - 6) < 0.5 &&
    Boolean(ref.faces?.every((face) => face.hint?.surfaceType === "PLANE"));

  let vertical = await addVisibleEdges(page, isVerticalPlateEdge);
  if (vertical.length < 4) {
    // Rotate exactly half a turn about Z. A drag expressed as a fraction of
    // the stage width depends on the orbit sensitivity and aspect ratio.
    const face = page.getByRole("group", { name: "Orientation cube" }).getByRole("button").first();
    await face.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight");
    await waitForCameraSettled(page);
    vertical = await addVisibleEdges(page, isVerticalPlateEdge);
  }
  expect(vertical.map((ref) => ref.hint?.length)).toEqual([12, 12, 12, 12]);
  await expect(page.getByTestId("body-selection-popover")).toHaveAttribute(
    "data-count",
    "4",
  );

  await page.getByTestId("start-fillet").click();
  await expect(page.getByTestId("fillet-feature-popover")).toBeVisible();
  await expect(page.getByTestId("fillet-feature-edges")).toContainText(
    "4 selected",
  );
  await expect(
    page.getByTestId("fillet-feature-radius-slider"),
  ).toBeVisible();
  await page.getByTestId("fillet-feature-radius").fill(String(radius));
  await page.getByTestId("fillet-feature-apply").click();

  // The example ships a suppressed "Rounded plate" fillet; target the feature
  // this test just created, not the example's step.
  const step = page
    .locator('[data-feature-type="fillet"]')
    .filter({ hasNotText: "Rounded plate" });
  await expect(step).toHaveCount(1);
  return step;
}

test("creates a fillet on four vertical edges", async ({ app: page }) => {
  const errors = collectErrors(page);
  const canvas = page.locator("canvas.viewport-canvas");
  const step = await createPlateFillet(page);

  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(step.locator(".tree-meta")).toContainText("R 2 mm · 4 edges");
  // The step highlight is the four rounds it generated, not the whole body.
  await expect(canvas).toHaveAttribute("data-feature-faces", "4");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume() - filletRemoved(2, 12), -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "11",
  );
  await pickTopFace(page);
  await page.getByRole("button", { name: "Boundary edges" }).click();
  await expect(page.getByTestId("body-selection-popover")).toHaveAttribute("data-count", "9");
  await page.getByTestId("clear-body-selection").click();
  const rim = (await scanVisibleEdges(page)).find(e =>
    e.length > 25 && e.ref.faces?.every(f => f.hint?.surfaceType === "PLANE") &&
    Math.abs((e.ref.hint?.midpoint?.[2] ?? -99) - 12) < 0.1);
  expect(rim).toBeDefined();
  await page.mouse.click(rim!.x, rim!.y);
  await page.getByRole("button", { name: "Tangent chain" }).click();
  await expect(page.getByTestId("body-selection-popover")).toHaveAttribute("data-count", "8");
  await page.getByTestId("start-chamfer").click();
  await expect(page.getByTestId("chamfer-feature-edges")).toContainText("8 selected");
  await page.getByTestId("chamfer-feature-distance").fill("0.5");
  await page.getByTestId("chamfer-feature-apply").click();
  const chamfer = page.locator('[data-feature-type="chamfer"]').filter({ hasNotText: "Beveled plate" });
  await expect(chamfer).toHaveAttribute("data-status", "ok");
  await page.getByTestId("timeline-extrude").click();
  await setSlider(page.getByTestId("height-slider"), 18);
  await page.getByTestId("feature-popover-apply").click();
  await expect.poll(() => page.evaluate(async () => {
    const saved = await window.readSavedCad();
    return saved && JSON.parse(saved).features.find((f: { type: string }) => f.type === "extrude")?.height;
  })).toBe(18);
  await page.reload();
  await chamfer.click();
  await expect(page.getByTestId("chamfer-feature-edges")).toContainText("8 selected");
  await expect(chamfer).toHaveAttribute("data-status", "ok");
  await page.getByTestId("load-example").click();
  await expect(page.getByTestId("undo")).toBeDisabled();
  await page.getByTestId("example-plate").click();
  await expect(page.getByTestId("example-menu")).toBeHidden();
  expect(errors).toEqual([]);
});

test("a fillet survives an upstream height edit", async ({ app: page }) => {
  const errors = collectErrors(page);
  const step = await createPlateFillet(page);

  // A downstream height edit changes the hashes but keeps the face roles, so
  // the fillet's edge refs resolve again on the rebuilt body.
  await page.getByTestId("timeline-extrude").click();
  await setSlider(page.getByTestId("height-slider"), 20);
  await page.getByTestId("feature-popover-apply").click();
  // Move the history cursor past the fillet so it rebuilds on the taller plate.
  await step.click();
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(20) - filletRemoved(2, 20), -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "11",
  );
  expect(errors).toEqual([]);
});

test("an impossible fillet radius is a visible error and recovers", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const step = await createPlateFillet(page);
  await step.click();
  await expect(page.getByTestId("fillet-feature-popover")).toBeVisible();

  // An impossible radius is a visible error, never a silent drop.
  await page.getByTestId("fillet-feature-radius").fill("50");
  await expect(step).toHaveAttribute("data-status", "error");
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "error",
  );
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "7",
  );

  await expect(page.locator('[data-testid^="fillet-reselect-edge-"]')).toHaveCount(0);
  await expect(page.getByTestId("fillet-feature-error")).toContainText("Try a smaller radius");
  await expect(page.getByTestId("fillet-feature-apply")).toBeDisabled();

  // Recovering the radius rebuilds the fillet without another apply.
  await page.getByTestId("fillet-feature-radius").fill("2");
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume() - filletRemoved(2, 12), -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "11",
  );
  await expect(page.getByTestId("fillet-feature-error")).toHaveCount(0);
  await page.getByTestId("fillet-feature-apply").click();
  expect(errors).toEqual([]);
});


test("the example's suppressed fillet resolves on the plate", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const step = page
    .locator('[data-feature-type="fillet"]')
    .filter({ hasText: "Rounded plate" });
  await expect(step).toHaveCount(1);
  await step.click();
  await expect(step).toHaveAttribute("data-status", "skipped");
  await toggleStepSuppression(page);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(step.locator(".tree-meta")).toContainText("R 4 mm · 4 edges");

  const plate = examplePlateVolume();
  const removed = 4 * (4 * 4 - (Math.PI * 4 * 4) / 4) * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(plate - removed, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-faces", "11");
  expect(errors).toEqual([]);
});


test("the example's suppressed chamfer resolves on the plate", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const step = page
    .locator('[data-feature-type="chamfer"]')
    .filter({ hasText: "Beveled plate" });
  await expect(step).toHaveCount(1);
  await step.click();
  await expect(step).toHaveAttribute("data-status", "skipped");
  await toggleStepSuppression(page);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(step.locator(".tree-meta")).toContainText("4 mm · 4 edges");

  const plate = examplePlateVolume();
  const removed = 4 * ((4 * 4) / 2) * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(plate - removed, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-faces", "11");
  expect(errors).toEqual([]);
});


test("cancelling the fillet editor does not re-suppress the step", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const step = page
    .locator('[data-feature-type="fillet"]')
    .filter({ hasText: "Rounded plate" });
  const plate = examplePlateVolume();
  const removed = 4 * (4 * 4 - (Math.PI * 4 * 4) / 4) * 12;

  await step.click();
  await expect(page.getByTestId("fillet-feature-popover")).toBeVisible();
  await toggleStepSuppression(page);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(plate - removed, -1);

  // An empty canvas click cancels the blend editor; like the extrude form it
  // restores the edited parameters, never the suppression.
  await page.mouse.click(1100, 180);
  await expect(page.getByTestId("fillet-feature-popover")).toHaveCount(0);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(plate - removed, -1);
  expect(errors).toEqual([]);
});


test("creates a chamfer from selected edges with a live preview", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await fitView(page);

  // The plate's 60 mm top/bottom edges are the long ones; the scan adds the
  // visible ones and leaves the 40 mm and 12 mm edges alone.
  const selected = await addVisibleEdges(
    page,
    (ref) => Math.abs((ref.hint?.length ?? 0) - 60) < 0.6,
  );
  expect(selected.length).toBeGreaterThan(0);
  await expect(page.getByTestId("body-selection-popover")).toHaveAttribute(
    "data-count",
    String(selected.length),
  );

  await page.getByTestId("start-chamfer").click();
  await expect(page.getByTestId("chamfer-feature-popover")).toBeVisible();
  await expect(page.getByTestId("chamfer-feature-edges")).toContainText(
    `${selected.length} selected`,
  );
  await expect(page.getByTestId("chamfer-feature-distance-slider")).toBeVisible();

  const plate = examplePlateVolume();
  const removedAt = (distance: number): number =>
    selected.length * ((distance * distance) / 2) * 60;
  await page.getByTestId("chamfer-feature-distance").fill("2");
  await expect.poll(() => volume(page)).toBeCloseTo(plate - removedAt(2), -1);
  await page.getByTestId("chamfer-feature-distance").fill("3");
  await expect.poll(() => volume(page)).toBeCloseTo(plate - removedAt(3), -1);
  await page.getByTestId("chamfer-feature-apply").click();

  const step = page
    .locator('[data-feature-type="chamfer"]')
    .filter({ hasNotText: "Beveled plate" });
  await expect(step).toHaveCount(1);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(step.locator(".tree-meta")).toContainText(
    `3 mm · ${selected.length} edge`,
  );
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    String(7 + selected.length),
  );
  expect(errors).toEqual([]);
});

for (const kind of ["fillet", "chamfer"] as const) {
  test(`repairs one lost ${kind} edge and Cancel restores its inputs`, async ({ app: page }) => {
    const doc = createExampleDocumentById(kind === "chamfer" ? "beveled-plate" : "rounded-plate");
    const feature = doc.features.find(f => f.type === kind);
    if (feature?.type !== kind) throw new Error("Missing blend");
    // Fillet: a vanished role on a healthy source. Chamfer: a suppressed source.
    const edge = structuredClone(feature.edges[1]!);
    const face = edge.faces[0];
    const pin = doc.features.find(f => f.name === "Center pin")!;
    edge.faces[0] = { ...face, source: kind === "chamfer" ? pin.id : face.source,
      role: "vanished", hint: { entityType: "face", normal: [0.6, 0, 0.8] } };
    feature.edges[1] = edge;
    await openCadFile(page, {
      name: "Repair.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
    });
    const step = page.locator(`[data-feature-id="${feature.id}"]`);
    await step.click();
    const list = page.getByTestId(`${kind}-feature-edge-list`);
    const replace = page.getByTestId(`${kind}-reselect-edge-1`);
    const apply = page.getByTestId(`${kind}-feature-apply`);
    await expect(list.locator(".selection-item").filter({ hasText: "lost" })).toHaveCount(1);
    await expect(apply).toBeDisabled();
    await replace.click();
    await page.keyboard.press("Escape");
    await expect(replace).toHaveText("reselect");
    const repair = async () => {
      await replace.click();
      await fitView(page);
      const mid = await modelScreenPoint(page, edge.hint.midpoint!);
      await page.mouse.click(mid.x, mid.y);
      await expect(step).toHaveAttribute("data-status", "ok");
      await expect(list).toHaveAttribute("data-count", "4");
      await expect(list).not.toContainText("lost");
    };
    await repair();
    await page.getByTestId(`${kind}-feature-cancel`).click();
    await step.click();
    await expect(replace).toBeVisible();
    await repair();
    await apply.click();
    const removed = kind === "fillet" ? filletRemoved(4, 12) : 4 * 4 * 4 / 2 * 12;
    await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume() - removed, -1);
  });
}
