import type { ProfileSegment, Vec2 } from "../types";
import { findLoops, type SketchLoop } from "./closedLoops";
import { distance, normalizeAngle } from "./geometry";
import type { SketchLayout } from "./layout";
import { allPoints, type Sketch, type SketchCurve, type SketchPoint } from "./types";

type Offset = Extract<SketchLayout, { kind: "offset" }>;
const eps = 1e-6;
const invalid =
  "Select one closed outline of sketch curves. Open, branched or self-intersecting outlines cannot be offset.";
const collapsed = "The offset collapses or crosses itself. Reduce the distance.";
const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const along = (a: Vec2, v: Vec2, t: number): Vec2 => [a[0] + v[0] * t, a[1] + v[1] * t];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
const unit = (v: Vec2): Vec2 => [v[0] / Math.hypot(...v), v[1] / Math.hypot(...v)];
const left = (v: Vec2): Vec2 => [-v[1], v[0]];

function wholeLoop(loop: SketchLoop, curves: Set<string>) {
  return (
    loop.curves.length === curves.size &&
    new Set(loop.curves).size === curves.size &&
    new Set(loop.points).size === curves.size &&
    loop.curves.every((id) => curves.has(id))
  );
}

/** A single edge picks its loop only if the arrangement gives it one unambiguous owner. */
export function offsetSources(sketch: Sketch, picked: string[]): string[] {
  if (picked.length !== 1 || sketch.curves.find((c) => c.id === picked[0])?.type === "circle")
    return picked;
  const loops = findLoops({
    points: allPoints(sketch),
    curves: sketch.curves,
    constraints: [],
  }).filter((loop) => loop.curves.includes(picked[0]!));
  const loop = loops[0];
  const originals = new Set(sketch.curves.map((c) => c.id));
  return loops.length === 1 &&
    loop &&
    wholeLoop(loop, new Set(loop.curves)) &&
    loop.curves.every((id) => originals.has(id))
    ? loop.curves
    : picked;
}

interface Edge {
  start: Vec2;
  end: Vec2;
  circle?: { center: Vec2; radius: number; sign: number; sweep: number };
}

function shifted(segment: ProfileSegment, d: number): Edge | null {
  if (segment.kind === "line") {
    const normal = left(unit(sub(segment.b, segment.a)));
    return { start: along(segment.a, normal, -d), end: along(segment.b, normal, -d) };
  }
  const { center, start, mid, end } = segment;
  const sign = Math.sign(cross(sub(mid, start), sub(end, mid)));
  const radius = segment.radius + sign * d;
  if (!sign || radius <= eps) return null;
  const a = unit(sub(start, center)),
    b = unit(sub(end, center));
  const sweep = normalizeAngle(sign * Math.atan2(cross(a, b), dot(a, b)));
  return {
    start: along(center, a, radius),
    end: along(center, b, radius),
    circle: { center, radius, sign, sweep },
  };
}

function tangent(edge: Edge, at: Vec2): Vec2 {
  if (!edge.circle) return unit(sub(edge.end, edge.start));
  const v = left(unit(sub(at, edge.circle.center)));
  return [v[0] * edge.circle.sign, v[1] * edge.circle.sign];
}

/** Intersections of the supporting lines/circles, including extensions used by miter joins. */
function intersections(a: Edge, b: Edge): Vec2[] {
  if (!a.circle && !b.circle) {
    const u = unit(sub(a.end, a.start)),
      v = unit(sub(b.end, b.start));
    const divisor = cross(u, v);
    return Math.abs(divisor) < 1e-12
      ? []
      : [along(a.start, u, cross(sub(b.start, a.start), v) / divisor)];
  }
  let foot: Vec2, direction: Vec2, halfChordSquared: number;
  if (a.circle && b.circle) {
    const delta = sub(b.circle.center, a.circle.center);
    const span = Math.hypot(...delta);
    if (span < eps) return [];
    const u = unit(delta);
    const axis = (span * span + a.circle.radius ** 2 - b.circle.radius ** 2) / (2 * span);
    foot = along(a.circle.center, u, axis);
    direction = left(u);
    halfChordSquared = a.circle.radius ** 2 - axis ** 2;
  } else {
    const line = a.circle ? b : a;
    const circle = (a.circle ?? b.circle)!;
    direction = unit(sub(line.end, line.start));
    foot = along(line.start, direction, dot(sub(circle.center, line.start), direction));
    halfChordSquared = circle.radius ** 2 - distance(foot, circle.center) ** 2;
  }
  if (halfChordSquared < -eps * eps) return [];
  const half = Math.sqrt(Math.max(0, halfChordSquared));
  return [along(foot, direction, half), along(foot, direction, -half)];
}

function survivesTrim(edge: Edge, start: Vec2, end: Vec2) {
  if (!edge.circle) return dot(sub(end, start), unit(sub(edge.end, edge.start))) > eps;
  const { center, sign, sweep, radius } = edge.circle;
  function change(from: Vec2, to: Vec2) {
    const a = sub(from, center),
      b = sub(to, center);
    return sign * Math.atan2(cross(a, b), dot(a, b));
  }
  const trimmed = sweep + change(edge.end, end) - change(edge.start, start);
  return trimmed * radius > eps && (2 * Math.PI - trimmed) * radius > eps;
}

export function offsetCopies(sketch: Sketch, op: Offset, sources: SketchCurve[]) {
  const fail = (error: string) => ({
    points: [] as SketchPoint[],
    curves: [] as SketchCurve[],
    error,
  });
  const points: SketchPoint[] = [],
    curves: SketchCurve[] = [];
  const id = (kind: string, curve: string) => "offset:" + JSON.stringify([op.id, kind, curve]);
  function point(key: string, position: Vec2) {
    points.push({ id: key, x: position[0], y: position[1] });
    return key;
  }
  if (op.distance < eps) return fail("The offset is too small to create a distinct outline.");
  const d = op.side === "out" ? op.distance : -op.distance;
  if (sources.some((c) => c.construction)) return fail(invalid);
  const first = sources[0];
  const sourcePoints = allPoints(sketch);
  if (sources.length === 1 && first?.type === "circle") {
    const radius = first.radius + d;
    if (!Number.isFinite(radius) || radius <= eps) return fail(collapsed);
    const center = sourcePoints.find((p) => p.id === first.center)!;
    curves.push({
      type: "circle",
      id: id("edge", first.id),
      center: point(id("center", first.id), [center.x, center.y]),
      radius,
    });
    return { points, curves, error: null };
  }
  const sourceIds = new Set(op.source);
  const loops = findLoops({ points: sourcePoints, curves: sources, constraints: [] });
  const loop = loops[0];
  if (!loop || loops.length !== 1 || !wholeLoop(loop, sourceIds)) return fail(invalid);
  const segments =
    loop.segments ??
    loop.polygon.map((a, i): ProfileSegment => ({
      kind: "line",
      a,
      b: loop.polygon[(i + 1) % loop.polygon.length]!,
    }));
  const edges: Edge[] = [];
  for (const segment of segments) {
    const edge = shifted(segment, d);
    if (!edge) return fail(collapsed);
    edges.push(edge);
  }
  const joins: { before: Vec2; after: Vec2; endId: string; startId: string }[] = [];
  for (const [i, edge] of edges.entries()) {
    const prev = edges[(i + edges.length - 1) % edges.length]!;
    const source = loop.curves[i]!;
    const segment = segments[i]!;
    const vertex = segment.kind === "line" ? segment.a : segment.start;
    const turn = cross(tangent(prev, prev.end), tangent(edge, edge.start));
    if (distance(prev.end, edge.start) > eps && op.corner === "round" && turn * d > 0) {
      const endId = point(id("before", source), prev.end),
        startId = point(id("after", source), edge.start);
      curves.push({
        id: id("corner", source),
        type: "arc",
        center: point(id("vertex", source), vertex),
        start: turn > 0 ? endId : startId,
        end: turn > 0 ? startId : endId,
      });
      joins.push({ before: prev.end, after: edge.start, endId, startId });
    } else {
      const hit =
        distance(prev.end, edge.start) <= eps
          ? edge.start
          : intersections(prev, edge).sort((a, b) => distance(a, vertex) - distance(b, vertex))[0];
      if (!hit) return fail(collapsed);
      const key = point(id("after", source), hit);
      joins.push({ before: hit, after: hit, endId: key, startId: key });
    }
  }
  for (const [i, edge] of edges.entries()) {
    const start = joins[i]!,
      end = joins[(i + 1) % joins.length]!;
    if (!survivesTrim(edge, start.after, end.before)) return fail(collapsed);
    const source = loop.curves[i]!,
      key = id("edge", source);
    if (edge.circle) {
      curves.push({
        id: key,
        type: "arc",
        center: point(id("center", source), edge.circle.center),
        start: edge.circle.sign > 0 ? start.startId : end.endId,
        end: edge.circle.sign > 0 ? end.endId : start.startId,
      });
    } else curves.push({ id: key, type: "line", a: start.startId, b: end.endId });
  }
  // Both outlines must still be distinct, unsplit, simple loops after trimming.
  const combined = findLoops({
    points: [...sourcePoints, ...points],
    curves: [...sources, ...curves],
    constraints: [],
  });
  const derivedIds = new Set(curves.map((c) => c.id));
  const result = combined.find((l) => wholeLoop(l, derivedIds));
  const original = combined.find((l) => wholeLoop(l, sourceIds));
  if (combined.length !== 2 || !result || !original || (result.area - original.area) * d <= 0)
    return fail(collapsed);
  const originalNodes = new Set(original.points);
  if (result.points.some((p) => originalNodes.has(p))) return fail(collapsed);
  return { points, curves, error: null };
}
