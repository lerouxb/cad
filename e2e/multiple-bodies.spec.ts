import { createDocument } from "../src/core/doc/create";
import { addCircle, emptySketch } from "../src/core/sketch/create";
import { copyOutputId } from "../src/core/doc/bodies";
import { readFileSync } from "node:fs";
import { createExampleDocumentById } from "../src/core/doc/examples";
import { openCadFile,
  applyFeaturePreview,
  meshBounds,
  testWithExample,
  expect,
  loadExample,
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

const locatingPlateTest = testWithExample("locating-plate");

locatingPlateTest("a cutter crossing both bodies changes only the chosen target and can recover a lost target", async ({
  app: page,
}) => {
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pin - plateRecess, 1);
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

locatingPlateTest("per-body eyes, face picks and separate STEP solids survive a file round trip", async ({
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
  await openCadFile(page, {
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
  locatingPlateTest(`a new ${kind} previews and applies a third body`, async ({ app: page }) => {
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
    await applyFeaturePreview(page, `${kind}-apply`);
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

testWithExample("listening-room")("body chips name and isolate the output independently of its step and saved eyes", async ({
  app: page,
}) => {
  const shell = page
    .getByRole("button", { name: "Body controls for Room shell", exact: true })
    .first();
  const lamp = page.getByRole("button", { name: "Body controls for Reading lamp", exact: true });
  const consoleStep = page.locator(".timeline-item").filter({
    has: page.getByRole("button", { name: "Body controls for Console table", exact: true }),
  });
  await consoleStep.getByTestId("toggle-body-visibility").click();
  await lamp.click();
  const panel = page.getByRole("dialog", { name: "Body controls for Reading lamp", exact: true });
  await expect(page.getByTestId("timeline")).toHaveAttribute("data-active-feature", "");
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-feature-faces",
    /^[1-9]/,
  );
  const nameInput = panel.getByLabel("Body name");
  const fieldBounds = await nameInput.boundingBox();
  const rowBounds = await nameInput.locator("..").boundingBox();
  expect(fieldBounds!.x + fieldBounds!.width).toBeCloseTo(rowBounds!.x + rowBounds!.width, 0);
  const isolate = await panel.getByRole("button", { name: "Isolate", exact: true }).boundingBox();
  const move = await panel.getByRole("button", { name: "Move…", exact: true }).boundingBox();
  expect(move!.y).toBeGreaterThanOrEqual(isolate!.y + isolate!.height);
  await nameInput.fill("Floor lamp");
  await panel.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(page.locator(".step-name").filter({ hasText: "Reading lamp" })).toBeVisible();
  await page.getByRole("button", { name: "Isolate", exact: true }).click();
  const canvas = page.locator("canvas.viewport-canvas");
  const lampId = await page
    .getByRole("button", { name: "Body controls for Floor lamp", exact: true })
    .locator("..")
    .getAttribute("data-body-id");
  await expect(canvas).toHaveAttribute("data-visible-bodies", JSON.stringify([lampId]));
  await page.getByRole("button", { name: "End isolation", exact: true }).click();
  const shellId = await shell.locator("..").getAttribute("data-body-id");
  await expect
    .poll(async () => JSON.parse((await canvas.getAttribute("data-visible-bodies")) ?? "[]"))
    .toContain(shellId);
  await expect(consoleStep.getByTestId("toggle-body-visibility")).toHaveAccessibleName("Show body");
  await expect(page.getByTestId("timeline")).toHaveAttribute("data-active-feature", "");
});

locatingPlateTest("body colour and finish survive a downstream cut, rollback and reopening", async ({
  app: page,
}) => {
  const creator = page.getByTestId("timeline-extrude");
  const controls = creator.getByRole("button", {
    name: "Body controls for Locating plate",
    exact: true,
  });
  await fitView(page);
  const sample = async (world: [number, number, number]) => {
    const { x, y } = await modelScreenPoint(page, world);
    return page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 4, height: 4 } });
  };
  const corner: [number, number, number] = [18, 8, 12];
  const top: [number, number, number] = [0, 0, 17];
  const original = await sample(corner);
  const originalPin = await sample(top);
  await controls.click();
  await page.getByRole("button", { name: "Appearance…", exact: true }).click();
  await page.getByLabel("Body material").selectOption("metal");
  const card = page.getByRole("group", { name: "Colour", exact: true });
  await expect(card.getByRole("button")).toHaveCount(8);
  await card.getByRole("button", { name: "Patina" }).click();
  await expect(card.getByRole("button", { name: "Patina" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Custom colour")).toHaveValue("#689687");
  await page.getByLabel("Body finish").selectOption("gloss");
  await page
    .getByRole("dialog", { name: "Body appearance" })
    .getByRole("button", { name: "Apply" })
    .click();
  await expect.poll(async () => (await sample(corner)).equals(original)).toBe(false);
  expect(await sample(top)).toEqual(originalPin);
  const painted = await sample(corner);
  await controls.click();
  await page.getByRole("button", { name: "Appearance…", exact: true }).click();
  await page.getByLabel("Custom colour").fill("#ff0055");
  await expect(card.locator("output")).toHaveText("#FF0055");
  await expect(card.locator('[aria-pressed="true"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect(await sample(corner)).toEqual(painted);
  await creator.locator(".step-drawing").click();
  await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
  await expect.poll(() => volume(page)).toBeCloseTo(plate + pin - plateRecess, 1);
  await page.getByTestId("file-menu").click();
  const downloading = page.waitForEvent("download");
  await page.getByTestId("download-doc").click();
  const file = await (await downloading).path();
  if (!file) throw new Error("Missing .cad download");
  const json = readFileSync(file);
  const part = JSON.parse(json.toString());
  expect(part.features.filter((f: { appearance?: unknown }) => f.appearance)).toHaveLength(1);
  await loadExample(page);
  await openCadFile(page, { name: "Plate.cad", mimeType: "application/json", buffer: json });
  await controls.click();
  await page.getByRole("button", { name: "Appearance…", exact: true }).click();
  await expect(page.getByLabel("Custom colour")).toHaveValue("#689687");
  await expect(page.getByLabel("Body finish")).toHaveValue("gloss");
});

testWithExample("listening-room")("translate the console in an exact preview and re-edit or cancel its history step", async ({
  app: page,
}) => {
  const stats = page.getByTestId("mesh-stats");
  await expect(page.getByTestId("body-health")).toContainText("4 bodies");
  const baseVolume = await volume(page);
  const bounds = async () => (await stats.getAttribute("data-bbox"))!.split(",").map(Number);
  const before = await bounds();
  const trigger = page.getByRole("button", {
    name: "Body controls for Console table",
    exact: true,
  });
  await trigger.click();
  await page.getByRole("button", { name: "Move…", exact: true }).click();
  const move = page.getByRole("dialog", { name: "Move body" });
  await move.getByLabel("Move X").fill("55");
  await expect.poll(async () => (await bounds())[3]!).toBeCloseTo(98, 1);
  await expect(page.locator('[data-feature-type="move"]')).toHaveCount(0);
  await move.getByRole("button", { name: "Apply" }).click();
  const step = page.locator('[data-feature-type="move"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(baseVolume, 1);
  expect((await bounds()).slice(0, 3)).toEqual(before.slice(0, 3));
  await step.locator(".step-drawing").click();
  await move.getByLabel("Move X").fill("75");
  await expect.poll(async () => (await bounds())[3]!).toBeCloseTo(118, 1);
  await move.getByRole("button", { name: "Cancel" }).click();
  await expect.poll(async () => (await bounds())[3]!).toBeCloseTo(98, 1);
  await page.getByTestId("undo").click();
  await expect(step).toHaveCount(0);
  await expect.poll(bounds).toEqual(before);
});

locatingPlateTest("a saved translation preserves body identity and exact face measurements", async ({
  app: page,
}) => {
  const pinStep = page.locator('[data-feature-type="revolve"]');
  const pinId = await pinStep.getAttribute("data-feature-id");
  await pinStep.getByRole("button", { name: "Body controls for Loose pin", exact: true }).click();
  await page.getByRole("button", { name: "Move…", exact: true }).click();
  const move = page.getByRole("dialog", { name: "Move body" });
  await move.getByLabel("Move Z").fill("3.5");
  await move.getByRole("button", { name: "Apply" }).click();
  const step = page.locator('[data-feature-type="move"]');
  await expect(step.locator(".body-chip")).toHaveAttribute("data-body-id", pinId!);
  await page.getByTestId("file-menu").click();
  const downloading = page.waitForEvent("download");
  await page.getByTestId("download-doc").click();
  const file = await (await downloading).path();
  if (!file) throw new Error("Missing .cad download");
  const data = readFileSync(file);
  await loadExample(page);
  await openCadFile(page, { name: "Moved pin.cad", mimeType: "application/json", buffer: data });
  await expect(step).toHaveAttribute("data-status", "ok");
  await step.locator(".step-drawing").click();
  await expect(move.getByLabel("Move Z")).toHaveValue("3.5");
  await move.getByLabel("Move Z").fill("7");
  await move.getByRole("button", { name: "Apply" }).click();
  await expect(step).toHaveCount(1);
  await fitView(page);
  await page.getByTestId("model-filter-faces").click();
  await page.getByTestId("model-tool-measure").click();
  const pinTop = await modelScreenPoint(page, [0, 0, 24]);
  const plateTop = await modelScreenPoint(page, [18, 8, 12]);
  await page.mouse.click(pinTop.x, pinTop.y);
  await page.mouse.click(plateTop.x, plateTop.y);
  await expect(page.getByTestId("measure-distance")).toHaveText("12 mm");
});

testWithExample("rounded-plate")("a move inserted before a fillet carries its four existing edge references", async ({
  app: page,
}) => {
  const fillet = page.locator('[data-feature-type="fillet"]');
  await expect(fillet).toHaveAttribute("data-status", "ok");
  // The warm viewport can still show the preceding example until the worker replies.
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", (await fillet.getAttribute("data-feature-id"))!);
  const original = await volume(page);
  const part = createExampleDocumentById("rounded-plate");
  const creator = part.features.find((f) => f.type === "extrude" && f.operation === "new")!;
  const index = part.features.findIndex((f) => f.type === "fillet");
  part.features.splice(index, 0, {
    id: "move-before-round",
    name: "Raise plate",
    type: "move",
    targetBodyId: creator.id,
    delta: [23, 7, 100],
  });
  await openCadFile(page, {
    name: "Raised rounded plate.cad",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(part)),
  });
  await expect(page.locator('[data-feature-type="move"]')).toHaveAttribute("data-status", "ok");
  await expect(fillet).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(original, 1);
});

testWithExample("listening-room")("copy the reading lamp by translation and edit its independent output", async ({ app }) => {
  const source = app.getByRole("button", { name: "Body controls for Reading lamp", exact: true });
  const lampId = await source.getAttribute("data-body-trigger");
  await expect(app.getByTestId("body-health")).toContainText("4 bodies");
  const start = await volume(app);
  const canvas = app.locator("canvas.viewport-canvas");
  const visibleIds = async (): Promise<string[]> => JSON.parse((await canvas.getAttribute("data-visible-bodies"))!);
  await source.click();
  await app.getByRole("button", { name: "Isolate", exact: true }).click();
  await expect.poll(visibleIds).toEqual([lampId]);
  await source.click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  await app.getByRole("group", { name: "Translation operation" }).getByRole("button", { name: "Copy" }).click();
  const dialog = app.getByRole("dialog", { name: "Copy body" });
  await dialog.getByLabel("Move X").fill("32");
  await expect(app.getByTestId("body-health")).toContainText("5 bodies");
  await expect.poll(visibleIds).toHaveLength(2);
  expect(await visibleIds()).toContain(lampId);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect.poll(visibleIds).toEqual([lampId]);
  await app.getByRole("button", { name: "End isolation", exact: true }).click();
  await expect.poll(() => volume(app)).toBeCloseTo(start, 2);
  await source.click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  await app.getByRole("group", { name: "Translation operation" }).getByRole("button", { name: "Copy" }).click();
  await dialog.getByLabel("Move X").fill("32");
  await dialog.getByRole("button", { name: "Apply" }).click();
  const step = app.locator('[data-feature-type="move"]').filter({hasText: "Copy Reading lamp"});
  const id = (await step.getAttribute("data-feature-id"))!;
  await expect(step.locator('[data-output-op="+"]')).toHaveAttribute("data-body-id", copyOutputId(id));
  const copiedVolume = await volume(app);
  expect(copiedVolume).toBeGreaterThan(start);
  await step.getByRole("button", { name: "Hide body" }).click();
  const visible = await visibleIds();
  expect(visible).toContain(lampId);
  expect(visible).not.toContain(copyOutputId(id));
  await step.getByRole("button", { name: "Show body" }).click();
  await step.locator(".body-trigger").click();
  await app.getByLabel("Body name").fill("Desk lamp");
  await app.getByRole("button", { name: "Rename", exact: true }).click();
  await app.getByRole("button", { name: "Appearance…", exact: true }).click();
  await app.getByLabel("Custom colour").fill("#346678");
  await app.getByRole("dialog", {name: "Body appearance"}).getByRole("button", { name: "Apply" }).click();
  await app.getByTestId("file-menu").click();
  const downloading = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const buffer = readFileSync((await (await downloading).path())!);
  const saved = JSON.parse(buffer.toString());
  expect(saved.features.at(-1)).toMatchObject({ id, type: "move", copy: true, delta: [32, 0, 0],
    targetBodyId: lampId, bodyName: "Desk lamp", appearance: {color: "#346678"} });
  await openCadFile(app, { name: "Lamps.cad", mimeType: "application/json", buffer });
  await step.locator(".step-drawing").click();
  await dialog.getByLabel("Move X").fill("40");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => volume(app)).toBeCloseTo(copiedVolume, 2);
  await expect(step.getByRole("button", { name: "Body controls for Desk lamp", exact: true })).toBeVisible();
  await expect(source).toBeVisible();

  // A dependent step follows the copy across edits, including a temporary loss.
  await step.locator(".body-trigger").click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  const move = app.getByRole("dialog", { name: "Move body", exact: true });
  await move.getByLabel("Move Y").fill("10");
  await move.getByRole("button", { name: "Apply" }).click();
  const dependent = app.locator('[data-feature-type="move"]').filter({ hasText: "Move Desk lamp" });
  await expect(dependent).toHaveAttribute("data-status", "ok");
  const creator = app.locator(`[data-feature-id="${id}"]`);
  await creator.locator(".step-drawing").click();
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await move.getByRole("button", { name: "Apply" }).click();
  await app.keyboard.press("Escape");
  await expect(dependent).toHaveAttribute("data-status", "error");
  await creator.locator(".step-drawing").click();
  await move.getByRole("button", { name: "Copy", exact: true }).click();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await app.keyboard.press("Escape");
  await expect(dependent).toHaveAttribute("data-status", "ok");
  await expect(dependent.locator(".body-chip")).toHaveAttribute("data-body-id", copyOutputId(id));
});

testWithExample("listening-room")("a linear pattern retains the chosen lamp when its count and pitch change", async ({ app }) => {
  await expect(app.getByTestId("body-health")).toContainText("4 bodies");
  const start = await volume(app);
  const source = app.getByRole("button", { name: "Body controls for Reading lamp", exact: true });
  await source.click();
  await app.getByRole("button", { name: "Linear pattern…" }).click();
  const dialog = app.getByRole("dialog", { name: "Linear body pattern" });
  const apply = dialog.getByRole("button", { name: "Apply" });
  await dialog.getByLabel("Pattern pitch in millimetres").fill("0");
  await expect(apply).toBeDisabled();
  await dialog.getByLabel("Pattern pitch in millimetres").fill("-35");
  await dialog.getByLabel("Pattern direction").selectOption("Y");
  await expect(app.getByTestId("body-health")).toContainText("6 bodies");
  await apply.click();
  const pattern = app.locator('[data-feature-type="pattern"]');
  const second = pattern.getByRole("button", { name: "Body controls for Reading lamp · 2", exact: true });
  const secondId = await second.getAttribute("data-body-trigger");
  await second.click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  const move = app.getByRole("dialog", { name: "Move body", exact: true });
  await move.getByLabel("Move Z").fill("8");
  await move.getByRole("button", { name: "Apply" }).click();
  const downstream = app.locator('[data-feature-type="move"]').filter({ hasText: "Move Reading lamp · 2" });
  const six = await volume(app);
  await pattern.locator(".step-drawing").click();
  await dialog.getByLabel("Instance count including original").fill("4");
  await dialog.getByLabel("Pattern pitch in millimetres").fill("40");
  await apply.click();
  await app.keyboard.press("Escape");
  await expect(downstream).toHaveAttribute("data-status", "ok");
  await expect(downstream.locator(".body-chip")).toHaveAttribute("data-body-id", secondId!);
  await expect.poll(() => volume(app)).toBeCloseTo(start + 1.5 * (six - start), 1);
  await app.getByTestId("file-menu").click();
  const download = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  await openCadFile(app, (await (await download).path())!);
  await expect(app.getByTestId("body-health")).toContainText("7 bodies");
  await expect(downstream).toHaveAttribute("data-status", "ok");
});

testWithExample(null)("a mounting post in the second row keeps its Move when the grid widens", async ({ app }) => {
  const part = createDocument(addCircle(emptySketch(), { point: [0, 0] }, 2), { extrudeId: "post", height: 6 });
  const post = part.features.find(step => step.type === "extrude")!;
  post.bodyName = "Mounting post";
  await openCadFile(app, { name: "Posts.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(part)) });
  await app.getByRole("button", { name: "Body controls for Mounting post", exact: true }).click();
  await app.getByRole("button", { name: "Linear pattern…", exact: true }).click();
  const dialog = app.getByRole("dialog", { name: "Linear body pattern" });
  const apply = dialog.getByRole("button", { name: "Apply" });
  await dialog.getByLabel("Instance count including original").fill("2");
  await dialog.getByLabel("Second world axis").selectOption("Y");
  await dialog.getByLabel("Second direction count").fill("129");
  await expect(apply).toBeDisabled();
  await expect(dialog.getByRole("status")).toContainText("256");
  await dialog.getByLabel("Second direction count").fill("2");
  await dialog.getByLabel("Second direction pitch").fill("-15");
  await expect.poll(() => meshBounds(app)).toBe("-2,-17,0,22,2,6");
  await apply.click();
  const pattern = app.locator('[data-feature-type="pattern"]');
  await pattern.getByRole("button", { name: "Outputs of Linear pattern" }).click();
  const list = app.getByRole("dialog", { name: "Output bodies" });
  const corner = list.getByRole("button", { name: "Mounting post · 2, 2", exact: true });
  const cornerId = await corner.locator("..").getAttribute("data-body-id");
  await corner.click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  const move = app.getByRole("dialog", { name: "Move body", exact: true });
  // Moving the corner clear in both directions makes the final bounds identify the exact cell.
  await move.getByLabel("Move X").fill("100");
  await move.getByLabel("Move Y").fill("-100");
  await move.getByLabel("Move Z").fill("10");
  await move.getByRole("button", { name: "Apply" }).click();
  await pattern.locator(".step-drawing").click();
  await dialog.getByLabel("Instance count including original").fill("3");
  await apply.click();
  await app.keyboard.press("Escape");
  const checkPosts = async () => {
    await expect(app.getByTestId("body-health")).toContainText("6 bodies");
    const moved = app.locator('[data-feature-type="move"]');
    await expect(moved).toHaveAttribute("data-status", "ok");
    await expect(moved.locator(".body-chip")).toHaveAttribute("data-body-id", cornerId!);
    await expect.poll(() => meshBounds(app)).toBe("-2,-117,0,122,2,16");
  };
  await checkPosts();
  await app.getByTestId("file-menu").click();
  const download = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  await openCadFile(app, (await (await download).path())!);
  await checkPosts();
});
