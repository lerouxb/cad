import type { SketchCurveLink } from "../doc/types";
import { sketchToWorld } from "../doc/support";
import type { PlaneFrame } from "../types";
import { withReferences } from "./create";
import { projectPointToPlane } from "./projection";
import { findSketchPoint, type Sketch, type SketchCurve } from "./types";

export function parallelSketchPlanes(a: PlaneFrame, b: PlaneFrame): boolean {
  const dot = a.normal.reduce((sum, value, i) => sum + value * b.normal[i]!, 0);
  return Math.abs(dot) > 1 - 1e-8;
}

/** Preserve the reference IDs when the upstream sketch moves or is repaired. */
export function projectLinkedCurve(target: Sketch, frame: PlaneFrame, source: Sketch, sourceFrame: PlaneFrame,
  link: SketchCurveLink): Sketch | null {
  const curve = source.curves.find(curve => curve.id === link.curveId && curve.type === link.curveType);
  if (!curve || !parallelSketchPlanes(sourceFrame, frame)) return null;
  const refs = target.references ?? withReferences(target).references!;
  const sourceIds = curve.type === "line" ? [curve.a, curve.b]
    : curve.type === "circle" ? [curve.center] : [curve.center, curve.start, curve.end];
  const points = refs.points.filter(point => point.projectionId !== link.id);
  for (const [index, id] of sourceIds.entries()) {
    const point = findSketchPoint(source, id);
    if (!point) return null;
    const [x, y] = projectPointToPlane(sketchToWorld(sourceFrame, [point.x, point.y]), frame);
    points.push({ id: `${link.id}-p${index}`, x, y, fixed: true, reference: true,
      construction: true, projectionId: link.id, referenceLabel: link.label });
  }
  const lines = refs.lines.filter(curve => curve.projectionId !== link.id);
  const arcs = (refs.arcs ?? []).filter(curve => curve.projectionId !== link.id);
  const circles = (refs.circles ?? []).filter(curve => curve.projectionId !== link.id);
  const previous = [...refs.lines, ...(refs.arcs ?? []), ...(refs.circles ?? [])].find(c => c.id === link.id);
  const fields = { id: link.id, construction: previous?.construction ?? true,
    reference: true, projectionId: link.id, referenceLabel: link.label };
  const a = `${link.id}-p0`, b = `${link.id}-p1`, c = `${link.id}-p2`;
  if (curve.type === "line") lines.push({ ...fields, type: "line", a, b });
  else if (curve.type === "circle") circles.push({ ...fields, type: "circle", center: a, radius: curve.radius });
  else {
    const reverse = sourceFrame.normal.reduce((sum, n, i) => sum + n * frame.normal[i]!, 0) < 0;
    arcs.push({ ...fields, type: "arc", center: a, start: reverse ? c : b, end: reverse ? b : c });
  }
  return { ...target, references: { ...refs, points, lines, circles, arcs } };
}

export function linkLabel(name: string, curve: SketchCurve, index: number): string {
  return `${name} · ${curve.construction ? "construction " : ""}${curve.type} ${index + 1}`;
}
