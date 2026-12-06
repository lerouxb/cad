import { readFileSync } from "node:fs";
import { createDatumPlaneFeature, createDocument, createExtrudeFeature, createSketchFeature } from "../src/core/doc/create";
import { datumDefinitionFrame } from "../src/core/doc/support";
import { addRectangle, emptySketch } from "../src/core/sketch/create";
import { fitView, modelScreenPoint, scanVisibleEdges } from "./support/model";
import { expect, meshBounds, openCadFile, testWithExample, volume } from "./support/app";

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
  await post.locator(".step-drawing").click();
  await app.getByRole("button", { name: "Pick start face" }).click();
  const start = app.getByLabel("Start face", { exact: true });
  const startFace = start.getByRole("option", { name: /Z = 11 mm$/ }).first();
  await start.selectOption((await startFace.getAttribute("value"))!);
  await app.getByTestId("extrude-start-offset").fill("-2.5");
  await app.getByTestId("extrude-end-offset").fill("-1.75");
  await expect.poll(() => volume(app)).toBeCloseTo(403, 1);
  await app.getByTestId("extrude-end-offset").fill("1.75");
  await expect.poll(() => volume(app)).toBeCloseTo(417, 1);
  await app.getByTestId("feature-popover-apply").click();
  await app.reload();
  await expect.poll(() => volume(app)).toBeCloseTo(417, 1);

});

testWithExample(null)("opposed faces align with a signed clearance that survives reopening", async ({ app }) => {
  const ledge = createDocument(addRectangle(emptySketch(), [-32, -27], [32, 27]), { extrudeId: "ledge", height: 1 });
  ledge.features.push({ id: "pcb", type: "stepImport", name: "Controller PCB", filename: "pocket-controller.step",
    source: readFileSync("src/core/doc/fixtures/pocket-controller.step", "utf8") });
  await openCadFile(app, { name: "PCB ledge.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(ledge)) });
  await app.getByTestId("feature-pcb").locator(".body-trigger").click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  const dialog = app.getByRole("dialog", { name: "Move body", exact: true });
  await dialog.getByLabel("Transform").selectOption("align");
  for (const [label, coordinate] of [["Moving face", /Z = [−-]2 mm$/], ["Stationary face", /Z = 1 mm$/]] as const) {
    await dialog.getByRole("button", { name: `Pick ${label.toLowerCase()}` }).click();
    const choices = dialog.getByLabel(label, { exact: true });
    const face = choices.getByRole("option", { name: coordinate }).first();
    await choices.selectOption((await face.getAttribute("value"))!);
  }
  await dialog.getByLabel("Signed clearance").fill("1.5");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => meshBounds(app)).toBe("-32,-27,0,32,27,6.5");
  await expect.poll(() => app.evaluate(async () => JSON.parse((await window.readSavedCad())!).features.at(-1)?.alignment?.clearance)).toBe(1.5);
  await app.reload();
  await expect.poll(() => meshBounds(app)).toBe("-32,-27,0,32,27,6.5");
  await expect(app.locator('[data-feature-type="move"]').last().locator(".body-chip")).toHaveAttribute("data-body-id", "pcb");
  await fitView(app);
  await app.getByTestId("model-tool-measure").click();
  const surface = await modelScreenPoint(app, [0, -23, 1]);
  await app.mouse.click(surface.x, surface.y);
  const lowerEdge = (await scanVisibleEdges(app)).find(edge => Math.abs((edge.ref.hint?.midpoint?.[2] ?? 0) - 2.5) < 0.001);
  expect(lowerEdge).toBeDefined();
  await app.mouse.click(lowerEdge!.x, lowerEdge!.y);
  await expect(app.getByTestId("measure-distance")).toHaveText("1.5 mm");
});
