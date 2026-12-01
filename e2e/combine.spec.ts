import { readFileSync } from "node:fs";
import { createSketchFeature } from "../src/core/doc/create";
import type { PlaneRef } from "../src/core/doc/types";
import { createExampleDocumentById } from "../src/core/doc/examples";
import { expect, test, volume } from "./support/app";
import { fitView, modelScreenPoint } from "./support/model";

const base = 60 * 40 * 12;
const overlap = Math.PI * 8 ** 2 * 12;
const punch = overlap * 2;
const result = { join: base + punch - overlap, cut: base - overlap, intersect: overlap };

test.use({ startingExample: "punch-and-die" });

test.beforeEach(async ({ app }) => {
  await expect.poll(() => volume(app)).toBeCloseTo(result.cut + punch, 2);
});

test("the upper rim of the die is drawn as a pickable circular edge", async ({ app }) => {
  await fitView(app);
  await app.getByTestId("model-tool-measure").click();
  const rim = await modelScreenPoint(app, [0, -8, 12]);
  await app.mouse.move(rim.x, rim.y);
  const canvas = app.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-hover-kind", "edge");
  const ref = JSON.parse((await canvas.getAttribute("data-hover-edge-ref"))!);
  expect(ref.hint.midpoint[2]).toBeCloseTo(12);
  await app.mouse.click(rim.x, rim.y);
  await expect(app.getByTestId("measure-radius")).toHaveText("8 mm");
});

for (const [kind, body, title] of [
  ["combine", "Die plate", "Combine bodies"],
  ["move", "Round punch", "Move body"],
] as const) {
  test(`the ${kind} editor anchors to its body chip and can be dragged clear`, async ({ app }) => {
    const original = app.viewportSize()!;
    try {
      await app.setViewportSize({ width: 640, height: original.height });
      const step = app.locator(`[data-feature-type="${kind}"]`);
      const chip = step.locator(".body-chip").filter({
        has: app.getByRole("button", { name: `Body controls for ${body}`, exact: true }),
      });
      const dialog = app.getByRole("dialog", { name: title });
      const checkPointer = async () => {
        await expect.poll(async () => {
          const box = (await chip.boundingBox())!;
          const dot = app.locator('[data-leader="body"] circle');
          return Math.abs(Number(await dot.getAttribute("cx")) - (box.x + box.width));
        }).toBeLessThan(1);
        const panel = (await dialog.boundingBox())!;
        expect(panel.y + panel.height).toBeLessThan((await app.locator(".stage-foot").boundingBox())!.y);
      };
      await step.locator(".step-drawing").click();
      await checkPointer();
      const track = app.locator(".timeline-track");
      await track.evaluate(el => { el.scrollLeft = el.scrollWidth; });
      await checkPointer();
      const handle = dialog.locator(".body-editor-handle");
      await handle.click();
      await expect(dialog).not.toHaveAttribute("data-detached", "");
      const grip = (await handle.boundingBox())!;
      const anchored = (await dialog.boundingBox())!;
      await app.mouse.move(grip.x + 8, grip.y + 5);
      await app.mouse.down();
      await app.mouse.move(45, 150, { steps: 5 });
      await app.mouse.up();
      await expect(dialog).toHaveAttribute("data-detached", "");
      const moved = (await dialog.boundingBox())!;
      expect(Math.abs(moved.x - (anchored.x + 45 - grip.x - 8))).toBeLessThan(1);
      expect(Math.abs(moved.y - (anchored.y + 150 - grip.y - 5))).toBeLessThan(1);
      await track.evaluate(el => { el.scrollLeft = 0; });
      await expect(app.locator('[data-leader="body"] circle')).toBeHidden();
      await expect(app.locator('[data-leader="body"] polyline').last()).toBeVisible();
      if (kind === "move") await dialog.getByLabel("Move Z").fill("32");
      else await dialog.getByRole("button", { name: "Consume" }).click();
      await expect(dialog.getByRole("button", { name: "Apply" })).toBeEnabled();
      expect((await dialog.boundingBox())!.x).toBe(moved.x);
      await app.keyboard.press("Escape");
      await step.locator(".step-drawing").click();
      await expect(dialog).not.toHaveAttribute("data-detached", "");
      await checkPointer();
    } finally {
      await app.setViewportSize(original);
    }
  });
}

for (const operation of ["join", "cut", "intersect"] as const) {
  test(`Combine ${operation} previews both tool outcomes and restores the downstream Move`, async ({
    app,
  }) => {
    const step = app.locator('[data-feature-type="combine"]');
    const move = app.locator('[data-feature-type="move"]');
    const dialog = app.getByRole("dialog", { name: "Combine bodies" });
    await step.locator(".step-drawing").click();
    await dialog.getByRole("button", { name: operation, exact: true }).click();
    await expect.poll(() => volume(app)).toBeCloseTo(result[operation] + punch, 2);
    await dialog.getByRole("button", { name: "Consume", exact: true }).click();
    await expect(dialog.getByRole("status")).toContainText("Retract punch");
    await expect.poll(() => volume(app)).toBeCloseTo(result[operation], 2);
    await expect(app.locator("canvas.viewport-canvas")).toHaveAttribute(
      "data-offset-diff",
      new RegExp(operation === "join" ? "added" : operation === "cut" ? "removed" : "ghost"),
    );
    await dialog.getByRole("button", { name: "Apply" }).click();
    await expect(step.locator('[data-output-op="−"] s')).toHaveText("Round punch");
    await expect(step.locator('[data-output-op="−"] button')).toHaveCount(0);
    await move.locator(".step-drawing").click();
    await expect(move).toHaveAttribute("data-status", "error");
    await expect(app.getByRole("dialog", { name: "Move body" })).toContainText(
      "consumed by Combine",
    );
    await app.keyboard.press("Escape");
    await step.locator(".step-drawing").click();
    await dialog.getByRole("button", { name: "Keep tool", exact: true }).click();
    await dialog.getByRole("button", { name: "Apply" }).click();
    await expect(step.locator('[data-output-op="→"]')).toHaveCount(2);
    await move.locator(".step-drawing").click();
    await expect(move).toHaveAttribute("data-status", "ok");
    await expect.poll(() => volume(app)).toBeCloseTo(result[operation] + punch, 2);
  });
}

test("creates Combine at a gap, saves its input IDs and cancels an invalid edit", async ({
  app,
}) => {
  const part = createExampleDocumentById("punch-and-die");
  part.features = part.features.filter((feature) => feature.type !== "combine");
  const tool = part.features.find((f) => f.name === "Round punch")!;
  const target = part.features.find((f) => f.name === "Die plate")!;
  await app.getByTestId("file-open-input").setInputFiles({
    name: "Combine input.cad",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(part)),
  });
  const track = app.locator(".timeline-track");
  const singleRowHeight = (await track.boundingBox())!.height;
  await app.getByRole("button", { name: "Insert after Round punch", exact: true }).click();
  await app.getByRole("button", { name: "Combine…", exact: true }).click();
  const dialog = app.getByRole("dialog", { name: "Combine bodies" });
  await expect(dialog.getByLabel("Target body")).toHaveValue(target.id);
  await expect(dialog.getByLabel("Tool body")).toHaveValue(tool.id);
  await dialog.getByRole("button", { name: "Keep tool", exact: true }).click();
  await dialog.getByRole("button", { name: "Apply", exact: true }).click();
  const step = app.locator('[data-feature-type="combine"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  expect((await track.boundingBox())!.height).toBeGreaterThan(singleRowHeight);
  const stepId = await step.getAttribute("data-feature-id");
  await app.getByTestId("file-menu").click();
  const downloading = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const file = await (await downloading).path();
  if (!file) throw new Error("Missing .cad download");
  const buffer = readFileSync(file);
  const saved = JSON.parse(buffer.toString());
  expect(saved.features.at(-2)).toMatchObject({
    id: stepId,
    type: "combine",
    targetBodyId: target.id,
    toolBodyId: tool.id,
    keepTool: true,
  });
  await app
    .getByTestId("file-open-input")
    .setInputFiles({ name: "Reloaded.cad", mimeType: "application/json", buffer });
  await expect(step).toHaveAttribute("data-status", "ok");
  // At the end of history the punch is retracted and cannot be joined.
  await app
    .locator('[data-feature-type="move"]')
    .getByRole("button", { name: "Body controls for Round punch", exact: true })
    .click();
  await app.getByRole("button", { name: "Combine…", exact: true }).click();
  await dialog.getByRole("button", { name: "join", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("connected");
  await expect(dialog.getByRole("button", { name: "Apply", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(step).toHaveCount(1);
  await expect.poll(() => volume(app)).toBeCloseTo(result.cut + punch, 2);
});

test("consumption breaks only later face supports and undo restores the editable history", async ({
  app,
}) => {
  const part = createExampleDocumentById("punch-and-die");
  const combine = part.features.find((f) => f.type === "combine")!;
  const support: PlaneRef = {
    kind: "face",
    ref: {
      kind: "face" as const,
      role: "extrude:face_top",
      source: combine.toolBodyId,
      hint: {
        entityType: "face" as const,
        surfaceType: "PLANE",
        normal: [0, 0, 1] as [number, number, number],
        centroid: [0, 0, 24] as [number, number, number],
      },
    },
    frame: { origin: [0, 0, 24], normal: [0, 0, 1], xAxis: [1, 0, 0], yAxis: [0, 1, 0] },
  };
  const probe = createSketchFeature(undefined, {
    id: "early-probe",
    name: "Earlier probe",
    support,
  });
  const cutIndex = part.features.indexOf(combine);
  part.features.splice(cutIndex, 0, probe);
  part.features.push({ ...probe, id: "late-probe", name: "Later probe" });
  await app
    .getByTestId("file-open-input")
    .setInputFiles({
      name: "Supports.cad",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(part)),
    });
  const early = app.locator('[data-feature-id="early-probe"]');
  const late = app.locator('[data-feature-id="late-probe"]');
  await expect(late).toHaveAttribute("data-status", "ok");
  const step = app.locator('[data-feature-type="combine"]');
  await step.locator(".step-drawing").click();
  const dialog = app.getByRole("dialog", { name: "Combine bodies" });
  await dialog.getByRole("button", { name: "Consume", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("Later probe");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await app.keyboard.press("Escape");
  await expect(late).toHaveAttribute("data-status", "error");
  await expect(early).toHaveAttribute("data-status", "ok");
  await app.getByTestId("undo").click();
  await expect(late).toHaveAttribute("data-status", "ok");
  await expect(app.locator('[data-feature-type="move"]')).toHaveAttribute("data-status", "ok");
});
