import type { ProfileSegment, Vec2 } from "../types";
import { arcGeometry, arcPointAt, normalizeAngle, signedArea } from "./geometry";
import type { Sketch } from "./types";
import { planarArrangement, type PlanarArrangement } from "./arrangement";

export interface SketchLoop {
  /** Curve ids in traversal order. */
  curves: string[];
  /** Point ids at curve junctions, in traversal order. */
  points: string[];
  /** Closed polygon (arcs sampled), in sketch coordinates. */
  polygon: Vec2[];
  /** Exact line/arc edges when the loop contains arcs. */
  segments: ProfileSegment[] | null;
  /** Absolute area in mm² (approximate for arcs). */
  area: number;
}

const MAX_FACE_EDGES = 4096;
const MAX_FACES = 500;

interface HalfEdge {
  curveId: string;
  from: string;
  to: string;
  /** Outgoing tangent angle at `from`, in [0, 2π). */
  angle: number;
  reverse: HalfEdge;
  /** Previous edge in the destination node's angular order. */
  prevOut: HalfEdge;
  /** Next edge in the face on the left of this edge. */
  next: HalfEdge;
  visited: boolean;
}

/**
 * Extract closed loops from the planar arrangement using a half-edge walk.
 * The document is untouched; trim materializes cuts only when the user keeps
 * them.
 */
export function findLoops(sketch: Sketch): SketchLoop[] {
  return findFacesFromArrangement(planarArrangement(sketch));
}

export function findFacesFromArrangement(
  arrangement: PlanarArrangement,
): SketchLoop[] {
  const arranged = arrangement.sketch;
  const position = new Map(arranged.points.map((point) => [point.id, point]));
  const pointRecord: Record<string, Vec2> = Object.fromEntries(
    arranged.points.map((point) => [point.id, [point.x, point.y] as Vec2]),
  );
  const curvesById = new Map(
    arranged.curves.map((curve) => [curve.id, curve] as const),
  );

  const outgoing = new Map<string, HalfEdge[]>();
  const halfEdges: HalfEdge[] = [];

  const make = (
    curveId: string,
    from: string,
    to: string,
    angle: number,
  ): HalfEdge => {
    const edge: HalfEdge = {
      curveId,
      from,
      to,
      angle: normalizeAngle(angle),
      reverse: undefined as unknown as HalfEdge,
      prevOut: undefined as unknown as HalfEdge,
      next: undefined as unknown as HalfEdge,
      visited: false,
    };
    halfEdges.push(edge);
    const list = outgoing.get(from) ?? [];
    list.push(edge);
    outgoing.set(from, list);
    return edge;
  };

  for (const curve of arranged.curves) {
    if (curve.construction) continue;
    if (curve.type === "line") {
      const a = position.get(curve.a);
      const b = position.get(curve.b);
      if (!a || !b) continue;
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const forward = make(curve.id, curve.a, curve.b, angle);
      const reverse = make(
        curve.id,
        curve.b,
        curve.a,
        angle + Math.PI,
      );
      forward.reverse = reverse;
      reverse.reverse = forward;
      continue;
    }
    if (curve.type === "arc") {
      const geometry = arcGeometry(curve, pointRecord);
      if (!geometry || !position.has(curve.start) || !position.has(curve.end)) {
        continue;
      }
      // CCW arc tangent is the radius rotated +90 degrees.
      const forward = make(
        curve.id,
        curve.start,
        curve.end,
        geometry.startAngle + Math.PI / 2,
      );
      const reverse = make(
        curve.id,
        curve.end,
        curve.start,
        geometry.endAngle - Math.PI / 2,
      );
      forward.reverse = reverse;
      reverse.reverse = forward;
    }
  }

  for (const list of outgoing.values()) {
    list.sort(
      (a, b) =>
        a.angle - b.angle ||
        (a.curveId < b.curveId ? -1 : a.curveId > b.curveId ? 1 : 0),
    );
    const count = list.length;
    for (let i = 0; i < count; i++) {
      list[i]!.prevOut = list[(i - 1 + count) % count]!;
    }
  }

  for (const edge of halfEdges) {
    if (!edge.reverse?.prevOut) continue;
    edge.next = edge.reverse.prevOut;
  }

  const loops: SketchLoop[] = [];
  for (const start of halfEdges) {
    if (start.visited || !start.next || loops.length >= MAX_FACES) continue;
    const path: HalfEdge[] = [];
    let edge: HalfEdge | null = start;
    let guard = 0;
    do {
      if (!edge || edge.visited) {
        edge = null;
        break;
      }
      edge.visited = true;
      path.push(edge);
      edge = edge.next;
      guard += 1;
    } while (edge !== start && guard < MAX_FACE_EDGES);
    if (edge !== start) continue;

    const loop = faceToLoop(path, position, pointRecord, curvesById);
    if (loop) loops.push(loop);
  }

  return loops.sort((a, b) => b.area - a.area);
}

function faceToLoop(
  path: readonly HalfEdge[],
  position: Map<string, { id: string; x: number; y: number }>,
  pointRecord: Record<string, Vec2>,
  curvesById: Map<string, Sketch["curves"][number]>,
): SketchLoop | null {
  const polygon: Vec2[] = [];
  const segments: ProfileSegment[] = [];
  const curves: string[] = [];
  const points: string[] = [];
  let hasArc = false;

  for (const edge of path) {
    const from = position.get(edge.from);
    const to = position.get(edge.to);
    const definition = curvesById.get(edge.curveId);
    if (!from || !to || !definition) return null;

    curves.push(edge.curveId);
    points.push(edge.from);

    if (definition.type === "line") {
      polygon.push([from.x, from.y]);
      segments.push({
        kind: "line",
        a: [from.x, from.y],
        b: [to.x, to.y],
      });
      continue;
    }

    if (definition.type !== "arc") return null;
    hasArc = true;
    const geometry = arcGeometry(definition, pointRecord);
    if (!geometry) return null;
    const forward =
      edge.from === definition.start && edge.to === definition.end;
    const backward =
      edge.from === definition.end && edge.to === definition.start;
    if (!forward && !backward) return null;

    const steps = Math.max(4, Math.ceil(geometry.sweep / (Math.PI / 36)));
    polygon.push([from.x, from.y]);
    for (let step = 1; step < steps; step++) {
      const t = forward ? step / steps : 1 - step / steps;
      polygon.push(arcPointAt(geometry, t));
    }
    const mid = arcPointAt(geometry, 0.5);
    segments.push({
      kind: "arc",
      center: geometry.center,
      radius: geometry.radius,
      start: [from.x, from.y],
      end: [to.x, to.y],
      mid,
    });
  }

  if (polygon.length < 3) return null;
  const area = signedArea(polygon);
  // The half-edge walk keeps the face on the left. Bounded faces are CCW;
  // the unbounded outside of each component is CW and is discarded.
  if (area <= 1e-6) return null;

  return {
    curves,
    points,
    polygon,
    segments: hasArc ? segments : null,
    area,
  };
}
