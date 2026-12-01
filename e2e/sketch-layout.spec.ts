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
    await app.getByTestId("undo").click();
    await expect(app.getByRole("button", { name: "Edit Sketch mirror 1" })).toHaveCount(0);
    await app.getByTestId("redo").click();
    await expect(app.getByRole("button", { name: "Edit Sketch mirror 1" })).toBeVisible();
    await app.getByTestId("finish-sketch").click();
    await expect.poll(() => volume(app)).toBeCloseTo(Math.PI * 16 * 5, 1);
    await step.click();
    await app.getByRole("button", { name: "Edit Sketch mirror 1" }).click();
    await form.getByLabel("Keep originals").uncheck();
    await form.getByRole("button", { name: "Cancel" }).click();
    await app.getByRole("button", { name: "Edit Sketch mirror 1" }).click();
    await expect(form.getByLabel("Keep originals")).toBeChecked();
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
    await app.getByRole("button", { name: "curves", exact: true }).click();
    await dragSketch(app, [10, 0], [10, 2]);
    await app.getByTestId("finish-sketch").click();
    await expect.poll(() => meshBounds(app)).not.toBe(originalBounds);
    await expect(app.getByTestId("body-health")).toHaveAttribute("data-valid", "true");
  },
);
