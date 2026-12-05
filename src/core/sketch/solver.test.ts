import { beforeAll, describe, expect, it } from "vitest";
import { addPolyline, addRegularPolygon, addSlot, emptySketch, slotWidthAt } from "./create";
import { applicableConstraints, applyConstraint } from "./constraints";
import { regionsFromSketch } from "./loops";
import { frozenSupportPoints } from "./drag";
import { DEMO_DEFAULTS, createDemoModel } from "./demo";
import { applySolution, updateConstraintValue } from "./geometry";
import {
  initSolver,
  solveDrag,
  solveDragTargets,
  solveSketch,
  type SolveOutcome,
} from "./solver";
import type { Sketch } from "./types";
import type { Vec2 } from "../types";

function at(outcome: SolveOutcome, id: string): Vec2 {
  const point = outcome.points[id];
  if (!point) throw new Error(`No point "${id}" in solve result`);
  return point;
}

function radius(outcome: SolveOutcome, id: string): number {
  const value = outcome.radii[id];
  if (value === undefined) throw new Error(`No radius "${id}" in solve result`);
  return value;
}

describe("slvs adapter", () => {
  beforeAll(async () => {
    await initSolver();
  });

  it("keeps screw clearance and head outlines concentric as their centres move", () => {
    const sketch: Sketch = { points: [{ id: "p", x: 1, y: 1 }, { id: "q", x: 2, y: 3 }],
      curves: [{ id: "clearance", type: "circle", center: "p", radius: 1.7 },
        { id: "head", type: "circle", center: "q", radius: 3.2 }], constraints: [] };
    const ids = ["head", "clearance"];
    const constrained = applyConstraint(sketch, "concentric", ids);
    const solved = applySolution(constrained, solveSketch(constrained));
    const dragged = solveDrag(solved, { pointId: "p", x: 8, y: 4 })!;
    expect(dragged.ok).toBe(true);
    expect(at(dragged, "q")[0]).toBeCloseTo(8);
    expect(at(dragged, "q")[1]).toBeCloseTo(4);
    expect(radius(dragged, "head")).toBeCloseTo(3.2);
    expect(radius(dragged, "clearance")).toBeCloseTo(1.7);
    expect(applicableConstraints(solved, ids)).toContainEqual({ type: "concentric",
      label: "Concentric", applied: true, id: constrained.constraints[0]!.id });
    expect(applyConstraint(solved, "concentric", ids)).toBe(solved);
    expect(sketch.constraints).toHaveLength(0);
  });

  it("preserves equal sides and the corner orientation of a resized nut pocket", () => {
    const base = emptySketch();
    const hex = addRegularPolygon(base, { point: [0,0], existingPointId: base.references!.origin.id },
      { point: [0,4], referenceLineId: "axis-y" }, 6);
    const diameter = hex.constraints.find(c => c.type === "diameter")!;
    const wider = updateConstraintValue(hex, diameter.id, 12);
    const solved = solveSketch(wider);
    expect(solved.ok).toBe(true);
    const lines = hex.curves.filter(c => c.type === "line");
    expect(at(solved, lines[0]!.a)[0]).toBeCloseTo(0);
    expect(at(solved, lines[0]!.a)[1]).toBeCloseTo(6);
    for (const edge of lines) {
      const [x,y] = at(solved, edge.a), [u,v] = at(solved, edge.b);
      expect(Math.hypot(x-u,y-v)).toBeCloseTo(6);
    }
    expect(regionsFromSketch(applySolution(wider, solved))[0]!.area).toBeCloseTo(54 * Math.sqrt(3));
  });

  it("rotates the nut outline by a corner or a side without folding its six equal chords", () => {
    const base = emptySketch();
    const r = 5.6 / Math.sqrt(3);
    const hex = addRegularPolygon(base, { point: [0, 0], existingPointId: base.references!.origin.id },
      { point: [0, r] }, 6);
    const first = hex.curves.find(c => c.type === "line")!;
    const region = regionsFromSketch(hex)[0]!;
    for (const ids of [[first.a], [first.a, first.b]]) {
      let sketch = hex;
      // The canvas translates both original endpoints on each event. This folded
      // the hexagon after 95° of a slow edge drag. Also exercise a fast jump.
      const points = ids.map(id => hex.points.find(p => p.id === id)!);
      const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
      const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
      for (const degrees of [...Array.from({ length: 20 }, (_, i) => 5 * (i + 1)), 245]) {
        const angle = degrees * Math.PI / 180;
        const dx = x * Math.cos(angle) - y * Math.sin(angle) - x;
        const dy = x * Math.sin(angle) + y * Math.cos(angle) - y;
        const outcome = solveDragTargets(sketch, points.map(p => ({ pointId: p.id, x: p.x + dx, y: p.y + dy })), {
          frozen: frozenSupportPoints(sketch, ids),
          preserveAngle: ids.length === 2 ? first : undefined,
        });
        expect(outcome?.ok).toBe(true);
        const updated = applySolution(sketch, outcome!);
        expect(regionsFromSketch(updated)[0]).toMatchObject({ id: region.id, area: expect.closeTo(region.area, 5) });
        for (const p of hex.points) {
          const [sx, sy] = at(outcome!, p.id);
          expect(sx).toBeCloseTo(p.x * Math.cos(angle) - p.y * Math.sin(angle), 5);
          expect(sy).toBeCloseTo(p.x * Math.sin(angle) + p.y * Math.cos(angle), 5);
        }
        sketch = updated;
      }
    }
  });

  it("keeps a slot tangent and equally wide when the end centre moves", () => {
    const base = emptySketch();
    const a = { point: [0, 0] as Vec2, existingPointId: base.references!.origin.id };
    const b = { point: [6, 8] as Vec2 };
    expect(addSlot(base, a, a, 2)).toBe(base);
    expect(addSlot(base, a, b, slotWidthAt(a.point, b.point, [3, 4]))).toBe(base);
    const slot = addSlot(base, a, b, slotWidthAt(a.point, b.point, [1.4, 5.2]));
    const solution = solveSketch(slot);
    expect(solution.ok).toBe(true);
    expect(solution.dof).toBe(2);
    const caps = slot.curves.filter(c => c.type === "arc");
    expect(caps[0]!.center).toBe(a.existingPointId);
    const dimension = slot.constraints.find(c => c.type === "diameter")!;
    expect(dimension.value).toBeCloseTo(4);
    const wider = updateConstraintValue(slot, dimension.id, 6);
    const moved = solveDrag(applySolution(wider, solveSketch(wider)), { pointId: caps[1]!.center, x: 8, y: 7 })!;
    expect(moved.ok).toBe(true);
    expect(at(moved, caps[1]!.center)).not.toEqual(b.point);
    for (const cap of caps) {
      const centre = cap.center === a.existingPointId ? a.point : at(moved, cap.center);
      const start = at(moved, cap.start), end = at(moved, cap.end);
      expect(Math.hypot(start[0]-end[0], start[1]-end[1])).toBeCloseTo(6);
      expect((start[0]+end[0])/2).toBeCloseTo(centre[0]);
      expect((start[1]+end[1])/2).toBeCloseTo(centre[1]);
    }
    expect(regionsFromSketch(applySolution(wider, moved))).toHaveLength(1);
  });

  it("solves the demo rectangle and reports its real in-plane DOF", () => {
    const { sketch } = createDemoModel();
    const outcome = solveSketch(sketch);

    expect(outcome.ok).toBe(true);
    expect(outcome.status).toBe("ok");
    // Width + height are still free; the symmetric opposite edges pin the
    // rectangle to the origin.
    expect(outcome.dof).toBe(2);
    expect(at(outcome, "p0")).toEqual([-30, -20]);
    expect(at(outcome, "p1")).toEqual([30, -20]);
    expect(at(outcome, "p2")).toEqual([30, 20]);
  });

  it("becomes fully constrained when driving dimensions are added", () => {
    const { sketch } = createDemoModel({ ...DEMO_DEFAULTS, constrained: true });
    const outcome = solveSketch(sketch);

    expect(outcome.ok).toBe(true);
    expect(outcome.dof).toBe(0);
  });

  it("drives geometry from a dimension value", () => {
    const { sketch } = createDemoModel({ ...DEMO_DEFAULTS, constrained: true });
    const widened = updateConstraintValue(sketch, "dim-width", 85);
    const outcome = solveSketch(widened);

    expect(outcome.ok).toBe(true);
    // The dimension is the full width; the symmetric rectangle splits it.
    expect(at(outcome, "p1")[0]).toBeCloseTo(42.5, 1);
    expect(at(outcome, "p1")[1]).toBeCloseTo(-20, 1);
    expect(at(outcome, "p2")[0]).toBeCloseTo(42.5, 1);
    expect(at(outcome, "p2")[1]).toBeCloseTo(20, 1);
  });

  it("keeps the hole circular and driven by its diameter", () => {
    const { sketch } = createDemoModel({ ...DEMO_DEFAULTS, holeDiameter: 22 });
    const outcome = solveSketch(sketch);

    expect(outcome.ok).toBe(true);
    expect(radius(outcome, "hole")).toBeCloseTo(11, 6);
  });

  it("keeps a dragged corner rectangular and mirrored instead of free-floating", () => {
    const { sketch } = createDemoModel();
    const outcome = solveDrag(sketch, { pointId: "p1", x: 75, y: -12 });

    expect(outcome).not.toBeNull();
    expect(outcome!.ok).toBe(true);
    expect(at(outcome!, "p1")[0]).toBeCloseTo(75, 1);
    expect(at(outcome!, "p1")[1]).toBeCloseTo(-12, 1);
    // The opposite corners mirror about both axes.
    expect(at(outcome!, "p2")[0]).toBeCloseTo(75, 1);
    expect(at(outcome!, "p2")[1]).toBeCloseTo(12, 1);
    expect(at(outcome!, "p0")[0]).toBeCloseTo(-75, 1);
    expect(at(outcome!, "p3")[1]).toBeCloseTo(12, 1);
    expect(outcome!.dof).toBe(2);
  });

  it("refuses to move a fully constrained sketch", () => {
    const { sketch } = createDemoModel({ ...DEMO_DEFAULTS, constrained: true });
    expect(solveDrag(sketch, { pointId: "p1", x: 100, y: 25 })).toBeNull();
  });

  it("slides a point along a circular constraint instead of rejecting the drag", () => {
    // A rod of length 50 anchored at the origin: the free end can only move on
    // a circle. A diagonal drag must become a tangential one.
    const pendulum: Sketch = {
      points: [
        { id: "origin", x: 0, y: 0, fixed: true },
        { id: "b", x: 50, y: 0 },
      ],
      curves: [],
      constraints: [{ id: "rod", type: "distance", a: "origin", b: "b", value: 50 }],
    };

    const outcome = solveDrag(pendulum, { pointId: "b", x: 60, y: 10 });

    expect(outcome).not.toBeNull();
    const b = at(outcome!, "b");
    expect(Math.hypot(b[0], b[1])).toBeCloseTo(50, 4);
    expect(b[1]).toBeGreaterThan(5);
    expect(b[0]).toBeLessThan(55);
  });

  it("treats reference dimensions as annotations, not constraints", () => {
    const pendulum: Sketch = {
      points: [
        { id: "origin", x: 0, y: 0, fixed: true },
        { id: "b", x: 50, y: 0 },
      ],
      curves: [],
      constraints: [
        { id: "ref", type: "distance", a: "origin", b: "b", value: 50, driving: false },
      ],
    };

    const solved = solveSketch(pendulum);
    expect(solved.dof).toBe(2);

    const dragged = solveDrag(pendulum, { pointId: "b", x: 60, y: 10 });
    expect(dragged).not.toBeNull();
    expect(at(dragged!, "b")[0]).toBeCloseTo(60, 4);
    expect(at(dragged!, "b")[1]).toBeCloseTo(10, 4);
  });

  it("solves parallel and perpendicular constraints", () => {
    const first = addPolyline(
      emptySketch(),
      [{ point: [0, 0] }, { point: [40, 0] }],
      false,
    );
    const sketch = addPolyline(first, [{ point: [0, 20] }, { point: [40, 28] }], false);
    const lines = sketch.curves.filter((curve) => curve.type === "line");
    const [a, b] = [lines[0]!, lines[1]!];

    const parallel = solveSketch(applyConstraint(sketch, "parallel", [a.id, b.id]));
    const direction = (line: typeof a, solved: typeof parallel) => {
      const p = at(solved, line.a);
      const q = at(solved, line.b);
      return [q[0] - p[0], q[1] - p[1]] as const;
    };
    const [pa, pb] = [direction(a, parallel), direction(b, parallel)];
    expect(pa[0] * pb[1] - pa[1] * pb[0]).toBeCloseTo(0, 5);

    const perpendicular = solveSketch(
      applyConstraint(sketch, "perpendicular", [a.id, b.id]),
    );
    const [qa, qb] = [direction(a, perpendicular), direction(b, perpendicular)];
    expect(qa[0] * qb[0] + qa[1] * qb[1]).toBeCloseTo(0, 4);
  });

  it("solves equal length and equal radius constraints", () => {
    const first = addPolyline(
      emptySketch(),
      [{ point: [0, 0] }, { point: [40, 0] }],
      false,
    );
    const lines = addPolyline(first, [{ point: [0, 20] }, { point: [70, 20] }], false);
    const [a, b] = lines.curves.filter((curve) => curve.type === "line");
    const solvedLines = solveSketch(applyConstraint(lines, "equal", [a!.id, b!.id]));
    const length = (line: typeof a, solved: typeof solvedLines) => {
      const p = at(solved, line!.a);
      const q = at(solved, line!.b);
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    };
    expect(length(a, solvedLines)).toBeCloseTo(length(b, solvedLines), 5);

    const circles: Sketch = {
      points: [
        { id: "c1", x: 0, y: 0 },
        { id: "c2", x: 60, y: 0 },
      ],
      curves: [
        { id: "o1", type: "circle", center: "c1", radius: 10 },
        { id: "o2", type: "circle", center: "c2", radius: 6 },
      ],
      constraints: [],
    };
    const solvedCircles = solveSketch(
      applyConstraint(circles, "equal", ["o1", "o2"]),
    );
    expect(solvedCircles.radii.o1).toBeCloseTo(solvedCircles.radii.o2!, 5);
  });

  it("keeps a point on a line, including while dragging", () => {
    const sketch: Sketch = {
      points: [
        { id: "a", x: 0, y: 0, fixed: true },
        { id: "b", x: 100, y: 0, fixed: true },
        { id: "p", x: 50, y: 0 },
      ],
      curves: [{ id: "l", type: "line", a: "a", b: "b" }],
      constraints: [],
    };
    const constrained = applyConstraint(sketch, "pointOnLine", ["p", "l"]);
    const solved = solveSketch(constrained);
    expect(at(solved, "p")[1]).toBeCloseTo(0, 6);

    const dragged = solveDrag(applySolution(constrained, solved), {
      pointId: "p",
      x: 70,
      y: 20,
    });
    expect(dragged).not.toBeNull();
    expect(at(dragged!, "p")[0]).toBeCloseTo(70, 1);
    expect(at(dragged!, "p")[1]).toBeCloseTo(0, 4);
  });

  it("keeps lines parallel while dragging an endpoint", () => {
    const first = addPolyline(
      emptySketch(),
      [{ point: [0, 0] }, { point: [40, 0] }],
      false,
    );
    const sketch = addPolyline(first, [{ point: [0, 20] }, { point: [40, 28] }], false);
    const lines = sketch.curves.filter((curve) => curve.type === "line");
    const [a, b] = [lines[0]!, lines[1]!];
    const constrained = applyConstraint(sketch, "parallel", [a.id, b.id]);
    const solved = solveSketch(constrained);
    const settled = applySolution(constrained, solved);

    const dragged = solveDrag(settled, { pointId: b.b, x: 40, y: 30 });
    expect(dragged).not.toBeNull();
    const p = at(dragged!, b.a);
    const q = at(dragged!, b.b);
    expect(q[1] - p[1]).toBeCloseTo(0, 3);
  });

  it("translates a line when both endpoints are dragged", () => {
    const sketch = addPolyline(
      emptySketch(),
      [{ point: [0, 0] }, { point: [40, 20] }],
      false,
    );
    const line = sketch.curves[0]!;
    if (line.type !== "line") throw new Error("expected a line");

    const outcome = solveDragTargets(sketch, [
      { pointId: line.a, x: 20, y: 10 },
      { pointId: line.b, x: 60, y: 30 },
    ]);

    expect(outcome).not.toBeNull();
    expect(at(outcome!, line.a)[0]).toBeCloseTo(20, 3);
    expect(at(outcome!, line.a)[1]).toBeCloseTo(10, 3);
    expect(at(outcome!, line.b)[0]).toBeCloseTo(60, 3);
    expect(at(outcome!, line.b)[1]).toBeCloseTo(30, 3);
  });

  it("translates a horizontal line without losing horizontality", () => {
    // addPolyline adds the horizontal constraint automatically.
    const sketch = addPolyline(
      emptySketch(),
      [{ point: [0, 0] }, { point: [40, 0] }],
      false,
    );
    const line = sketch.curves[0]!;
    if (line.type !== "line") throw new Error("expected a line");

    const outcome = solveDragTargets(sketch, [
      { pointId: line.a, x: 10, y: 15 },
      { pointId: line.b, x: 50, y: 15 },
    ]);

    expect(outcome).not.toBeNull();
    expect(at(outcome!, line.a)[0]).toBeCloseTo(10, 3);
    expect(at(outcome!, line.a)[1]).toBeCloseTo(15, 3);
    expect(at(outcome!, line.b)[0]).toBeCloseTo(50, 3);
    expect(at(outcome!, line.b)[1]).toBeCloseTo(15, 3);
  });

  it("moves a single snapped endpoint without resizing its support box", () => {
    const sketch: Sketch = {
      points: [
        { id: "b1", x: 0, y: 0 },
        { id: "b2", x: 40, y: 0 },
        { id: "b3", x: 40, y: 20 },
        { id: "b4", x: 0, y: 20 },
        { id: "l1", x: 10, y: 20 },
        { id: "l2", x: 40, y: 8 },
      ],
      curves: [
        { id: "top", type: "line", a: "b4", b: "b3" },
        { id: "right", type: "line", a: "b3", b: "b2" },
        { id: "bottom", type: "line", a: "b2", b: "b1" },
        { id: "left", type: "line", a: "b1", b: "b4" },
        { id: "line", type: "line", a: "l1", b: "l2" },
      ],
      constraints: [
        { id: "c1", type: "pointOnLine", point: "l1", line: "top" },
        { id: "c2", type: "pointOnLine", point: "l2", line: "right" },
      ],
    };
    expect([...frozenSupportPoints(sketch, ["l1"])].sort()).toEqual([
      "b1",
      "b2",
      "b3",
      "b4",
    ]);
    const outcome = solveDragTargets(sketch, [{ pointId: "l1", x: 15, y: 25 }], {
      frozen: frozenSupportPoints(sketch, ["l1"]),
    });
    expect(outcome).not.toBeNull();
    expect(at(outcome!, "b1")).toEqual([0, 0]);
    expect(at(outcome!, "b2")).toEqual([40, 0]);
    expect(at(outcome!, "b3")).toEqual([40, 20]);
    expect(at(outcome!, "b4")).toEqual([0, 20]);
    expect(at(outcome!, "l1")[1]).toBeCloseTo(20, 1);
    expect(at(outcome!, "l1")[0]).toBeCloseTo(15, 1);
    expect(at(outcome!, "l2")[0]).toBeCloseTo(40, 1);
    expect(at(outcome!, "l2")[1]).toBeCloseTo(8, 1);
  });

  it("moves a snapped line without resizing its support box", () => {
    const sketch: Sketch = {
      points: [
        { id: "b1", x: 0, y: 0 },
        { id: "b2", x: 40, y: 0 },
        { id: "b3", x: 40, y: 20 },
        { id: "b4", x: 0, y: 20 },
        { id: "l1", x: 10, y: 20 },
        { id: "l2", x: 40, y: 8 },
      ],
      curves: [
        { id: "top", type: "line", a: "b4", b: "b3" },
        { id: "right", type: "line", a: "b3", b: "b2" },
        { id: "line", type: "line", a: "l1", b: "l2" },
      ],
      constraints: [
        { id: "c1", type: "pointOnLine", point: "l1", line: "top" },
        { id: "c2", type: "pointOnLine", point: "l2", line: "right" },
      ],
    };
    const frozen = new Set(["b1", "b2", "b3", "b4"]);
    const outcome = solveDragTargets(
      sketch,
      [
        { pointId: "l1", x: 15, y: 25 },
        { pointId: "l2", x: 45, y: 8 },
      ],
      { frozen, preserveAngle: { a: "l1", b: "l2" } },
    );
    expect(outcome).not.toBeNull();
    // The box is untouched; the line endpoints slid along their edges.
    expect(at(outcome!, "b1")).toEqual([0, 0]);
    expect(at(outcome!, "b2")).toEqual([40, 0]);
    expect(at(outcome!, "b3")).toEqual([40, 20]);
    expect(at(outcome!, "b4")).toEqual([0, 20]);
    const l1 = at(outcome!, "l1");
    const l2 = at(outcome!, "l2");
    expect(l1[1]).toBeCloseTo(20, 1);
    expect(l2[0]).toBeCloseTo(40, 1);
    expect((l2[1] - l1[1]) / (l2[0] - l1[0])).toBeCloseTo(
      (8 - 20) / (40 - 10),
      2,
    );
  });

  it("does not drag fixed reference geometry", () => {
    const pendulum: Sketch = {
      points: [{ id: "origin", x: 0, y: 0, fixed: true }],
      curves: [],
      constraints: [],
    };
    expect(solveDrag(pendulum, { pointId: "origin", x: 10, y: 10 })).toBeNull();
  });
});
