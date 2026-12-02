import { bishop, cantileverChair, cathedralRadio, watercolourPalette } from "../src/core/doc/workshopExamples";
import { createExampleDocument } from "../src/core/doc/example";
import { createOffsetFaceFeature } from "../src/core/doc/create";
import { expect, type Page } from "@playwright/test";
import { openCadFile,
  applyFeaturePreview,
  testWithExample,
  collectErrors,
  toggleStepSuppression,
  test,
  volume,
} from "./support/app";
import {
  addVisibleEdges,
  fitView,
  modelScreenPoint,
  pickCylindricalFace,
  pickRightFace,
  pickTopFace,
  scanVisibleFaces,
  selectedFaceRefs,
} from "./support/model";
import { clickSketch, dragSketch } from "./support/sketch";
import {
  EXAMPLE_PLATE,
  exampleBounds,
  examplePlateVolume,
  exampleShelledPlateVolume,
} from "../src/core/doc/exampleMetrics";

/** Pick the shell-generated +X inner wall of the shelled plate. */
async function pickShellInnerWall(page: Page) {
  await fitView(page);
  for (const candidate of await scanVisibleFaces(page)) {
    await page.mouse.click(candidate.x, candidate.y);
    const refs = await selectedFaceRefs(page);
    const ref = refs[refs.length - 1];
    if (
      ref?.role?.startsWith("shell:") &&
      ref.hint?.surfaceType === "PLANE" &&
      (ref.hint.normal?.[0] ?? 0) > 0.9
    ) {
      return ref;
    }
    const clear = page.getByTestId("clear-face-selection");
    if (await clear.count()) await clear.click();
  }
  throw new Error("No shell inner wall found");
}

test("offsets the top face out and in as a history step", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-offset-ghost", "on");
  await expect(canvas).toHaveAttribute("data-offset-hint-arrows", "1");
  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-offset-hint-segments")),
    )
    .toBeGreaterThan(0);

  await page.getByTestId("offset-face-distance").fill("5");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(17), -1);
  await expect(canvas).toHaveAttribute("data-offset-diff", "added");
  await expect
    .poll(async () =>
      Number(await canvas.getAttribute("data-offset-diff-added")),
    )
    .toBeGreaterThan(0);

  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]');
  await expect(step).toHaveCount(1);
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect(step.locator(".tree-meta")).toContainText("5 mm · out");
  await expect(page.getByTestId("offset-face-popover")).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-offset-ghost", "");
  await expect(canvas).toHaveAttribute("data-offset-diff", "");
  await expect(canvas).toHaveAttribute("data-offset-hint-arrows", "");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(17), -1);

  // The same-domain merge keeps the plate's face count unchanged: the four
  // side walls and the hole wall continue, there is no ring of extra faces.
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "7",
  );
  const health = page.getByTestId("body-health");
  await expect(health).toHaveAttribute("data-bodies", "1");
  await expect(health).toHaveAttribute("data-valid", "true");

  // Re-open the step; the form edits live and cancel restores the baseline.
  await step.click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  await page.getByTestId("offset-face-distance").fill("8");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(20), -1);

  await page.getByTestId("offset-face-in").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(4), -1);
  await page.getByTestId("offset-face-cancel").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(examplePlateVolume(17), -1);
  expect(errors).toEqual([]);
});


test("keeps the offset preview colour when the highlighter changes", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("5");
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-offset-diff", "added");

  // Draft: out uses the current highlighter; in uses cut red + ghost.
  await page.getByTestId("highlight-pink").click();
  await expect(canvas).toHaveAttribute("data-highlight-color", "#ff5cbc");
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#ff5cbc",
  );
  // The appearance change also re-materialises the preview.
  await page.getByTestId("theme-night").click();
  await expect(canvas).toHaveAttribute("data-highlight-color", "#ff79c9");
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#ff79c9",
  );
  await page.getByTestId("theme-day").click();
  await expect(canvas).toHaveAttribute("data-highlight-color", "#ff5cbc");
  await page.getByTestId("offset-face-in").click();
  await expect(canvas).toHaveAttribute("data-offset-diff", "removed");
  await page.getByTestId("offset-face-out").click();
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#ff5cbc",
  );

  // Edit: the re-opened step must take the new colour too.
  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]');
  await step.click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  await expect(canvas).toHaveAttribute("data-offset-diff", "added");
  await page.getByTestId("highlight-blue").click();
  await expect(canvas).toHaveAttribute("data-highlight-color", "#3ec8ff");
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#3ec8ff",
  );
  await page.getByTestId("offset-face-in").click();
  await expect(canvas).toHaveAttribute("data-offset-diff", "removed");
  await page.getByTestId("offset-face-out").click();
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#3ec8ff",
  );
  await page.getByTestId("offset-face-cancel").click();
  expect(errors).toEqual([]);
});

test("offsets an inner wall of a shelled body", async ({ app: page }) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await page.getByTestId("start-shell").click();
  await page.getByTestId("shell-feature-thickness").fill("2");
  await page.getByTestId("shell-feature-apply").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(exampleShelledPlateVolume(), -1);
  const before = await volume(page);

  const face = await pickShellInnerWall(page);
  const area = face.hint?.area ?? 0;
  expect(area).toBeGreaterThan(0);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect(page.getByTestId("offset-face-error")).toHaveCount(0);
  // Moving the inner wall into the cavity thickens the 2 mm wall.
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(before + area, -1);
  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]').last();
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(before + area, -1);
  const health = page.getByTestId("body-health");
  await expect(health).toHaveAttribute("data-bodies", "1");
  await expect(health).toHaveAttribute("data-shells", "1");
  await expect(health).toHaveAttribute("data-valid", "true");
  expect(errors).toEqual([]);
});

test("offsets a side wall and grows the plate", async ({ app: page }) => {
  const errors = collectErrors(page);
  await pickRightFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("5");
  const plate = examplePlateVolume();
  await expect.poll(() => volume(page)).toBeCloseTo(plate + 40 * 12 * 5, -1);
  await page.getByTestId("offset-face-apply").click();

  const step = page.locator('[data-feature-type="offset"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(plate + 40 * 12 * 5, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "7",
  );
  await fitView(page);
  const bounds = await page
    .getByTestId("mesh-stats")
    .getAttribute("data-bbox");
  expect(bounds?.split(",").map((value) => Math.round(Number(value)))).toEqual([
    -30, -20, 0, 35, 20, 12,
  ]);
  expect(exampleBounds()).toBe("-30,-20,0,30,20,12");
  // The added top follows the already widened right wall through their shared corner.
  await step.click();
  const top = await modelScreenPoint(page, [18, 0, 12]);
  await page.mouse.click(top.x, top.y);
  await expect(page.getByTestId("offset-face-list")).toHaveAttribute("data-count", "2");
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(17) + 5 * 40 * 17, -1);
  await page.getByTestId("offset-face-in").click();
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(7) - 5 * 40 * 7, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-faces", "7");
  expect(errors).toEqual([]);
});

testWithExample("mitre-bishop")("extends the bishop foot taper and preserves its through-cut", async ({ app: page }) => {
  const cutId = await page.locator('.timeline-item[data-feature-type="extrude"]').last().getAttribute("data-feature-id");
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-built-through", cutId!);
  const before = await volume(page);
  const faces = await page.getByTestId("mesh-stats").getAttribute("data-faces");
  const doc = bishop();
  const turn = doc.features.find(f => f.type === "revolve")!;
  doc.features.push(createOffsetFaceFeature([{
    kind: "face", source: turn.id, role: "revolve:face_0",
    hint: { entityType: "face", surfaceType: "PLANE", centroid: [0, 0, 0], normal: [0, 0, -1] },
  }], 1));
  await openCadFile(page, {
    name: "Bishop foot.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  // The original taper grows from R14 to R15 in 2 mm. Extending 1 mm
  // below the base produces R13.5 there, so the added material is a frustum.
  const added = Math.PI / 3 * (14 ** 2 + 14 * 13.5 + 13.5 ** 2);
  await expect.poll(() => volume(page)).toBeCloseTo(before + added, 0);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-faces", faces!);
  await expect(page.getByTestId("body-health")).toHaveAttribute("data-valid", "true");

  // Follow the same waist through two opposite offsets. This catches a sleeve
  // added at a join, an arc converted to chords, or lost lineage on rebuild.
  const waist = createOffsetFaceFeature([{
    kind: "face", source: turn.id, role: "revolve:face_8",
    hint: { entityType: "face", surfaceType: "TORUS", centroid: [0, 0, 21.74] },
  }], 0.25);
  doc.features.push(waist);
  const reopen = () => openCadFile(page, {
    name: "Bishop waist.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  await reopen();
  await expect.poll(() => volume(page)).toBeGreaterThan(before + added + 1);
  doc.features.push(createOffsetFaceFeature(waist.faces, -0.25));
  await reopen();
  await expect(page.locator('[data-feature-type="offset"][data-status="ok"]')).toHaveCount(3);
  await expect.poll(() => volume(page)).toBeCloseTo(before + added, 0);

});

testWithExample("cathedral-radio")(
  "moves the cabinet wall, follows its arch and preserves the grille",
  async ({ app: page }) => {
    const before = await volume(page);
    const doc = cathedralRadio();
    const wall = createOffsetFaceFeature(
      [
        {
          kind: "face",
          source: doc.features[1]!.id,
          role: "extrude:face_1",
          hint: {
            entityType: "face",
            surfaceType: "PLANE",
            centroid: [26, -9, 22],
            normal: [1, 0, 0],
          },
        },
      ],
      0.5,
    );
    doc.features.push(wall);
    const open = () =>
      openCadFile(page, {
        name: "Arched cabinet.cad",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      });
    const cabinetDelta = (d: number) =>
      18 * (36 * d + (Math.PI / 2) * ((26 + d / 2) ** 2 - 26 ** 2));
    await open();
    await expect.poll(() => volume(page)).toBeCloseTo(before + cabinetDelta(0.5), 1);
    // Cross the original wall using the same stored face ref after the first offset.
    doc.features.push(createOffsetFaceFeature(wall.faces, -1));
    await open();
    await expect.poll(() => volume(page)).toBeCloseTo(before + cabinetDelta(-0.5), 1);
    // Closing a semicircular grille end narrows the slot, retaining both tangent sides.
    const slot = createOffsetFaceFeature(
      [
        {
          kind: "face",
          source: doc.features[5]!.id,
          role: "extrude:face_1",
          hint: {
            entityType: "face",
            surfaceType: "CYLINDRE",
            centroid: [0, -9, 58.59],
            radius: 2.5,
            radialSign: -1,
          },
        },
      ],
      0.5,
    );
    doc.features.push(slot);
    await open();
    const slotDelta = 18 * (2 * 33 * 0.5 + Math.PI * (2.5 ** 2 - 2 ** 2));
    await expect.poll(() => volume(page)).toBeCloseTo(before + cabinetDelta(-0.5) + slotDelta, 1);
    await expect(page.getByTestId("body-health")).toHaveAttribute("data-valid", "true");
    slot.distance = 3;
    await open();
    await expect(page.getByTestId("rebuild-status")).toContainText("collapse");
    await expect.poll(() => volume(page)).toBeCloseTo(before + cabinetDelta(-0.5), 1);
  },
);

testWithExample("cantilever-chair")(
  "offsets the runner through its bend in both directions",
  async ({ app: page }) => {
    const before = await volume(page);
    const doc = cantileverChair();
    const wall = createOffsetFaceFeature(
      [
        {
          kind: "face",
          source: doc.features[1]!.id,
          role: "extrude:face_0",
          hint: {
            entityType: "face",
            surfaceType: "PLANE",
            centroid: [3, 0, 0],
            normal: [0, 0, -1],
          },
        },
      ],
      0.5,
    );
    doc.features.push(wall);
    await openCadFile(page, {
      name: "Chair runner.cad",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    // The R9 bend translates with the bottom wall. Its outer tangent is 39 mm
    // from the end of the runner and spans the 33 mm width of the chair.
    await expect.poll(() => volume(page)).toBeCloseTo(before + 39 * 33 * 0.5, 1);
    await page.locator('[data-feature-type="offset"]').last().click();
    await page.getByTestId("offset-face-in").click();
    await expect.poll(() => volume(page)).toBeCloseTo(before - 39 * 33 * 0.5, 1);
    await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-faces", "22");
    await expect(page.getByTestId("body-health")).toHaveAttribute("data-valid", "true");
  },
);

testWithExample("watercolour-palette")("resizes two blind wells together and keeps their floors", async ({ app: page }) => {
  const before = await volume(page);
  const doc = watercolourPalette();
  const cut = doc.features.at(-1)!;
  doc.features.push(createOffsetFaceFeature([-34, -17].map((x, i) => ({
    kind: "face", source: cut.id, role: i === 0 ? "extrude:face_0" : "extrude:face_3",
    hint: { entityType: "face", surfaceType: "CYLINDRE", centroid: [x, -9, 2.5], radius: 6.5, radialSign: -1 },
  })), 1));
  await openCadFile(page, {
    name: "Paint wells.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect.poll(() => volume(page)).toBeCloseTo(before + 2 * Math.PI * (6.5 ** 2 - 5.5 ** 2) * 5, 0);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute("data-faces", "23");
  await expect(page.getByTestId("body-health")).toHaveAttribute("data-valid", "true");
});

test("offsets a through hole wall and shows the diameter change", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const plate = examplePlateVolume();
  await pickCylindricalFace(page, (ref) => ref.hint?.radius === 8);
  await expect(page.getByTestId("face-selection-popover")).toHaveAttribute(
    "data-count",
    "1",
  );

  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("2");
  await expect(page.getByTestId("offset-face-diameter")).toContainText(
    "Ø 16.0 → 12.0 mm",
  );
  const shrunk = plate + Math.PI * (64 - 36) * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(shrunk, -1);
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-offset-diff", "added");
  await page.getByTestId("offset-face-apply").click();

  const step = page.locator('[data-feature-type="offset"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(shrunk, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "7",
  );
  await expect(page.getByTestId("body-health")).toHaveAttribute(
    "data-valid",
    "true",
  );

  // The same step reopens: in grows the hole to Ø20.
  await step.click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  await page.getByTestId("offset-face-in").click();
  await expect(page.getByTestId("offset-face-diameter")).toContainText(
    "Ø 16.0 → 20.0 mm",
  );
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-offset-diff",
    "removed",
  );
  const grown = plate - Math.PI * (100 - 64) * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(grown, -1);
  await page.getByTestId("offset-face-cancel").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(shrunk, -1);
  expect(errors).toEqual([]);
});


testWithExample("blind-hole")("offsets a blind hole with a planar bottom cap", async ({ app: page }) => {
  const errors = collectErrors(page);
  const blind = examplePlateVolume() + Math.PI * 64 * 7;
  await expect.poll(() => volume(page)).toBeCloseTo(blind, -1);

  await page.getByTestId("model-filter-faces").click();
  await pickCylindricalFace(page, (ref) => ref.hint?.radius === 8);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect(page.getByTestId("offset-face-diameter")).toContainText(
    "Ø 16.0 → 14.0 mm",
  );
  // `out` shrinks a hole: the annular tube ends at the blind bottom.
  const shrunk = blind + Math.PI * (64 - 49) * 5;
  await expect.poll(() => volume(page)).toBeCloseTo(shrunk, -1);
  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]').last();
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(shrunk, -1);

  // `in` grows the blind hole with a larger cut; the bottom stays at z=7.
  await step.click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  await page.getByTestId("offset-face-in").click();
  const grown = blind - Math.PI * (81 - 64) * 5;
  await expect(page.getByTestId("offset-face-diameter")).toContainText(
    "Ø 16.0 → 18.0 mm",
  );
  await expect.poll(() => volume(page)).toBeCloseTo(grown, -1);
  await page.getByTestId("offset-face-cancel").click();
  await expect.poll(() => volume(page)).toBeCloseTo(shrunk, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-bbox",
    exampleBounds(),
  );
  expect(errors).toEqual([]);
});

testWithExample("d-boss")("offsets a partial cylindrical boss with planar radial caps", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const before = (Math.PI * 100) / 2 * 10;
  await expect.poll(() => volume(page)).toBeCloseTo(before, -1);

  await pickCylindricalFace(
    page,
    (ref) => Math.abs((ref.hint?.radius ?? 0) - 10) < 0.1,
  );
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect(page.getByTestId("offset-face-diameter")).toContainText(
    "Ø 20.0 → 22.0 mm",
  );
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(((Math.PI * 121) / 2) * 10, -1);
  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]').last();
  await expect(step).toHaveAttribute("data-status", "ok");
  const bounds = (
    (await page.getByTestId("mesh-stats").getAttribute("data-bbox")) ?? ""
  )
    .split(",")
    .map(Number);
  // The arc tessellates just inside the true radius; compare it loosely.
  expect(bounds[0]).toBeCloseTo(-11, 1);
  expect(bounds[1]).toBeCloseTo(0, 1);
  expect(bounds[2]).toBeCloseTo(0, 1);
  expect(bounds[3]).toBeCloseTo(11, 1);
  expect(bounds[4]).toBeCloseTo(11, 1);
  expect(bounds[5]).toBeCloseTo(10, 1);

  // `in` shrinks the half-cylinder; the radial back wall stays put.
  await step.click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  await page.getByTestId("offset-face-in").click();
  await expect(page.getByTestId("offset-face-diameter")).toContainText(
    "Ø 20.0 → 18.0 mm",
  );
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(((Math.PI * 81) / 2) * 10, -1);
  await page.getByTestId("offset-face-cancel").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(((Math.PI * 121) / 2) * 10, -1);
  expect(errors).toEqual([]);
});

test("offsets a cylindrical wall of a revolve and keeps its preview colours", async ({
  app: page,
}) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await page.getByTestId("clear-document").click();
  await page.getByTestId("insert-gap-start").click();
  await page.getByTestId("insert-sketch").click();
  await page.getByTestId("new-sketch").click();
  await page.getByTestId("tool-rect").click();
  await dragSketch(page, [10, -10], [20, 10]);
  await page.keyboard.press("Escape");
  await page.getByTestId("tool-select").click();
  await clickSketch(page, 15, 5);
  await page.getByTestId("profile-revolve").click();
  await page.getByTestId("revolve-axis-pick").click();
  await clickSketch(page, 0, 5);
  await applyFeaturePreview(page, "revolve-apply");
  await expect(
    page.locator('[data-feature-type="revolve"]'),
  ).toHaveAttribute("data-status", "ok");
  const tube = Math.PI * (20 * 20 - 10 * 10) * 20;
  await expect.poll(() => volume(page)).toBeCloseTo(tube, -1);

  // The outer wall is a full cylindrical boss on the revolve.
  await pickCylindricalFace(page, (ref) => ref.hint?.radius === 20);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("2");
  const canvas = page.locator("canvas.viewport-canvas");
  await expect(canvas).toHaveAttribute("data-offset-diff", "added");
  await page.getByTestId("highlight-pink").click();
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#ff5cbc",
  );
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(tube + Math.PI * (22 * 22 - 20 * 20) * 20, -1);

  // The same form's inward direction is removed material in cut red.
  await page.getByTestId("offset-face-in").click();
  await expect(canvas).toHaveAttribute("data-offset-diff", "removed");
  await expect(canvas).toHaveAttribute("data-offset-diff-colors", "#b83b3b");
  await page.getByTestId("offset-face-apply").click();

  // Re-open the history step and change the highlighter again.
  const step = page.locator('[data-feature-type="offset"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  await step.click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  await expect(canvas).toHaveAttribute("data-offset-diff", "removed");
  await page.getByTestId("highlight-blue").click();
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#b83b3b",
  );
  await page.getByTestId("offset-face-out").click();
  await expect(canvas).toHaveAttribute(
    "data-offset-diff-colors",
    "#3ec8ff",
  );
  await page.getByTestId("offset-face-cancel").click();
  expect(errors).toEqual([]);
});

test("offsets the exposed wall of a cylindrical boss", async ({ app: page }) => {
  const errors = collectErrors(page);
  const pin = page
    .locator('[data-feature-type="extrude"]')
    .filter({ hasText: "Center pin" });
  await pin.click();
  await toggleStepSuppression(page);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("feature-popover")).toHaveCount(0);

  const base = examplePlateVolume() + Math.PI * 64 * 20;
  await expect.poll(() => volume(page)).toBeCloseTo(base, -1);

  await pickCylindricalFace(
    page,
    (ref) => ref.hint?.radius === 8 && (ref.hint?.centroid?.[2] ?? 0) > 12,
  );
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("2");
  await expect(page.getByTestId("offset-face-diameter")).toContainText(
    "Ø 16.0 → 20.0 mm",
  );
  // The exposed boss wall is the pin above the 12 mm plate.
  const grown = base + Math.PI * (100 - 64) * 8;
  await expect.poll(() => volume(page)).toBeCloseTo(grown, -1);
  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]');
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(grown, -1);
  expect(errors).toEqual([]);
});


test("rejects a partial cylinder with tangent walls in the draft preview", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const fillet = page
    .locator('[data-feature-type="fillet"]')
    .filter({ hasText: "Rounded plate" });
  await fillet.click();
  await toggleStepSuppression(page);
  await expect(fillet).toHaveAttribute("data-status", "ok");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("fillet-popover")).toHaveCount(0);

  await pickCylindricalFace(
    page,
    (ref) => Math.abs((ref.hint?.radius ?? 0) - 4) < 0.1,
  );
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect(page.getByTestId("offset-face-error")).toContainText(
    "not bounded by two straight radial caps",
  );
  await expect(page.getByTestId("offset-face-error")).toContainText(
    "partial cylinders with planar radial caps only",
  );
  await expect(page.getByTestId("offset-face-error")).toContainText(
    "before the fillet",
  );
  await expect(page.getByTestId("offset-face-apply")).toBeDisabled();
  await page.getByTestId("offset-face-cancel").click();
  expect(errors).toEqual([]);
});


test("names a top-edge fillet when the offset would undercut it", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await fitView(page);
  // Filleting a long top edge makes the top face tangent to a horizontal
  // cylinder; moving the top face along Z would leave that round behind.
  const selected = await addVisibleEdges(
    page,
    (ref) =>
      Math.abs((ref.hint?.length ?? 0) - 60) < 0.6 &&
      (ref.hint?.midpoint?.[2] ?? 0) > 10,
  );
  expect(selected.length).toBeGreaterThan(0);
  await page.getByTestId("start-fillet").click();
  await expect(page.getByTestId("fillet-feature-popover")).toBeVisible();
  await page.getByTestId("fillet-feature-radius").fill("2");
  await page.getByTestId("fillet-feature-apply").click();
  await page.keyboard.press("Escape");

  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect(page.getByTestId("offset-face-error")).toContainText(
    "top-edge fillet",
  );
  await expect(page.getByTestId("offset-face-error")).toContainText(
    "Move this offset before the fillet",
  );
  await expect(page.getByTestId("offset-face-apply")).toBeDisabled();
  await page.getByTestId("offset-face-cancel").click();
  expect(errors).toEqual([]);
});

test("follows a slanted wall by rebuilding the moved face", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await fitView(page);
  // Chamfer two long top edges, then move the top face up. The chamfer planes
  // stay put, so the new top face shrinks and the chamfers grow taller.
  const { width, height, holeDiameter } = EXAMPLE_PLATE;
  const bevel = 2;
  const selected = await addVisibleEdges(
    page,
    (ref) =>
      Math.abs((ref.hint?.length ?? 0) - width) < 0.6 &&
      (ref.hint?.midpoint?.[2] ?? 0) > 10,
  );
  expect(selected.length).toBeGreaterThan(0);
  await page.getByTestId("start-chamfer").click();
  await expect(page.getByTestId("chamfer-feature-popover")).toBeVisible();
  await page.getByTestId("chamfer-feature-distance").fill(String(bevel));
  await page.getByTestId("chamfer-feature-apply").click();
  await page.keyboard.press("Escape");

  // Apply closes the editor before the worker publishes the chamfered mesh.
  const before = examplePlateVolume() - selected.length * width * bevel ** 2 / 2;
  await expect.poll(() => volume(page)).toBeCloseTo(before, -1);
  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect(page.getByTestId("offset-face-error")).toHaveCount(0);
  await expect(page.getByTestId("offset-face-apply")).toBeEnabled();
  const topArea = width * (height - bevel * selected.length) - Math.PI * (holeDiameter / 2) ** 2;
  const expected = before + topArea - width / 2 * selected.length;
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);

  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]').last();
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(expected, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-bbox",
    exampleBounds(13),
  );

  // Inward uses the same moved outline as a cut. Moving the plane down grows
  // the top face, so the removed volume is larger than the outward addition.
  await step.click();
  await expect(page.getByTestId("offset-face-popover")).toBeVisible();
  await page.getByTestId("offset-face-in").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(before - (topArea + width / 2 * selected.length), -1);
  await page.getByTestId("offset-face-cancel").click();
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(expected, -1);
  expect(errors).toEqual([]);
});

test("follows a slanted vertical wall on a side face", async ({ app: page }) => {
  const errors = collectErrors(page);
  // The example's suppressed chamfer runs along the four vertical edges, so
  // the +X face is bounded by two slanted planar chamfers.
  const chamfer = page
    .locator('[data-feature-type="chamfer"]')
    .filter({ hasText: "Beveled plate" });
  await chamfer.click();
  await toggleStepSuppression(page);
  await expect(chamfer).toHaveAttribute("data-status", "ok");
  await page.keyboard.press("Escape");
  // Wait for the unsuppressed chamfer's rebuild before reading the baseline.
  const plate = examplePlateVolume() - 4 * ((4 * 4) / 2) * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);
  const before = await volume(page);
  await pickRightFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await expect(page.getByTestId("offset-face-error")).toHaveCount(0);
  // The chamfer planes stay put: the 4 mm bevel makes the face 32 mm wide at
  // x=30 and 30 mm wide at x=31, so the added volume is 12 × 31 = 372 mm³.
  const expected = before + 12 * 31;
  await expect.poll(() => volume(page)).toBeCloseTo(expected, -1);
  await page.getByTestId("offset-face-apply").click();
  const step = page.locator('[data-feature-type="offset"]').last();
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo(expected, -1);
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-bbox",
    "-30,-20,0,31,20,12",
  );
  expect(errors).toEqual([]);
});

test("rejects an inward offset that removes the whole body", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-in").click();
  await page.getByTestId("offset-face-distance").fill("20");
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "error",
  );
  await expect(page.getByTestId("offset-face-error")).toContainText(
    "did not produce a single body",
  );
  await expect(page.getByTestId("offset-face-apply")).toBeDisabled();
  await page.getByTestId("offset-face-cancel").click();
  await expect(page.getByTestId("rebuild-status")).toHaveAttribute(
    "data-status",
    "ok",
  );
  expect(errors).toEqual([]);
});

test("Escape cancels the offset draft without a history step", async ({
  app: page,
}) => {
  const errors = collectErrors(page);
  const plate = examplePlateVolume();
  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("5");
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(17), -1);

  // R7: the focused number field owns Escape; click the popover head first.
  await page.locator(".stage-popover-head").click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("offset-face-popover")).toHaveCount(0);
  await expect(page.locator("canvas.viewport-canvas")).toHaveAttribute(
    "data-offset-ghost",
    "",
  );
  await expect(page.locator('[data-feature-type="offset"]')).toHaveCount(0);
  await expect.poll(() => volume(page)).toBeCloseTo(plate, -1);
  await expect(page.getByTestId("face-selection-popover")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("offsets the top face of a vertically filleted plate", async ({
  app: page,
}) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  const fillet = page
    .locator('[data-feature-type="fillet"]')
    .filter({ hasText: "Rounded plate" });
  await fillet.click();
  await toggleStepSuppression(page);
  await expect(fillet).toHaveAttribute("data-status", "ok");
  // The step stays selected after the inline suppress action; close its editor
  // so the canvas is a pick surface.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("fillet-popover")).toHaveCount(0);
  const plate = examplePlateVolume();
  const removed = 4 * (4 * 4 - (Math.PI * 4 * 4) / 4) * 12;
  await expect.poll(() => volume(page)).toBeCloseTo(plate - removed, -1);

  const before = await volume(page);
  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("5");
  // A vertical fillet is prismatic along Z, so the sweep continues the same
  // planes and cylinders: the volume scales with the height.
  await expect
    .poll(() => volume(page))
    .toBeCloseTo((before * 17) / 12, -1);
  await page.getByTestId("offset-face-apply").click();
  await expect(
    page.locator('[data-feature-type="offset"]'),
  ).toHaveAttribute("data-status", "ok");
  await expect
    .poll(() => volume(page))
    .toBeCloseTo((before * 17) / 12, -1);
  // The four rounds continue through the new height; no straight cap ring.
  await expect(page.getByTestId("mesh-stats")).toHaveAttribute(
    "data-faces",
    "11",
  );
  // Save a second pick on the merged face, then rebuild both steps. OCCT #462
  // used to invalidate the second fuse from this rounded prefix.
  await pickTopFace(page);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("2");
  await page.getByTestId("offset-face-apply").click();
  const offsets = page.locator('[data-feature-type="offset"]');
  await expect.poll(() => volume(page)).toBeCloseTo((before * 19) / 12, -1);
  await offsets.first().click();
  await page.getByTestId("offset-face-distance").fill("3");
  await page.getByTestId("offset-face-apply").click();
  await offsets.last().click();
  await expect(page.getByTestId("offset-face-list")).toHaveAttribute("data-count", "1");
  await expect(offsets.last()).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo((before * 17) / 12, -1);
  await expect(page.getByTestId("body-health")).toHaveAttribute("data-valid", "true");
  expect(errors).toEqual([]);
});

test("repairs one lost offset face and Cancel restores both saved inputs", async ({ app: page }) => {
  const doc = createExampleDocument();
  const datum = doc.features.find(feature => feature.type === "datum");
  if (datum?.definition.kind !== "midplane" || datum.definition.b.kind !== "face") {
    throw new Error("Expected the plate bottom as the second midplane input");
  }
  const bottom = datum.definition.b.ref;
  const pin = doc.features.find(feature => feature.name === "Center pin")!;
  const lost = { ...bottom, source: pin.id, role: "pin-cap" };
  const offset = createOffsetFaceFeature([bottom, lost], -1);
  doc.features.push(offset);
  await openCadFile(page, {
    name: "Offset repair.cad", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  const step = page.locator('[data-feature-type="offset"]');
  await step.click();
  const rows = page.getByTestId("offset-face-list");
  const replace = page.getByTestId("offset-reselect-face-1");
  const apply = page.getByTestId("offset-face-apply");
  await expect(rows.locator(".selection-item").first()).not.toContainText("lost");
  await expect(replace).toBeVisible();
  await expect(apply).toBeDisabled();
  await replace.click();
  await page.keyboard.press("Escape");
  await expect(replace).toHaveText("reselect");
  const repair = async () => {
    await replace.click();
    await fitView(page);
    const top = await modelScreenPoint(page, [18, 0, 12]);
    await page.mouse.click(top.x, top.y);
    await expect(rows).toHaveAttribute("data-count", "2");
    await expect(rows).not.toContainText("lost");
    await expect(page.getByTestId("offset-face-in")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(10), -1);
  };
  await repair();
  await page.getByTestId("offset-face-cancel").click();
  await step.click();
  await expect(replace).toBeVisible();
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(), -1);
  await repair();
  await apply.click();
  await expect(step).toHaveAttribute("data-status", "ok");
  await expect.poll(() => volume(page)).toBeCloseTo(examplePlateVolume(10), -1);
});

testWithExample("beveled-plate")("reselects an offset face removed by editing a healthy chamfer", async ({ app: page }) => {
  await fitView(page);
  const bevelFace = await modelScreenPoint(page, [28, -18, 6]);
  await page.mouse.click(bevelFace.x, bevelFace.y);
  await page.getByTestId("start-offset-face").click();
  await page.getByTestId("offset-face-distance").fill("1");
  await page.getByTestId("offset-face-in").click();
  await page.getByTestId("offset-face-apply").click();
  const offset = page.locator('[data-feature-type="offset"]');
  await expect(offset).toHaveAttribute("data-status", "ok");
  const chamfer = page.locator('[data-feature-type="chamfer"]');
  await chamfer.click();
  await page.getByTestId("chamfer-remove-edge-1").click();
  await page.getByTestId("chamfer-feature-apply").click();
  await expect(chamfer).toHaveAttribute("data-status", "ok");
  await offset.click();
  await expect(offset).toHaveAttribute("data-status", "error");
  await page.getByTestId("offset-reselect-face-0").click();
  await fitView(page);
  const top = await modelScreenPoint(page, [18, 0, 12]);
  await page.mouse.click(top.x, top.y);
  await expect(offset).toHaveAttribute("data-status", "ok");
  await page.getByTestId("offset-face-apply").click();
});
