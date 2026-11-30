import { settleSketch } from "./support/sketch";
import { gaugePins } from "../src/core/doc/workshopExamples";
import { profileBodyId } from "../src/core/doc/bodies";
import { readFileSync } from "node:fs";
import type { Doc } from "../src/core/doc/types";
import { expect, loadExample, resetExample, test, volume } from "./support/app";

test("a profile edit preserves the other output's identity, name, visibility and downstream Move", async ({ app }) => {
  await resetExample(app);
  await loadExample(app, "gauge-pins");
  const count = app.getByRole("button", { name: "Outputs of Ground pins", exact: true });
  await expect(count).toHaveText("+ 2 bodies");
  await count.click();
  const list = app.getByRole("dialog", { name: "Output bodies" });
  const secondary = list.locator(".body-chip").nth(1);
  const id = await secondary.getAttribute("data-body-id");
  const primaryId = await list.locator(".body-chip").first().getAttribute("data-body-id");
  await secondary.locator(".body-trigger").click();
  await app.getByLabel("Body name").fill("Reference pin");
  await app.getByRole("button", { name: "Rename", exact: true }).click();
  await app.getByRole("button", { name: "Back to bodies" }).click();
  await expect(list.getByRole("button", { name: "Reference pin", exact: true })).toBeFocused();
  await list.getByRole("button", { name: "Reference pin", exact: true }).click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  const move = app.getByRole("dialog", { name: "Move body" });
  await move.getByLabel("Move Z").fill("3");
  await move.getByRole("button", { name: "Apply" }).click();
  await count.click();
  await list.getByRole("button", { name: "Hide Reference pin" }).click();
  const canvas = app.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-visible-bodies", JSON.stringify([primaryId]));
  await app.keyboard.press("Escape");
  await app.getByTestId("file-menu").click();
  const downloading = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const file = (await (await downloading).path())!;
  const doc = JSON.parse(readFileSync(file, "utf8")) as Doc;
  const last = doc.features.at(-1)!;
  expect(last).toMatchObject({ type: "move", targetBodyId: id });
  await app.getByTestId("file-open-input").setInputFiles({
    name: "Saved pins.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  // Reverse the area ordering using the driving diameter in the sketch editor.
  await app.getByTestId("timeline-sketch").locator(".step-drawing").click();
  await app.locator("[data-dimension-id]").filter({ hasText: "⌀ 12" }).dblclick();
  await app.getByTestId("dimension-input").fill("6");
  await app.getByTestId("dimension-input").press("Enter");
  await app.getByTestId("finish-sketch").click();
  await app.locator('[data-feature-type="move"] .step-drawing').click();
  await app.keyboard.press("Escape");
  await expect.poll(() => volume(app)).toBeCloseTo(Math.PI * (3 ** 2 + 4 ** 2) * 18, 1);
  await expect(app.locator('[data-feature-type="move"]')).toHaveAttribute("data-status", "ok");
  await expect(canvas).toHaveAttribute("data-visible-bodies", JSON.stringify([primaryId]));
  await count.click();
  await expect(secondary).toHaveAttribute("data-body-id", id!);
  await list.getByRole("button", { name: "Show Reference pin" }).click();
  await expect.poll(() => canvas.evaluate(el => JSON.parse((el as HTMLElement).dataset.visibleBodies!).sort()))
    .toEqual([id, primaryId].sort());
});

test("repair a missing pin from its Move chip or restore the original sketch", async ({ app }) => {
  await resetExample(app);
  const doc = gaugePins();
  const pins = doc.features.find(f => f.type === "extrude")!;
  const secondary = pins.regions.find(region => region !== pins.primaryRegion)!;
  const small = profileBodyId(pins.id, pins.primaryRegion!, [secondary]);
  pins.outputProperties = { [small]: { bodyName: "Pilot pin" } };
  doc.features.push({ id: "lift", type: "move", name: "Lift pilot", targetBodyId: small, delta: [0, 0, 5] });
  await app.getByTestId("file-open-input").setInputFiles({
    name: "Pins.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  const move = app.getByTestId("feature-lift");
  const repair = move.getByRole("button", { name: "Repair missing body: Pilot pin" });
  await expect(move).toHaveAttribute("data-status", "ok");
  await app.getByTestId("timeline-sketch").locator(".step-drawing").click();
  await app.getByLabel("Zoom", { exact: true }).selectOption("fit");
  await app.getByRole("button", { name: "curves", exact: true }).click();
  await settleSketch(app);
  const sketch = doc.features.find(f => f.type === "sketch")!;
  const circle = sketch.sketch.curves.find(curve => curve.type === "circle" && curve.radius === 4)!;
  const hit = app.locator(`circle[data-curve-id="${circle.id}"]`);
  const point = await hit.evaluate(el => {
    const curve = el as SVGCircleElement;
    for (let i = 1; i < 32; i++) {
      const p = curve.getPointAtLength(curve.getTotalLength() * i / 32).matrixTransform(curve.getScreenCTM()!);
      if (document.elementFromPoint(p.x, p.y) === el) return { x: p.x, y: p.y };
    }
    throw new Error("No exposed point on the small pin circle.");
  });
  await app.mouse.click(point.x, point.y);
  await app.keyboard.press("Backspace");
  await expect(hit).toHaveCount(0);
  await app.getByTestId("finish-sketch").click();
  await app.keyboard.press("Escape");
  await repair.click();
  await app.getByRole("button", { name: "Open sketch · Pin diameters" }).click();
  await app.getByTestId("undo").click();
  await app.getByTestId("finish-sketch").click();
  await app.keyboard.press("Escape");
  await expect(move).toHaveAttribute("data-status", "ok");
  await app.getByTestId("redo").click();
  await repair.click();
  await app.getByRole("button", { name: "Choose replacement…" }).click();
  await app.getByLabel("Replace missing body").selectOption(pins.id);
  await app.getByRole("dialog", { name: "Move body" }).getByRole("button", { name: "Apply" }).click();
  await expect(move).toHaveAttribute("data-status", "ok");
  await expect(move.locator(".body-chip")).toHaveAttribute("data-body-id", pins.id);
});
