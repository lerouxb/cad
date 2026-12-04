import { test, expect } from "./support/app";

test("document menus, sketch tools and feature actions fit the workspace", async ({ app }) => {
  const desktop = app.viewportSize()!;
  try {
    for (const [width, height] of [[320, 568], [568, 320], [390, 844], [844, 390], [768, 1024], [1024, 768], [desktop.width, desktop.height]] as const) {
      await test.step(`${width} × ${height}`, async () => {
        await app.setViewportSize({ width, height });
        const menu = app.getByTestId("file-menu");
        await menu.click();
        await expect(app.getByTestId("download-doc")).toBeInViewport({ ratio: 0.99 });
        await menu.click();
        await app.getByTestId("load-example").click();
        await expect(app.getByRole("menu", { name: "Examples" })).toBeInViewport({ ratio: 0.99 });
        await app.getByTestId("load-example").click();
        await app.getByTestId("timeline-extrude").click();
        const apply = app.getByTestId("feature-popover-apply");
        const cancel = app.getByTestId("feature-popover-cancel");
        await apply.scrollIntoViewIfNeeded();
        await expect(apply).toBeInViewport({ ratio: 0.99 });
        await expect(cancel).toBeInViewport({ ratio: 0.99 });
        await cancel.click();
        await app.getByTestId("timeline-sketch").click();
        const finish = app.getByTestId("finish-sketch");
        await finish.scrollIntoViewIfNeeded();
        await expect(finish).toBeInViewport({ ratio: 0.99 });
        await finish.click();
        const track = app.locator(".timeline-track");
        await track.evaluate(el => { el.scrollLeft = el.scrollWidth; });
        await expect(track.locator(".body-chip").last()).toBeInViewport({ ratio: 0.99 });
        expect(await app.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      });
    }
  } finally { await app.setViewportSize(desktop); }
});
