import { readFileSync } from "node:fs";
import {
  expect,
  loadExample,
  resetExample,
  test,
  toggleStepSuppression,
  volume,
} from "./support/app";
import { clickSketch, dragSketch } from "./support/sketch";
import { fitView, modelScreenPoint } from "./support/model";

// The pin consists of two cylinders and two conical shoulders. The octagonal
// plate has four clipped corners, two mounting holes and clearance for the pin.
const pin = Math.PI * ((9 + 12 + 16) / 3 + 4 ** 2 * 12 + 7 ** 2 * 3 + (49 + 42 + 36) / 3);
const plate = (56 * 32 - (4 * 3 * 3) / 2 - Math.PI * (4.5 ** 2 + 2 * 2.5 ** 2)) * 12;
const plateRecess = Math.PI * (8 ** 2 - 4.5 ** 2) * 3;
const pinTip = Math.PI * ((9 + 12 + 16) / 3 + 4 ** 2 * 2);

test.beforeEach(async ({ app: page }) => {
  await resetExample(page);
  await loadExample(page, "locating-plate");
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pin - plateRecess, 1);
});

test("a cutter crossing both bodies changes only the chosen target and can recover a lost target", async ({
  app: page,
}) => {
  const plateStep = page.getByTestId("timeline-extrude");
  const cut = page.locator(".timeline-item").filter({ hasText: "Counterbore the plate" });
  await cut.click();
  const target = page.getByRole("combobox", { name: "Target body" });
  await expect(target.locator("option:checked")).toHaveText("Locating plate");
  await target.selectOption({ label: "Loose pin" });
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pin - pinTip, 1);
  await page.getByTestId("feature-popover-cancel").click();
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pin - plateRecess, 1);

  await plateStep.click();
  await expect.poll(() => volume(page)).toBeCloseTo(plate, 1);
  await toggleStepSuppression(page);
  await cut.click();
  await expect(cut).toHaveAttribute("data-status", "error");
  await expect(target.locator("option:checked")).toHaveText("Missing target body");
  await expect(page.getByTestId("feature-popover-apply")).toBeDisabled();
  await expect.poll(() => volume(page)).toBeCloseTo(pin, 1);
  await target.selectOption({ label: "Loose pin" });
  await expect.poll(() => volume(page)).toBeCloseTo(pin - pinTip, 1);
  await page.getByTestId("feature-popover-apply").click();
  await expect(cut).toHaveAttribute("data-status", "ok");
});

test("per-body eyes, face picks and separate STEP solids survive a file round trip", async ({
  app: page,
}) => {
  const plateStep = page.getByTestId("timeline-extrude");
  const pinStep = page.locator('[data-feature-type="revolve"]');
  const plateId = await plateStep.getAttribute("data-feature-id");
  const pinId = await pinStep.getAttribute("data-feature-id");
  const eye = plateStep.getByTestId("toggle-body-visibility");
  await eye.click();
  await expect(eye).toHaveAccessibleName("Show body");
  await expect(pinStep.getByTestId("toggle-body-visibility")).toHaveAccessibleName("Hide body");

  await page.getByTestId("file-menu").click();
  const downloading = page.waitForEvent("download");
  await page.getByTestId("download-doc").click();
  const file = await (await downloading).path();
  if (!file) throw new Error("Missing .cad download");
  await loadExample(page);
  await page.getByTestId("file-open-input").setInputFiles({
    name: "Two bodies.cad",
    mimeType: "application/json",
    buffer: readFileSync(file),
  });
  await expect(eye).toHaveAccessibleName("Show body");
  await expect(plateStep.locator(".body-chip")).toHaveAttribute("data-body-id", plateId!);
  await expect(pinStep.locator(".body-chip")).toHaveAttribute("data-body-id", pinId!);
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pin - plateRecess, 1);
  await fitView(page);
  await page.getByTestId("model-filter-faces").click();
  const top = await modelScreenPoint(page, [0, 0, 17]);
  await page.mouse.click(top.x, top.y);
  await expect(page.getByTestId("body-pick")).toHaveAttribute("data-ref", new RegExp(pinId!));
  await page.keyboard.press("Escape");
  await eye.click();
  await fitView(page);
  const corner = await modelScreenPoint(page, [18, 8, 12]);
  await page.mouse.click(corner.x, corner.y);
  await expect(page.getByTestId("body-pick")).toHaveAttribute("data-ref", new RegExp(plateId!));
  await page.keyboard.press("Escape");

  // The hidden plate has been restored. Its top face sits 5 mm below
  // the top of the pin, with overlapping planar footprints.
  await page.getByTestId("model-tool-measure").click();
  await expect(page.getByTestId("measure-volume")).toBeVisible();
  const pinTop = await modelScreenPoint(page, [0, 0, 17]);
  await page.mouse.click(pinTop.x, pinTop.y);
  await page.mouse.click(corner.x, corner.y);
  await expect(page.getByTestId("measure-distance")).toHaveText("5 mm");
  await page.keyboard.press("Escape");

  await page.getByTestId("file-menu").click();
  await page.getByTestId("open-export").click();
  const exporting = page.waitForEvent("download");
  await page.getByTestId("export-page-step").click();
  const step = await (await exporting).path();
  if (!step) throw new Error("Missing STEP download");
  expect(readFileSync(step, "utf8").match(/MANIFOLD_SOLID_BREP\(/g)).toHaveLength(2);
});

for (const kind of ["extrude", "revolve"] as const) {
  test(`a new ${kind} previews and applies a third body`, async ({ app: page }) => {
    await page.getByTestId("insert-gap").last().click();
    await page.getByTestId("insert-sketch").click();
    await page.getByTestId("new-sketch").click();
    await page.getByTestId("tool-rect").click();
    await dragSketch(page, [10, -10], [20, 10]);
    await page.keyboard.press("Escape");
    await page.getByTestId("tool-select").click();
    await clickSketch(page, 15, 5);
    await page.getByTestId(`profile-${kind}`).click();
    if (kind === "revolve") {
      await page.getByTestId("revolve-axis-pick").click();
      await clickSketch(page, 0, 5);
    } else {
      await page.getByTestId("extrude-height").fill("12");
    }
    const target = page.getByRole("combobox", { name: "Target body" });
    await expect(target).toHaveValue("");
    await expect(page.getByTestId(`${kind}-apply`)).toBeDisabled();
    await page.getByTestId(`${kind}-operation-new`).click();
    await expect(target).toHaveCount(0);
    const expected = plate + pin - plateRecess + (kind === "revolve" ? 6000 * Math.PI : 200 * 12);
    await expect.poll(() => volume(page)).toBeCloseTo(expected, 1);
    await page.getByTestId(`${kind}-apply`).click();
    await expect(page.getByTestId("body-health")).toContainText("3 bodies");
    await expect.poll(() => volume(page)).toBeCloseTo(expected, 1);
    const chips = page.locator('.body-chip[data-output-kind="body"][data-output-op="+"]');
    await expect(chips).toHaveCount(3);
    expect(
      new Set(await chips.evaluateAll((els) => els.map((el) => el.getAttribute("data-body-id"))))
        .size,
    ).toBe(3);
  });
}
