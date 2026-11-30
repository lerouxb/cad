import { readFileSync } from "node:fs";
import { createSketchFeature } from "../src/core/doc/create";
import type { PlaneRef } from "../src/core/doc/types";
import { createExampleDocumentById } from "../src/core/doc/examples";
import { expect, loadExample, resetExample, test, volume } from "./support/app";

const base = 60 * 40 * 12;
const overlap = Math.PI * 8 ** 2 * 12;
const punch = overlap * 2;
const result = { join: base + punch - overlap, cut: base - overlap, intersect: overlap };

test.beforeEach(async ({ app }) => {
  await resetExample(app);
  await loadExample(app, "punch-and-die");
  await expect.poll(() => volume(app)).toBeCloseTo(result.cut + punch, 2);
});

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
  await app.getByRole("button", { name: "Insert after Round punch", exact: true }).click();
  await app.getByRole("button", { name: "Combine…", exact: true }).click();
  const dialog = app.getByRole("dialog", { name: "Combine bodies" });
  await expect(dialog.getByLabel("Target body")).toHaveValue(target.id);
  await expect(dialog.getByLabel("Tool body")).toHaveValue(tool.id);
  await dialog.getByRole("button", { name: "Keep tool", exact: true }).click();
  await dialog.getByRole("button", { name: "Apply", exact: true }).click();
  const step = app.locator('[data-feature-type="combine"]');
  await expect(step).toHaveAttribute("data-status", "ok");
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
