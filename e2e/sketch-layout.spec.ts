import { testWithExample, expect, meshBounds, volume } from "./support/app";
import { clickSketch, dragSketch } from "./support/sketch";
import { createDocument } from "../src/core/doc/create";
import { emptySketch } from "../src/core/sketch/create";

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
