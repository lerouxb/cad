import { expandLayouts } from "./layout";
import type { ProfileLoop, Vec2 } from "../types";
import { findFacesFromArrangement, type SketchLoop } from "./closedLoops";
export { findLoops, type SketchLoop } from "./closedLoops";
import { allPoints, type Sketch } from "./types";
import { planarArrangement, type PlanarArrangement } from "./arrangement";

/**
 * A split changes the editable edges but keeps their old profile address.
 * Only intersections with another edge start a new arrangement interval.
 */
function splitBoundaryIds(sketch: Sketch, arrangement: PlanarArrangement) {
  const aliases = new Map<string, string>();
  if (!sketch.splitEdges?.length) return aliases;
  const degree = new Map<string, number>();
  for (const piece of arrangement.pieces) {
    for (const node of [piece.start, piece.end]) degree.set(node, (degree.get(node) ?? 0) + 1);
  }
  for (const group of sketch.splitEdges) {
    const pieces = group.pieces.map(id => arrangement.bySource.get(id));
    if (pieces.some(parts => !parts?.length)) continue;
    const chain = pieces.flatMap(parts => parts!);
    if (chain.some((p, i) => i > 0 && chain[i - 1]!.end !== p.start)) continue;
    let interval = 0;
    const indices = chain.map((p, i) => {
      if (i && (chain[i - 1]!.sourceId === p.sourceId || degree.get(p.start) !== 2)) interval++;
      return interval;
    });
    chain.forEach((p, i) => aliases.set(p.id, interval ? group.source + "~" + indices[i] : group.source));
  }
  return aliases;
}

/**
 * Closed faces of the planar arrangement's line/arc graph.
 *
 * A half-edge walk is used instead of enumerating simple cycles: it naturally
 * produces faces that share an edge (a plate split by a line through its hole)
 * and does not mistake the outer cycle of a subdivided face for another face.
 */

export interface SketchProfile {
  outer: ProfileLoop;
  /** Closed regions strictly inside the outer loop. */
  holes: ProfileLoop[];
  /** The line loop, when the outer profile is a polygon. */
  loop: SketchLoop | null;
  /** Set when the outer profile came from a circle. */
  outerCircleId?: string;
}

/**
 * A selectable profile: an outer boundary plus its direct hole loops.
 *
 * Every containment face is selectable, not just the even-depth "material"
 * ones. A circle nested in a rectangle is both a hole of the rectangle and a
 * valid disk-shaped profile; which one the user wants is an operation choice,
 * not a property of the sketch. `kind` records the containment parity so the
 * UI can default to material and style/label voids, but both are extrusions.
 */
export interface SketchRegion {
  id: string;
  legacyId?: string;
  /** Former profile ID when an adjacent face was counted as a hole. */
  adjacentHoleId?: string;
  outer: ProfileLoop;
  holes: ProfileLoop[];
  /** The line/arc loop, when the outer boundary is not a circle. */
  loop: SketchLoop | null;
  outerCircleId?: string;
  depth: number;
  /** Even depth is material; odd depth is negative space of its parent. */
  kind: "material" | "void";
  /** Net area: outer minus direct holes. */
  area: number;
}

interface Candidate {
  outer: ProfileLoop;
  area: number;
  loop: SketchLoop | null;
  circleId?: string;
}

/**
 * Legacy largest-face helper: pick the largest closed face, then every circle
 * whose centre lies inside it as a hole.
 */
export function profileFromSketch(sketch: Sketch): SketchProfile | null {
  const arrangement = planarArrangement(sketch);
  const circles = [
    ...sketch.curves,
    ...(sketch.references?.circles ?? []),
  ].flatMap((curve) =>
    curve.type === "circle" &&
    !curve.construction &&
    (!("reference" in curve) || curve.projectionId !== undefined)
      ? [curve]
      : [],
  );
  const circleCenters = new Map<string, Vec2>();
  for (const circle of circles) {
    const center = allPoints(sketch).find((point) => point.id === circle.center);
    if (center) circleCenters.set(circle.id, [center.x, center.y]);
  }

  const candidates: Candidate[] = findFacesFromArrangement(arrangement).map(
    (loop) => ({
      outer: loop.segments
        ? { kind: "path", points: loop.polygon, segments: loop.segments }
        : { kind: "polygon", points: loop.polygon },
      area: loop.area,
      loop,
    }),
  );

  for (const circle of circles) {
    if (arrangement.splitCircleIds.has(circle.id)) continue;
    const center = circleCenters.get(circle.id);
    if (!center) continue;
    candidates.push({
      outer: { kind: "circle", center, radius: circle.radius },
      area: Math.PI * circle.radius * circle.radius,
      loop: null,
      circleId: circle.id,
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.area - a.area);
  const winner = candidates[0]!;

  const holeCandidates = candidates
    .filter((candidate) => candidate !== winner)
    .filter((candidate) => !shareBoundary(candidate, winner) && regionInside(candidate.outer, winner.outer))
    .sort((a, b) => b.area - a.area);

  // Only one level of nesting in the legacy helper; the app uses regions.
  const holes: Candidate[] = [];
  for (const candidate of holeCandidates) {
    if (holes.some((hole) => !shareBoundary(candidate, hole) && regionInside(candidate.outer, hole.outer))) continue;
    holes.push(candidate);
  }

  return {
    outer: winner.outer,
    holes: holes.map(hole => hole.outer),
    loop: winner.loop,
    ...(winner.circleId ? { outerCircleId: winner.circleId } : {}),
  };
}

/** Faces on opposite sides of the same arrangement edge cannot contain one another. */
function shareBoundary(a: Candidate, b: Candidate): boolean {
  const edges = b.loop?.curves;
  return !!edges && !!a.loop?.curves.some(id => edges.includes(id));
}

interface RegionCandidate {
  outer: ProfileLoop;
  area: number;
  loop: SketchLoop | null;
  circleId?: string;
  curves: string[];
  parent: number | null;
  depth: number;
}

/**
 * Extract selectable regions from the sketch.
 *
 * The half-edge walk returns the actual faces of the arrangement, including
 * faces that share an edge: a line through a circular hole yields the two
 * plate pieces and the two void half-disks, not one circle plus a dropped
 * material face.
 *
 * Disconnected loops (a circle inside a rectangle) are nested into a
 * containment tree. Even depths are material; odd depths are negative space.
 * *All* faces are returned, because the user may extrude either side of the
 * boundary. Each region's direct children are its holes.
 *
 * Region ids hash the outer and direct-hole curve ids, so a selection survives
 * dimension/constraint edits and invalidates when the boundary itself changes.
 */
export function regionsFromSketch(source: Sketch, expanded = expandLayouts(source)): SketchRegion[] {
  const {sketch, error, offsetBoundaries} = expanded;
  if (error) return [];
  const arrangement = planarArrangement(sketch);
  const loops = findFacesFromArrangement(arrangement);
  const loopProfiles = new Map<SketchLoop, ProfileLoop>();
  for (const loop of loops) {
    loopProfiles.set(
      loop,
      loop.segments
        ? { kind: "path", points: loop.polygon, segments: loop.segments }
        : { kind: "polygon", points: loop.polygon },
    );
  }

  const candidates: RegionCandidate[] = loops.map((loop) => ({
    outer: loopProfiles.get(loop)!,
    area: loop.area,
    loop,
    curves: loop.curves,
    parent: null,
    depth: 0,
  }));

  const circles = [
    ...sketch.curves,
    ...(sketch.references?.circles ?? []),
  ].flatMap((curve) =>
    curve.type === "circle" &&
    !curve.construction &&
    (!("reference" in curve) || curve.projectionId !== undefined)
      ? [curve]
      : [],
  );
  for (const circle of circles) {
    if (arrangement.splitCircleIds.has(circle.id)) continue;
    const center = allPoints(sketch).find((point) => point.id === circle.center);
    if (!center) continue;
    candidates.push({
      outer: { kind: "circle", center: [center.x, center.y], radius: circle.radius },
      area: Math.PI * circle.radius * circle.radius,
      loop: null,
      circleId: circle.id,
      curves: [circle.id],
      parent: null,
      depth: 0,
    });
  }

  candidates.sort((a, b) => b.area - a.area);
  const formerParents: (number | null)[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    let parent: number | null = null;
    let parentArea = Infinity;
    let formerParent: number | null = null;
    for (let j = 0; j < candidates.length; j++) {
      const container = candidates[j];
      if (!container || i === j) continue;
      if (container.area <= candidate.area + 1e-9) continue;
      if (container.area >= parentArea) continue;
      if (!regionInside(candidate.outer, container.outer)) continue;
      if (formerParent === null || container.area < candidates[formerParent]!.area) formerParent = j;
      if (shareBoundary(candidate, container)) continue;
      parent = j;
      parentArea = container.area;
    }
    formerParents.push(formerParent);
    candidate.parent = parent;
    candidate.depth = parent === null ? 0 : candidates[parent]!.depth + 1;
  }

  const aliases = splitBoundaryIds(sketch, arrangement);
  function boundaryIds(candidate: RegionCandidate) {
    const offsetId = offsetBoundaries?.get(JSON.stringify([...candidate.curves].sort()));
    if (offsetId) return [offsetId];
    return aliases.size ? [...new Set(candidate.curves.map(id => aliases.get(id) ?? id))] : candidate.curves;
  }
  const nestingChanged = candidates.some((c, i) => c.parent !== formerParents[i]);
  const regions: SketchRegion[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    const children = candidates.filter(
      (child) => child.parent === i && child.depth === candidate.depth + 1,
    );
    const curveIds = [
      ...boundaryIds(candidate),
      ...children.flatMap(boundaryIds),
    ].sort();
    const legacyIds = curveIds.some(id => arrangement.legacyPieceIds.has(id))
      ? curveIds.map(id => arrangement.legacyPieceIds.get(id) ?? id).sort()
      : null;
    const formerChildren = nestingChanged ? candidates.filter((_, j) => formerParents[j] === i) : children;
    const formerBoundary = formerChildren.length !== children.length || formerChildren.some((c, j) => c !== children[j])
      ? [...boundaryIds(candidate), ...formerChildren.flatMap(boundaryIds)].sort() : null;
    regions.push({
      ...(formerBoundary && { adjacentHoleId: `reg-${hashKey(formerBoundary.join("|"))}` }),
      ...(legacyIds ? { legacyId: `reg-${hashKey(legacyIds.join("|"))}` } : {}),
      id: `reg-${hashKey(curveIds.join("|"))}`,
      outer: candidate.outer,
      holes: children.map((child) => child.outer),
      loop: candidate.loop,
      ...(candidate.circleId ? { outerCircleId: candidate.circleId } : {}),
      depth: candidate.depth,
      kind: candidate.depth % 2 === 0 ? "material" : "void",
      area: Math.max(
        0,
        candidate.area - children.reduce((sum, child) => sum + child.area, 0),
      ),
    });
  }

  return regions.sort((a, b) => b.area - a.area);
}

export interface SketchBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Regions whose entire outer boundary lies inside the box. This is the v1 box
 * selection rule ("fully inside"); crossing selection is a separate decision.
 */
export function regionsFullyInside(
  regions: readonly SketchRegion[],
  box: SketchBox,
): SketchRegion[] {
  return regions.filter((region) => loopFullyInside(region.outer, box));
}

function loopFullyInside(loop: ProfileLoop, box: SketchBox): boolean {
  const eps = 1e-6;
  const inside = (x: number, y: number): boolean =>
    x >= box.minX - eps &&
    x <= box.maxX + eps &&
    y >= box.minY - eps &&
    y <= box.maxY + eps;
  if (loop.kind === "circle") {
    const [cx, cy] = loop.center;
    return (
      inside(cx - loop.radius, cy - loop.radius) &&
      inside(cx + loop.radius, cy + loop.radius)
    );
  }
  return loop.points.every(([x, y]) => inside(x, y));
}

/** Regions whose entire outer boundary lies insides a freehand lasso polygon. */
export function regionsFullyInsidePolygon(
  regions: readonly SketchRegion[],
  polygon: readonly Vec2[],
): SketchRegion[] {
  if (polygon.length < 3) return [];
  return regions.filter((region) =>
    loopFullyInsidePolygon(region.outer, polygon),
  );
}

function loopFullyInsidePolygon(
  loop: ProfileLoop,
  polygon: readonly Vec2[],
): boolean {
  if (loop.kind === "circle") {
    const [cx, cy] = loop.center;
    const samples = 32;
    for (let i = 0; i < samples; i++) {
      const angle = (i / samples) * Math.PI * 2;
      if (
        !pointInPolygon(
          [cx + Math.cos(angle) * loop.radius, cy + Math.sin(angle) * loop.radius],
          polygon,
        )
      ) {
        return false;
      }
    }
    return true;
  }
  return loop.points.every((point) => pointInPolygon(point, polygon));
}

/**
 * Regions touched by a freehand lasso. Unlike the box's fully-inside rule, a
 * lasso selects a profile when it crosses or encloses any of its material (a
 * corner loop around a profile is a selection, not an empty gesture). A lasso
 * entirely inside a hole does not select the parent material.
 */
export function regionsIntersectingPolygon(
  regions: readonly SketchRegion[],
  polygon: readonly Vec2[],
): SketchRegion[] {
  if (polygon.length < 3) return [];
  return regions.filter((region) => regionIntersectsPolygon(region, polygon));
}

/**
 * The face under a sketch-plane point, or null on empty space. Regions arrive
 * largest first; a point inside a hole belongs to the nested region, not to the
 * containing one, so the hole test is part of the hit.
 */
export function regionAtPoint(
  regions: readonly SketchRegion[],
  point: Vec2,
): SketchRegion | null {
  return (
    regions.find((region) => regionFilledContains(region, point)) ?? null
  );
}

function regionIntersectsPolygon(
  region: SketchRegion,
  polygon: readonly Vec2[],
): boolean {
  const outer = loopPolygon(region.outer);
  if (polygonsCross(polygon, outer)) return true;
  for (const hole of region.holes) {
    if (polygonsCross(polygon, loopPolygon(hole))) return true;
  }
  if (polygon.some((point) => regionFilledContains(region, point))) return true;
  // The lasso can also enclose the whole region without containing its
  // boundary vertices in the material check above.
  return outer.some((point) => pointInPolygon(point, polygon));
}

function regionFilledContains(region: SketchRegion, point: Vec2): boolean {
  if (!loopContainsPoint(region.outer, point)) return false;
  return !region.holes.some((hole) => loopContainsPoint(hole, point));
}

function loopContainsPoint(loop: ProfileLoop, point: Vec2): boolean {
  if (loop.kind === "circle") {
    return (
      Math.hypot(point[0] - loop.center[0], point[1] - loop.center[1]) <
      loop.radius
    );
  }
  return pointInPolygon(point, loop.points);
}

function loopPolygon(loop: ProfileLoop): Vec2[] {
  if (loop.kind === "circle") {
    const [cx, cy] = loop.center;
    return Array.from({ length: 32 }, (_, index): Vec2 => {
      const angle = (index / 32) * Math.PI * 2;
      return [
        cx + Math.cos(angle) * loop.radius,
        cy + Math.sin(angle) * loop.radius,
      ];
    });
  }
  return loop.points;
}

/** True when any edge of the two closed polygons crosses or touches. */
function polygonsCross(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const a0 = a[i]!;
    const a1 = a[(i + 1) % a.length]!;
    for (let j = 0; j < b.length; j++) {
      if (segmentsIntersect(a0, a1, b[j]!, b[(j + 1) % b.length]!)) return true;
    }
  }
  return false;
}

function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const cross = (p: Vec2, q: Vec2, r: Vec2): number =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }
  const eps = 1e-9;
  const onSegment = (p: Vec2, q: Vec2, r: Vec2): boolean =>
    Math.abs(cross(p, q, r)) < eps &&
    r[0] >= Math.min(p[0], q[0]) - eps &&
    r[0] <= Math.max(p[0], q[0]) + eps &&
    r[1] >= Math.min(p[1], q[1]) - eps &&
    r[1] <= Math.max(p[1], q[1]) + eps;
  return (
    onSegment(c, d, a) ||
    onSegment(c, d, b) ||
    onSegment(a, b, c) ||
    onSegment(a, b, d)
  );
}

function hashKey(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Is `inner` strictly contained by `outer`? */
function regionInside(inner: ProfileLoop, outer: ProfileLoop): boolean {
  if (inner.kind === "polygon" || inner.kind === "path") {
    if (inner.points.length < 3) return false;
    return inner.points.every((point) => containsPoint(outer, point));
  }

  if (outer.kind === "circle") {
    const gap = Math.hypot(
      inner.center[0] - outer.center[0],
      inner.center[1] - outer.center[1],
    );
    return gap + inner.radius < outer.radius - 1e-9;
  }
  return containsPoint(outer, inner.center);
}

function containsPoint(loop: ProfileLoop, point: Vec2): boolean {
  if (loop.kind === "polygon" || loop.kind === "path") {
    return pointInPolygon(point, loop.points);
  }
  return (
    Math.hypot(point[0] - loop.center[0], point[1] - loop.center[1]) < loop.radius
  );
}

/** Ray-casting point-in-polygon test; boundary cases are not important here. */
export function pointInPolygon(point: Vec2, polygon: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    const crosses =
      a[1] > point[1] !== b[1] > point[1] &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0];
    if (crosses) inside = !inside;
  }
  return inside;
}

/** Translate known historical hashes, leaving genuinely missing inputs for diagnostics. */
export function canonicalRegionIds(regions: readonly SketchRegion[], ids: readonly string[]): string[] {
  const aliases = new Map<string, string>();
  for (const region of regions) {
    if (region.legacyId) aliases.set(region.legacyId, region.id);
    if (region.adjacentHoleId) aliases.set(region.adjacentHoleId, region.id);
  }
  return ids.map(id => aliases.get(id) ?? id);
}
