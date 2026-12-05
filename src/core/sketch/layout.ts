import { offsetCopies } from "./offset";
import type { Vec2 } from "../types";
import { allCurves, allPoints, type Sketch, type SketchCurve, type SketchPoint } from "./types";

interface LayoutBase {
  id: string;
  source: string[];
}
export type SketchLayout = LayoutBase &
  (
    | {
        kind: "rectangular";
        direction: "x" | "y";
        count: number;
        spacing: number;
        rows: number;
        rowSpacing: number;
      }
    | { kind: "circular"; center: string; count: number; angle: number; rotate: boolean }
    | { kind: "mirror"; axis: string }
    | { kind: "translate"; dx: number; dy: number; mode: "move" | "copy" }
    | { kind: "offset"; distance: number; side: "in" | "out"; corner: "miter" | "round" }
  );
export const layoutNames = {
  rectangular: "Rectangular pattern",
  circular: "Circular pattern",
  mirror: "Sketch mirror",
  offset: "Sketch offset",
  translate: "Move / Copy",
};
const isCount = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 256;
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function isSketchLayout(raw: unknown): raw is SketchLayout {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !r.id ||
    !Array.isArray(r.source) ||
    !r.source.length ||
    !r.source.every((id) => typeof id === "string") ||
    new Set(r.source).size !== r.source.length
  )
    return false;
  if (r.kind === "rectangular")
    return (
      (r.direction === "x" || r.direction === "y") &&
      isCount(r.count) &&
      r.count >= 2 &&
      isCount(r.rows) &&
      r.count * r.rows <= 256 &&
      finite(r.spacing) &&
      r.spacing !== 0 &&
      finite(r.rowSpacing) &&
      (r.rows === 1 || r.rowSpacing !== 0)
    );
  if (r.kind === "circular")
    return (
      typeof r.center === "string" &&
      isCount(r.count) &&
      r.count >= 2 &&
      finite(r.angle) &&
      Math.abs(r.angle) > 0 &&
      Math.abs(r.angle) <= 360 &&
      typeof r.rotate === "boolean"
    );
  if (r.kind === "translate")
    return finite(r.dx) && finite(r.dy) && (r.dx !== 0 || r.dy !== 0) &&
      (r.mode === "move" || r.mode === "copy");
  if (r.kind === "offset")
    return finite(r.distance) && r.distance > 0 && (r.side === "in" || r.side === "out") &&
      (r.corner === "miter" || r.corner === "round");
  return r.kind === "mirror" && typeof r.axis === "string";
}

export function withLayout(sketch: Sketch, layout: SketchLayout): Sketch {
  const layouts = sketch.layouts ?? [];
  return {
    ...sketch,
    layouts: layouts.some((old) => old.id === layout.id)
      ? layouts.map((old) => (old.id === layout.id ? layout : old))
      : [...layouts, layout],
  };
}

function definingPoints(c: SketchCurve): string[] {
  if (c.type === "line") return [c.a, c.b];
  if (c.type === "circle") return [c.center];
  return [c.start, c.end, c.center];
}

/** Generate from the solved source. Stable addresses use the operation, instance and original entity. */
export function layoutCopies(sketch: Sketch, layout: SketchLayout, copiedEdges?: Sketch["splitEdges"]) {
  const points: SketchPoint[] = [],
    curves: SketchCurve[] = [];
  const fail = (error: string) => ({ points, curves, error });
  const offset = layout.kind === "offset";
  if (layout.kind === "translate" && !isSketchLayout(layout))
    return fail("Enter a finite X and Y offset. At least one must be nonzero.");
  const moving = layout.kind === "translate" && layout.mode === "move";
  if (moving && sketch.layouts?.some(op => op.id !== layout.id && op.kind === "translate" &&
    op.mode === "move" && op.source.some(id => layout.source.includes(id))))
    return fail("A selected curve already has a Move. Edit its existing displacement mark.");
  if (!isSketchLayout(layout))
    return fail(
      offset ? "Enter a positive offset distance in millimetres." : "Use finite spacing and 2–256 instances. A circular sweep must be within one turn.",
    );
  const byId = new Map(sketch.curves.map((c) => [c.id, c]));
  const sources = layout.source.map((id) => byId.get(id)).filter((c) => c !== undefined);
  const pointMap = new Map(allPoints(sketch).map((p) => [p.id, p]));
  const ids = [...new Set(sources.flatMap(definingPoints))];
  if (sources.length !== layout.source.length || ids.some((id) => !pointMap.has(id)))
    return fail("A source curve or point is missing.");
  if (layout.kind === "offset") return offsetCopies(sketch, layout, sources);
  const originals = ids.map((id) => pointMap.get(id)!);
  function copy(i: number, j: number, transform: (x: number, y: number) => Vec2) {
    const id = (source: string) =>
      "layout~" +
      [layout.id, i, j, source]
        .map((v) => encodeURIComponent(String(v)).replaceAll("~", "%7E"))
        .join("~");
    if (copiedEdges && !moving) {
      for (const group of sketch.splitEdges ?? []) {
        if (!group.pieces.every(piece => layout.source.includes(piece))) continue;
        const pieces = group.pieces.map(id);
        if (layout.kind === "mirror" && byId.get(group.source)?.type === "arc") pieces.reverse();
        copiedEdges.push({ source: id(group.source), pieces });
      }
    }
    for (const p of originals) {
      const [x, y] = transform(p.x, p.y);
      points.push({ id: id(p.id), x, y });
    }
    for (const c of sources) {
      const base = { id: moving ? c.id : id(c.id), construction: c.construction };
      if (c.type === "line") curves.push({ ...base, type: "line", a: id(c.a), b: id(c.b) });
      else if (c.type === "circle")
        curves.push({ ...base, type: "circle", center: id(c.center), radius: c.radius });
      else
        curves.push({
          ...base,
          type: "arc",
          center: id(c.center),
          start: id(layout.kind === "mirror" ? c.end : c.start),
          end: id(layout.kind === "mirror" ? c.start : c.end),
        });
    }
  }
  if (layout.kind === "translate") {
    copy(1, 0, (x, y) => [x + layout.dx, y + layout.dy]);
    // A move replaces every selected boundary, including edges at an old edge’s location.
    if (moving) return { points, curves, error: null };
  } else if (layout.kind === "rectangular") {
    for (let j = 0; j < layout.rows; j++)
      for (let i = 0; i < layout.count; i++) {
        if (!i && !j) continue;
        const along = i * layout.spacing,
          across = j * layout.rowSpacing;
        copy(i, j, (x, y) =>
          layout.direction === "x" ? [x + along, y + across] : [x + across, y + along],
        );
      }
  } else if (layout.kind === "circular") {
    const center = pointMap.get(layout.center);
    if (!center) return fail("Choose a sketch point for the centre.");
    // Unrotated copies translate the selection as a rigid group about its mean defining point.
    const anchor = { x: 0, y: 0 };
    const interior = new Set<string>();
    const inherited = new Set<string>();
    for (const group of sketch.splitEdges ?? []) {
      if (!group.pieces.every(piece => layout.source.includes(piece))) continue;
      for (const piece of group.pieces) inherited.add(piece);
      for (const piece of group.pieces.slice(1)) {
        const c = byId.get(piece);
        if (c && c.type !== "circle") interior.add(c.type === "line" ? c.a : c.start);
      }
    }
    for (const curve of sources) {
      if (!inherited.has(curve.id)) for (const id of definingPoints(curve)) interior.delete(id);
    }
    const anchors = originals.filter(p => !interior.has(p.id));
    for (const p of anchors) {
      anchor.x += p.x / anchors.length;
      anchor.y += p.y / anchors.length;
    }
    const intervals = Math.abs(layout.angle) === 360 ? layout.count : layout.count - 1;
    for (let i = 1; i < layout.count; i++) {
      const angle = (i * layout.angle * Math.PI) / (180 * intervals);
      const cos = Math.cos(angle),
        sin = Math.sin(angle);
      copy(i, 0, (x, y) => {
        const dx = (layout.rotate ? x : anchor.x) - center.x,
          dy = (layout.rotate ? y : anchor.y) - center.y;
        return [x + (cos - 1) * dx - sin * dy, y + sin * dx + (cos - 1) * dy];
      });
    }
  } else {
    const axis = allCurves(sketch).find((c) => c.id === layout.axis);
    if (axis?.type !== "line" || layout.source.includes(axis.id))
      return fail("Choose a separate line or sketch axis to mirror across.");
    const a = pointMap.get(axis.a),
      b = pointMap.get(axis.b);
    if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 1e-8)
      return fail("The mirror line needs two distinct points.");
    const dx = b.x - a.x,
      dy = b.y - a.y;
    copy(1, 0, (x, y) => {
      const offset = ((x - a.x) * dy - (y - a.y) * dx) / (dx * dx + dy * dy);
      return [x - 2 * dy * offset, y + 2 * dx * offset];
    });
  }
  // Coincident edges are a single boundary in the arrangement. A mirror
  // often shares an edge with its source, and a bolt circle can have a hub.
  const positions = new Map(pointMap);
  for (const p of points) positions.set(p.id, p);
  function boundaryKey(curve: SketchCurve): string {
    const coordinates = definingPoints(curve).map((id) => {
      const p = positions.get(id)!;
      return [Math.round(p.x * 1e6), Math.round(p.y * 1e6)].join(",");
    });
    if (curve.type === "line") coordinates.sort();
    if (curve.type === "circle") coordinates.push(String(Math.round(curve.radius * 1e6)));
    return [curve.type, !!curve.construction, ...coordinates].join("|");
  }
  const seen = new Set(sources.map(boundaryKey));
  const distinct = curves.filter((curve) => {
    const key = boundaryKey(curve);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    points,
    curves: distinct,
    error: distinct.length
      ? null
      : "All copies coincide with the source. Change the centre, axis or spacing.",
  };
}

export function expandLayouts(sketch: Sketch): {
  sketch: Sketch; error: string | null; offsetBoundaries?: Map<string, string>;
} {
  if (!sketch.layouts?.length) return { sketch, error: null };
  const derived: Sketch = {
    ...sketch,
    layouts: undefined,
    points: [...sketch.points],
    curves: [...sketch.curves],
  };
  const offsetBoundaries = new Map<string, string>();
  if (derived.splitEdges) derived.splitEdges = [...derived.splitEdges];
  for (const layout of sketch.layouts) {
    const copy = layoutCopies(sketch, layout, derived.splitEdges);
    if (copy.error)
      return { sketch: derived, error: layoutNames[layout.kind] + " · " + copy.error };
    if (layout.kind === "offset") {
      // A whole offset has one profile identity across edits that add or remove rounded corners.
      const boundary = JSON.stringify(copy.curves.map(c => c.id).sort());
      offsetBoundaries.set(boundary, "offset-loop:" + layout.id);
    }
    if (layout.kind === "translate" && layout.mode === "move") {
      const source = new Set(layout.source);
      derived.curves = derived.curves.filter(curve => !source.has(curve.id));
    }
    for (const point of copy.points) derived.points.push(point);
    for (const curve of copy.curves) derived.curves.push(curve);
  }
  return { sketch: derived, offsetBoundaries, error: null };
}
