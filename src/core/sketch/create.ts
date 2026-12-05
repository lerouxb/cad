import type { Vec2 } from "../types";
import {
  circumcenter,
  normalizeAngle,
  tangentArcThroughPoint,
  updateConstraintValue,
} from "./geometry";
import { allCurves, allPoints, type Sketch, type SketchConstraint, type SketchCurve, type SketchPoint, type SketchReferences } from "./types";

/**
 * Pure sketch edits used by the drawing tools. Keeping them here (instead of
 * inside the canvas) makes them unit-testable and keeps the UI dumb.
 */

let counter = 0;
const session = Math.random().toString(36).slice(2, 7);

export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${session}${counter.toString(36)}`;
}

export interface DraftVertex {
  point: Vec2;
  /** Reuse this document point (snapped to existing geometry). */
  existingPointId?: string;
  /** Line this new point snapped to (ordinary, axis or projected). */
  referenceLineId?: string;
  /** Every line through the snapped point; an intersection has two. */
  referenceLineIds?: string[];
  /** Circle/arc this new point snapped onto. */
  referenceCircleId?: string;
}

/** True when the id names any line the point can be attached to. */
function isSnapLine(sketch: Sketch, id: string | undefined): id is string {
  if (!id) return false;
  return allCurves(sketch).some(
    (curve) => curve.type === "line" && curve.id === id,
  );
}

/** True when the id names any circle/arc the point can be attached to. */
function isSnapCircle(sketch: Sketch, id: string | undefined): id is string {
  if (!id) return false;
  return allCurves(sketch).some(
    (curve) => curve.type === "circle" || curve.type === "arc"
      ? curve.id === id
      : false,
  );
}

/** The lines a snapped vertex should be tied to (one, or both at a crossing). */
function snapLineIds(vertex: DraftVertex): string[] {
  const ids =
    vertex.referenceLineIds && vertex.referenceLineIds.length > 0
      ? vertex.referenceLineIds
      : vertex.referenceLineId
        ? [vertex.referenceLineId]
        : [];
  return [...new Set(ids)];
}

function addSnapLineConstraints(
  sketch: Sketch,
  constraints: SketchConstraint[],
  pointId: string,
  vertex: DraftVertex,
): void {
  for (const lineId of snapLineIds(vertex)) {
    if (!isSnapLine(sketch, lineId)) continue;
    constraints.push({
      id: newId("c"),
      type: "pointOnLine",
      point: pointId,
      line: lineId,
    });
  }
  if (isSnapCircle(sketch, vertex.referenceCircleId)) {
    constraints.push({
      id: newId("c"),
      type: "pointOnCircle",
      point: pointId,
      circle: vertex.referenceCircleId,
    });
  }
}

/** Add a polyline, optionally closing it back to the first vertex. */
export function addPolyline(
  sketch: Sketch,
  vertices: DraftVertex[],
  closed: boolean,
): Sketch {
  if (vertices.length < 2) return sketch;

  const points = [...sketch.points];
  const curves = [...sketch.curves];
  const constraints = [...sketch.constraints];
  const ids: string[] = [];

  for (const vertex of vertices) {
    if (vertex.existingPointId) {
      ids.push(vertex.existingPointId);
      continue;
    }
    // Reuse a point at the same position (e.g. the user clicked the start
    // point again to close a chain). Topology, not just coordinates, matters
    // for loop detection.
    const existing = points.find(
      (point) =>
        Math.hypot(point.x - vertex.point[0], point.y - vertex.point[1]) < 1e-6,
    );
    if (existing) {
      ids.push(existing.id);
      continue;
    }
    const id = newId("p");
    ids.push(id);
    points.push({ id, x: vertex.point[0], y: vertex.point[1] });
    if (!vertex.existingPointId) {
      addSnapLineConstraints(sketch, constraints, id, vertex);
    }
  }

  const segments: [string, string][] = [];
  for (let i = 0; i < ids.length - 1; i++) segments.push([ids[i]!, ids[i + 1]!]);
  if (closed && ids.length >= 3) {
    segments.push([ids[ids.length - 1]!, ids[0]!]);
  }

  const byId = new Map(
    [...allPoints(sketch), ...points].map((point) => [point.id, point]),
  );
  for (const [a, b] of segments) {
    if (a === b) continue;
    const pa = byId.get(a)!;
    const pb = byId.get(b)!;
    if (Math.hypot(pb.x - pa.x, pb.y - pa.y) < 1e-6) continue;

    curves.push({ id: newId("l"), type: "line", a, b });
    const alignment = Math.abs(pb.y - pa.y) < 1e-6 ? "horizontal"
      : Math.abs(pb.x - pa.x) < 1e-6 ? "vertical" : null;
    if (!alignment) continue;
    const axis = alignment === "horizontal" ? "axis-x" : "axis-y";
    const onAxis = (point: string) => point === sketch.references?.origin.id ||
      constraints.some(c => c.type === "pointOnLine" && c.point === point && c.line === axis);
    // Two points already tied to the fixed axis imply the alignment.
    if (!(onAxis(a) && onAxis(b))) {
      constraints.push({ id: newId("c"), type: alignment, line: curves[curves.length - 1]!.id });
    }
  }

  return { ...sketch, points, curves, constraints };
}

/**
 * Add a standalone user point. It is a normal solver point (not fixed and not
 * construction) so it can be dragged, constrained and dimensioned; `standalone`
 * keeps it through pruning because no curve refers to it.
 */
export function addPoint(
  sketch: Sketch,
  point: Vec2,
  referenceLineId?: string,
  referenceLineIds?: string[],
  referenceCircleId?: string,
): Sketch {
  const id = newId("p");
  const constraints = [...sketch.constraints];
  addSnapLineConstraints(sketch, constraints, id, {
    point,
    referenceLineId,
    referenceLineIds,
    referenceCircleId,
  });
  return {
    ...sketch,
    points: [
      ...sketch.points,
      { id, x: point[0], y: point[1], standalone: true },
    ],
    constraints,
  };
}

/** Width is measured perpendicular to the line through the two end centres. */
export function slotWidthAt(a: Vec2, b: Vec2, cursor: Vec2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  return length > 1e-6 ? 2 * Math.abs(dx * (cursor[1] - a[1]) - dy * (cursor[0] - a[0])) / length : 0;
}

export function addSlot(sketch: Sketch, first: DraftVertex, second: DraftVertex, width: number): Sketch {
  const dx = second.point[0] - first.point[0], dy = second.point[1] - first.point[1];
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 1e-6 || !Number.isFinite(width) || width < 1e-6) return sketch;
  const points = [...sketch.points];
  const constraints = [...sketch.constraints];
  const a = resolveDraftPoint(sketch, points, constraints, first);
  const b = resolveDraftPoint(sketch, points, constraints, second);
  if (a === b) return sketch;
  const nx = -dy / length * width / 2, ny = dx / length * width / 2;
  function sidePoint(centre: Vec2, sign: number) {
    const id = newId("p");
    points.push({ id, x: centre[0] + sign * nx, y: centre[1] + sign * ny });
    return id;
  }
  const leftA = sidePoint(first.point, 1), leftB = sidePoint(second.point, 1);
  const rightA = sidePoint(first.point, -1), rightB = sidePoint(second.point, -1);
  const left = { id: newId("l"), type: "line" as const, a: leftA, b: leftB };
  const right = { id: newId("l"), type: "line" as const, a: rightA, b: rightB };
  const capA = { id: newId("a"), type: "arc" as const, center: a, start: leftA, end: rightA };
  const capB = { id: newId("a"), type: "arc" as const, center: b, start: rightB, end: leftB };
  for (const cap of [capA, capB]) {
    for (const side of [left, right]) constraints.push({ id: newId("c"), type: "tangent", a: cap.id, b: side.id });
  }
  // With both sides tangent and parallel, one diameter drives both semicircles.
  constraints.push({ id: newId("c"), type: "parallel", a: left.id, b: right.id },
    { id: newId("c"), type: "diameter", circle: capA.id, value: width, angle: Math.atan2(-dy, -dx) * 180 / Math.PI });
  return { ...sketch, points, constraints, curves: [...sketch.curves, capA, right, capB, left] };
}

export function addRectangle(sketch: Sketch, a: Vec2, b: Vec2): Sketch {
  const x0 = Math.min(a[0], b[0]);
  const x1 = Math.max(a[0], b[0]);
  const y0 = Math.min(a[1], b[1]);
  const y1 = Math.max(a[1], b[1]);
  if (x1 - x0 < 1 || y1 - y0 < 1) return sketch;

  const ids = Array.from({ length: 4 }, () => newId("p"));
  const points = [
    ...sketch.points,
    { id: ids[0]!, x: x0, y: y0 },
    { id: ids[1]!, x: x1, y: y0 },
    { id: ids[2]!, x: x1, y: y1 },
    { id: ids[3]!, x: x0, y: y1 },
  ];

  const lineIds = Array.from({ length: 4 }, () => newId("l"));
  const curves = [
    ...sketch.curves,
    { id: lineIds[0]!, type: "line" as const, a: ids[0]!, b: ids[1]! },
    { id: lineIds[1]!, type: "line" as const, a: ids[1]!, b: ids[2]! },
    { id: lineIds[2]!, type: "line" as const, a: ids[2]!, b: ids[3]! },
    { id: lineIds[3]!, type: "line" as const, a: ids[3]!, b: ids[0]! },
  ];

  const constraints: SketchConstraint[] = [
    ...sketch.constraints,
    { id: newId("c"), type: "horizontal", line: lineIds[0]! },
    { id: newId("c"), type: "vertical", line: lineIds[1]! },
    { id: newId("c"), type: "horizontal", line: lineIds[2]! },
    { id: newId("c"), type: "vertical", line: lineIds[3]! },
  ];

  return { ...sketch, points, curves, constraints };
}

/** A rectangle drawn from its centre to one corner. */
export function addCenterRectangle(
  sketch: Sketch,
  center: Vec2,
  corner: Vec2,
): Sketch {
  const dx = Math.abs(corner[0] - center[0]);
  const dy = Math.abs(corner[1] - center[1]);
  return addRectangle(
    sketch,
    [center[0] - dx, center[1] - dy],
    [center[0] + dx, center[1] + dy],
  );
}

/**
 * A rectangle from three clicks: one side A-B and a point C that defines the
 * perpendicular height. The result is free to rotate (parallel/perpendicular),
 * unlike the axis-aligned corner rectangle.
 */
export function addOrientedRectangle(
  sketch: Sketch,
  a: Vec2,
  b: Vec2,
  c: Vec2,
): Sketch {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const length = Math.hypot(ux, uy);
  if (length < 1) return sketch;
  const nx = -uy / length;
  const ny = ux / length;
  const height = (c[0] - b[0]) * nx + (c[1] - b[1]) * ny;
  if (Math.abs(height) < 1) return sketch;

  const corners: Vec2[] = [
    a,
    b,
    [b[0] + nx * height, b[1] + ny * height],
    [a[0] + nx * height, a[1] + ny * height],
  ];
  const ids = corners.map(() => newId("p"));
  const points = [
    ...sketch.points,
    ...corners.map((point, index) => ({
      id: ids[index]!,
      x: point[0],
      y: point[1],
    })),
  ];
  const lineIds = Array.from({ length: 4 }, () => newId("l"));
  const curves = [
    ...sketch.curves,
    { id: lineIds[0]!, type: "line" as const, a: ids[0]!, b: ids[1]! },
    { id: lineIds[1]!, type: "line" as const, a: ids[1]!, b: ids[2]! },
    { id: lineIds[2]!, type: "line" as const, a: ids[2]!, b: ids[3]! },
    { id: lineIds[3]!, type: "line" as const, a: ids[3]!, b: ids[0]! },
  ];
  // Opposite sides parallel, adjacent sides perpendicular: a rectangle has
  // three shape constraints (position, angle, width, height stay free).
  const constraints: SketchConstraint[] = [
    ...sketch.constraints,
    { id: newId("c"), type: "parallel", a: lineIds[0]!, b: lineIds[2]! },
    { id: newId("c"), type: "parallel", a: lineIds[1]!, b: lineIds[3]! },
    { id: newId("c"), type: "perpendicular", a: lineIds[0]!, b: lineIds[1]! },
  ];
  return { ...sketch, points, curves, constraints };
}

/**
 * Create a circular arc through `start`, `through` and `end`. The stored
 * direction is always counter-clockwise from start to end; the endpoints are
 * swapped when needed so the arc actually passes through `through`.
 */
export function addArc(
  sketch: Sketch,
  startVertex: DraftVertex,
  endVertex: DraftVertex,
  through: Vec2,
): Sketch {
  const points = [...sketch.points];
  const constraints = [...sketch.constraints];
  const startId = resolveDraftPoint(sketch, points, constraints, startVertex);
  const endId = resolveDraftPoint(sketch, points, constraints, endVertex);
  if (startId === endId) return sketch;

  const byId = new Map(
    [...allPoints(sketch), ...points].map((point) => [point.id, point]),
  );
  const start = byId.get(startId);
  const end = byId.get(endId);
  if (!start || !end) return sketch;
  const center = circumcenter([start.x, start.y], [end.x, end.y], through);
  if (!center) return sketch;

  const radius = Math.hypot(start.x - center[0], start.y - center[1]);
  if (radius < 0.5) return sketch;

  let from = startId;
  let to = endId;
  const startAngle = normalizeAngle(Math.atan2(start.y - center[1], start.x - center[0]));
  const endAngle = normalizeAngle(Math.atan2(end.y - center[1], end.x - center[0]));
  const throughAngle = normalizeAngle(
    Math.atan2(through[1] - center[1], through[0] - center[0]),
  );
  let sweep = endAngle - startAngle;
  if (sweep <= 1e-9) sweep += Math.PI * 2;
  const throughOffset = normalizeAngle(throughAngle - startAngle);
  // `through` must lie on the CCW start -> end sweep; otherwise the arc we want
  // is the complement, which is the same two endpoints in the other order.
  if (throughOffset > sweep + 1e-9) {
    [from, to] = [to, from];
  }

  const centerId = newId("p");
  points.push({ id: centerId, x: center[0], y: center[1] });
  return {
    ...sketch,
    points,
    curves: [
      ...sketch.curves,
      { id: newId("a"), type: "arc", center: centerId, start: from, end: to },
    ],
    constraints,
  };
}

/**
 * A centre-point arc: centre, then start (which sets the radius), then end.
 * The stored arc is always CCW from start to end; the end click is projected
 * onto the circle so the radius stays exact.
 */
export function addCenterArc(
  sketch: Sketch,
  centerVertex: DraftVertex,
  startVertex: DraftVertex,
  endVertex: DraftVertex,
): Sketch {
  const points = [...sketch.points];
  const constraints = [...sketch.constraints];
  const centerId = resolveDraftPoint(sketch, points, constraints, centerVertex);
  const startId = resolveDraftPoint(sketch, points, constraints, startVertex);
  if (centerId === startId) return sketch;
  const byId = new Map(
    [...allPoints(sketch), ...points].map((point) => [point.id, point]),
  );
  const center = byId.get(centerId);
  const start = byId.get(startId);
  if (!center || !start) return sketch;
  const radius = Math.hypot(start!.x - center!.x, start!.y - center!.y);
  if (radius < 0.5) return sketch;

  const existingEnd = endVertex.existingPointId
    ? byId.get(endVertex.existingPointId)
    : undefined;
  let endId: string;
  if (
    existingEnd &&
    Math.abs(
      Math.hypot(existingEnd.x - center.x, existingEnd.y - center.y) - radius,
    ) < 1e-6
  ) {
    endId = existingEnd.id;
  } else {
    const angle = Math.atan2(
      endVertex.point[1] - center.y,
      endVertex.point[0] - center.x,
    );
    const startAngle = Math.atan2(start.y - center.y, start.x - center.x);
    if (Math.abs(normalizeAngle(angle - startAngle)) < 1e-9) return sketch;
    endId = newId("p");
    points.push({
      id: endId,
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  if (endId === startId) return sketch;
  return {
    ...sketch,
    points,
    curves: [
      ...sketch.curves,
      { id: newId("a"), type: "arc", center: centerId, start: startId, end: endId },
    ],
    constraints,
  };
}

/**
 * A tangent arc: it starts at a line endpoint and leaves along that line, then
 * passes through the next click. The start point must be the line's endpoint so
 * the solver's arc-line tangency (which requires a shared endpoint) applies.
 */
export function addTangentArc(
  sketch: Sketch,
  startVertex: DraftVertex,
  endVertex: DraftVertex,
  lineId: string,
): Sketch {
  const line = allCurves(sketch).find(
    (curve) => curve.id === lineId && curve.type === "line",
  );
  if (!line || line.type !== "line") return sketch;
  const startId = startVertex.existingPointId;
  if (!startId || (startId !== line.a && startId !== line.b)) return sketch;
  const points = new Map(allPoints(sketch).map((point) => [point.id, point]));
  const start = points.get(startId);
  const other = points.get(startId === line.a ? line.b : line.a);
  if (!start || !other) return sketch;
  const tangent: Vec2 = [other.x - start.x, other.y - start.y];
  const through = tangentArcThroughPoint(
    [start.x, start.y],
    endVertex.point,
    tangent,
  );
  if (!through) return sketch;

  const next = addArc(
    sketch,
    { point: [start.x, start.y], existingPointId: startId },
    endVertex,
    through,
  );
  const arc = next.curves[next.curves.length - 1];
  if (next.curves.length === sketch.curves.length || arc?.type !== "arc") {
    return sketch;
  }
  return {
    ...next,
    constraints: [
      ...next.constraints,
      { id: newId("c"), type: "tangent", a: arc.id, b: line.id },
    ],
  };
}

/**
 * Round the corner shared by two lines with a tangent arc. The lines are
 * shortened to the tangent points and an arc joins them; tangent constraints
 * and a driving diameter keep the fillet parametric.
 */
export function addFillet(
  sketch: Sketch,
  lineIdA: string,
  lineIdB: string,
  radius = 5,
): Sketch {
  const lineA = sketch.curves.find(
    (curve): curve is Extract<typeof curve, { type: "line" }> =>
      curve.id === lineIdA && curve.type === "line",
  );
  const lineB = sketch.curves.find(
    (curve): curve is Extract<typeof curve, { type: "line" }> =>
      curve.id === lineIdB && curve.type === "line",
  );
  if (!lineA || !lineB || lineA.id === lineB.id) return sketch;

  const shared = [lineA.a, lineA.b].find((id) => id === lineB.a || id === lineB.b);
  if (!shared) return sketch;

  const byId = new Map(allPoints(sketch).map((point) => [point.id, point]));
  const corner = byId.get(shared);
  const farA = byId.get(lineA.a === shared ? lineA.b : lineA.a);
  const farB = byId.get(lineB.a === shared ? lineB.b : lineB.a);
  if (!corner || !farA || !farB) return sketch;

  const ax = farA.x - corner.x;
  const ay = farA.y - corner.y;
  const bx = farB.x - corner.x;
  const by = farB.y - corner.y;
  const lenA = Math.hypot(ax, ay);
  const lenB = Math.hypot(bx, by);
  if (lenA < 1e-6 || lenB < 1e-6) return sketch;

  const ux = ax / lenA;
  const uy = ay / lenA;
  const vx = bx / lenB;
  const vy = by / lenB;
  const cos = Math.max(-1, Math.min(1, ux * vx + uy * vy));
  const angle = Math.acos(cos);
  if (angle < 1e-3 || Math.PI - angle < 1e-3) return sketch;

  const maxDistance = Math.min(lenA, lenB) * 0.95;
  let filletRadius = radius;
  let tangentDistance = filletRadius / Math.tan(angle / 2);
  if (tangentDistance > maxDistance) {
    tangentDistance = maxDistance;
    filletRadius = tangentDistance * Math.tan(angle / 2);
  }
  if (filletRadius < 0.1) return sketch;

  const t1: Vec2 = [corner.x + ux * tangentDistance, corner.y + uy * tangentDistance];
  const t2: Vec2 = [corner.x + vx * tangentDistance, corner.y + vy * tangentDistance];

  // The centre lies on the interior angle bisector.
  const bisectorX = ux + vx;
  const bisectorY = uy + vy;
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  if (bisectorLength < 1e-9) return sketch;
  const centerDistance = filletRadius / Math.sin(angle / 2);
  const center: Vec2 = [
    corner.x + (bisectorX / bisectorLength) * centerDistance,
    corner.y + (bisectorY / bisectorLength) * centerDistance,
  ];

  const points = [...sketch.points];
  const t1Id = newId("p");
  const t2Id = newId("p");
  const centerId = newId("p");
  points.push(
    { id: t1Id, x: t1[0], y: t1[1] },
    { id: t2Id, x: t2[0], y: t2[1] },
    { id: centerId, x: center[0], y: center[1] },
  );

  const replaceCorner = (
    line: typeof lineA,
    endpoint: string,
  ): typeof lineA => ({
    ...line,
    a: line.a === shared ? endpoint : line.a,
    b: line.b === shared ? endpoint : line.b,
  });
  const curves = sketch.curves.map((curve) => {
    if (curve.id === lineA.id) return replaceCorner(lineA, t1Id);
    if (curve.id === lineB.id) return replaceCorner(lineB, t2Id);
    return curve;
  });

  // Choose the CCW order whose midpoint is closer to the old corner: that is
  // the arc inside the corner, not the one wrapping around the outside.
  const startAngle = Math.atan2(t1[1] - center[1], t1[0] - center[0]);
  const endAngle = Math.atan2(t2[1] - center[1], t2[0] - center[0]);
  const sweep = normalizeAngle(endAngle - startAngle);
  const midAngle = startAngle + sweep / 2;
  const near: Vec2 = [
    center[0] + Math.cos(midAngle) * filletRadius,
    center[1] + Math.sin(midAngle) * filletRadius,
  ];
  const far: Vec2 = [
    center[0] - Math.cos(midAngle) * filletRadius,
    center[1] - Math.sin(midAngle) * filletRadius,
  ];
  const swap =
    Math.hypot(near[0] - corner.x, near[1] - corner.y) >
    Math.hypot(far[0] - corner.x, far[1] - corner.y);
  const arcId = newId("a");
  curves.push({
    id: arcId,
    type: "arc",
    center: centerId,
    start: swap ? t2Id : t1Id,
    end: swap ? t1Id : t2Id,
  });

  // Put the dimension leader on the visible arc: the midpoint of the stored
  // (near) arc, not the default 45° point on the full circle.
  const arcMidAngle = normalizeAngle(swap ? midAngle + Math.PI : midAngle);
  const used = new Set<string>();
  for (const curve of curves) {
    if (curve.type === "line") {
      used.add(curve.a);
      used.add(curve.b);
    } else if (curve.type === "circle") {
      used.add(curve.center);
    } else {
      used.add(curve.center);
      used.add(curve.start);
      used.add(curve.end);
    }
  }
  const externalCurves = sketch.curves.filter(
    (curve) =>
      curve.id !== lineA.id &&
      curve.id !== lineB.id &&
      curveUsesPoint(curve, shared),
  );
  const hasAttachedConstraint = sketch.constraints.some(
    (constraint) =>
      referencesPoint(constraint, shared) &&
      !(
        constraint.type === "pointOnLine" &&
        (constraint.line === lineA.id || constraint.line === lineB.id)
      ),
  );
  const cornerFixed = corner.fixed === true || corner.reference === true;
  const cornerUsed =
    externalCurves.length > 0 || cornerFixed || hasAttachedConstraint;
  const constructionCorner =
    externalCurves.length === 0 ||
    externalCurves.every((curve) => curve.construction === true);

  // Keep the original corner as a construction point and pin it on both
  // trimmed lines' *infinite* lines. The sharp intersection is still the
  // intersection of the two supporting lines, so the diagonal (and the origin)
  // stay exactly where they were while the boundary uses the arc. A corner
  // used only by the fillet itself is removed as before.
  const constraints: SketchConstraint[] = sketch.constraints.filter((constraint) => {
    if (!referencesPoint(constraint, shared)) return true;
    if (!cornerUsed) return false;
    // These referred to the pre-trim segments; add fresh ones below.
    if (constraint.type === "pointOnLine") {
      return constraint.line !== lineA.id && constraint.line !== lineB.id;
    }
    return true;
  });
  if (cornerUsed) {
    constraints.push(
      { id: newId("c"), type: "pointOnLine", point: shared, line: lineA.id },
      { id: newId("c"), type: "pointOnLine", point: shared, line: lineB.id },
    );
  }
  constraints.push(
    { id: newId("c"), type: "tangent", a: arcId, b: lineA.id },
    { id: newId("c"), type: "tangent", a: arcId, b: lineB.id },
    {
      id: newId("c"),
      type: "diameter",
      circle: arcId,
      value: filletRadius * 2,
      angle: (arcMidAngle * 180) / Math.PI,
    },
  );

  const keptPoints = points.flatMap((point) => {
    if (point.id !== shared) return [point];
    if (!cornerUsed) return [];
    if (!constructionCorner) return [point];
    return [{ ...point, construction: true }];
  });

  return { ...sketch, points: keptPoints, curves, constraints };
}

export function addCircle(
  sketch: Sketch,
  center: DraftVertex,
  radius: number,
): Sketch {
  if (radius < 0.5) return sketch;

  const centerId = center.existingPointId ?? newId("p");
  const points = center.existingPointId
    ? [...sketch.points]
    : [...sketch.points, { id: centerId, x: center.point[0], y: center.point[1] }];

  const curveId = newId("l");
  const constraints: SketchConstraint[] = [
    ...sketch.constraints,
    {
      id: newId("c"),
      type: "diameter",
      circle: curveId,
      value: radius * 2,
    },
  ];
  if (!center.existingPointId) {
    addSnapLineConstraints(sketch, constraints, centerId, center);
  }
  return {
    ...sketch,
    points,
    curves: [
      ...sketch.curves,
      { id: curveId, type: "circle", center: centerId, radius },
    ],
    constraints,
  };
}

export function polygonCorners(center: Vec2, corner: Vec2, sides: number): Vec2[] {
  if (!Number.isInteger(sides) || sides < 3 || sides > 32) return [];
  const dx = corner[0] - center[0], dy = corner[1] - center[1];
  return Array.from({ length: sides }, (_, i) => {
    const angle = 2 * Math.PI * i / sides;
    return [center[0] + dx * Math.cos(angle) - dy * Math.sin(angle),
      center[1] + dx * Math.sin(angle) + dy * Math.cos(angle)];
  });
}

/** Equal chords on one construction circle keep the polygon regular when resized. */
export function addRegularPolygon(sketch: Sketch, center: DraftVertex, corner: DraftVertex, sides: number): Sketch {
  const corners = polygonCorners(center.point, corner.point, sides);
  if (!corners.length) return sketch;
  const next = addCircle(sketch, center, Math.hypot(corner.point[0] - center.point[0], corner.point[1] - center.point[1]));
  if (next === sketch) return sketch;
  const guide = next.curves.at(-1)!;
  guide.construction = true;
  const ids = corners.map((point, index) => resolveDraftPoint(sketch, next.points, next.constraints, index ? { point } : corner));
  const edges = ids.map((a, i) => ({ id: newId("l"), type: "line" as const, a, b: ids[(i + 1) % sides]! }));
  next.curves.push(...edges);
  for (const [i, edge] of edges.entries()) {
    next.constraints.push({ id: newId("c"), type: "pointOnCircle", point: edge.a, circle: guide.id });
    if (i) next.constraints.push({ id: newId("c"), type: "equal", a: edges[0]!.id, b: edge.id });
  }
  return next;
}

/** A circle from two clicks on a diameter. */
export function addCircleByDiameter(
  sketch: Sketch,
  a: DraftVertex,
  b: DraftVertex,
): Sketch {
  const radius = Math.hypot(b.point[0] - a.point[0], b.point[1] - a.point[1]) / 2;
  if (radius < 0.5) return sketch;
  return addCircle(
    sketch,
    {
      point: [(a.point[0] + b.point[0]) / 2, (a.point[1] + b.point[1]) / 2],
    },
    radius,
  );
}

/** A circle through three clicks (the circumcircle). */
export function addCircleThroughPoints(
  sketch: Sketch,
  a: DraftVertex,
  b: DraftVertex,
  c: DraftVertex,
): Sketch {
  const center = circumcenter(a.point, b.point, c.point);
  if (!center) return sketch;
  const radius = Math.hypot(a.point[0] - center[0], a.point[1] - center[1]);
  if (radius < 0.5) return sketch;
  return addCircle(sketch, { point: center }, radius);
}

/**
 * The sketch coordinate frame. The origin and axis endpoints are fixed
 * (solver group 0), and the axes are construction lines, so they never become
 * part of a profile. They are stored separately from user geometry so point
 * and curve indices, profiles, and editing stay clean.
 */
export function referenceGeometry(): SketchReferences {
  const origin: SketchPoint = {
    id: "origin",
    x: 0,
    y: 0,
    fixed: true,
    reference: true,
  };
  const points: SketchPoint[] = [
    origin,
    { id: "axis-x-min", x: -1000, y: 0, fixed: true, reference: true },
    { id: "axis-x-max", x: 1000, y: 0, fixed: true, reference: true },
    { id: "axis-y-min", x: 0, y: -1000, fixed: true, reference: true },
    { id: "axis-y-max", x: 0, y: 1000, fixed: true, reference: true },
  ];
  return {
    origin,
    points,
    lines: [
      {
        id: "axis-x",
        type: "line",
        a: "axis-x-min",
        b: "axis-x-max",
        construction: true,
        reference: true,
      },
      {
        id: "axis-y",
        type: "line",
        a: "axis-y-min",
        b: "axis-y-max",
        construction: true,
        reference: true,
      },
    ],
    circles: [],
  };
}

/** Attach (or replace) the fixed origin/axes, removing any authored copy. */
export function withReferences(sketch: Sketch): Sketch {
  const references = referenceGeometry();
  const ids = new Set(references.points.map((point) => point.id));
  const lineIds = new Set(references.lines.map((line) => line.id));
  return {
    ...sketch,
    points: sketch.points.filter((point) => !ids.has(point.id)),
    curves: sketch.curves.filter((curve) => !lineIds.has(curve.id)),
    references,
  };
}

export function emptySketch(): Sketch {
  return {
    points: [],
    curves: [],
    constraints: [],
    references: referenceGeometry(),
  };
}

export function isSketchEmpty(sketch: Sketch): boolean {
  return sketch.points.length === 0 && sketch.curves.length === 0;
}

/** Set the diameter of a circle, creating the driving constraint if needed. */
export function setCircleDiameter(
  sketch: Sketch,
  circleId: string,
  diameter: number,
): Sketch {
  const constraint = sketch.constraints.find(
    (candidate) => candidate.type === "diameter" && candidate.circle === circleId,
  );
  if (constraint) return updateConstraintValue(sketch, constraint.id, diameter);

  return {
    ...sketch,
    constraints: [
      ...sketch.constraints,
      { id: newId("c"), type: "diameter", circle: circleId, value: diameter },
    ],
  };
}

/** Reuse a snapped point, an existing point at the same place, or make one. */
function resolveDraftPoint(
  sketch: Sketch,
  points: SketchPoint[],
  constraints: SketchConstraint[],
  vertex: DraftVertex,
): string {
  if (
    vertex.existingPointId &&
    allPoints(sketch).some((point) => point.id === vertex.existingPointId)
  ) {
    return vertex.existingPointId;
  }
  const existing = points.find(
    (point) =>
      Math.hypot(point.x - vertex.point[0], point.y - vertex.point[1]) < 1e-6,
  );
  if (existing) return existing.id;
  const id = newId("p");
  points.push({ id, x: vertex.point[0], y: vertex.point[1] });
  addSnapLineConstraints(sketch, constraints, id, vertex);
  return id;
}

function curveUsesPoint(curve: SketchCurve, point: string): boolean {
  if (curve.type === "line") return curve.a === point || curve.b === point;
  if (curve.type === "circle") return curve.center === point;
  return (
    curve.center === point ||
    curve.start === point ||
    curve.end === point
  );
}

function referencesPoint(constraint: SketchConstraint, point: string): boolean {
  if ((constraint.type === "horizontal" || constraint.type === "vertical") && "a" in constraint) return constraint.a === point || constraint.b === point;
  switch (constraint.type) {
    case "coincident":
    case "distance":
    case "symmetric":
      return constraint.a === point || constraint.b === point;
    case "pointOnLine":
    case "pointOnCircle":
    case "pointLineDistance":
    case "midpoint":
    case "fix":
      return constraint.point === point;
    default:
      return false;
  }
}
