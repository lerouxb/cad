import { pocketEnclosureVolume } from "../src/core/doc/exampleMetrics";
import { readStepParts } from "../src/workers/stepParts";
import { readFileSync } from "node:fs";
import { createDatumPlaneFeature, createDocument } from "../src/core/doc/create";
import { datumDefinitionFrame } from "../src/core/doc/support";
import { wristleEnclosure } from "../src/core/doc/wristleEnclosure";
import { pocketEnclosure } from "../src/core/doc/workshopExamples";
import { addPolyline, addRectangle, emptySketch } from "../src/core/sketch/create";
import { expect, meshBounds, openCadFile, testWithExample, volume } from "./support/app";

const fitSubset = "e2e/fixtures/wristle-fit-subset.step";

testWithExample(null)("position an imported asymmetric tab and cut the case with its datum mirror", async ({ app }) => {
  const profile = addPolyline(emptySketch(), [{ point: [23,1] }, { point: [27,1] }, { point: [23,3] }], true);
  const vendor = createDocument(profile, { height: 2 });
  const extrude = vendor.features.find(f => f.type === "extrude")!;
  extrude.startOffset = -2;
  await openCadFile(app, { name: "Tab.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(vendor)) });
  await expect.poll(() => volume(app)).toBeCloseTo(8);
  await app.getByTestId("file-menu").click();
  await app.getByTestId("open-export").click();
  const exporting = app.waitForEvent("download");
  await app.getByTestId("export-page-step").click();
  const source = readFileSync((await (await exporting).path())!);

  const enclosure = pocketEnclosure();
  const plane = { kind: "offset", base: { kind: "world", plane: "YZ" }, distance: 0 } as const;
  enclosure.features.push(createDatumPlaneFeature(plane, datumDefinitionFrame(plane)!, { id: "tab-plane", name: "Tab centre", hidden: true }));
  await openCadFile(app, { name: "Case.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(enclosure)) });
  const base = pocketEnclosureVolume(62);
  await expect.poll(() => volume(app)).toBeCloseTo(base, 1);
  await app.getByTestId("file-menu").click();
  // Simulate the embedded file exceeding the browser quota. Restore the
  // native setter on the first failure so subsequent edits can save again.
  await app.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "documents" && value.features?.some((f: { filename?: string }) => f.filename === "Mounting tab.stp")) {
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
        return {} as IDBRequest<IDBValidKey>;
      }
      return put.call(this, value, key);
    };
  });
  await app.getByTestId("step-import-input").setInputFiles({ name: "Mounting tab.stp", mimeType: "model/step", buffer: source });
  const imported = app.locator('[data-feature-type="stepImport"]').filter({ hasText: "Mounting tab.stp" });
  await expect(imported).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(app)).toBeCloseTo(base + 8, 1);
  await expect(app.getByRole("alert")).toContainText("Download editable .cad");
  const tabId = (await imported.getAttribute("data-feature-id"))!;

  await imported.locator(".body-trigger").click();
  await app.getByRole("button", { name: "Move…", exact: true }).click();
  const move = app.getByRole("dialog", { name: "Move body" });
  await move.getByLabel("Transform").selectOption("rotate");
  await move.getByRole("button", { name: "Copy", exact: true }).click();
  const copy = app.getByRole("dialog", { name: "Copy body" });
  await copy.getByLabel("World axis").selectOption("X");
  await copy.getByLabel("Pivot Y").fill("31");
  await copy.getByLabel("Rotation angle", { exact: true }).fill("-90");
  await expect.poll(async () => (await meshBounds(app)).split(",")[5]).toBe("30");
  await expect.poll(() => volume(app)).toBeCloseTo(base + 16, 1);
  await copy.getByLabel("World axis").selectOption("Y");
  await copy.getByLabel("Pivot X").fill("60");
  await copy.getByLabel("Rotation angle", { exact: true }).fill("90");
  await expect.poll(async () => (await meshBounds(app)).split(",")[5]).toBe("37");
  await copy.getByRole("button", { name: "Move", exact: true }).click();
  await move.getByLabel("World axis").selectOption("Z");
  await move.getByLabel("Pivot X").fill("25");
  await move.getByLabel("Pivot Y").fill("1");
  await move.getByRole("button", { name: "180°", exact: true }).click();
  await move.getByRole("button", { name: "Apply" }).click();
  await expect(app.getByRole("alert")).toHaveCount(0);
  const rotation = app.locator('[data-feature-type="move"]').last();
  await rotation.locator(".body-trigger").click();
  await app.getByRole("button", { name: "Mirror body…", exact: true }).click();
  const mirror = app.getByRole("dialog", { name: "Mirror body" });
  await mirror.getByLabel("Mirror plane").selectOption("datum/tab-plane");
  await mirror.getByRole("button", { name: "Apply" }).click();
  const reflected = app.locator('[data-feature-type="mirror"]').last();
  const mirrorId = (await reflected.getAttribute("data-feature-id"))!;
  await expect.poll(() => volume(app)).toBeCloseTo(base + 16, 1);

  await app.getByRole("button", { name: "Insert after Mirror body", exact: true }).click();
  await app.getByRole("button", { name: "Combine…", exact: true }).click();
  const combine = app.getByRole("dialog", { name: "Combine bodies" });
  await combine.getByLabel("Tool body").selectOption(mirrorId);
  await combine.getByLabel("Target body").selectOption({ label: "Case" });
  await combine.getByRole("button", { name: "Keep tool" }).click();
  await combine.getByRole("button", { name: "Apply" }).click();
  // Reflection across x=0 places 7.5 mm³ of the rotated wedge past the left pocket wall at x=-24.
  await expect.poll(() => volume(app)).toBeCloseTo(base + 16 - 7.5, 1);
  await app.getByTestId("file-menu").click();
  const downloading = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const buffer = readFileSync((await (await downloading).path())!);
  expect(JSON.parse(buffer.toString()).features).toContainEqual(expect.objectContaining({ id: tabId, source: source.toString() }));
  await openCadFile(app, { name: "Case with tabs.cad", mimeType: "application/json", buffer });
  await expect(reflected.locator(".body-chip")).toHaveAttribute("data-body-id", mirrorId);
  await expect.poll(() => volume(app)).toBeCloseTo(base + 16 - 7.5, 1);
  const end = app.locator('[data-feature-type="combine"]').last();
  await app.getByTestId("feature-tab-plane").locator(".step-drawing").click();
  await app.getByTestId("datum-distance").fill("1");
  await app.getByTestId("datum-popover-apply").click();
  await end.locator(".step-drawing").click();
  await expect.poll(() => volume(app)).toBeCloseTo(base + 16 - 3.5, 1);
  await app.keyboard.press("Escape");
  await rotation.locator(".step-drawing").click();
  await move.getByRole("button", { name: "90°", exact: true }).click();
  await move.getByRole("button", { name: "Apply" }).click();
  await end.locator(".step-drawing").click();
  // At 90° the wedge no longer reaches x=26 before reflection, so the cut reports no overlap.
  await expect(combine.getByRole("status")).toContainText("The cutter does not intersect the body.");
  await expect(combine.getByRole("button", { name: "Apply" })).toBeDisabled();
});

testWithExample(null)("choose a placed Wristle solid and reopen a kept board clearance cut", async ({ app }) => {
  const block = createDocument(addRectangle(emptySketch(), [45, -49], [48, -44]), {
    name: "Clearance gauge", height: 2, extrudeId: "gauge",
  });
  await openCadFile(app, { name: "Gauge.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(block)) });
  await expect.poll(() => volume(app)).toBeCloseTo(30);
  await app.getByTestId("file-menu").click();
  await app.getByTestId("step-import-input").setInputFiles(fitSubset);
  const picker = app.getByLabel("STEP solid");
  await expect(picker.locator("option")).toHaveCount(10);
  const apply = app.getByRole("button", { name: "Import solid" });
  await picker.selectOption({ label: "R19 · R_0603_1608Metric" });
  await expect(apply).toBeEnabled();
  await expect.poll(async () => (await meshBounds(app)).split(",")[0]).toBe("44.5");
  await picker.selectOption({ label: "R18 · R_0603_1608Metric" });
  await expect.poll(async () => (await meshBounds(app)).split(",")[0]).toBe("45");
  await picker.selectOption({ label: "wristle_PCB" });
  await expect.poll(() => volume(app)).toBeCloseTo(905.189, 1);
  await apply.click();
  const imported = app.locator('[data-feature-type="stepImport"]');
  await expect(imported.locator(".body-trigger")).toContainText("wristle_PCB");
  const boardId = (await imported.getAttribute("data-feature-id"))!;
  await app.getByRole("button", { name: "Insert after wristle_PCB", exact: true }).click();
  await app.getByRole("button", { name: "Combine…", exact: true }).click();
  const combine = app.getByRole("dialog", { name: "Combine bodies" });
  await combine.getByLabel("Tool body").selectOption(boardId);
  await combine.getByLabel("Target body").selectOption("gauge");
  await combine.getByRole("button", { name: "Keep tool" }).click();
  await combine.getByRole("button", { name: "Apply" }).click();
  const cutVolume = 905.18894 - 3 * 5 * 0.71;
  await expect.poll(() => volume(app)).toBeCloseTo(cutVolume, 1);
  await app.getByTestId("file-menu").click();
  const downloading = app.waitForEvent("download");
  await app.getByTestId("download-doc").click();
  const buffer = readFileSync((await (await downloading).path())!);
  const step = JSON.parse(buffer.toString()).features.find((f: { id: string }) => f.id === boardId);
  expect(step.partKey).toBeTruthy();
  expect(step.source === readFileSync(fitSubset, "utf8")).toBe(true);
  // Recreate the worker so the round trip must resolve the occurrence from disk.
  await app.reload();
  await openCadFile(app, { name: "Gauge.cad", mimeType: "application/json", buffer });
  await expect.poll(() => volume(app)).toBeCloseTo(cutVolume, 1);
  await expect(imported.locator(".body-chip")).toHaveAttribute("data-body-id", boardId);
  await imported.locator(".body-trigger").click();
  await app.getByRole("button", { name: "Appearance…", exact: true }).click();
  await expect(app.getByLabel("Custom colour")).toHaveValue("#507c69");
});

testWithExample(null)("import the Wristle board and switch together and cut a switch clearance", async ({ app }) => {
  const block = createDocument(addRectangle(emptySketch(), [24, -39], [29, -34]), {
    name: "Switch surround", height: 3, extrudeId: "case-wall",
  });
  await openCadFile(app, { name: "Case.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(block)) });
  await app.getByTestId("file-menu").click();
  await app.getByTestId("step-import-input").setInputFiles(fitSubset);
  const picker = app.getByLabel("STEP solid");
  const board = picker.getByRole("option", { name: "wristle_PCB", exact: true });
  const switchOption = (index: number) => picker.getByRole("option", { name: new RegExp(`^SW1 · solid ${index} ·`) });
  await picker.selectOption([(await board.getAttribute("value"))!, (await switchOption(1).getAttribute("value"))!]);
  // This piece has a redundant seam in the vendor STEP. Its repaired solid can be previewed.
  await expect(app.getByRole("button", { name: "Import solids", exact: true })).toBeEnabled();
  const button = switchOption(4);
  await picker.selectOption([(await board.getAttribute("value"))!, (await button.getAttribute("value"))!]);
  await app.getByRole("button", { name: "Import solids", exact: true }).click();
  const imported = app.locator('[data-feature-type="stepImport"]');
  await expect(imported.locator(".body-chip")).toHaveCount(2);
  const switchId = (await imported.locator(".body-chip").filter({ hasText: "SW1" }).getAttribute("data-body-id"))!;
  const boardId = (await imported.locator(".body-chip").filter({ hasText: "wristle_PCB" }).getAttribute("data-body-id"))!;
  await expect.poll(() => volume(app)).toBeCloseTo(75 + 875.18894 + 9.04847, 1);
  await app.getByRole("button", { name: "Insert after wristle-fit-subset.step", exact: true }).click();
  await app.getByRole("button", { name: "Combine…", exact: true }).click();
  const combine = app.getByRole("dialog", { name: "Combine bodies" });
  await combine.getByLabel("Tool body").selectOption(switchId);
  await combine.getByLabel("Target body").selectOption("case-wall");
  await combine.getByRole("button", { name: "Keep tool" }).click();
  await combine.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => volume(app)).toBeCloseTo(75 + 875.18894, 1);
  await expect.poll(() => app.evaluate(async () => JSON.parse((await window.readSavedCad())!).features.at(-1).type)).toBe("combine");
  await app.reload();
  await expect.poll(() => volume(app)).toBeCloseTo(75 + 875.18894, 1);
  await expect(imported.locator(".body-chip").filter({ hasText: "SW1" })).toHaveAttribute("data-body-id", switchId);
  await expect(imported.locator(".body-chip").filter({ hasText: "wristle_PCB" })).toHaveAttribute("data-body-id", boardId);
});

testWithExample(null)("fits the real board on four standoffs and retains the switch in its opening", async ({ app }, testInfo) => {
  // This journey imports the complete assembly twice and reads back its STEP export.
  testInfo.slow();
  await app.getByTestId("load-example").click();
  await app.getByText("Geometry studies", { exact: true }).click();
  await Promise.all([app.locator(".assembly-progress").waitFor(), app.getByTestId("example-wristle-fit").click()]);
  const verify = async () => {
    await expect(app.getByTestId("feature-posts")).toHaveAttribute("data-status", "ok");
    await expect(app.getByTestId("feature-switch-fit")).toHaveAttribute("data-status", "ok");
    await expect(app.getByTestId("feature-access")).toHaveAttribute("data-status", "ok");
    await expect(app.getByTestId("feature-lid")).toHaveAttribute("data-status", "ok");
    await expect(app.getByTestId("feature-reference").locator(".body-count")).toContainText("152");
    await expect(app.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", "lid-recess", { timeout: 45_000 });
    await expect(app.locator(".assembly-progress")).toHaveCount(0);
  };
  await verify();
  await expect.poll(() => app.evaluate(async () => JSON.parse((await window.readSavedCad())!).id)).toBe("doc-wristle-fit");
  await app.reload();
  await verify();
  await app.getByTestId("file-menu").click();
  await app.getByTestId("open-export").click();
  const download = app.waitForEvent("download");
  await app.getByTestId("export-page-step").click();
  const { OcctKernel } = await import("occt-wasm");
  using kernel = await OcctKernel.init();
  const shape = kernel.importStep(readFileSync((await (await download).path())!, "utf8"));
  const solids = kernel.getSubShapes(shape, "solid");
  try {
    expect(solids).toHaveLength(154);
    const caseBody = solids.find(solid => kernel.getBoundingBox(solid).zmin < -4)!;
    const lid = solids.find(solid => Math.abs(kernel.getBoundingBox(solid).zmin - 3) < 0.001 && kernel.getVolume(solid) > 2000)!;
    const lidBottom = kernel.getBoundingBox(lid).zmin;
    const pcbSolids = solids.filter(solid => solid !== caseBody && solid !== lid);
    const catalog = readStepParts(kernel, readFileSync("e2e/fixtures/wristle.step", "utf8"));
    const remaining = new Set(catalog.parts);
    const hits: { enclosure: string; part: string; overlap: number }[] = [];
    const contacts: string[] = [];
    try {
      for (const solid of pcbSolids) {
        const box = kernel.getBoundingBox(solid);
        // Match the placed solid after export by its six bounds. Some switches
        // have identical volumes but occupy different positions on the board.
        const match = [...remaining].find(p => [
          box.xmin - p.min[0], box.ymin - p.min[1], box.zmin - p.min[2],
          box.xmax - p.max[0], box.ymax - p.max[1], box.zmax - p.max[2],
        ].every(delta => Math.abs(delta) < 0.001));
        expect(match, JSON.stringify(box)).toBeDefined();
        remaining.delete(match!);
        for (const [enclosure, target] of [["case", caseBody], ["lid", lid]] as const) {
          // A component wholly below the lid cannot touch it. Still measure
          // the module's clearance to the roof of its recess explicitly.
          if (enclosure === "lid" && box.zmax < lidBottom - 1e-6 && match!.name !== "U4 · solid 1") continue;
          const common = kernel.common(target, solid);
          try {
            const overlap = kernel.getVolume(common);
            if (overlap > 1e-6) hits.push({ enclosure, part: match!.name, overlap: Number(overlap.toFixed(5)) });
            else {
              const gap = kernel.distanceBetween(target, solid);
              if (gap < 1e-6) contacts.push(enclosure + "/" + match!.name);
              if ((enclosure === "case" && match!.name === "SW1 · solid 5") ||
                  (enclosure === "lid" && match!.name === "U4 · solid 1")) expect(gap).toBeCloseTo(0.2, 3);
            }
          } finally { kernel.release(common); }
        }
      }
      expect(remaining.size).toBe(0);
      expect(hits).toEqual([]);
      expect(contacts).toEqual(["case/wristle_PCB"]);
    } finally { catalog.dispose(); }
    const board = pcbSolids.find(solid => Math.abs(kernel.getVolume(solid) - 875.18894) < 0.01)!;
    const faces = kernel.getSubShapes(caseBody, "face");
    try {
      const tops = faces.filter(face => Math.abs(kernel.getBoundingBox(face).zmax) < 0.001 &&
        Math.abs(kernel.getSurfaceArea(face) - Math.PI * (2.2 ** 2 - 1)) < 0.001);
      expect(tops).toHaveLength(4);
      for (const top of tops) expect(kernel.distanceBetween(top, board)).toBeCloseTo(0, 5);
    } finally { for (const face of faces) kernel.release(face); }
  } finally { for (const solid of solids) kernel.release(solid); kernel.release(shape); }
  const canvas = app.locator(".viewport-canvas");
  const historyIds = () => app.locator(".timeline-item[data-feature-id]").evaluateAll(steps => steps.map(step => step.getAttribute("data-feature-id")));
  const initialHistory = await historyIds();
  const lidChip = app.getByTestId("feature-lid").locator(".chip-eye");
  await lidChip.click();
  await app.getByRole("button", { name: "View options" }).click();
  await app.getByRole("button", { name: "Section view", exact: true }).click();
  await app.getByLabel("Section plane", { exact: true }).selectOption("YZ");
  // A cut through one screw line crosses the lid, PCB and case standoffs.
  await app.getByLabel("Section offset in millimetres").fill("28.1");
  await expect(canvas).toHaveAttribute("data-section-bodies", /reference/);
  await expect(canvas).toHaveAttribute("data-section-bodies", /lid/);
  await expect(canvas).toHaveAttribute("data-section-bodies", /case/);
  await app.getByLabel("Section name").fill("Screw clearance");
  await app.getByRole("button", { name: "Save section", exact: true }).click();
  await app.getByLabel("Section plane", { exact: true }).selectOption({ label: "Mounting hole centres" });
  await expect(app.getByLabel("Section offset in millimetres")).toHaveValue("0");
  await expect(canvas).toHaveAttribute("data-section-bodies", /reference/);
  await lidChip.click();
  await expect(canvas).not.toHaveAttribute("data-section-bodies", /lid/);
  await app.getByRole("button", { name: "Flip side" }).click();
  await app.locator('[data-feature-id="case"] .body-trigger').click();
  await app.getByRole("button", { name: "Isolate", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-section-bodies", '["case"]');
  await app.getByRole("button", { name: "End isolation" }).click();
  await expect(canvas).toHaveAttribute("data-section-bodies", /reference/);
  for (const format of ["step", "stl"] as const) {
    await app.getByTestId("file-menu").click();
    await app.getByTestId("open-export").click();
    await app.getByLabel("Export bodies").selectOption({ label: "Lid" });
    await expect(app.getByTestId("export-page-body")).toHaveText("1 body · 1 shell");
    await expect(app.getByTestId("export-bounds")).toHaveText("41.5 × 41.5 × 1.5 mm");
    const downloading = app.waitForEvent("download");
    await app.getByTestId("export-page-" + format).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe("Lid." + format);
    const data = readFileSync((await file.path())!);
    if (format === "step") {
      const lid = kernel.importStep(data.toString());
      const parts = kernel.getSubShapes(lid, "solid");
      try {
        expect(parts).toHaveLength(1);
        expect(kernel.getVolume(lid)).toBeCloseTo(41.5 ** 2 * 1.5 - 12.35 * 10.35 * 0.545, 4);
        const faces = kernel.getSubShapes(lid, "face");
        try {
          const roof = faces.find(f => Math.abs(kernel.getSurfaceArea(f) - 12.35 * 10.35) < 0.001)!;
          const exterior = faces.find(f => Math.abs(kernel.getSurfaceArea(f) - 41.5 ** 2) < 0.001)!;
          expect(kernel.distanceBetween(roof, exterior)).toBeCloseTo(0.955, 4);
        } finally { for (const f of faces) kernel.release(f); }
      } finally { for (const part of parts) kernel.release(part); kernel.release(lid); }
    } else {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      const facets = data.readUInt32LE(80);
      expect(data.length).toBe(84 + 50 * facets);
      for (let i = 0; i < facets; i++) for (let v = 0; v < 3; v++) for (let axis = 0; axis < 3; axis++) {
        const coordinate = data.readFloatLE(84 + i * 50 + 12 + v * 12 + axis * 4);
        min[axis] = Math.min(min[axis]!, coordinate);
        max[axis] = Math.max(max[axis]!, coordinate);
      }
      for (const [axis, expected] of [41.5, 41.5, 1.5].entries()) expect(max[axis]! - min[axis]!).toBeCloseTo(expected, 4);
    }
  }
  await app.getByRole("button", { name: "Close section" }).click();
  await expect(canvas).toHaveAttribute("data-section-bodies", "[]");
  expect(await historyIds()).toEqual(initialHistory);
  await app.reload();
  await app.getByRole("button", { name: "View options" }).click();
  await app.getByRole("button", { name: "Section view", exact: true }).click();
  await app.getByLabel("Recall saved section").selectOption("Screw clearance");
  await expect(app.getByLabel("Section offset in millimetres")).toHaveValue("28.1");
  await expect(app.getByLabel("Section plane", { exact: true })).toHaveValue("YZ");
  await expect(canvas).toHaveAttribute("data-section-bodies", /reference/);
  await expect(canvas).toHaveAttribute("data-section-bodies", /case/);

});

testWithExample(null)("locates PCB interference and rechecks the relieved enclosure", async ({ app }) => {
  const source = readFileSync(fitSubset, "utf8");
  const { OcctKernel } = await import("occt-wasm");
  using kernel = await OcctKernel.init();
  const catalog = readStepParts(kernel, source);
  let doc;
  try { doc = wristleEnclosure(source, catalog.parts); }
  finally { catalog.dispose(); }
  doc.id = "fit-check-subset";
  doc.name = "PCB fit subset";
  await openCadFile(app, { name: "PCB fit subset.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
  await expect(app.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", "lid-recess");
  // Select the prefix where both enclosure bodies exist, before either relief.
  await app.getByTestId("feature-lid").locator(".step-drawing").click();
  await app.getByTestId("feature-popover-apply").click();
  await expect(app.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", "lid");
  const open = async () => {
    await app.getByRole("button", { name: "View options" }).click();
    await app.getByRole("button", { name: "Fit check", exact: true }).click();
  };
  await open();
  const panel = app.getByRole("region", { name: "Enclosure fit check" });
  const check = async (target: string, expected: string) => {
    await panel.getByLabel("Target body").selectOption({ label: target });
    await panel.getByRole("button", { name: "Check fit", exact: true }).click();
    await expect(panel.getByRole("status")).toHaveText(expected);
  };
  await check("Case", "10 solids · 7 clear · 1 overlapping · 2 touching");
  const canvas = app.locator(".viewport-canvas");
  await panel.getByLabel("Fit check section").selectOption("Switch surround");
  await expect(canvas).toHaveAttribute("data-section-interference", /SW1/);
  const hit = panel.locator(".fit-hit").filter({ hasText: "SW1 · solid 5" });
  expect(Number((await hit.innerText()).match(/([\d.]+) mm³/)?.[1])).toBeCloseTo(0.774, 2);
  await hit.getByRole("button", { name: "Locate" }).click();
  await expect(app.locator(".viewport-canvas")).toHaveAttribute("data-selected-body", /SW1/);
  await hit.getByRole("button", { name: "Show assembly" }).click();
  await check("Lid", "10 solids · 9 clear · 1 overlapping · 0 touching");
  await panel.getByLabel("Fit check section").selectOption("Lid underside");
  await expect(canvas).toHaveAttribute("data-section-interference", /U4/);
  const lidHit = panel.locator(".fit-hit").filter({ hasText: "U4 · solid 1" });
  expect(Number((await lidHit.innerText()).match(/([\d.]+) mm³/)?.[1])).toBeCloseTo(18.52, 2);
  await panel.getByRole("button", { name: "Close fit check" }).click();
  await app.locator(".timeline-track").click({ position: { x: 4, y: 3 } });
  await expect(app.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", "lid-recess");
  await app.getByRole("button", { name: "View options" }).click();
  await app.getByRole("button", { name: "Section view", exact: true }).click();
  await app.getByLabel("Recall saved section").selectOption("Lid underside");
  await app.getByRole("button", { name: "Check fit on this section" }).click();
  await expect(panel.getByLabel("Fit check section")).toHaveValue("Lid underside");
  await check("Lid", "10 solids · 10 clear · 0 overlapping · 0 touching");
  await expect(canvas).toHaveAttribute("data-section-interference", "[]");
  await check("Case", "10 solids · 9 clear · 0 overlapping · 1 touching");
  await expect(panel.locator(".fit-hit")).toContainText("Wristle PCB");
  await app.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});
