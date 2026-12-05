import { expect } from "@playwright/test";
import {
  testWithExample,
  collectErrors,
  toggleStepSuppression,
  test,
  volume,
} from "./support/app";
import {
  addFacePick,
  modelScreenPoint,
  fitView,
  pickTopFace,
  scanVisibleFaces,
  selectedFaceRefs,
  shiftClick,
  waitForCameraSettled,
} from "./support/model";
import {
  examplePlateVolume,
  exampleShelledPlateVolume,
} from "../src/core/doc/exampleMetrics";

test("shells the plate with the top face open", async ({ app: page }) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await expect(page.getByTestId("face-selection-popover")).toHaveAttribute(
    "data-count",
    "1",
  );
  expect(await selectedFaceRefs(page)).toHaveLength(1);

  await page.getByTestId("start-shell").click();
  const editor = page.getByTestId("shell-feature-popover");
  await expect(editor).toBeVisible();
  const desktop = page.viewportSize()!;
  try {
    await page.setViewportSize({ width: 320, height: 844 });
    await expect(editor).toBeInViewport({ ratio: 1 });
  } finally {
    await page.setViewportSize(desktop);
  }
  await expect(page.getByTestId("shell-feature-faces")).toHaveText(
    "1 selected",
  );
  await page.getByTestId("shell-feature-thickness").fill("2");

  // The draft previews through the kernel before it is a history step.
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(exampleShelledPlateVolume(), -1);
  await page.getByTestId("shell-feature-apply").click();

  const step = page.locator('[data-feature-type="shell"]');
  await expect(step).toHaveCount(1);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(step.locator(".tree-meta")).toContainText("2 mm · 1 open face");
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "14",
  );
  // The hollow tray is still one watertight shell.
  const health = page.getByTestId("body-health");
  await expect(health).toHaveAttribute("data-bodies", "1");
  await expect(health).toHaveAttribute("data-shells", "1");
  await expect(health).toHaveAttribute("data-valid", "true");
  await expect(health).toContainText("valid B-rep");
  // The step highlight is the inner/rim faces the shell generated.
  await expect
    .poll(async () =>
      Number(
        await page
          .locator("canvas.viewport-canvas")
          .getAttribute("data-feature-faces"),
      ),
    )
    .toBeGreaterThan(0);
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(exampleShelledPlateVolume(), -1);
  expect(errors).toEqual([]);
});

test("reselects a lost shell opening and Cancel restores it", async ({ app: page }) => {
  const pin = page.locator('[data-feature-type="extrude"]').filter({ hasText: "Center pin" });
  await pin.click();
  await toggleStepSuppression(page);
  await page.keyboard.press("Escape");
  await fitView(page);
  const cap = await modelScreenPoint(page, [0, 0, 20]);
  await page.mouse.click(cap.x, cap.y);
  await page.getByTestId("start-shell").click();
  await page.getByTestId("shell-feature-thickness").fill("1");
  await page.getByTestId("shell-feature-apply").click();
  const shell = page.locator('[data-feature-type="shell"]');
  await expect(shell).toHaveAttribute("data-status", "ok");

  await pin.click();
  await toggleStepSuppression(page);
  await shell.click();
  const row = page.getByTestId("shell-feature-face-list");
  const replace = page.getByTestId("shell-reselect-face-0");
  const apply = page.getByTestId("shell-feature-apply");
  await expect(row).toContainText("lost");
  await expect(apply).toBeDisabled();
  await replace.click();
  await page.keyboard.press("Escape");
  await expect(replace).toHaveText("reselect");

  const pickReplacement = async () => {
    await replace.click();
    await fitView(page);
    const top = await modelScreenPoint(page, [18, 0, 12]);
    await page.mouse.click(top.x, top.y);
    await expect(row).toHaveAttribute("data-count", "1");
    await expect(row).not.toContainText("lost");
    await expect(shell).toHaveAttribute("data-status", "ok");
  };
  await pickReplacement();
  await page.getByTestId("shell-feature-cancel").click();
  await shell.click();
  await expect(row).toContainText("lost");
  await pickReplacement();
  await apply.click();
  await expect(shell).toHaveAttribute("data-status", "ok");
});

testWithExample("beveled-plate")("the kernel identifies a vanished opening on an otherwise healthy chamfer", async ({ app: page }) => {
  await fitView(page);
  const bevelFace = await modelScreenPoint(page, [28, -18, 6]);
  await page.mouse.click(bevelFace.x, bevelFace.y);
  const chamfer = page.locator('[data-feature-type="chamfer"]');
  const [opening] = await selectedFaceRefs(page);
  expect(opening?.source).toBe(await chamfer.getAttribute("data-feature-id"));
  await page.getByTestId("start-shell").click();
  await page.getByTestId("shell-feature-thickness").fill("1");
  await page.getByTestId("shell-feature-apply").click();
  const shell = page.locator('[data-feature-type="shell"]');
  await expect(shell).toHaveAttribute("data-status", "ok");

  await chamfer.click();
  await page.getByTestId("chamfer-remove-edge-1").click();
  await page.getByTestId("chamfer-feature-apply").click();
  await expect(chamfer).toHaveAttribute("data-status", "ok");
  await shell.click();
  await expect(shell).toHaveAttribute("data-status", "error");
  await expect(page.getByTestId("shell-feature-face-list")).toContainText("lost");
  await page.getByTestId("shell-reselect-face-0").click();
  await fitView(page);
  const top = await modelScreenPoint(page, [18, 0, 12]);
  await page.mouse.click(top.x, top.y);
  await expect(shell).toHaveAttribute("data-status", "ok");
  await page.getByTestId("shell-feature-apply").click();
});

test("shift-click selects and toggles multiple faces", async ({ app: page }) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  const topId = await page.getByTestId("body-pick").getAttribute("data-id");
  expect(topId).toBeTruthy();

  const other = await addFacePick(page, new Set([topId!]));
  const popover = page.getByTestId("face-selection-popover");
  await expect(popover).toHaveAttribute("data-count", "2");
  expect(await selectedFaceRefs(page)).toHaveLength(2);

  // Clicking a selected face again removes it, and the single overlay moves
  // back to the face that is still selected.
  const canvas = page.locator("canvas.viewport-canvas");
  await shiftClick(page, other.x, other.y);
  await expect(popover).toHaveAttribute("data-count", "1");
  expect(await canvas.getAttribute("data-picked-face")).not.toBe("");
  await shiftClick(page, other.x, other.y);
  await expect(popover).toHaveAttribute("data-count", "2");

  // Removing the last face clears the single overlay as well.
  await page.getByTestId("clear-face-selection").click();
  await expect(popover).toHaveCount(0);
  expect(await canvas.getAttribute("data-picked-face")).toBe("");
  expect(errors).toEqual([]);
});

test("a click refines a box selection without switching tools", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await fitView(page);
  await page.getByTestId("model-filter-faces").click();
  await page.getByTestId("model-tool-box").click();

  await page.mouse.move(260, 140);
  await page.mouse.down();
  await page.mouse.move(1040, 560, { steps: 8 });
  await page.mouse.up();
  const popover = page.getByTestId("face-selection-popover");
  await expect(popover).toHaveAttribute("data-count", "7");
  const before = await selectedFaceRefs(page);

  // Still on the box tool: a plain click is a click pick, not an empty
  // marquee, so Shift-click removes one face from the set.
  const face = (await scanVisibleFaces(page))[0]!;
  await shiftClick(page, face.x, face.y);
  await expect(popover).toHaveAttribute("data-count", "6");
  const after = await selectedFaceRefs(page);
  expect(after).toHaveLength(6);
  expect(after.map((ref) => ref.role)).not.toEqual(
    before.map((ref) => ref.role),
  );
  // The single selected overlay follows the set: the toggled-off face must not
  // stay as the picked anchor (it used to keep a stale wash).
  const removed = before.find(
    (candidate) =>
      !after.some(
        (ref) =>
          ref.source === candidate.source && ref.role === candidate.role,
      ),
  )!;
  const canvas = page.locator("canvas.viewport-canvas");
  expect(await canvas.getAttribute("data-picked-face")).not.toBe(
    `${removed.source}|${removed.role}`,
  );
  expect(
    after.map((ref) => `${ref.source}|${ref.role}`),
  ).toContain(await canvas.getAttribute("data-picked-face"));

  // Switching to select keeps the set; a Shift-click there also toggles.
  await page.getByTestId("model-tool-select").click();
  await expect(popover).toHaveAttribute("data-count", "6");
  await shiftClick(page, face.x, face.y);
  await expect(popover).toHaveAttribute("data-count", "7");
  expect(errors).toEqual([]);
});

test("box and lasso select faces under the faces filter", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await fitView(page);
  await page.getByTestId("model-filter-faces").click();
  await page.getByTestId("model-tool-box").click();

  // Window selection selects every face whose triangles are inside the box,
  // including the hidden ones (select-through, like edges).
  await page.mouse.move(260, 140);
  await page.mouse.down();
  await page.mouse.move(1040, 560, { steps: 8 });
  await page.mouse.up();
  const popover = page.getByTestId("face-selection-popover");
  await expect(popover).toHaveAttribute("data-count", "7");
  const boxed = await selectedFaceRefs(page);
  expect(boxed).toHaveLength(7);
  expect(boxed.every((ref) => ref.hint?.surfaceType)).toBe(true);

  // A lasso selects the faces it touches. Which ones depends on the camera, so
  // assert the gesture rather than a count (the box above pins the exact set).
  await page.getByTestId("clear-face-selection").click();
  await expect(popover).toHaveCount(0);
  await page.getByTestId("model-tool-lasso").click();
  await page.mouse.move(760, 310);
  await page.mouse.down();
  await page.mouse.move(800, 310, { steps: 4 });
  await page.mouse.move(800, 350, { steps: 4 });
  await page.mouse.move(760, 350, { steps: 4 });
  await page.mouse.move(760, 310, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Number(await popover.getAttribute("data-count")))
    .toBeGreaterThan(0);
  const lassoed = await selectedFaceRefs(page);
  expect(lassoed.length).toBeGreaterThan(0);
  expect(lassoed.every((ref) => ref.hint?.surfaceType)).toBe(true);
  const lassoCount = Number(await popover.getAttribute("data-count"));

  // An empty marquee is a no-op, not a clear.
  await page.mouse.move(300, 500);
  await page.mouse.down();
  await page.mouse.move(320, 520, { steps: 4 });
  await page.mouse.up();
  await expect(popover).toHaveAttribute("data-count", String(lassoCount));

  expect(errors).toEqual([]);
});

test("a shell survives an upstream height edit", async ({ app: page }) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await page.getByTestId("start-shell").click();
  await page.getByTestId("shell-feature-thickness").fill("2");
  await page.getByTestId("shell-feature-apply").click();
  const step = page.locator('[data-feature-type="shell"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(exampleShelledPlateVolume(), -1);

  // The open face is a stable ref: a taller plate rebuilds the same shell.
  await page.getByTestId("timeline-extrude").click();
  await page.getByTestId("extrude-height").fill("20");
  await page.getByTestId("feature-popover-apply").click();
  await step.click();
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(exampleShelledPlateVolume(20), -1);
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );
  expect(errors).toEqual([]);
});

test("an impossible shell thickness is a visible error and recovers", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await page.getByTestId("start-shell").click();
  await page.getByTestId("shell-feature-thickness").fill("2");
  await page.getByTestId("shell-feature-apply").click();
  const step = page.locator('[data-feature-type="shell"]');
  await expect(step).toHaveAttribute("data-status", "ok");

  await step.click();
  await page.getByTestId("shell-feature-thickness").fill("50");
  await expect(step).toHaveAttribute("data-status", "error");
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "error",
  );
  // The last good (pre-shell) body stays visible.
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(), -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "7",
  );

  await page.getByTestId("shell-feature-thickness").fill("2");
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(exampleShelledPlateVolume(), -1);
  await page.getByTestId("shell-feature-apply").click();
  expect(errors).toEqual([]);
});

testWithExample("mitre-bishop")("shells the bishop from its bottom face", async ({ app: page }) => {
  const cut = page.locator('.timeline-item[data-feature-type="extrude"]').last();
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", (await cut.getAttribute("data-feature-id"))!);
  await fitView(page);
  await page.getByTitle("Look at XZ · Front").click();
  await waitForCameraSettled(page);
  await page.getByRole("button", { name: "Front · XZ" }).press("ArrowUp");
  await page.getByRole("button", { name: "Bottom · XY" }).press("Enter");
  await waitForCameraSettled(page);
  const point = await modelScreenPoint(page, [5, 0, 0]);
  await page.mouse.move(point.x, point.y);
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute("data-hover-kind", "face");
  await page.mouse.click(point.x, point.y);
  await expect(page.getByTestId("face-selection-popover")).toBeVisible();
  const [cap] = await selectedFaceRefs(page);
  expect(cap?.hint?.centroid?.[2]).toBeCloseTo(0, 4);
  await page.getByTestId("start-shell").click();
  // These volumes include the wall around the diagonal notch. Hollowing only
  // the turned stock would leave a different volume and break into the slit.
  await expect.poll(() => volume(page)).toBeCloseTo(9107.7, 0);
  await page.getByTestId("shell-feature-apply").click();
  const step = page.locator('[data-feature-type="shell"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", (await step.getAttribute("data-feature-id"))!);
  await step.click();
  await page.getByTestId("shell-feature-thickness").fill("1");
  await expect(page.getByTestId("shell-feature-thickness")).toHaveValue("1");
  await expect.poll(() => volume(page), { timeout: 30_000 }).toBeCloseTo(3712.9, 0);
  await page.getByTestId("shell-feature-apply").click();
  const health = page.getByTestId("body-health");
  await expect(health).toHaveAttribute("data-bodies", "1");
  await expect(health).toHaveAttribute("data-shells", "1");
  await expect(health).toHaveAttribute("data-valid", "true");
});
