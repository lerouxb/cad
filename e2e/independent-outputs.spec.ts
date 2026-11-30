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
