import { createDatumPlaneFeature, createDocument, createExtrudeFeature, createSketchFeature } from "../src/core/doc/create";
import { datumDefinitionFrame } from "../src/core/doc/support";
import { addRectangle, emptySketch } from "../src/core/sketch/create";
import { expect, openCadFile, testWithExample, volume } from "./support/app";

function standoffGauge() {
  const board = createDocument(addRectangle(emptySketch(), [-10,-10], [10,10]), { extrudeId: "board", height: 1, name: "Board gauge" });
  const mounting = { kind: "offset", base: { kind: "world", plane: "XY" }, distance: 6 } as const;
  const sketch = createSketchFeature(addRectangle(emptySketch(), [-1,-1], [1,1]), { name: "Post section" });
  board.features.push(
    { type: "move", id: "board-height", name: "Board height", targetBodyId: "board", delta: [0,0,8] },
    createDatumPlaneFeature(mounting, datumDefinitionFrame(mounting)!, { id: "mount", name: "Mounting plane" }),
    sketch, createExtrudeFeature(sketch.id, { id: "post", name: "Standoff", height: 2 }),
  );
  return board;
}

testWithExample(null)("a standoff follows a datum or the moving board underside", async ({ app }) => {
  await openCadFile(app, { name: "Gauge.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(standoffGauge())) });
  const post = app.getByTestId("feature-post");
  await post.locator(".step-drawing").click();
  await app.getByLabel("Extrude end condition").selectOption("toPlane");
  await app.getByLabel("Extrude end target").selectOption("mount");
  await expect.poll(() => volume(app)).toBeCloseTo(424, 1);
  await app.getByRole("button", { name: "Pick face" }).click();
  const face = app.getByLabel("End face", { exact: true });
  const underside = face.getByRole("option", { name: /Z = 8 mm$/ }).first();
  await face.selectOption((await underside.getAttribute("value"))!);
  await expect.poll(() => volume(app)).toBeCloseTo(432, 1);
  await app.getByTestId("feature-popover-apply").click();
  await app.getByTestId("feature-board-height").locator(".step-drawing").click();
  await app.getByLabel("Move Z").fill("11");
  await app.getByRole("dialog", { name: "Move body" }).getByRole("button", { name: "Apply" }).click();
  await post.locator(".step-drawing").click();
  await expect.poll(() => volume(app)).toBeCloseTo(444, 1);
  const saved = await app.evaluate(async () => JSON.parse((await window.readSavedCad())!));
  const end = saved.features.find((step: { id: string }) => step.id === "post").limit;
  end.ref.role = "obsolete-end-face";
  saved.id = "gauge-with-lost-end";
  await openCadFile(app, { name: "Lost face.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)) });
  await expect(post).toHaveAttribute("data-status", "error");
  await post.locator(".step-drawing").click();
  await expect(app.getByTestId("feature-popover-apply")).toBeDisabled();
  await app.getByRole("button", { name: "Pick face" }).click();
  const replacement = face.getByRole("option", { name: /Z = 11 mm$/ }).first();
  await face.selectOption((await replacement.getAttribute("value"))!);
  await app.getByTestId("feature-popover-apply").click();
  await expect.poll(() => volume(app)).toBeCloseTo(444, 1);
});
