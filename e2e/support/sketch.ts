import { expect, type Page } from "@playwright/test";
import * as THREE from "three";
import { waitForCameraSettled } from "./model";

/**
 * Wait for the sketch view to stop moving. Drawing auto-fits the view, and the
 * tool options row collapses for create tools, which changes the SVG's pixel
 * size (and therefore the CTM) without changing the sketch-space viewBox. Both
 * must settle before mapping the next gesture.
 */
async function ensureSketchStage(page: Page): Promise<void> {
  const canvas = page.locator("svg.sketch-canvas");
  if (await canvas.isVisible()) return;
  throw new Error(
    "The sketch stage is not open; profile/axis picks happen in the model now",
  );
}

/** Arm the model profile pick when no point pick is active yet. */
async function armDraftPointPick(page: Page): Promise<void> {
  const canvas = page.locator("canvas.viewport-canvas");
  const profileOn = (await canvas.getAttribute("data-profile-pick")) === "on";
  const axisOn = (await canvas.getAttribute("data-axis-pick")) === "on";
  if (profileOn || axisOn) return;
  for (const id of ["popover-select-profiles", "revolve-select-profiles"]) {
    const row = page.getByTestId(id);
    if ((await row.count()) === 0 || !(await row.isVisible())) continue;
    if ((await row.textContent())?.trim() === "pick") {
      await row.click();
      await expect(canvas).toHaveAttribute("data-profile-pick", "on");
    }
    return;
  }
  throw new Error("No model profile pick is available");
}

/**
 * Screen point for a sketch-space coordinate in the model preview: the camera
 * and the sketch plane frame come from the canvas datasets, so the same local
 * point is projected exactly as the profile pick will read it.
 */
async function modelSketchPoint(
  page: Page,
  x: number,
  y: number,
): Promise<{ x: number; y: number }> {
  await armDraftPointPick(page);
  await waitForCameraSettled(page);
  const canvas = page.locator("canvas.viewport-canvas");
  const box = (await canvas.boundingBox())!;
  const data = await page.evaluate(() => {
    const element = document.querySelector<HTMLCanvasElement>(
      "canvas.viewport-canvas",
    );
    return {
      frame: element?.dataset.sketchFrame ?? "identity",
      camera: element?.dataset.camera ?? "",
      cameraUp: element?.dataset.cameraUp ?? "0,0,1",
      fov: Number(element?.dataset.cameraFov ?? "42"),
    };
  });
  if (!data.camera) throw new Error("The model camera is not ready");
  const frame =
    data.frame === "identity"
      ? {
          origin: [0, 0, 0],
          xAxis: [1, 0, 0],
          yAxis: [0, 1, 0],
        }
      : (JSON.parse(data.frame) as {
          origin: [number, number, number];
          xAxis: [number, number, number];
          yAxis: [number, number, number];
        });
  const [px, py, pz, tx, ty, tz] = data.camera.split(",").map(Number);
  const [ux, uy, uz] = data.cameraUp.split(",").map(Number);
  const camera = new THREE.PerspectiveCamera(
    data.fov,
    box.width / box.height,
    0.1,
    10_000,
  );
  camera.up.set(ux!, uy!, uz!);
  camera.position.set(px!, py!, pz!);
  camera.lookAt(tx!, ty!, tz!);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const world = new THREE.Vector3(
    frame.origin[0]! + x * frame.xAxis[0]! + y * frame.yAxis[0]!,
    frame.origin[1]! + x * frame.xAxis[1]! + y * frame.yAxis[1]!,
    frame.origin[2]! + x * frame.xAxis[2]! + y * frame.yAxis[2]!,
  );
  const ndc = world.project(camera);
  return {
    x: box.x + ((ndc.x + 1) / 2) * box.width,
    y: box.y + ((1 - ndc.y) / 2) * box.height,
  };
}

export async function settleSketch(page: Page): Promise<void> {
  await ensureSketchStage(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = "";
        let stable = 0;
        let frames = 0;
        const tick = () => {
          const svg = document.querySelector<SVGSVGElement>(
            "svg.sketch-canvas",
          );
          const rect = svg?.getBoundingClientRect();
          const current = `${svg?.getAttribute("viewBox") ?? ""}|${Math.round(
            rect?.width ?? 0,
          )}x${Math.round(rect?.height ?? 0)}`;
          frames += 1;
          if (frames >= 4) {
            if (current === last) stable += 1;
            else stable = 0;
            last = current;
            if (stable >= 2) {
              resolve();
              return;
            }
          }
          if (frames >= 30) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
}

/** Screen point for a sketch-space coordinate (after the view settles). */
export async function sketchPoint(
  page: Page,
  x: number,
  y: number,
): Promise<{ x: number; y: number }> {
  if (!(await page.locator("svg.sketch-canvas").isVisible())) {
    return modelSketchPoint(page, x, y);
  }
  await settleSketch(page);
  return page.evaluate(
    ([sx, sy]) => {
      const svg = document.querySelector<SVGSVGElement>("svg.sketch-canvas");
      const matrix = svg?.getScreenCTM();
      if (!matrix) throw new Error("Sketch canvas is not visible");
      const point = new DOMPoint(sx, sy).matrixTransform(matrix);
      return { x: point.x, y: point.y };
    },
    [x, y],
  );
}

/** Click a point given in sketch millimetres, independent of pan/zoom. */
export async function clickSketch(
  page: Page,
  x: number,
  y: number,
): Promise<void> {
  const screen = await sketchPoint(page, x, y);
  await page.mouse.click(screen.x, screen.y);
}

export async function dblclickSketch(
  page: Page,
  x: number,
  y: number,
): Promise<void> {
  const screen = await sketchPoint(page, x, y);
  await page.mouse.dblclick(screen.x, screen.y);
}

/** Drag between two points given in sketch millimetres. */
export async function dragSketch(
  page: Page,
  from: [number, number],
  to: [number, number],
): Promise<void> {
  if (!(await page.locator("svg.sketch-canvas").isVisible())) {
    // A model box is an axis-aligned screen rectangle, while the sketch plane
    // may be oblique or rolled. Project all four local corners and take their
    // screen bounding box so the gesture still covers the intended region.
    const corners = await Promise.all(
      [
        [from[0], from[1]],
        [to[0], from[1]],
        [to[0], to[1]],
        [from[0], to[1]],
      ].map(([x, y]) => modelSketchPoint(page, x!, y!)),
    );
    const minX = Math.min(...corners.map((point) => point.x));
    const maxX = Math.max(...corners.map((point) => point.x));
    const minY = Math.min(...corners.map((point) => point.y));
    const maxY = Math.max(...corners.map((point) => point.y));
    await dragScreen(page, minX, minY, maxX, maxY);
    return;
  }
  await settleSketch(page);
  // Map both ends with the same CTM: an auto-fit between two lookups would
  // skew the drag.
  const points = await page.evaluate(
    ([ax, ay, bx, by]) => {
      const svg = document.querySelector<SVGSVGElement>("svg.sketch-canvas");
      const matrix = svg?.getScreenCTM();
      if (!matrix) throw new Error("Sketch canvas is not visible");
      const a = new DOMPoint(ax!, ay!).matrixTransform(matrix);
      const b = new DOMPoint(bx!, by!).matrixTransform(matrix);
      return { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
    },
    [from[0], from[1], to[0], to[1]],
  );
  await dragScreen(page, points.a.x, points.a.y, points.b.x, points.b.y);
}

/** Drag a freehand lasso through points given in sketch millimetres. */
export async function lassoSketch(
  page: Page,
  points: [number, number][],
): Promise<void> {
  let screen: Array<{ x: number; y: number }>;
  if (await page.locator("svg.sketch-canvas").isVisible()) {
    await settleSketch(page);
    screen = await page.evaluate((world) => {
      const svg = document.querySelector<SVGSVGElement>("svg.sketch-canvas");
      const matrix = svg?.getScreenCTM();
      if (!matrix) throw new Error("Sketch canvas is not visible");
      return world.map(([x, y]) => {
        const point = new DOMPoint(x, y).matrixTransform(matrix);
        return { x: point.x, y: point.y };
      });
    }, points);
  } else {
    screen = [];
    for (const [x, y] of points) {
      screen.push(await modelSketchPoint(page, x, y));
    }
  }
  const first = screen[0]!;
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const point of screen.slice(1)) {
    await page.mouse.move(point.x, point.y, { steps: 5 });
  }
  await page.mouse.move(first.x, first.y, { steps: 5 });
  await page.mouse.up();
}

/** Drag in screen pixels. */
export async function dragScreen(
  page: Page,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Promise<void> {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 8 });
  await page.mouse.up();
}

/** Open the active sketch step in the sketch editor. */
export async function enterSketch(page: Page): Promise<void> {
  await page.getByTestId("timeline-sketch").click();
  await expect(page.getByTestId("tool-select")).toBeVisible();
}

/** Bounds of the first region fill, in sketch millimetres. */
export async function readProfileRect(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector("[data-region-bounds]");
    const raw = element?.getAttribute("data-region-bounds");
    if (!raw) throw new Error("No region bounds");
    const [minX, minY, maxX, maxY] = raw.split(",").map(Number);
    return { minX: minX!, minY: minY!, maxX: maxX!, maxY: maxY! };
  });
}
