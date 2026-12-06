import { pocketEnclosure } from "../src/core/doc/workshopExamples";
import { pocketEnclosureVolume } from "../src/core/doc/exampleMetrics";
import { createDocument, createExtrudeFeature, createSketchFeature } from "../src/core/doc/create";
import { addCircle, addRectangle, emptySketch } from "../src/core/sketch/create";
import { expect, meshBounds, openCadFile, testWithExample, volume } from "./support/app";

testWithExample(null)("a patterned gauge pin keeps its clearance cut after changing count and sweep", async ({ app }) => {
  const gauge = createDocument(addRectangle(emptySketch(), [-2, 5], [2, 11]), { extrudeId: "plate", height: 2 });
  const section = createSketchFeature(addCircle(emptySketch(), { point: [8, 0] }, 1));
  gauge.features.push({ type: "datumAxis", id: "spindle", name: "Spindle", targetBodyId: "plate", edge: {
    kind: "edge", faces: [
      { kind: "face", source: "plate", role: "right", hint: { entityType: "face", normal: [1, 0, 0] } },
      { kind: "face", source: "plate", role: "front", hint: { entityType: "face", normal: [0, -1, 0] } },
    ], hint: { entityType: "edge", midpoint: [2, 5, 1], length: 2 },
  } });
  gauge.features.push(section, createExtrudeFeature(section.id, { id: "pin", name: "Gauge pin", height: 4 }));
  await openCadFile(app, { name: "Gauge.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(gauge)) });
  await app.getByTestId("feature-pin").locator(".body-trigger").click();
  await app.getByRole("button", { name: "Circular pattern…", exact: true }).click();
  const patternForm = app.getByRole("dialog", { name: "Circular body pattern" });
  await expect.poll(() => meshBounds(app)).toBe("-9,-9,0,9,11,4");
  await patternForm.getByLabel("Rotation axis").selectOption({ label: "Spindle" });
  await expect.poll(() => meshBounds(app)).toBe("-5,-2,0,9,12,4");
  await patternForm.getByLabel("Rotation axis").selectOption("Z");
  await patternForm.getByRole("button", { name: "Apply" }).click();
  const pattern = app.locator('[data-feature-type="pattern"]');
  const id = (await pattern.getAttribute("data-feature-id"))!;
  const secondId = `output:${encodeURIComponent(id)}/instance-2`;
  await app.getByRole("button", { name: "Insert after Circular pattern", exact: true }).click();
  await app.getByRole("button", { name: "Combine…", exact: true }).click();
  const combine = app.getByRole("dialog", { name: "Combine bodies" });
  await combine.getByLabel("Target body").selectOption("plate");
  await combine.getByLabel("Tool body").selectOption(secondId);
  await combine.getByRole("button", { name: "Keep tool", exact: true }).click();
  await combine.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => volume(app)).toBeCloseTo(48 + 14 * Math.PI, 1);

  await pattern.locator(".step-drawing").click();
  await patternForm.getByLabel("Instance count including original").fill("3");
  await patternForm.getByRole("button", { name: "180°", exact: true }).click();
  await patternForm.getByRole("button", { name: "Apply" }).click();
  await app.keyboard.press("Escape");
  await expect.poll(() => meshBounds(app)).toBe("-9,-1,0,9,11,4");
  await expect.poll(() => volume(app)).toBeCloseTo(48 + 10 * Math.PI, 1);
  await expect.poll(() => app.evaluate(async () => JSON.parse((await window.readSavedCad())!).features
    .find((f: { type: string }) => f.type === "pattern").circular.sweep)).toBe(180);
  await app.reload();
  await expect.poll(() => volume(app)).toBeCloseTo(48 + 10 * Math.PI, 1);
  await expect(app.locator('[data-feature-type="combine"]')).toHaveAttribute("data-status", "ok");
  // Move the guide plate while leaving the pin's sketch in place.
  const plateSketch = gauge.features[0]!;
  if (plateSketch.type !== "sketch") throw new Error("Missing plate sketch");
  for (const point of plateSketch.sketch.points) point.x += 1;
  gauge.features.push({ type: "pattern", id: "bolt-circle", name: "Bolt circle", targetBodyId: "pin",
    axis: "Z", pitch: 0, count: 4, circular: { datumAxisId: "spindle", pivot: [0,0,0], sweep: 360 } });
  await openCadFile(app, { name: "Moved spindle.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(gauge)) });
  await expect.poll(() => meshBounds(app)).toBe("-3,-1,0,9,11,4");
  gauge.features.find(f => f.id === "spindle")!.suppressed = true;
  await openCadFile(app, { name: "Lost spindle.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(gauge)) });
  await expect(app.getByTestId("feature-bolt-circle")).toHaveAttribute("data-status", "error");
});

testWithExample(null)("repeats a mirrored vent with its original on one lid", async ({ app }) => {
  const enclosure = pocketEnclosure();
  enclosure.features = enclosure.features.filter(f => !["lid-vent-row", "lid-vent-mirror", "display-lid"].includes(f.id));
  await openCadFile(app, { name: "Vent pair.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(enclosure)) });
  await app.getByRole("button", { name: "Actions for Cut first vent", exact: true }).click();
  await app.getByRole("button", { name: "Mirror this cut…" }).click();
  const mirror = app.getByRole("dialog", { name: "Mirror cut" });
  await mirror.getByLabel("Mirror plane").selectOption("XZ");
  await mirror.getByRole("button", { name: "Apply" }).click();
  await app.getByRole("button", { name: "Actions for Mirror cut", exact: true }).click();
  await app.getByRole("button", { name: "Pattern this cut…" }).click();
  await app.getByRole("button", { name: "Linear", exact: true }).click();
  const pattern = app.getByRole("dialog", { name: "Linear cut pattern" });
  await pattern.getByLabel("Pattern pitch in millimetres").fill("7");
  await pattern.getByLabel("Instance count including original").fill("5");
  await expect(pattern.getByRole("status")).toHaveText("5 cuts on one body");
  const original = pattern.getByRole("checkbox", { name: /Cut first vent/ });
  await original.check();
  await expect(pattern.getByRole("status")).toHaveText("10 cuts on one body");
  await pattern.getByRole("button", { name: "Apply" }).click();
  const tenVents = pocketEnclosureVolume(62, 10);
  await expect.poll(() => volume(app)).toBeCloseTo(tenVents, 1);
  await expect.poll(() => app.evaluate(async () => JSON.parse((await window.readSavedCad())!).features
    .some((step: { type: string; includeOriginalCut?: boolean }) => step.type === "pattern" && step.includeOriginalCut))).toBe(true);
  await app.reload();
  await app.locator('[data-feature-type="pattern"] .step-drawing').click();
  await expect(original).toBeChecked();
  // Reducing the count can leave only the source pair. Growing it restores the other stations.
  await pattern.getByLabel("Instance count including original").fill("2");
  await pattern.locator("summary").click();
  const skipSecond = pattern.getByRole("button", { name: "Skip instance 2" });
  await skipSecond.click();
  await expect(pattern.getByRole("status")).toHaveText("2 cuts on one body");
  await pattern.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => volume(app)).toBeCloseTo(pocketEnclosureVolume(62, 2), 1);
  await app.locator('[data-feature-type="pattern"] .step-drawing').click();
  await pattern.getByLabel("Instance count including original").fill("5");
  await pattern.locator("summary").click();
  await expect(skipSecond).toHaveAttribute("aria-pressed", "true");
  await skipSecond.click();
  await original.uncheck();
  await pattern.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => volume(app)).toBeCloseTo(tenVents + 4 * (8 + Math.PI) * 3, 1);
});

testWithExample(null)("mirrored button holes follow a finite stop face and recover when a station misses", async ({ app }) => {
  const part = createDocument(addRectangle(emptySketch(), [-10,-8], [10,8]), { extrudeId: "case", height: 6 });
  const outline = createSketchFeature(addRectangle(emptySketch(), [-8,-3], [8,3]));
  const stop = { ...createExtrudeFeature(outline.id, { id: "stop", height: 1 }), startOffset: 3 };
  const button = createSketchFeature(addCircle(emptySketch(), { point: [4,0] }, 1));
  const cut = createExtrudeFeature(button.id, { name: "Button hole", id: "button", height: 2 });
  cut.operation = "cut";
  cut.targetBodyId = "case";
  part.features.push(outline, stop, button, cut);
  const open = () => openCadFile(app, { name: "Button case.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(part)) });
  await open();
  await app.getByTestId("feature-button").locator(".step-drawing").click();
  await app.getByLabel("Extrude end condition").selectOption("toPlane");
  await app.getByRole("button", { name: "Pick face" }).click();
  const face = app.getByLabel("End face", { exact: true });
  const upper = face.getByRole("option", { name: /Z = 4 mm$/ }).first();
  await face.selectOption((await upper.getAttribute("value"))!);
  await app.getByTestId("feature-popover-apply").click();
  await expect.poll(() => volume(app)).toBeCloseTo(1920 + 96 - 4 * Math.PI, 1);
  cut.end = "toPlane";
  cut.limit = await app.evaluate(async () => JSON.parse((await window.readSavedCad())!).features.at(-1).limit);
  await app.getByRole("button", { name: "Actions for Button hole", exact: true }).click();
  await app.getByRole("button", { name: "Mirror this cut…" }).click();
  const dialog = app.getByRole("dialog", { name: "Mirror cut" });
  await dialog.getByLabel("Mirror plane").selectOption("YZ");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => volume(app)).toBeCloseTo(1920 + 96 - 8 * Math.PI, 1);
  part.features.push({ type: "mirror", id: "pair", name: "Button pair", cutFeatureId: "button", targetBodyId: "case", plane: { kind: "world", plane: "YZ" } });
  stop.height = 2;
  for (const point of outline.sketch.points) point.x += 6;
  await open();
  await expect(app.getByTestId("feature-pair")).toHaveAttribute("data-status", "error");
  await expect.poll(() => volume(app)).toBeCloseTo(1920 + 192 - 5 * Math.PI, 1);
  for (const point of outline.sketch.points) point.x -= 6;
  await open();
  await expect.poll(() => volume(app)).toBeCloseTo(1920 + 192 - 10 * Math.PI, 1);
});
