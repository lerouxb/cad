import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";
import { EXAMPLES } from "../src/core/doc/examples";
import { examplePlateVolume, pocketEnclosureVolume } from "../src/core/doc/exampleMetrics";
import type { Doc } from "../src/core/doc/types";
import { regionsFromSketch } from "../src/core/sketch/loops";
import { testWithExample, collectErrors, meshBounds, openCadFile, loadExample, test, volume } from "./support/app";
import { dragSketch } from "./support/sketch";

/** Pappus: a full revolution of a profile is 2π · area · centroid distance. */
function revolvedVolume(doc: Doc): number {
  const sketch = doc.features.find((feature) => feature.type === "sketch");
  if (sketch?.type !== "sketch") return Number.NaN;
  const region = regionsFromSketch(sketch.sketch).find(
    (candidate) => candidate.kind === "material",
  );
  if (!region) return Number.NaN;
  const points =
    region.outer.kind === "circle" ? [] : region.outer.points;
  let doubleArea = 0;
  let centroid = 0;
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index]!;
    const b = points[(index + 1) % points.length]!;
    const cross = a[0] * b[1] - b[0] * a[1];
    doubleArea += cross;
    centroid += (a[0] + b[0]) * cross;
  }
  const area = doubleArea / 2;
  centroid /= 6 * area;
  return 2 * Math.PI * Math.abs(area * centroid);
}

const EXPECTED_VOLUME: Partial<Record<string, number>> = {
  plate: examplePlateVolume(),
  "cutaway-indexing-wheel": Math.PI * (0.75 * 5 ** 2 * 14 + (10 ** 2 - 5.2 ** 2) * 2
    + (20 ** 2 - 5.2 ** 2 - 6 * 2 ** 2) * 4 + 3 * 1.8 ** 2 * 7),
  "pocket-enclosure": pocketEnclosureVolume(62),
  "pcb-standoff": Math.PI * ((3.2 ** 2 - 1.7 ** 2) * 8 + 4.5 ** 2 - 3.2 ** 2),
  "captive-nut-plate": 24 * 16 * 5 - 2.5 * (Math.PI * 1.7 ** 2 + Math.sqrt(3) / 2 * 5.6 ** 2),
  "pogo-row": 28 * 6 * 3 - 6 * Math.PI * 0.65 ** 2 * 3 + 6 * Math.PI * 0.6 ** 2 * 4,
  "nut-pocket-ring": Math.PI * 15 ** 2 * 4 - 4 * (27 * Math.sqrt(3) / 2) * 1.6,
  "bolt-circle-flange": 5 * Math.PI * (30 ** 2 - 12 ** 2 - 6 * 2 ** 2),
  "drum-pad-sampler": (76 * 56 - 4 * (3 * 3 / 2)) * 5 + 12 * (14 * 14 - (4 - Math.PI) * 2 ** 2) * 4,
  "watercolour-palette": (64 * 44 + Math.PI * (22 ** 2 - 7 ** 2)) * 10
    - 8 * Math.PI * 6.5 ** 2 * 5,
  // Stepped annulus with two tapered shoulders, ten through holes and the stop above the rim.
  "rotary-dial": Math.PI * (4 * 36 ** 2 + (36 ** 2 + 36 * 33 + 33 ** 2) / 3
    + 2 * (21 ** 2 + 21 * 19 + 19 ** 2) / 3 - 7 * 5 ** 2 - 10 * 4.5 ** 2 * 5) + 9 * 3 * 5,
  "gauge-pins": Math.PI * (4 ** 2 + 6 ** 2) * 18,
  "punch-and-die": 60 * 40 * 12 + Math.PI * 8 ** 2 * (24 - 12),
  // The five capsule cutouts pass through the cabinet. Only the 4 mm of each
  // tuning knob proud of its face contributes material.
  "cathedral-radio": (52 * 38 + Math.PI * 26 ** 2 / 2) * 18
    + 58 * 24 * 4 - 52 * 18 * 2 + 2 * Math.PI * 4.5 ** 2 * 4
    - 18 * (5 * (2 * 25 + 2 * 29 + 33) + 5 * Math.PI * 2.5 ** 2),
  "revolve-tube": Math.PI * (20 ** 2 - 10 ** 2) * 20,
  "revolve-half": (Math.PI * (20 ** 2 - 10 ** 2) * 20) / 2,
  "revolve-cone": (Math.PI * 10 ** 2 * 10) / 3,
  "d-boss": (Math.PI * 10 ** 2 * 10) / 2,
  "blind-hole": 60 * 40 * 12 - Math.PI * 8 ** 2 * 5,
  "chamfered-plate": 60 * 40 * 12 - 2 * ((2 * 2) / 2) * 60,
  "top-edge-fillet-plate":
    60 * 40 * 12 - 2 * (2 * 2 - (Math.PI * 2 ** 2) / 4) * 60,
  "shelled-tray": 60 * 40 * 12 - (60 - 4) * (40 - 4) * 10,
  "rounded-plate":
    examplePlateVolume() - 4 * (4 * 4 - (Math.PI * 4 * 4) / 4) * 12,
  "beveled-plate": examplePlateVolume() - 4 * ((4 * 4) / 2) * 12,
};

for (const example of EXAMPLES) {
  testWithExample(null)(`loads ${example.label} from the example menu`, async ({
    app: page,
  }) => {
    const errors = collectErrors(page);
    const doc = example.create();
    await loadExample(page, example.id);

    await expect(page.getByTestId("example-menu")).toHaveCount(0);
    await expect(page.getByTestId("doc-name")).toHaveText(doc.name);
    await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
      "data-status",
      "ok",
    );
    await expect(page.getByTestId("mesh-stats")).toBeVisible();
    const expected =
      example.id === "revolve-stepped-shaft"
        ? revolvedVolume(doc)
        : EXPECTED_VOLUME[example.id];
    if (example.id === "spoked-flywheel") {
      // Each window removes its sketch area through the 5 mm web. The
      // final broached keyway removes a further small sliver from the hub.
      const windows = doc.features[2];
      if (windows?.type !== "sketch") throw new Error("Missing window sketch");
      const areas = regionsFromSketch(windows.sketch).map(region => region.area);
      expect(areas).toHaveLength(5);
      const beforeKey = revolvedVolume(doc) - 5 * areas.reduce((a, b) => a + b, 0);
      await expect.poll(() => volume(page)).toBeLessThan(beforeKey);
      await expect.poll(() => volume(page)).toBeGreaterThan(beforeKey - 3 * 2.5 * 16);
    }
    if (expected !== undefined) {
      await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);
    } else {
      expect(await volume(page)).toBeGreaterThan(0);
    }
    const multiBodyCounts: Partial<Record<typeof example.id, number>> = {
      "pogo-row": 7, "cutaway-indexing-wheel": 6, "drum-pad-sampler": 13, "pocket-enclosure": 3, "gauge-pins": 2,
    };
    const bodyCount = multiBodyCounts[example.id] ?? doc.features.filter(feature => !feature.suppressed &&
      (feature.type === "extrude" || feature.type === "revolve") && feature.operation === "new").length;
    await expect(page.getByTestId("body-health")).toContainText(bodyCount === 1
      ? "1 body · 1 shell · valid B-rep" : `${bodyCount} bodies · ${bodyCount} shells · valid B-rep`);
    await expect(page.locator('.timeline-item[data-status="error"]')).toHaveCount(0);
    if (example.id === "cutaway-indexing-wheel") {
      await page.getByRole("button", { name: "View options" }).click();
      await page.getByRole("button", { name: "Section view", exact: true }).click();
      await page.getByLabel("Recall saved section").selectOption("Dowel and empty bore");
      const cutBodies = page.locator(".viewport-canvas");
      for (const id of ["spindle", "washer", "wheel", "pin"]) {
        await expect(cutBodies).toHaveAttribute("data-section-bodies", new RegExp('"' + id + '"'));
      }
      await page.keyboard.press("Escape");
      await page.getByTestId("feature-section").locator(".step-drawing").click();
      await page.getByTestId("datum-kind-angled").click();
      await page.getByLabel("Hinge axis").selectOption("spindle-axis");
      await page.getByLabel("Plane angle", { exact: true }).fill("-30");
      await page.getByTestId("datum-popover-apply").click();
      await expect(page.getByTestId("feature-section")).toContainText("-30° about axis");
      await expect(page.getByTestId("rebuild-status")).toHaveAttribute("data-status", "ok");
    }
    if (example.id === "pcb-standoff") {
      await expect.poll(() => meshBounds(page)).toBe("-4.5,-4.5,-2,4.5,4.5,6");
      await page.locator('[data-feature-type="extrude"]').first().locator(".step-drawing").click();
      await page.getByTestId("extrude-reverse-height").fill("3");
      await page.getByTestId("feature-popover-apply").click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      await expect.poll(() => meshBounds(page)).toBe("-4.5,-4.5,-3,4.5,4.5,6");
    }
    if (example.id === "captive-nut-plate") {
      await page.locator('[data-feature-type="sketch"]').last().locator(".step-drawing").click();
      const r = 5.6 / Math.sqrt(3);
      const top = page.locator('circle[data-point-id]').filter({ visible: true });
      const id = await top.evaluateAll(points => points.find(p => Number(p.getAttribute("cy")) > 3)?.getAttribute("data-point-id"));
      expect(id).toBeTruthy();
      await dragSketch(page, [0, r], [r, 0]);
      await expect.poll(async () => Number(await page.locator(`[data-point-id="${id}"]`).getAttribute("cx"))).toBeCloseTo(r, 1);
      await page.getByTestId("finish-sketch").click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      await expect.poll(() => volume(page)).toBeCloseTo(expected!, 1);
      await expect(page.locator('.timeline-item[data-status="error"]')).toHaveCount(0);
    }
    if (example.id === "pogo-row") {
      await page.getByTestId("file-menu").click();
      await page.getByTestId("open-export").click();
      const exporting = page.waitForEvent("download");
      await page.getByTestId("export-page-step").click();
      const { OcctKernel } = await import("occt-wasm");
      using kernel = await OcctKernel.init();
      const shape = kernel.importStep(readFileSync((await (await exporting).path())!, "utf8"));
      const solids = kernel.getSubShapes(shape, "solid");
      try {
        const [holder, ...pins] = solids.toSorted((a, b) => kernel.getVolume(b) - kernel.getVolume(a));
        const faces = kernel.getSubShapes(holder!, "face");
        try {
          const pinCenters = pins.map(pin => kernel.getBoundingBox(pin));
          const socketWalls = faces.map(face => kernel.getBoundingBox(face)).filter(b =>
            Math.abs(b.xmax - b.xmin - 1.3) < 0.001 && Math.abs(b.ymax - b.ymin - 1.3) < 0.001);
          for (const boxes of [pinCenters, socketWalls]) {
            expect(boxes.map(b => +((b.xmin + b.xmax) / 2).toFixed(2)).sort((a,b) => a-b))
              .toEqual([-11.43, -8.89, -6.35, 6.35, 8.89, 11.43]);
          }
        } finally { for (const face of faces) kernel.release(face); }
      } finally { for (const solid of solids) kernel.release(solid); kernel.release(shape); }
      await page.keyboard.press("Escape");
      await page.getByTestId("feature-pogo-pins").locator(".step-drawing").click();
      const pattern = page.getByRole("dialog", { name: "Linear body pattern" });
      await pattern.locator("summary").click();
      await pattern.getByRole("button", { name: "Skip instance 2", exact: true }).click();
      await pattern.getByRole("button", { name: "Apply" }).click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      await expect(page.getByTestId("body-health")).toContainText("6 bodies");
      await expect(page.getByTestId("feature-pogo-tip")).toHaveAttribute("data-status", "ok");
      await page.getByTestId("undo").click();
      await expect(page.getByTestId("body-health")).toContainText("7 bodies");
      await page.getByTestId("file-menu").click();
      const saving = page.waitForEvent("download");
      await page.getByTestId("download-doc").click();
      await openCadFile(page, { name: "Six pins.cad", mimeType: "application/json",
        buffer: readFileSync((await (await saving).path())!) });
      await expect(page.getByTestId("feature-pogo-tip")).toHaveAttribute("data-status", "ok");
      await expect(page.getByTestId("body-health")).toContainText("7 bodies");
    }
    if (example.id === "nut-pocket-ring") {
      await page.getByTestId("feature-nut-seat").locator(".step-drawing").click();
      await page.getByTestId("extrude-height").fill("2.4");
      await page.getByTestId("feature-popover-apply").click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      const deeperVolume = Math.PI * 15 ** 2 * 4 - 4 * (27 * Math.sqrt(3) / 2) * 2.4;
      await expect.poll(() => volume(page)).toBeCloseTo(deeperVolume, 0);
      await page.getByTestId("file-menu").click();
      const downloading = page.waitForEvent("download");
      await page.getByTestId("download-doc").click();
      const buffer = readFileSync((await (await downloading).path())!);
      await openCadFile(page, { name: "Deeper nut pockets.cad", mimeType: "application/json", buffer });
      await expect.poll(() => volume(page)).toBeCloseTo(deeperVolume, 0);
    }
    if (example.id === "bolt-circle-flange") {
      const pattern = page.getByTestId("feature-bolt-circle");
      const axis = page.getByTestId("feature-flange-bore-axis");
      await expect(axis).toHaveAttribute("data-status", "ok");
      await page.locator('[data-feature-type="sketch"]').first().locator(".step-drawing").click();
      await page.locator("[data-dimension-id]").filter({ hasText: "24" }).dblclick();
      await page.getByTestId("dimension-input").fill("22");
      await page.getByTestId("dimension-input").press("Enter");
      await pattern.locator(".step-drawing").click();
      await expect(page.getByLabel("Rotation axis")).toHaveValue("datum/flange-bore-axis");
      await expect.poll(() => volume(page)).toBeCloseTo(5 * Math.PI * (30 ** 2 - 11 ** 2 - 6 * 2 ** 2), 1);
      await page.keyboard.press("Escape");
      await expect(pattern.locator(".body-chip")).toHaveCount(1);
      await page.getByRole("button", { name: "Actions for Bolt circle", exact: true }).click();
      await page.getByTestId("feature-delete").click();
      await page.getByTestId("confirm-step-delete").click();
      await page.getByRole("button", { name: "Actions for Drill one hole", exact: true }).click();
      await page.getByRole("button", { name: "Pattern this cut…" }).click();
      const form = page.getByRole("dialog", { name: "Circular cut pattern" });
      await form.getByRole("button", { name: "Linear", exact: true }).click();
      const linear = page.getByRole("dialog", { name: "Linear cut pattern" });
      await expect(linear.getByLabel("Pattern pitch in millimetres")).toBeVisible();
      await expect(linear.getByLabel("Pattern body")).toBeDisabled();
      await linear.getByRole("button", { name: "Circular", exact: true }).click();
      await form.getByLabel("Rotation axis").selectOption("datum/flange-bore-axis");
      await form.getByLabel("Instance count including original").fill("8");
      await form.locator("summary").click();
      const skip = form.getByRole("button", { name: "Skip instance 7" });
      await skip.click();
      await form.getByLabel("Instance count including original").fill("6");
      await expect(skip).toHaveCount(0);
      await form.getByLabel("Instance count including original").fill("8");
      await expect(skip).toHaveAttribute("aria-pressed", "true");
      await form.getByRole("button", { name: "180°", exact: true }).click();
      await form.getByLabel("Rotation axis").selectOption("Z");
      await form.getByLabel("Rotation axis").selectOption("datum/flange-bore-axis");
      await form.getByRole("button", { name: "Apply" }).click();
      const sevenHoles = (radius: number) => 5 * Math.PI * (30 ** 2 - 11 ** 2 - 7 * radius ** 2);
      await expect.poll(() => volume(page)).toBeCloseTo(sevenHoles(2), 1);
      await page.locator('[data-feature-type="sketch"]').last().locator(".step-drawing").click();
      await page.locator("[data-dimension-id]").filter({ hasText: "⌀" }).dblclick();
      await page.getByTestId("dimension-input").fill("5");
      await page.getByTestId("dimension-input").press("Enter");
      await page.getByTestId("finish-sketch").click();
      await page.keyboard.press("Escape");
      await page.locator('[data-feature-type="pattern"] .step-drawing').click();
      await expect.poll(() => volume(page)).toBeCloseTo(sevenHoles(2.5), 1);
      await page.reload();
      await expect.poll(() => volume(page)).toBeCloseTo(sevenHoles(2.5), 1);
      await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-faces", "11");
    }
    if (example.id === "drum-pad-sampler") {
      const bank = page.getByTestId("feature-pad-bank");
      await bank.locator(".step-drawing").click();
      const form = page.getByRole("dialog", { name: "Linear body pattern" });
      await expect(form.getByLabel("Second world axis")).toHaveValue("Y");
      await form.getByLabel("Instance count including original").fill("5");
      await form.getByRole("button", { name: "Apply" }).click();
      await page.getByTestId("feature-lift-accent").locator(".step-drawing").click();
      await expect(page.getByTestId("body-health")).toContainText("16 bodies");
      await expect(page.getByTestId("feature-lift-accent")).toHaveAttribute("data-status", "ok");
    }
    if (example.id === "enclosure-clearances") {
      // Widen the gasket 2 mm while preserving its clipped corners, then reopen the edited history.
      const outline = doc.features.find(f => f.name === "Clipped gasket outline");
      if (outline?.type !== "sketch") throw new Error("Missing gasket outline");
      for (const point of outline.sketch.points) point.x += point.x > 50 ? 1 : -1;
      await openCadFile(page, { name: "Wider gasket.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
      await expect(page.getByTestId("feature-seal-seat")).toHaveAttribute("data-status", "ok");
      await page.getByTestId("file-menu").click();
      await page.getByTestId("open-export").click();
      const downloading = page.waitForEvent("download");
      await page.getByTestId("export-page-step").click();
      const { OcctKernel } = await import("occt-wasm");
      using kernel = await OcctKernel.init();
      const shape = kernel.importStep(readFileSync((await (await downloading).path())!, "utf8"));
      const solids = kernel.getSubShapes(shape, "solid");
      try {
        expect(solids).toHaveLength(6);
        const [plate, ...inserts] = solids.toSorted((a, b) => kernel.getBoundingBox(a).xmin - kernel.getBoundingBox(b).xmin);
        const faces = kernel.getSubShapes(plate!, "face");
        try {
          const wallAt = (xmin: number, xmax: number, ymin: number, zmin = 2) => {
            const found = faces.filter(face => {
              const b = kernel.getBoundingBox(face);
              return Math.abs(b.xmin - xmin) < 0.001 && Math.abs(b.xmax - xmax) < 0.001 &&
                Math.abs(b.ymin - ymin) < 0.001 && Math.abs(b.zmax - 5) < 0.001 && Math.abs(b.zmin - zmin) < 0.001;
            });
            expect(found).toHaveLength(1);
            return found[0]!;
          };
          for (const wall of [wallAt(-36.25, -36.25, -4.25), wallAt(-23.75, -23.75, -4.25),
            wallAt(-36.25, -23.75, -4.25), wallAt(-36.25, -23.75, 4.25)]) {
            expect(kernel.distanceBetween(wall, inserts[0]!)).toBeCloseTo(0.25, 4);
          }
          expect(kernel.distanceBetween(wallAt(-16.2, -3.8, -6.2), inserts[1]!)).toBeCloseTo(0.2, 4);
          expect(kernel.distanceBetween(wallAt(4.85, 15.15, -5.15), inserts[2]!)).toBeCloseTo(0.15, 4);
          expect(kernel.distanceBetween(wallAt(6, 14, -4), inserts[2]!)).toBeCloseTo(0, 4);
          expect(kernel.distanceBetween(wallAt(36.5, 36.5, -4, 1.5), inserts[3]!)).toBeCloseTo(0.5, 4);
          const floor = faces.find(face => {
            const b = kernel.getBoundingBox(face);
            return b.xmin > 23 && b.xmax < 37 && Math.abs(b.zmax - 1.5) < 0.001 && Math.abs(b.zmin - 1.5) < 0.001;
          });
          expect(kernel.distanceBetween(floor!, inserts[3]!)).toBeCloseTo(0.5, 4);
          const gasketWalls = faces.map(face => kernel.getBoundingBox(face)).filter(b =>
            b.xmin > 42 && b.xmax < 58 && Math.abs(b.zmin - 2) < 0.001 && Math.abs(b.zmax - 5) < 0.001);
          expect(gasketWalls).toHaveLength(8);
          for (const b of gasketWalls) {
            const x = Math.abs((b.xmin + b.xmax) / 2 - 50);
            const y = Math.abs((b.ymin + b.ymax) / 2);
            const gap = b.xmax - b.xmin < 0.001 ? 7 - x : b.ymax - b.ymin < 0.001 ? 5 - y : (10 - x - y) / Math.SQRT2;
            expect(gap).toBeCloseTo(0.15, 4);
          }
        } finally { for (const face of faces) kernel.release(face); }
      } finally { for (const solid of solids) kernel.release(solid); kernel.release(shape); }
    }
    if (example.id === "pocket-enclosure") {
      await expect(page.locator('[data-feature-type="hole"]')).toHaveCount(2);
      await page.getByTestId("timeline-extrude").locator(".step-drawing").click();
      await page.getByTestId("extrude-height").fill("64");
      await page.getByTestId("feature-popover-apply").click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      const widenedVolume = pocketEnclosureVolume(64);
      await expect.poll(() => volume(page)).toBeCloseTo(widenedVolume, 1);
      await page.getByTestId("feature-lid-clearances").locator(".step-drawing").click();
      const hole = page.getByRole("dialog", { name: "Hole", exact: true });
      await expect(hole.getByLabel("Head Ø (mm)")).toHaveValue("6.4");
      await expect(hole.getByRole("status")).toContainText("1 mm of material");
      const heights = await hole.evaluateHandle(el => {
        const sizes = new Set([el.getBoundingClientRect().height]);
        const observer = new ResizeObserver(() => sizes.add(el.getBoundingClientRect().height));
        observer.observe(el);
        return { observer, sizes };
      });
      await hole.getByRole("button", { name: "countersink", exact: true }).click();
      await expect(hole.getByRole("status")).toContainText("1.5 mm of material");
      await hole.getByRole("button", { name: "counterbore", exact: true }).click();
      await expect(hole.getByRole("status")).toContainText("1 mm of material");
      expect(await heights.evaluate(({ observer, sizes }) => {
        observer.disconnect();
        return [...sizes];
      })).toHaveLength(1);
      await heights.dispose();
      await hole.getByLabel("Seat depth (mm)").fill("3");
      await expect(hole.getByRole("status")).toContainText("underside");
      await expect(hole.getByRole("button", { name: "Apply" })).toBeDisabled();
      await hole.getByRole("button", { name: "countersink", exact: true }).click();
      await expect(hole.getByLabel("Included angle (°)")).toHaveValue("90");
      await expect(hole.getByRole("heading", { name: "Hole" })).toBeVisible();
      const desktop = page.viewportSize()!;
      try {
        await page.setViewportSize({ width: 320, height: 844 });
        const seats = hole.getByRole("group", { name: "Head seat" });
        await expect.poll(() => seats.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        for (const label of ["Target body", "Hole centres", "Included angle (°)"]) {
          const lines = await hole.getByText(label, { exact: true }).evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getClientRects().length;
          });
          expect(lines, label).toBe(1);
        }
      } finally {
        await page.setViewportSize(desktop);
      }
      await hole.getByRole("button", { name: "Apply" }).click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      // Replace the four annular counterbores by 90° frusta around the same shanks.
      const head = 3.2, shank = 1.7, sinkDepth = head - shank;
      const coneSeats = Math.PI * sinkDepth * (head**2 + head*shank - 2*shank**2) / 3;
      const countersunkVolume = widenedVolume + 4*(Math.PI*(head**2-shank**2)*2 - coneSeats);
      await expect.poll(() => volume(page)).toBeCloseTo(countersunkVolume, 1);
      await page.getByRole("button", { name: "Actions for Opposite vent row", exact: true }).click();
      await page.getByTestId("feature-delete").click();
      await page.getByTestId("confirm-step-delete").click();
      await page.getByRole("button", { name: "Actions for Lid vent row", exact: true }).click();
      await page.getByRole("button", { name: "Mirror this cut pattern…" }).click();
      const mirror = page.getByRole("dialog", { name: "Mirror cut", exact: true });
      await mirror.getByLabel("Mirror plane").selectOption("XY");
      await expect(mirror.getByRole("status")).toContainText("does not intersect");
      await expect(mirror.getByRole("button", { name: "Apply" })).toBeDisabled();
      await mirror.getByLabel("Mirror plane").selectOption("XZ");
      await mirror.getByRole("button", { name: "Apply" }).click();
      const ventSketch = page.locator('[data-feature-type="sketch"]').filter({ has: page.getByTitle("Vent slot", { exact: true }) });
      await ventSketch.locator(".step-drawing").click();
      await page.locator("[data-dimension-id]").filter({ hasText: "⌀" }).dblclick();
      await page.getByTestId("dimension-input").fill("3");
      await page.getByTestId("dimension-input").press("Enter");
      await page.getByTestId("finish-sketch").click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      // Each 3 mm-deep cut is a 4 mm straight section and two semicircular ends.
      const oneVent = (width: number) => 3 * (4 * width + Math.PI * (width / 2) ** 2);
      const widerVents = countersunkVolume + 8 * oneVent(2) - 8 * oneVent(3);
      await expect.poll(() => volume(page)).toBeCloseTo(widerVents, 1);
      await page.getByTestId("feature-lid-vent-row").locator(".step-drawing").click();
      const vents = page.getByRole("dialog", { name: "Linear cut pattern" });
      await vents.locator("summary").click();
      const fourth = vents.getByRole("button", { name: "Skip instance 4" });
      await expect(fourth).toHaveAttribute("aria-pressed", "true");
      await fourth.click();
      await expect(vents.getByRole("status")).toHaveText("5 cuts on one body");
      await fourth.click();
      await expect(vents.getByRole("status")).toHaveText("4 cuts on one body");
      await vents.getByLabel("Pattern pitch in millimetres").fill("30");
      await expect(vents.getByRole("status")).toContainText("Cut instance 3 of 5");
      await expect(vents.getByRole("button", { name: "Apply" })).toBeDisabled();
      await vents.getByLabel("Pattern pitch in millimetres").fill("6");
      await vents.getByLabel("Instance count including original").fill("4");
      await vents.getByRole("button", { name: "Apply" }).click();
      await page.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
      const ventedVolume = widerVents + 2 * oneVent(3);
      await page.getByTestId("undo").click();
      await expect.poll(() => volume(page)).toBeCloseTo(widerVents, 1);
      await page.getByTestId("redo").click();
      await expect.poll(() => volume(page)).toBeCloseTo(ventedVolume, 1);
      await page.getByTestId("file-menu").click();
      const downloading = page.waitForEvent("download");
      await page.getByTestId("download-doc").click();
      const buffer = readFileSync((await (await downloading).path())!);
      await openCadFile(page, { name: "Wider case.cad", mimeType: "application/json", buffer });
      await expect.poll(() => volume(page)).toBeCloseTo(ventedVolume, 1);
      await expect(page.getByTestId("body-health")).toContainText("3 bodies · 3 shells · valid B-rep");
      const imported = page.getByTestId("feature-pocket-controller");
      const editPcbAppearance = async () => {
        await imported.locator(".body-trigger").click();
        await page.getByRole("button", { name: "Appearance…", exact: true }).click();
      };
      await editPcbAppearance();
      const colour = page.getByLabel("Custom colour");
      await expect(colour).toHaveValue("#287453");
      await page.getByRole("button", { name: "Ochre", exact: true }).click();
      await page.getByRole("button", { name: "Apply", exact: true }).click();
      await editPcbAppearance();
      await expect(colour).toHaveValue("#c29c66");
      await page.getByRole("button", { name: "Default", exact: true }).click();
      await expect(colour).toHaveValue("#287453");
      await page.getByRole("button", { name: "Apply", exact: true }).click();
      await page.getByTestId("file-menu").click();
      await page.getByTestId("open-export").click();
      const exporting = page.waitForEvent("download");
      await page.getByTestId("export-page-step").click();
      const assembly = readFileSync((await (await exporting).path())!);
      expect(assembly.toString().match(/MANIFOLD_SOLID_BREP\(/g)).toHaveLength(3);
      await page.getByTestId("file-menu").click();
      await page.getByTestId("step-import-input").setInputFiles({ name: "Assembly.step", mimeType: "model/step", buffer: assembly });
      await expect(page.getByLabel("STEP solid").locator("option")).toHaveCount(3);
      await expect(page.getByRole("button", { name: "Import solid" })).toBeEnabled();
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(page.locator('[data-feature-type="stepImport"]')).toHaveCount(1);
      await expect.poll(() => volume(page)).toBeCloseTo(ventedVolume, 1);
    }
    if (
      example.id === "watercolour-palette" ||
      example.id === "rotary-dial" ||
      example.id === "butterfly-winding-key"
    ) {
      const layoutSketch = doc.features.find(
        (f) => f.type === "sketch" && f.sketch.layouts?.length,
      )!;
      const sketchStep = page
        .locator('[data-feature-type="sketch"]')
        .filter({ has: page.getByTitle(layoutSketch.name, { exact: true }) });
      const resultDrawing = page
        .locator(".timeline-item")
        .last()
        .locator('[data-drawing="result"]');
      await expect(resultDrawing).toBeAttached();
      const before = await resultDrawing.getAttribute("d");
      const originalVolume = await volume(page);
      await sketchStep.locator(".step-drawing").click();
      await page
        .getByRole("button", {
          name: /^Edit (Rectangular pattern|Circular pattern|Sketch mirror) 1$/,
        })
        .click();
      const editor = page.getByTestId("sketch-layout-editor");
      if (example.id === "watercolour-palette")
        await editor.getByLabel("Spacing (mm)", { exact: true }).fill("14");
      if (example.id === "rotary-dial") await editor.getByLabel("Sweep (°)").fill("240");
      await editor.getByRole("button", { name: example.id === "butterfly-winding-key" ? "Remove" : "Apply" }).click();
      await page.getByTestId("finish-sketch").click();
      await page.keyboard.press("Escape");
      await expect(resultDrawing).toBeAttached();
      await expect.poll(() => resultDrawing.getAttribute("d")).not.toBe(before);
      const rebuilt = () => volume(page);
      if (example.id === "butterfly-winding-key") {
        const stem = revolvedVolume(doc) - 4 * 4 * 14;
        await expect.poll(rebuilt).toBeCloseTo((originalVolume + stem) / 2, 0);
      } else {
        await expect.poll(rebuilt).toBeCloseTo(originalVolume, 0);
      }
      await expect(page.getByTestId("body-health")).toContainText("1 body · 1 shell · valid B-rep");
    }
    expect(errors).toEqual([]);
  });
}

test("the example menu closes on Escape and an outside click", async ({
  app: page,
}) => {
  const button = page.getByTestId("load-example");
  await button.click();
  await expect(page.getByTestId("example-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("example-menu")).toHaveCount(0);

  await button.click();
  await expect(page.getByTestId("example-menu")).toBeVisible();
  await page.mouse.click(1100, 180);
  await expect(page.getByTestId("example-menu")).toHaveCount(0);
});

testWithExample("cathedral-radio")("solid step drawings show successive results and survive history rollback", async ({ app: page }) => {
  const drawings = page.locator('.step-drawing [data-drawing="result"]');
  await expect(drawings).toHaveCount(4);
  const readPaths = () => drawings.evaluateAll(nodes => nodes.map(node => node.getAttribute("d")));
  const fullHistory = await readPaths();
  expect(new Set(fullHistory).size).toBe(4);
  await page.locator('[data-feature-type="sketch"]').first().click();
  await expect.poll(readPaths).toEqual(fullHistory);
});
