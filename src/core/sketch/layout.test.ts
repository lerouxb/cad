import { describe, expect, it } from "vitest";
import { createDocument } from "../doc/create";
import { cathedralRadio, cantileverChair } from "../doc/workshopExamples";
import { migrateDoc } from "../doc/migrations";
import { primarySketch } from "../doc/selectors";
import { offsetSources } from "./offset";
import { addCircle, addRectangle, addPolyline, emptySketch } from "./create";
import { splitCurveAt } from "./trim";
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
  it("moves a constrained outline without breaking its profile ID and can keep it as a copy", () => {
    const rectangle = addRectangle(emptySketch(), [0, 0], [8, 6]);
    const original = regionsFromSketch(rectangle)[0]!;
    const op: SketchLayout = { id: "shift", kind: "translate", mode: "move",
      source: rectangle.curves.map(c => c.id), dx: 8, dy: 0 };
    const moved = withLayout(rectangle, op);
    expect(regionsFromSketch(moved)).toHaveLength(1);
    expect(regionsFromSketch(moved)[0]).toMatchObject({ id: original.id, area: 48 });
    const copied = withLayout(moved, { ...op, mode: "copy", dx: -12, dy: 3 });
    const regions = regionsFromSketch(copied);
    expect(regions).toHaveLength(2);
    expect(regions.some(r => r.id === original.id)).toBe(true);
    for (const sketch of [moved, copied]) {
      const reopened = primarySketch(migrateDoc(JSON.parse(JSON.stringify(createDocument(sketch))))!);
      expect(regionsFromSketch(reopened)).toEqual(regionsFromSketch(sketch));
      expect(reopened.constraints).toEqual(rectangle.constraints);
      const split = splitCurveAt(reopened, rectangle.curves[0]!.id, [2,0])!;
      const reread = primarySketch(migrateDoc(JSON.parse(JSON.stringify(createDocument(split.sketch))))!);
      expect(regionsFromSketch(reread).map(r => r.id).sort()).toEqual(regionsFromSketch(reopened).map(r => r.id).sort());
    }
    expect(layoutCopies(rectangle, { ...op, dx: 0 }).error).toMatch(/nonzero/);
    expect(layoutCopies(moved, { ...op, id: "again" }).error).toMatch(/existing displacement/);
  });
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
  it("offsets a closed outline with exact corners and keeps the selected region across edits", () => {
    const rect = addRectangle(emptySketch(), [0, 0], [20, 10]);
    const source = offsetSources(rect, [rect.curves[2]!.id]);
    expect(source).toHaveLength(4);
    const op: SketchLayout = { id: "rim", kind: "offset", source, distance: 2, side: "out", corner: "miter" };
    const rim = (layout: typeof op) => regionsFromSketch(withLayout(rect, layout)).find(r => r.holes.length)!;
    expect(rim(op).area).toBeCloseTo(24 * 14 - 200);
    const rounded = { ...op, corner: "round" as const, source: [...source].reverse() };
    expect(rim(rounded).area).toBeCloseTo(120 + 4 * Math.PI, 1);
    expect(rim(rounded).id).toBe(rim(op).id);
    expect(layoutCopies(rect, rounded).curves.filter(c => c.type === "arc")).toHaveLength(4);
    expect(rim({...op, side: "in"}).area).toBeCloseTo(200 - 16 * 6);
    expect(layoutCopies(rect, {...op, side: "in", distance: 6}).error).toMatch(/collapse/);
    const inset = { ...op, source: edges, side: "in" as const, distance: 1 };
    const capsule = layoutCopies(slot, inset);
    expect(capsule.error).toBeNull();
    expect(capsule.curves.filter(c => c.type === "arc")).toHaveLength(2);
    expect(layoutCopies(slot, { ...inset, distance: 2 }).error).toMatch(/collapse/);
    const shifted = withLayout(hole, { ...op, source: [hole.curves[0]!.id] });
    const reopened = primarySketch(migrateDoc(JSON.parse(JSON.stringify(createDocument(shifted))))!);
    expect(regionsFromSketch(reopened).find(r => r.holes.length)?.area).toBeCloseTo(12 * Math.PI);
    expect(layoutCopies(hole, { ...op, source: [hole.curves[0]!.id], side: "in" }).error).toMatch(/collapse/);
    expect(layoutCopies(slot, {...inset, source: [edges[0]!]}).error).toMatch(/open/i);
    const bow = addPolyline(emptySketch(), [[0,0],[10,10],[0,10],[10,0]].map(([x,y])=>({point: [x!,y!] })), true);
    expect(layoutCopies(bow, {...op, source: bow.curves.map(c => c.id)}).error).toMatch(/self-intersect/);
  });
  it("trims meeting arcs and lines, and rejects an inset that splits a narrow waist", () => {
    const profile: Sketch = { ...slot, curves: [
      slot.curves[1]!, { id: "diameter", type: "line", a: "c", b: "b" }
    ] };
    const op: SketchLayout = { id: "inset", kind: "offset", source: ["end", "diameter"],
      distance: 0.4, side: "in", corner: "miter" };
    const halfDisk = layoutCopies(profile, op);
    expect(halfDisk.error).toBeNull();
    expect(halfDisk.curves.filter(c => c.type === "arc")).toHaveLength(1);
    // Two chambers joined by a 2 mm throat, with concave corners on either side.
    const waist = addPolyline(emptySketch(), [
      [0,0],[6,0],[6,3],[10,3],[10,0],[16,0],[16,8],[10,8],[10,5],[6,5],[6,8],[0,8],
    ].map(([x,y])=>({ point: [x!, y!] })), true);
    const throat = { ...op, source: waist.curves.map(c => c.id), corner: "round" as const };
    expect(layoutCopies(waist, throat).curves.filter(c => c.type === "arc")).toHaveLength(4);
    expect(layoutCopies(waist, { ...throat, distance: 1.2 }).error).toMatch(/collapse/);
  });
  it("keeps the cabinet arch and chair bends analytic when their sketch outlines are offset", () => {
    for (const doc of [cathedralRadio(), cantileverChair()]) {
      const sketch = primarySketch(doc);
      const source = offsetSources(sketch, [sketch.curves[0]!.id]);
      expect(source).toHaveLength(sketch.curves.length);
      for (const side of ["out", "in"] as const) {
        const copy = layoutCopies(sketch, { id: "rim", kind: "offset", source, side, corner: "miter", distance: 0.5 });
        expect(copy.error, doc.name + " " + side).toBeNull();
        expect(copy.curves.filter(c => c.type === "arc")).toHaveLength(sketch.curves.filter(c => c.type === "arc").length);
      }
    }
  });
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
