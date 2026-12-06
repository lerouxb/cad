import { expect } from "@playwright/test";
import { applyFeaturePreview, collectErrors, test, volume } from "./support/app";
import { clickSketch, dragSketch } from "./support/sketch";

async function newSketch(page: Parameters<typeof clickSketch>[0]) {
  await page.getByTestId("clear-document").click();
  await page.getByTestId("insert-gap-start").click();
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
}

test("revolves a rectangle around Y into a tube", async ({ app: page }) => {
  const errors = collectErrors(page);
  await newSketch(page);
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();

  await clickSketch(page, 15, 5);
  await expect(page.getByTestId("profile-popover")).toBeVisible();
  await expect(page.locator('[data-leader="sketch"]')).toBeVisible();
  await page.getByTestId("profile-revolve").click();
  await expect(page.getByTestId("revolve-popover")).toBeVisible();
  await expect(page.getByTestId("revolve-axis")).toContainText("pick one");
  await expect(page.getByTestId("revolve-apply")).toBeDisabled();

  await page.getByTestId("revolve-angle").press("Enter");
  await expect(page.getByTestId("revolve-apply")).toBeDisabled();
  const draft = page.locator("[data-preview-id]");
  await expect(draft).toContainText("Revolve 1");
  const draftId = await draft.getAttribute("data-preview-id");
  await expect(page.locator('[data-leader="feature"] circle')).toBeVisible();

  // The axis row enters a candidate pick; clicking the Y reference sets it
  // without stacking a selection popover over the revolve form.
  await page.getByTestId("revolve-axis-pick").click();
  await clickSketch(page, 0, 5);
  await expect(page.getByTestId("revolve-axis")).toContainText("Y axis");
  await expect(page.getByTestId("selection-panel")).toHaveCount(0);
  const full = 6000 * Math.PI;
  await expect.poll(() => volume(page)).toBeCloseTo(full, -1);

  await page.getByTestId("revolve-angle-180").click();
  await expect.poll(() => volume(page)).toBeCloseTo(full / 2, -1);
  await page.getByTestId("revolve-angle").fill("360");
  await expect.poll(() => volume(page)).toBeCloseTo(full, -1);
  await expect(page.getByTestId("revolve-apply")).toBeEnabled();
  await page.getByTestId("revolve-angle").press("Enter");
  const step = page.locator('[data-feature-type="revolve"]');
  await expect(step).toHaveAttribute("data-feature-id", draftId!);
  await expect(draft).toHaveCount(0);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(step.locator(".tree-meta")).toContainText("1 profile · 360°");
  await expect.poll(() => volume(page)).toBeCloseTo(full, -1);

  await step.click();
  await expect(page.getByTestId("revolve-popover")).toBeVisible();
  await expect(page.getByTestId("revolve-select-profiles")).toHaveText("pick");
  await page.getByTestId("revolve-angle-180").click();
  await expect(page.getByTestId("revolve-angle")).toHaveValue("180");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(full / 2, -1);
  await expect(page.getByTestId("revolve-ccw")).toBeVisible();
  await page.getByTestId("revolve-angle-360").click();
  await expect(page.getByTestId("revolve-angle")).toHaveValue("360");
  await expect.poll(() => volume(page)).toBeCloseTo(full, -1);
  await page.getByTestId("revolve-angle-180").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(full / 2, -1);
  await page.getByTestId("revolve-cancel").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(full, -1);
  expect(errors).toEqual([]);
});

test("a sketch step starts revolve with an empty live profile pick", async ({ app: page }) => {
  await newSketch(page);
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  const start = page.getByTestId("new-revolve");
  await start.click();
  await expect(page.getByTestId("revolve-select-profiles")).toHaveText("done");
  await expect(page.getByTestId("revolve-apply")).toBeDisabled();
  await expect(page.locator("[data-preview-id]")).toHaveCount(1);
  await page.getByTestId("revolve-cancel").click();
  await expect(page.locator("[data-preview-id]")).toHaveCount(0);
  await expect(page.locator("svg.sketch-canvas")).toBeVisible();
  await expect(page.locator('[data-feature-type="revolve"]')).toHaveCount(0);

  await start.click();
  await clickSketch(page, 15, 5);
  await expect(page.getByTestId("revolve-profiles")).toHaveText("1 selected");
  await expect(page.getByTestId("revolve-apply")).toBeDisabled();
  await page.getByTestId("revolve-axis-pick").click();
  await clickSketch(page, 0, 5);
  await applyFeaturePreview(page, "revolve-apply");
  await expect(page.locator('[data-feature-type="revolve"]')).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(6000 * Math.PI, -1);
});

test("rejects a profile that crosses the axis", async ({ app: page }) => {
  const errors = collectErrors(page);
  await newSketch(page);
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [-10, -10], [10, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();

  await clickSketch(page, 5, 5);
  await page.getByTestId("profile-revolve").click();
  await page.getByTestId("revolve-axis-pick").click();
  await clickSketch(page, 0, 5);
  await expect(page.getByTestId("revolve-error")).toContainText(
    "crosses the axis",
  );
  await expect(page.getByTestId("revolve-apply")).toBeDisabled();
  await page.getByTestId("revolve-cancel").click();
  await expect(page.getByTestId("revolve-popover")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("shows a deleted axis line as lost, not as line 0", async ({ app: page }) => {
  const errors = collectErrors(page);
  await newSketch(page);
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();
  await clickSketch(page, 15, 5);
  await page.getByTestId("profile-revolve").click();
  await page.getByTestId("revolve-axis-pick").click();
  await clickSketch(page, 10, 5);
  await expect(page.getByTestId("revolve-axis")).toContainText("line");
  await applyFeaturePreview(page, "revolve-apply");
  await expect(page.locator('[data-feature-type="revolve"]')).toHaveAttribute(
    "data-status",
    "ok",
  );

  // Delete the stored axis line out of its sketch, then reopen the feature.
  await page.locator('[data-feature-type="sketch"]').first().click();
  await clickSketch(page, 10, 5);
  await expect(page.getByTestId("selection-panel")).toContainText("Line");
  await page.keyboard.press("Delete");
  await page.locator('[data-feature-type="revolve"]').click();

  // PICKS P14 / REVOLVE O12: a lost input is named; it never silently falls
  // back to another line or reads as a made-up ordinal.
  await expect(page.getByTestId("revolve-axis")).toContainText(
    "lost · line removed",
  );
  await expect(page.getByTestId("revolve-popover")).toContainText(
    "the stored axis line was deleted; pick another axis",
  );
  await page.getByTestId("revolve-cancel").click();
  expect(errors).toEqual([]);
});

test("uses a sketch line as the axis", async ({ app: page }) => {
  const errors = collectErrors(page);
  await newSketch(page);
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();

  await clickSketch(page, 15, 5);
  await page.getByTestId("profile-revolve").click();
  await page.getByTestId("revolve-axis-pick").click();
  await clickSketch(page, 10, 5);
  await expect(page.getByTestId("revolve-axis")).toContainText("line 4");
  const full = 2000 * Math.PI;
  await expect.poll(() => volume(page)).toBeCloseTo(full, -1);
  await applyFeaturePreview(page, "revolve-apply");
  await expect(page.locator('[data-feature-type="revolve"]')).toHaveAttribute(
    "data-status",
    "ok",
  );
  expect(errors).toEqual([]);
});
