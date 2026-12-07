import { readFileSync } from "node:fs";
import { createDocument, createDatumPlaneFeature, createSketchFeature, createExtrudeFeature } from "../src/core/doc/create";
import { splitOutputId } from "../src/core/doc/bodies";
import { datumDefinitionFrame } from "../src/core/doc/support";
import type { DatumPlaneDefinition, Doc } from "../src/core/doc/types";
import { addRectangle, emptySketch } from "../src/core/sketch/create";
import { openCadFile, testWithExample, expect, volume, meshBounds, setSlider, toggleStepSuppression } from "./support/app";
import { dragScreen } from "./support/sketch";
import { fitView, modelScreenPoint } from "./support/model";

import { createExampleDocumentById } from "../src/core/doc/examples";

function blockWithPartingPlane() {
  const doc = createDocument(addRectangle(emptySketch(), [-20, -12], [20, 12]), { height: 12, extrudeId: "block" });
  const definition: DatumPlaneDefinition = { kind: "offset", base: { kind: "world", plane: "YZ" }, distance: 3 };
  doc.features.push(createDatumPlaneFeature(definition, datumDefinitionFrame(definition)!, { id: "parting", name: "Parting plane", hidden: true }));
  return doc;
}

testWithExample(null)("split previews both signed halves, preserves a downstream Move and recovers after the plane misses", async ({ app }) => {
  const doc = blockWithPartingPlane();
  await openCadFile(app, {
    name: "Block.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  const blockVolume = 40 * 24 * 12;
  await expect.poll(() => volume(app)).toBeCloseTo(blockVolume);
  await app.getByRole("button", { name: "Insert after Parting plane", exact: true }).click();
  await app.getByRole("button", { name: "Split body…", exact: true }).click();
  const dialog = app.getByRole("dialog", { name: "Split body" });
  const apply = dialog.getByRole("button", { name: "Apply" });
  await expect(apply).toBeEnabled();
  await dialog.getByLabel("Splitting plane").selectOption("XY");
  await expect(dialog.getByRole("status")).toContainText("interior");
  await expect(apply).toBeDisabled();
  await dialog.getByLabel("Splitting plane").selectOption("datum/parting");
  await apply.click();
  const split = app.locator('[data-feature-type="split"]');
  const id = (await split.getAttribute("data-feature-id"))!;
  const sides = [splitOutputId(id, "positive"), splitOutputId(id, "negative")];
  const canvas = app.locator("canvas.viewport-canvas");
  await expect(split.locator(".step-bodies > *")).toHaveCount(1);
  await expect(canvas).toHaveAttribute("data-visible-bodies", JSON.stringify(sides));
  const outputs = split.getByRole("button", { name: "Outputs of Split body" });
  await expect(outputs).toHaveText("3 bodies ▾");
  await outputs.click();
  const list = app.getByRole("dialog", { name: "Output bodies" });
  await expect(list.locator('[data-output-op="−"]')).toHaveAttribute("data-body-id", "block");
  await list.getByRole("button", { name: /Hide .*negative/ }).click();
  await expect(canvas).toHaveAttribute("data-visible-bodies", JSON.stringify([sides[0]]));
  await list.getByRole("button", { name: /Show .*negative/ }).click();
  await list.locator(".body-trigger").first().click();
  await app.getByRole("button", { name: "Back to bodies" }).click();
  await expect(list.locator(".body-trigger").first()).toBeFocused();
  await list.locator(".body-trigger").first().click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  const moveDialog = app.getByRole("dialog", { name: "Move body" });
  await moveDialog.getByLabel("Move Z").fill("15");
  await moveDialog.getByRole("button", { name: "Apply" }).click();
  const move = app.locator('[data-feature-type="move"]');
  await expect(move).toHaveAttribute("data-status", "ok");
  await app.getByTestId("file-menu").click();
  const downloading = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const file = (await (await downloading).path())!;
  const buffer = readFileSync(file);
  const saved = JSON.parse(buffer.toString()) as Doc;
  expect(saved.features.at(-1)).toMatchObject({ type: "move", targetBodyId: sides[0] });
  await openCadFile(app, { name: "Split.cad", mimeType: "application/json", buffer });
  const editPlane = async (distance: number) => {
    await app.getByTestId("feature-parting").locator(".step-drawing").click();
    await app.getByTestId("datum-distance").fill(String(distance));
    await app.getByTestId("datum-popover-apply").click();
    await move.locator(".step-drawing").click();
  };
  await editPlane(50);
  await expect(split).toHaveAttribute("data-status", "error");
  await expect(move).toHaveAttribute("data-status", "error");
  await expect(canvas).toHaveAttribute("data-visible-bodies", '["block"]');
  await app.keyboard.press("Escape");
  await editPlane(-5);
  await expect(move).toHaveAttribute("data-status", "ok");
  await expect(canvas).toHaveAttribute("data-visible-bodies", JSON.stringify(sides));
  await expect.poll(() => volume(app)).toBeCloseTo(blockVolume);
  await app.keyboard.press("Escape");
  await fitView(app);
  await app.getByTestId("model-tool-measure").click();
  const top = await modelScreenPoint(app, [14, 0, 27]);
  await app.mouse.click(top.x, top.y);
  await expect(app.getByTestId("measure-area")).toHaveText("600 mm²");
});

testWithExample(null)("repair a missing splitting plane and explicitly reassign a Move of the original body", async ({ app }) => {
  const doc = createDocument(addRectangle(emptySketch(), [-20, -12], [20, 12]), { height: 12, extrudeId: "blank" });
  doc.features.push({ id: "part", type: "split", name: "Part the blank", targetBodyId: "blank",
    plane: { kind: "datum", featureId: "lost-datum" } },
    { id: "shift", type: "move", name: "Raise blank", targetBodyId: "blank", delta: [0, 0, 15] });
  await openCadFile(app, {
    name: "Repair.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  const split = app.getByTestId("feature-part");
  const move = app.getByTestId("feature-shift");
  await expect(split).toHaveAttribute("data-status", "error");
  await expect(move).toHaveAttribute("data-status", "ok");
  await split.locator(".step-drawing").click();
  const dialog = app.getByRole("dialog", { name: "Split body" });
  await expect(dialog.getByRole("status")).toContainText("splitting plane is unavailable");
  await dialog.getByLabel("Splitting plane").selectOption("YZ");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await move.locator(".step-drawing").click();
  const repair = app.getByRole("dialog", { name: "Move body" });
  await expect(move).toHaveAttribute("data-status", "error");
  await expect(repair.getByRole("button", { name: "Apply" })).toBeDisabled();
  await repair.getByLabel("Replace missing body").selectOption(splitOutputId("part", "negative"));
  await repair.getByRole("button", { name: "Apply" }).click();
  await expect(move).toHaveAttribute("data-status", "ok");
});


testWithExample(null)("an offset on the split face stays attached as the parting plane moves", async ({ app }) => {
  const doc = blockWithPartingPlane();
  const positive = splitOutputId("part", "positive");
  doc.features.push({ id: "part", type: "split", name: "Part the blank", targetBodyId: "block",
    plane: { kind: "datum", featureId: "parting" } },
    { id: "relief", type: "offset", name: "Relieve parting face", distance: -2,
      faces: [{ kind: "face", source: positive, role: "split:section", hint: {
        entityType: "face", surfaceType: "PLANE", centroid: [3, 0, 6], normal: [-1, 0, 0], area: 24 * 12,
      } }] });
  await openCadFile(app, {
    name: "Relief.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  const relief = app.getByTestId("feature-relief");
  const checkCut = async () => {
    await expect(relief).toHaveAttribute("data-status", "ok");
    await expect.poll(() => volume(app)).toBeCloseTo((40 - 2) * 24 * 12);
    await expect(relief.locator(".body-chip")).toHaveAttribute("data-body-id", positive);
  };
  await checkCut();
  await app.getByTestId("feature-parting").locator(".step-drawing").click();
  await app.getByTestId("datum-distance").fill("-7");
  await app.getByTestId("datum-popover-apply").click();
  await app.keyboard.press("Escape");
  await checkCut();
});

testWithExample("gauge-pins")("splitting a gauge pin from its chip keeps the other extrude output", async ({ app }) => {
  const list = app.getByRole("dialog", { name: "Output bodies" });
  const pins = app.locator('[data-feature-type="extrude"] .step-bodies');
  const small = await pins.locator(".body-chip").nth(1).getAttribute("data-body-id");
  await pins.getByRole("button", { name: "Body controls for Large pin", exact: true }).click();
  await app.getByRole("button", { name: "Appearance…", exact: true }).click();
  const appearance = app.getByRole("dialog", { name: "Body appearance" });
  await appearance.getByLabel("Custom colour").fill("#a27643");
  await appearance.getByRole("button", { name: "Apply" }).click();
  await pins.getByRole("button", { name: "Body controls for Large pin", exact: true }).click();
  await app.getByRole("button", { name: "Split body…", exact: true }).click();
  const dialog = app.getByRole("dialog", { name: "Split body" });
  await expect(dialog.getByLabel("Splitting plane")).toHaveValue("XZ");
  await dialog.getByRole("button", { name: "Apply" }).click();
  const split = app.locator('[data-feature-type="split"]');
  const id = (await split.getAttribute("data-feature-id"))!;
  const canvas = app.locator("canvas.viewport-canvas");
  await expect.poll(() => canvas.evaluate(el => JSON.parse((el as HTMLElement).dataset.visibleBodies!).sort()))
    .toEqual([small, splitOutputId(id, "negative"), splitOutputId(id, "positive")].sort());
  await expect.poll(() => volume(app)).toBeCloseTo(Math.PI * (4 ** 2 + 6 ** 2) * 18, 1);
  const editAppearance = async (side: string) => {
    await split.getByRole("button", { name: "Outputs of Split body" }).click();
    await list.getByRole("button", { name: `Large pin · ${side}`, exact: true }).click();
    await app.getByRole("button", { name: "Appearance…", exact: true }).click();
  };
  await editAppearance("positive");
  await expect(appearance.getByLabel("Custom colour")).toHaveValue("#a27643");
  await appearance.getByLabel("Custom colour").fill("#4488aa");
  await appearance.getByRole("button", { name: "Apply" }).click();
  await editAppearance("negative");
  await expect(appearance.getByLabel("Custom colour")).toHaveValue("#a27643");
  await appearance.getByRole("button", { name: "Cancel" }).click();
  await editAppearance("positive");
  await expect(appearance.getByLabel("Custom colour")).toHaveValue("#4488aa");
  await appearance.getByRole("button", { name: "Default" }).click();
  await expect(appearance.getByLabel("Custom colour")).toHaveValue("#a27643");
  await appearance.getByRole("button", { name: "Apply" }).click();
});

testWithExample(null)("a seating face drives the parting plane and a lost reference can be reselected", async ({ app }) => {
  const doc = blockWithPartingPlane();
  const seating = createSketchFeature(addRectangle(emptySketch(), [28, -5], [38, 5]));
  doc.features.push(seating, { ...createExtrudeFeature(seating.id, { id: "seat", height: 5 }), bodyName: "PCB seat" },
    { type: "split", id: "part", name: "Separate lid", targetBodyId: "block", plane: { kind: "world", plane: "XZ" } },
    { type: "move", id: "lift", name: "Lift lower half", targetBodyId: splitOutputId("part", "negative"), delta: [0, 0, 30] });
  await openCadFile(app, { name: "Seat.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
  const split = app.getByTestId("feature-part");
  const lift = app.getByTestId("feature-lift");
  const seat = app.getByTestId("feature-seat");
  await fitView(app);
  const dialog = app.getByRole("dialog", { name: "Split body" });
  await split.locator(".step-drawing").click();
  await dialog.getByRole("button", { name: "Pick model face" }).click();
  await dialog.getByLabel("Splitting face").selectOption({ label: "PCB seat · Z = 5 mm" });
  await expect(dialog.getByRole("button", { name: "Apply" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Reselect face" }).click();
  await expect(app.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", "seat");
  const top = await modelScreenPoint(app, [33, 0, 5]);
  const handle = (await dialog.locator(".body-editor-handle").boundingBox())!;
  await dragScreen(app, handle.x + 8, handle.y + 5, 28, 152);
  await app.mouse.click(top.x, top.y);
  await expect(dialog.getByLabel("Splitting face")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Apply" }).click();
  await lift.locator(".step-drawing").click();
  await expect.poll(() => meshBounds(app)).toBe("-20,-12,0,38,12,35");
  await app.keyboard.press("Escape");
  await seat.locator(".step-drawing").click();
  await setSlider(app.getByTestId("height-slider"), 8);
  await app.getByTestId("feature-popover-apply").click();
  await lift.locator(".step-drawing").click();
  await expect.poll(() => meshBounds(app)).toBe("-20,-12,0,38,12,38");
  await app.keyboard.press("Escape");
  await app.getByTestId("file-menu").click();
  const download = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  await openCadFile(app, (await (await download).path())!);
  await expect(lift).toHaveAttribute("data-status", "ok");
  await expect.poll(() => meshBounds(app)).toBe("-20,-12,0,38,12,38");
  await seat.locator(".step-drawing").click();
  await toggleStepSuppression(app);
  await split.locator(".step-drawing").click();
  await expect(dialog.getByRole("status")).toContainText("referenced planar face is missing");
  await expect(dialog.getByRole("button", { name: "Apply" })).toBeDisabled();
  await expect.poll(() => volume(app)).toBeCloseTo(40 * 24 * 12);
  await dialog.getByRole("button", { name: "Reselect face" }).click();
  await app.keyboard.press("Escape");
  await dialog.getByLabel("Splitting plane").selectOption("datum/parting");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await lift.locator(".step-drawing").click();
  await expect(lift).toHaveAttribute("data-status", "ok");
  await expect.poll(() => meshBounds(app)).toBe("-20,-12,0,20,12,42");
});

testWithExample(null)("a closed chamfered case splits into a hollow case and lid", async ({ app }) => {
  const doc = createExampleDocumentById("chamfered-plate");
  const plane: DatumPlaneDefinition = { kind: "offset", base: { kind: "world", plane: "XY" }, distance: 6 };
  doc.features.push(createDatumPlaneFeature(plane, datumDefinitionFrame(plane)!, { id: "seam", name: "Lid seam", hidden: true }));
  await openCadFile(app, { name: "Case.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
  const shellVolume = (t: number) => {
    const innerChamfer = Math.max(0, 2 - (2 - Math.sqrt(2)) * t);
    return 60 * (40 * 12 - 4) - (60 - 2*t) * ((40 - 2*t) * (12 - 2*t) - innerChamfer ** 2);
  };
  await app.getByTestId("feature-chamfered-top").locator(".body-trigger").click();
  await app.getByRole("button", { name: "Shell body…" }).click();
  await app.getByTestId("shell-feature-thickness").fill("2.5");
  await expect.poll(() => volume(app)).toBeCloseTo(shellVolume(2.5), 1);
  await expect(app.getByTestId("body-health")).toHaveAttribute("data-shells", "2");
  await app.getByTestId("shell-feature-apply").click();
  const shell = app.locator('[data-feature-type="shell"]');
  await shell.locator(".body-trigger").click();
  await app.getByRole("button", { name: "Split body…", exact: true }).click();
  const splitEditor = app.getByRole("dialog", { name: "Split body" });
  await splitEditor.getByLabel("Splitting plane").selectOption("datum/seam");
  await splitEditor.getByRole("button", { name: "Apply" }).click();
  const split = app.locator('[data-feature-type="split"]');
  await expect(split).toHaveAttribute("data-status", "ok");
  await shell.locator(".step-drawing").click();
  await app.getByTestId("shell-feature-thickness").fill("2");
  await app.getByTestId("shell-feature-apply").click();
  await split.locator(".step-drawing").click();
  await expect.poll(() => volume(app)).toBeCloseTo(shellVolume(2), 1);
  await app.getByTestId("file-menu").click();
  const downloading = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const buffer = readFileSync((await (await downloading).path())!);
  await openCadFile(app, { name: "Case.cad", mimeType: "application/json", buffer });
  await expect.poll(() => volume(app)).toBeCloseTo(shellVolume(2), 1);
  const health = app.getByTestId("body-health");
  await expect(health).toHaveAttribute("data-valid", "true");
  await expect(health).toHaveAttribute("data-bodies", "2");
  await expect(health).toHaveAttribute("data-shells", "2");
  await app.getByRole("button", { name: "View options" }).click();
  await app.getByRole("button", { name: "Section view", exact: true }).click();
  await app.getByLabel("Section plane", { exact: true }).selectOption("YZ");
  const id = (await split.getAttribute("data-feature-id"))!;
  for (const side of ["positive", "negative"] as const) {
    await expect(app.locator(".viewport-canvas")).toHaveAttribute("data-section-bodies", new RegExp(splitOutputId(id, side)));
  }
});
