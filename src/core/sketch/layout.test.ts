import { describe, expect, it } from "vitest";
import { createDocument } from "../doc/create";
import { migrateDoc } from "../doc/migrations";
import { primarySketch } from "../doc/selectors";
import { addCircle, emptySketch } from "./create";
import { expandLayouts, layoutCopies, withLayout, type SketchLayout } from "./layout";
import { regionsFromSketch } from "./loops";
import type { Sketch } from "./types";

describe("parametric sketch layouts", () => {
  const hole = addCircle(emptySketch(), { point: [3, 4] }, 2);
  const source = [hole.curves[0]!.id];
  const row: SketchLayout = {
    id: "layout-row",
    kind: "rectangular",
    source,
    count: 3,
    spacing: 10,
    direction: "x",
    rows: 1,
    rowSpacing: 7,
  };
  it("preserves row identities across grid edits, parameter changes and file round trips", () => {
    const saved = withLayout(hole, row);
    const ids = regionsFromSketch(saved)
      .map((r) => r.id)
      .sort();
    const grid = withLayout(saved, { ...row, rows: 2, spacing: 15, direction: "y" });
    const regions = regionsFromSketch(grid);
    expect(regions).toHaveLength(6);
    expect(regions.map((r) => r.id)).toEqual(expect.arrayContaining(ids));
    expect(regions.map((r) => r.outer)).toContainEqual({
      kind: "circle",
      center: [10, 34],
      radius: 2,
    });
    const doc = createDocument(grid);
    const reopened = primarySketch(migrateDoc(JSON.parse(JSON.stringify(doc)))!);
    expect(reopened.curves).toHaveLength(1);
    expect(regionsFromSketch(reopened)).toEqual(regions);
    expect(
      regionsFromSketch(withLayout(reopened, row))
        .map((r) => r.id)
        .sort(),
    ).toEqual(ids);
    expect(
      primarySketch(migrateDoc({ ...createDocument(hole), schemaVersion: 26 })!).layouts ?? [],
    ).toEqual([]);
  });
  const slot: Sketch = {
    ...emptySketch(),
    points: [
      { id: "a", x: 9, y: -2 },
      { id: "b", x: 11, y: -2 },
      { id: "c", x: 11, y: 2 },
      { id: "d", x: 9, y: 2 },
      { id: "right", x: 11, y: 0 },
      { id: "left", x: 9, y: 0 },
    ],
    curves: [
      { id: "base", type: "line", a: "a", b: "b" },
      { id: "end", type: "arc", center: "right", start: "b", end: "c" },
      { id: "top", type: "line", a: "c", b: "d" },
      { id: "start", type: "arc", center: "left", start: "d", end: "a" },
    ],
  };
  const edges = slot.curves.map((c) => c.id);
  it("sweeps exact slots through a full or partial turn with optional rotation", () => {
    const op: SketchLayout = {
      id: "ring",
      source: edges,
      kind: "circular",
      count: 4,
      angle: 360,
      center: "origin",
      rotate: true,
    };
    const full = regionsFromSketch(withLayout(slot, op));
    expect(full).toHaveLength(4);
    for (const region of full)
      expect(
        region.outer.kind === "path" && region.outer.segments.filter((s) => s.kind === "arc"),
      ).toHaveLength(2);
    const half = { ...op, count: 3, angle: 180 };
    const rotated = layoutCopies(slot, half),
      upright = layoutCopies(slot, { ...half, rotate: false });
    expect(rotated.points[0]?.x).toBeCloseTo(2);
    expect(rotated.points[0]?.y).toBeCloseTo(9);
    expect(upright.points[0]?.x).toBeCloseTo(-1);
    expect(upright.points[0]?.y).toBeCloseTo(8);
    expect(regionsFromSketch(withLayout(slot, half)).map((r) => r.id)).toEqual(
      expect.arrayContaining([full.find((r) => r.loop?.curves.includes("base"))!.id]),
    );
  });
  it("reflects an exact arc profile about a movable construction line and retains its source for editing", () => {
    const sketch: Sketch = {
      ...slot,
      points: [...slot.points, { id: "p", x: 0, y: 0 }, { id: "q", x: 0, y: 5 }],
      curves: [...slot.curves, { id: "guide", type: "line", a: "p", b: "q", construction: true }],
    };
    const op: SketchLayout = {
      id: "reflection",
      kind: "mirror",
      source: edges,
      axis: "guide",
    };
    const reflected = withLayout(sketch, op);
    const both = regionsFromSketch(reflected);
    expect(both).toHaveLength(2);
    expect(both[0]!.area).toBeCloseTo(both[1]!.area);
    for (const keepOriginals of [true, false]) {
      const legacy = { ...reflected, layouts: [{ ...op, keepOriginals }] };
      const reopened = primarySketch(migrateDoc({ ...createDocument(legacy), schemaVersion: 27 })!);
      expect(reopened.layouts).toEqual([op]);
      expect(regionsFromSketch(reopened)).toEqual(both);
    }
    const shifted = {
      ...reflected,
      points: reflected.points.map((p) => (["p", "q"].includes(p.id) ? { ...p, x: 1 } : p)),
    };
    expect(regionsFromSketch(shifted).map(region => region.id).sort()).toEqual(both.map(region => region.id).sort());
    expect(layoutCopies(shifted, op).points[0]!.x).toBe(-7);
    expect(reflected.curves).toEqual(sketch.curves);
    expect(expandLayouts({ ...reflected, curves: slot.curves }).error).toMatch(/mirror/i);
  });
});
