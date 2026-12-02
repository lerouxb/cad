import { createDocument, createExtrudeFeature, createSketchFeature } from "../src/core/doc/create";
import { patternOutputIds } from "../src/core/doc/bodies";
import { addCircle, addRectangle, emptySketch } from "../src/core/sketch/create";
import { expect, meshBounds, openCadFile, testWithExample, volume } from "./support/app";

testWithExample(null)("a patterned gauge pin keeps its clearance cut after changing count and sweep", async ({ app }) => {
  const gauge = createDocument(addRectangle(emptySketch(), [-2, 5], [2, 11]), { extrudeId: "plate", height: 2 });
  const section = createSketchFeature(addCircle(emptySketch(), { point: [8, 0] }, 1));
  gauge.features.push(section, createExtrudeFeature(section.id, { id: "pin", name: "Gauge pin", height: 4 }));
  await openCadFile(app, { name: "Gauge.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(gauge)) });
  await app.getByTestId("feature-pin").locator(".body-trigger").click();
  await app.getByRole("button", { name: "Circular pattern…", exact: true }).click();
  const patternForm = app.getByRole("dialog", { name: "Circular body pattern" });
  await expect.poll(() => meshBounds(app)).toBe("-9,-9,0,9,11,4");
  await patternForm.getByRole("button", { name: "Apply" }).click();
  const pattern = app.locator('[data-feature-type="pattern"]');
  const id = (await pattern.getAttribute("data-feature-id"))!;
  const secondId = patternOutputIds({ id, count: 4 })[0]!;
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
});
