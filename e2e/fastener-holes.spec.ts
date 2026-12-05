import { readFileSync } from "node:fs";
import { createDocument, createExtrudeFeature, createSketchFeature } from "../src/core/doc/create";
import type { Doc } from "../src/core/doc/types";
import { addCircle, addPoint, addRectangle, emptySketch } from "../src/core/sketch/create";
import { expect, openCadFile, testWithExample, volume } from "./support/app";
import { fitView, modelScreenPoint } from "./support/model";

testWithExample(null)("drill lid clearances and blind case posts from shared sketch centres", async ({ app }) => {
  const box = addRectangle(emptySketch(), [-20,-15], [20,15]);
  const part = createDocument(box, { height: 2, extrudeId: "case" });
  for (const f of part.features) {
    if (f.type === "sketch") f.hidden = true;
    if (f.type === "extrude") f.bodyName = "Case";
  }
  for (const [x, height] of [[-9,6],[9,8]] as const) {
    const sketch = createSketchFeature(addCircle(emptySketch(), { point: [x,0] }, 4));
    part.features.push({ ...sketch, hidden: true }, { ...createExtrudeFeature(sketch.id, { height }), startOffset: 2, operation: "join", targetBodyId: "case" });
  }
  const lidSketch = createSketchFeature(addRectangle(emptySketch(), [-16,-9], [16,9]));
  part.features.push({ ...lidSketch, hidden: true }, { ...createExtrudeFeature(lidSketch.id, { id: "lid", height: 2 }), bodyName: "Lid", startOffset: 12 });
  for (const [name,x] of [["Left mount",-9],["Right mount",9]] as const)
    part.features.push(createSketchFeature(addPoint(emptySketch(), [x,0]), { name }));
  const misses = createSketchFeature(addPoint(emptySketch(), [24,0]), { name: "Outside" });
  part.features.push(misses);
  await openCadFile(app, { name: "Post enclosure.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(part)) });
  const base = 40*30*2 + 16*Math.PI*14 + 32*18*2;
  await expect.poll(() => volume(app)).toBeCloseTo(base, 2);
  await fitView(app);
  await app.getByTestId("model-filter-faces").click();
  const top = await modelScreenPoint(app, [0,0,14]);
  await app.mouse.click(top.x, top.y);
  await app.getByRole("button", { name: "Hole…", exact: true }).click();
  const dialog = app.getByRole("dialog", { name: "Hole", exact: true });
  const apply = dialog.getByRole("button", { name: "Apply", exact: true });
  const moveAside = async () => {
    const handle = (await dialog.locator(".body-editor-handle").boundingBox())!;
    await app.mouse.move(handle.x + 12, handle.y + 8);
    await app.mouse.down();
    await app.mouse.move(28, 120, { steps: 6 });
    await app.mouse.up();
  };
  await moveAside();
  const point = (name: string) => app.getByRole("button", { name: name+" · Point 1", exact: true });
  await expect(dialog.locator(".hole-target")).toContainText("Lid");
  await expect(apply).toBeDisabled();
  await point("Left mount").click();
  await point("Right mount").click();
  const leftRow = dialog.locator(".hole-centres li").filter({ hasText: "Left mount" });
  await leftRow.hover();
  await expect(point("Left mount")).toHaveAttribute("data-linked", "true");
  await point("Right mount").hover();
  await expect(dialog.locator(".hole-centres li").filter({ hasText: "Right mount" })).toHaveAttribute("data-linked", "true");
  await point("Outside").click();
  await expect(dialog.getByRole("status")).toContainText("does not intersect");
  await expect(apply).toBeDisabled();
  await dialog.getByRole("button", { name: "Remove Outside · Point 1" }).click();
  await apply.click();
  const clearances = 2 * Math.PI * 1.7**2 * 2;
  await expect.poll(() => volume(app)).toBeCloseTo(base - clearances, 2);

  const first = app.locator('[data-feature-type="hole"]').first();
  await first.locator(".body-trigger").click();
  await app.getByRole("button", { name: "Hole…", exact: true }).click();
  await moveAside();
  await point("Left mount").click();
  await point("Right mount").click();
  await dialog.getByLabel("Extent").selectOption("blind");
  await dialog.getByRole("button", { name: "Show common hole sizes" }).click();
  await dialog.getByRole("option", { name: "M3 tap drill · Ø 2.5 mm" }).click();
  await dialog.getByRole("button", { name: "Pick target body" }).click();
  await app.keyboard.press("Escape");
  await expect(dialog.locator(".hole-target")).toContainText("Lid");
  await dialog.getByRole("button", { name: "Pick target body" }).click();
  const rim = await modelScreenPoint(app, [0,-13,2]);
  await app.mouse.click(rim.x, rim.y);
  await expect(dialog.locator(".hole-target")).toContainText("Case");
  await expect(dialog.locator(".hole-centres li")).toHaveCount(2);
  await apply.click();
  await expect.poll(() => volume(app)).toBeCloseTo(base - clearances - 2 * Math.PI * 1.25**2 * 4, 2);
  const last = app.locator('[data-feature-type="hole"]').last();
  await last.locator(".step-drawing").click();
  await dialog.getByRole("combobox", { name: "Hole size", exact: true }).fill("3.175");
  await dialog.getByLabel("Depth (mm)", { exact: true }).fill("5");
  await apply.click();
  const expected = base - clearances - 2 * Math.PI * (3.175/2)**2 * 5;
  await expect.poll(() => volume(app)).toBeCloseTo(expected, 2);
  await app.getByTestId("file-menu").click();
  const download = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const buffer = readFileSync((await (await download).path())!);
  const saved = JSON.parse(buffer.toString()) as Doc;
  expect(saved.features.filter(f => f.type === "hole")).toMatchObject([
    { targetBodyId: "lid", size: "m3-clearance", end: "throughAll" },
    { targetBodyId: "case", size: 3.175, end: "blind", depth: 5 },
  ]);
  await openCadFile(app, { name: "Drilled enclosure.cad", mimeType: "application/json", buffer });
  await expect.poll(() => volume(app)).toBeCloseTo(expected, 2);
});
