import { testWithExample, expect, meshBounds, volume } from "./support/app";
import { clickSketch, dragSketch } from "./support/sketch";
import { createDocument, createExtrudeFeature, createSketchFeature } from "../src/core/doc/create";
import { addCircle, addRectangle, emptySketch } from "../src/core/sketch/create";

testWithExample(null)(
  "a mirrored half-section closes the extrude and remains editable after reopening",
  async ({ app }) => {
    const section = emptySketch();
    section.points = [
      { id: "start", x: 16, y: 0 },
      { id: "end", x: 8, y: 0 },
      { id: "centre", x: 12, y: 0 },
    ];
    section.curves = [
      { id: "crown", type: "arc", center: "centre", start: "start", end: "end" },
      { id: "centreline", type: "line", a: "start", b: "end", construction: true },
    ];
    const doc = createDocument(section, { height: 5 });
    const input = app.getByTestId("file-open-input");
    await input.setInputFiles({
      name: "Half section.cad",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    const step = app.getByTestId("timeline-sketch").locator(".step-drawing");
    await step.click();
    await app.getByRole("button", { name: "curves", exact: true }).click();
    await clickSketch(app, 12, 4);
    const form = app.getByTestId("sketch-layout-editor");
    await app.getByRole("button", { name: "Circular pattern", exact: true }).click();
    await form.getByLabel("Count").fill("3");
    await form.getByLabel("Sweep (°)").fill("180");
    await expect(app.locator('[data-layout-preview="true"] path')).toHaveCount(2);
    await form.getByRole("button", { name: "Pick" }).click();
    await clickSketch(app, 12, 0);
    await expect(form.getByLabel("Pattern centre")).toHaveValue("centre");
    await form.getByRole("button", { name: "Cancel" }).click();
    await app.getByRole("button", { name: "Sketch mirror", exact: true }).click();
    await form.getByLabel("Mirror axis").selectOption("centreline");
    await expect(app.locator('[data-layout-preview="true"] path')).toHaveCount(1);
    await form.getByRole("button", { name: "Apply" }).click();
    const mark = app.locator("svg.sketch-canvas").getByRole("button", { name: "Edit Sketch mirror 1" });
    await expect(app.getByRole("toolbar").getByRole("button", { name: "Edit Sketch mirror 1" })).toHaveCount(0);
    await app.getByTestId("undo").click();
    await expect(mark).toHaveCount(0);
    await app.getByTestId("redo").click();
    await expect(mark).toBeVisible();
    await app.getByTestId("finish-sketch").click();
    await expect.poll(() => volume(app)).toBeCloseTo(Math.PI * 16 * 5, 1);
    await step.click();
    await clickSketch(app, 12, -4);
    await expect(form.getByLabel("Mirror axis")).toHaveValue("centreline");
    await form.getByLabel("Mirror axis").selectOption("axis-y");
    await form.getByRole("button", { name: "Cancel" }).click();
    await mark.press("Enter");
    await expect(form.getByLabel("Mirror axis")).toHaveValue("centreline");
    await form.getByRole("button", { name: "Cancel" }).click();
    const saved = await app.evaluate(() => localStorage.getItem("cad.doc")!);
    await input.setInputFiles({
      name: "Mirrored.cad",
      mimeType: "application/json",
      buffer: Buffer.from(saved),
    });
    await expect.poll(() => volume(app)).toBeCloseTo(Math.PI * 16 * 5, 1);
    const originalBounds = await meshBounds(app);
    await step.click();
    const reflected = app.locator('[data-layout-preview="false"] path');
    const beforeDrag = await reflected.getAttribute("d");
    await app.getByRole("button", { name: "points", exact: true }).click();
    await dragSketch(app, [16, 0], [17, 1]);
    await expect(reflected).not.toHaveAttribute("d", beforeDrag!);
    await app.getByTestId("undo").click();
    await expect(reflected).toHaveAttribute("d", beforeDrag!);
    await app.getByRole("button", { name: "curves", exact: true }).click();
    await dragSketch(app, [10, 0], [10, 2]);
    await app.getByTestId("finish-sketch").click();
    await expect.poll(() => meshBounds(app)).not.toBe(originalBounds);
    await expect(app.getByTestId("body-health")).toHaveAttribute("data-valid", "true");
  },
);

testWithExample(null)("pitch marks and generated edges edit their own pattern on a shared source", async ({ app }) => {
  const sketch = addCircle(emptySketch(), { point: [6, 4] }, 1.5);
  const source = [sketch.curves[0]!.id];
  sketch.layouts = [
    { id: "row", kind: "rectangular", source, direction: "x", spacing: 8, count: 3, rows: 1, rowSpacing: 8 },
    { id: "ring", kind: "circular", source, center: "origin", count: 4, angle: 360, rotate: true },
  ];
  await app.getByTestId("file-open-input").setInputFiles({
    name: "Shared pilot.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(createDocument(sketch))),
  });
  await app.getByTestId("timeline-sketch").locator(".step-drawing").click();
  const canvas = app.locator("svg.sketch-canvas");
  const editor = app.getByTestId("sketch-layout-editor");
  const grid = canvas.getByRole("button", { name: "Edit Rectangular pattern 1" });
  const wheel = canvas.getByRole("button", { name: "Edit Circular pattern 1" });
  await grid.press("Space");
  await expect(editor.getByLabel("Spacing (mm)", { exact:true })).toHaveValue("8");
  await editor.getByRole("button", { name: "Cancel" }).click();
  await wheel.click();
  await expect(editor.getByLabel("Pattern centre")).toHaveValue("origin");
  await editor.getByRole("button", { name: "Cancel" }).click();

  await app.getByRole("button", { name:"curves", exact:true }).click();
  await clickSketch(app, 14, 5.5);
  await expect(editor.getByLabel("Spacing (mm)", { exact:true })).toHaveValue("8");
  await editor.getByRole("button", { name: "Cancel" }).click();
  await clickSketch(app, -4, 7.5);
  const sweep = editor.getByRole("spinbutton", { name: "Sweep (°)" });
  await expect(sweep).toHaveValue("360");
  const slider = editor.getByRole("slider", { name: "Adjust sweep" });
  await slider.press("ArrowLeft");
  await expect(sweep).toHaveValue("359");
  await sweep.fill("-32.5");
  await editor.getByRole("button", { name: "-90°", exact: true }).click();
  await expect(slider).toHaveValue("-90");
  await expect(editor.getByRole("button", { name: "-90°", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sweep.fill("0");
  await expect(editor.getByRole("button", { name: "Apply" })).toBeDisabled();
  await editor.getByRole("button", { name: "Cancel" }).click();

  const rowHole = canvas.locator('[data-layout-edges="row"] circle').first();
  const ringHole = canvas.locator('[data-layout-edges="ring"] circle').first();
  await expect(rowHole).toHaveAttribute("cx","14");
  await expect(ringHole).toHaveAttribute("cy","6");
  await app.getByRole("button", { name: "points", exact:true }).click();
  await dragSketch(app, [6,4], [8,4]);
  await app.getByRole("button", { name: "curves", exact:true }).click();
  await expect(rowHole).not.toHaveAttribute("cx","14");
  await expect(ringHole).not.toHaveAttribute("cy","6");
  await app.getByTestId("undo").click();
  await expect(rowHole).toHaveAttribute("cx","14");
  await expect(ringHole).toHaveAttribute("cy","6");
  await clickSketch(app, 6, 5.5);
  await app.getByRole("button", { name: "Move / Copy", exact: true }).click();
  const apply = editor.getByRole("button", { name: "Apply" });
  await editor.getByLabel("X offset (mm)").fill("0");
  await expect(apply).toBeDisabled();
  await editor.getByLabel("Y offset (mm)").fill("-5");
  await expect(canvas.locator('[data-layout-preview="true"] circle').first()).toHaveAttribute("cy", "-1");
  await apply.click();
  const moveMark = canvas.getByRole("button", { name: "Edit Move / Copy 1" });
  await moveMark.press("Enter");
  await editor.getByLabel("Operation").selectOption("copy");
  await apply.click();
  await moveMark.press("Enter");
  await expect(editor.getByLabel("Operation")).toHaveValue("copy");
  await editor.getByRole("button", { name: "Remove" }).click();
  await expect(moveMark).toHaveCount(0);
});

testWithExample(null)("a closed-loop offset previews and drives an editable rounded groove", async ({app}) => {
  const doc = createDocument(addRectangle(emptySketch(), [-20,-20], [20,20]), {height: 8, extrudeId: "plate"});
  const outline = createSketchFeature(addRectangle(emptySketch(), [-6,-4], [6,4]), {id: "outline", name: "Groove outline"});
  doc.features.push(outline, { ...createExtrudeFeature(outline.id, {id: "groove", height: 3}),
    operation: "cut", targetBodyId: "plate" });
  const input = app.getByTestId("file-open-input");
  await input.setInputFiles({name: "Groove.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc))});
  const baseVolume = 40 * 40 * 8;
  await expect.poll(() => volume(app)).toBeCloseTo(baseVolume - 12 * 8 * 3, 1);
  const step = app.getByTestId("feature-outline").locator(".step-drawing");
  await step.click();
  await app.getByRole("button", {name: "curves", exact: true}).click();
  await clickSketch(app, 3.5, 4);
  await app.getByRole("button", {name: "Sketch offset", exact: true}).click();
  const form = app.getByTestId("sketch-layout-editor");
  await expect(app.locator('[data-layout-preview="true"] line')).toHaveCount(4);
  await form.getByRole("slider", {name: "Adjust offset distance"}).press("ArrowRight");
  await expect(form.getByLabel("Distance (mm)")).toHaveValue("2.1");
  await form.getByLabel("Side").selectOption("in");
  await form.getByLabel("Distance (mm)").fill("5");
  await expect(form.getByRole("button", {name: "Apply"})).toBeDisabled();
  await form.getByLabel("Side").selectOption("out");
  await form.getByLabel("Distance (mm)").fill("2");
  await form.getByRole("button", {name: "Apply"}).click();
  await app.getByTestId("finish-sketch").click();
  await expect.poll(() => volume(app)).toBeCloseTo(baseVolume - (16 * 12 - 12 * 8) * 3, 1);
  const saved = await app.evaluate(() => localStorage.getItem("cad.doc")!);
  await input.setInputFiles({name: "Groove.cad", mimeType: "application/json", buffer: Buffer.from(saved)});
  await step.click();
  await app.getByRole("button", {name: "Edit Sketch offset 1"}).press("Enter");
  await form.getByLabel("Corners").selectOption("round");
  await form.getByLabel("Distance (mm)").fill("3");
  await expect(app.locator('[data-layout-preview="true"] path')).toHaveCount(4);
  await form.getByRole("button", {name: "Apply"}).click();
  await app.getByTestId("finish-sketch").click();
  await expect.poll(() => volume(app)).toBeCloseTo(baseVolume - (40 * 3 + Math.PI * 9) * 3, 1);
  await expect(app.getByTestId("body-health")).toHaveAttribute("data-valid","true");
});
