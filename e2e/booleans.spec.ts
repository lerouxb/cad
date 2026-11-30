import { createDocument, createExtrudeFeature, createRevolveFeature, createSketchFeature } from "../src/core/doc/create";
import { addRectangle, emptySketch } from "../src/core/sketch/create";
import { regionsFromSketch } from "../src/core/sketch/loops";
import { expect } from "@playwright/test";
import { collectErrors, loadExample, toggleStepSuppression, resetExample, test, volume } from "./support/app";
import { clickSketch, dragSketch, enterSketch } from "./support/sketch";

test.beforeEach(async ({ app: page }) => {
  await resetExample(page);
});

test("extrude and revolve show each operation label inside its button", async ({ app: page }) => {
  for (const feature of ["extrude", "revolve"]) {
    if (feature === "revolve") await loadExample(page, "revolve-tube");
    await page.locator(`[data-feature-type="${feature}"]`).first().click();
    const group = page.getByRole("group", { name: "Operation", exact: true });
    const buttons = group.getByRole("button");
    await expect(buttons).toHaveText(["new body", "join", "cut", "intersect"]);
    // A visible button can still clip its text or paint it into its neighbour.
    const clipped = await group.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return Array.from(element.querySelectorAll("button")).filter(button => {
        const range = document.createRange();
        range.selectNodeContents(button);
        const label = range.getBoundingClientRect();
        const box = button.getBoundingClientRect();
        return box.top < bounds.top || box.bottom > bounds.bottom ||
          label.left < Math.max(box.left, bounds.left) ||
          label.right > Math.min(box.right, bounds.right);
      }).map(button => button.textContent);
    });
    expect(clipped).toEqual([]);
    await page.keyboard.press("Escape");
  }
});

test("a new extrude defaults to join when a body exists", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await enterSketch(page);
  await page.getByTestId("new-extrude").click();
  await expect(page.getByTestId("extrude-operation-join")).toBeEnabled();
  await expect(page.getByTestId("extrude-operation-join")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByTestId("extrude-cancel").click();
  expect(errors).toEqual([]);
});

test("join previews added material", async ({ app: page }) => {
  const errors = collectErrors(page);
  const pin = page
    .locator('[data-feature-type="extrude"]')
    .filter({ hasText: "Center pin" });
  await pin.click();
  await toggleStepSuppression(page);
  await expect(pin).toHaveAttribute("data-status", "ok");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);

  await pin.click();
  await expect(page.getByTestId("feature-popover")).toBeVisible();
  await expect(page.getByTestId("extrude-operation-new")).toBeVisible();
  await expect(page.getByTestId("extrude-operation-join")).toBeVisible();
  await expect(page.getByTestId("extrude-operation-cut")).toBeVisible();
  await expect(page.getByTestId("extrude-operation-intersect")).toBeVisible();
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-offset-diff", "added");
  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-offset-diff-added")),
    )
    .toBeGreaterThan(0);
  await page.getByTestId("feature-popover-cancel").click();
  expect(errors).toEqual([]);
});

test("intersect previews ghosted material and keeps only the overlap", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await page.getByTestId("insert-gap").last().click();
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();
  await clickSketch(page, 15, 5);
  await page.getByTestId("profile-extrude").click();
  await page.getByTestId("extrude-height").fill("12");
  await page.getByTestId("extrude-operation-intersect").click();

  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-offset-diff", "ghost");
  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-offset-diff-ghost")),
    )
    .toBeGreaterThan(0);
  const overlap = 200 * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(overlap, -1);
  await page.getByTestId("extrude-apply").click();
  await expect(
    page.locator('[data-feature-type="extrude"]').last(),
  ).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(overlap, -1);
  expect(errors).toEqual([]);
});

test("cut previews removed material in red with a ghost cutter", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const cut = page
    .locator('[data-feature-type="extrude"]')
    .filter({ hasText: "Mounting holes cut" });
  await cut.click();
  await toggleStepSuppression(page);
  await expect(cut).toHaveAttribute("data-status", "ok");
  await page.keyboard.press("Escape");
  await cut.click();

  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-offset-diff", "removed,ghost");
  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-offset-diff-removed")),
    )
    .toBeGreaterThan(0);
  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-offset-diff-ghost")),
    )
    .toBeGreaterThan(0);
  await page.getByTestId("feature-popover-cancel").click();
  expect(errors).toEqual([]);
});

test("a first feature disables join, cut and intersect", async ({ app: page }) => {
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
  await page.getByTestId("profile-extrude").click();
  await expect(page.getByTestId("extrude-operation-new")).toBeEnabled();
  await expect(page.getByTestId("extrude-operation-new")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("extrude-operation-join")).toBeDisabled();
  await expect(page.getByTestId("extrude-operation-cut")).toBeDisabled();
  await expect(page.getByTestId("extrude-operation-intersect")).toBeDisabled();
  await page.getByTestId("extrude-cancel").click();
  expect(errors).toEqual([]);
});

for (const kind of ["extrude", "revolve"] as const) {
  test(`a disconnected ${kind} join preserves the target and can be changed to New body`, async ({ app }) => {
    const doc = createDocument(addRectangle(emptySketch(), [0, 0], [8, 8]), { extrudeId: "base", height: 5 });
    const sketch = createSketchFeature(addRectangle(emptySketch(), [40, 4], [45, 8]));
    const regions = regionsFromSketch(sketch.sketch).map(region => region.id);
    const feature = kind === "extrude" ? createExtrudeFeature(sketch.id) : createRevolveFeature(sketch.id);
    doc.features.push(sketch, { ...feature, operation: "join", targetBodyId: "base", regions });
    await app.getByTestId("file-open-input").setInputFiles({
      name: "Join.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
    });
    const step = app.locator(`[data-feature-id="${feature.id}"]`);
    await expect(step).toHaveAttribute("data-status", "error");
    await expect.poll(() => volume(app)).toBeCloseTo(320);
    await step.locator(".step-drawing").click();
    const form = app.getByTestId(kind === "extrude" ? "feature-popover" : "revolve-popover");
    await expect(form).toContainText("one connected body");
    await expect(form.getByRole("button", { name: "apply", exact: true })).toBeDisabled();
    await form.getByRole("button", { name: "new body", exact: true }).click();
    await form.getByRole("button", { name: "apply", exact: true }).click();
    await expect(step).toHaveAttribute("data-status", "ok");
    await expect(app.getByTestId("body-health")).toContainText("2 bodies");
  });
}
