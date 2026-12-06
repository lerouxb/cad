import { describe, expect, it } from "vitest";
import { addCircle, addPolyline, addRectangle, addRegularPolygon, addSlot, emptySketch } from "./create";
import { createDemoModel } from "./demo";
import { canonicalRegionIds, findLoops, profileFromSketch, regionsFromSketch, regionAtPoint } from "./loops";
import type { Sketch } from "./types";

describe("loop extraction", () => {
  it("a hexagon and its internal slot split into four independent faces", () => {
    const radius = 11.8, halfHeight = Math.sqrt(3) * radius / 2;
    const hex = addRegularPolygon(emptySketch(), { point: [0, 0] }, { point: [radius, 0] }, 6);
    const slot = addSlot(hex, { point: [0,-4.5] }, { point: [0,5.3] }, 4);
    const cut = addPolyline(slot, [{ point: [0, -halfHeight] }, { point: [0, halfHeight] }], false);
    const regions = regionsFromSketch(cut);
    expect(regions).toHaveLength(4);
    const picks = [-6, -1, 1, 6].map(x => regionAtPoint(regions, [x, 0])!);
    expect(new Set(picks.map(r => r.id)).size).toBe(4);
    const formerlyNested = picks.filter(r => r.adjacentHoleId);
    expect(formerlyNested.length).toBeGreaterThan(0);
    for (const face of formerlyNested) expect(canonicalRegionIds(regions, [face.adjacentHoleId!])).toEqual([face.id]);
    const slotHalf = 2 * 9.8 + 2 * Math.PI;
    const outerHalf = 0.75 * Math.sqrt(3) * radius ** 2 - slotHalf;
    for (const [i, region] of picks.entries()) expect(region.area).toBeCloseTo(i === 0 || i === 3 ? outerHalf : slotHalf, 1);
  });

  it("finds a rectangle drawn by the rectangle tool", () => {
    const sketch = addRectangle(emptySketch(), [0, 0], [60, 40]);
    const loops = findLoops(sketch);

    expect(loops).toHaveLength(1);
    expect(loops[0]!.points).toHaveLength(4);
    expect(loops[0]!.area).toBeCloseTo(2400);
  });

  it("finds a closed polyline and ignores an open one", () => {
    const open = addPolyline(
      emptySketch(),
      [{ point: [0, 0] }, { point: [60, 0] }, { point: [60, 40] }],
      false,
    );
    expect(findLoops(open)).toHaveLength(0);

    const closed = addPolyline(
      emptySketch(),
      [{ point: [0, 0] }, { point: [60, 0] }, { point: [60, 40] }],
      true,
    );
    const loops = findLoops(closed);
    expect(loops).toHaveLength(1);
    expect(loops[0]!.area).toBeCloseTo(1200);
  });

  it("finds several loops and sorts them by area", () => {
    const first = addRectangle(emptySketch(), [0, 0], [20, 10]);
    const both = addRectangle(first, [100, 0], [160, 40]);
    const loops = findLoops(both);

    expect(loops).toHaveLength(2);
    expect(loops[0]!.area).toBeGreaterThan(loops[1]!.area);
  });

  it("splits a real diagonal and ignores construction geometry", () => {
    const withDiagonal = addPolyline(
      emptySketch(),
      [
        { point: [0, 0] },
        { point: [60, 0] },
        { point: [60, 40] },
        { point: [0, 40] },
        { point: [0, 0] },
        { point: [60, 40] },
      ],
      false,
    );
    const loops = findLoops(withDiagonal);
    expect(loops).toHaveLength(2);
    for (const loop of loops) expect(loop.area).toBeCloseTo(1200);

    // A construction diagonal is excluded entirely.
    const demo = createDemoModel();
    expect(findLoops(demo.sketch)).toHaveLength(1);
  });

  it("uses circles inside the outer loop as holes", () => {
    const rectangle = addRectangle(emptySketch(), [0, 0], [60, 40]);
    const withHole = addCircle(rectangle, { point: [30, 20] }, 8);

    const profile = profileFromSketch(withHole);
    expect(profile).not.toBeNull();
    expect(profile!.outer.kind).toBe("polygon");
    expect(profile!.holes).toHaveLength(1);
    expect(profile!.holes[0]).toMatchObject({ kind: "circle", radius: 8 });
  });

  it("does not use circles outside the outer loop", () => {
    const rectangle = addRectangle(emptySketch(), [0, 0], [60, 40]);
    const withOutside = addCircle(rectangle, { point: [200, 200] }, 8);
    expect(profileFromSketch(withOutside)?.holes).toHaveLength(0);
  });

  it("uses a lone circle as the outer profile", () => {
    const sketch = addCircle(emptySketch(), { point: [0, 0] }, 12);
    const profile = profileFromSketch(sketch);

    expect(profile).not.toBeNull();
    expect(profile!.outer).toMatchObject({ kind: "circle", radius: 12 });
    expect(profile!.holes).toHaveLength(0);
    expect(profile!.outerCircleId).toBe(sketch.curves[0]!.id);
  });

  it("makes concentric circles a tube", () => {
    const outer = addCircle(emptySketch(), { point: [0, 0] }, 20);
    const tube = addCircle(outer, { point: [0, 0] }, 8);

    const profile = profileFromSketch(tube);
    expect(profile!.outer).toMatchObject({ kind: "circle", radius: 20 });
    expect(profile!.holes).toHaveLength(1);
    expect(profile!.holes[0]).toMatchObject({ kind: "circle", radius: 8 });
  });

  it("uses a nested line loop as a hole", () => {
    const outer = addRectangle(emptySketch(), [0, 0], [100, 60]);
    const withHole = addRectangle(outer, [30, 20], [70, 40]);

    const profile = profileFromSketch(withHole);
    expect(profile!.outer).toMatchObject({ kind: "polygon" });
    expect(profile!.holes).toHaveLength(1);
    expect(profile!.holes[0]).toMatchObject({ kind: "polygon" });
  });

  it("does not treat a subdivision loop as a hole", () => {
    const withDiagonal = addPolyline(
      emptySketch(),
      [
        { point: [0, 0] },
        { point: [60, 0] },
        { point: [60, 40] },
        { point: [0, 40] },
        { point: [0, 0] },
        { point: [60, 40] },
      ],
      false,
    );
    expect(profileFromSketch(withDiagonal)?.holes).toHaveLength(0);
  });

  it("uses a line loop inside a circle as a hole", () => {
    const circle = addCircle(emptySketch(), { point: [0, 0] }, 50);
    const withRect = addRectangle(circle, [-10, -10], [10, 10]);

    const profile = profileFromSketch(withRect);
    expect(profile!.outer).toMatchObject({ kind: "circle", radius: 50 });
    expect(profile!.holes).toHaveLength(1);
    expect(profile!.holes[0]).toMatchObject({ kind: "polygon" });
  });

  it("keeps only one level of nesting (no island inside a hole)", () => {
    const outer = addRectangle(emptySketch(), [0, 0], [100, 60]);
    const hole = addRectangle(outer, [20, 10], [80, 50]);
    const island = addRectangle(hole, [40, 25], [60, 35]);

    const profile = profileFromSketch(island);
    expect(profile!.holes).toHaveLength(1);
  });

  it("prefers the larger region when a circle and a line loop compete", () => {
    const rectangle = addRectangle(emptySketch(), [0, 0], [20, 10]);
    const withBigCircle = addCircle(rectangle, { point: [100, 100] }, 20);

    const profile = profileFromSketch(withBigCircle);
    expect(profile!.outer).toMatchObject({ kind: "circle", radius: 20 });
  });

  it("returns null when there is no closed profile", () => {
    const sketch: Sketch = emptySketch();
    expect(profileFromSketch(sketch)).toBeNull();
    expect(profileFromSketch(addRectangle(sketch, [0, 0], [0, 0]))).toBeNull();
  });
});
