import type { DragTarget } from "./drag";
import { findSketchPoint, type Sketch } from "./types";

/**
 * Equal chords on a circle admit a folded solution, including all corners at
 * the same point. Seed the solver with the actual rotation of the closed ring.
 * Reconstruct it from editable constraints so saved sketches behave identically.
 */
export function rotatePolygonForDrag(sketch: Sketch, targets: readonly DragTarget[], frozen?: ReadonlySet<string>): Sketch | undefined {
  const first = targets[0];
  if (!first || targets.length > 2) return;
  const onGuide = sketch.constraints.find(c => c.type === "pointOnCircle" && c.point === first.pointId);
  if (onGuide?.type !== "pointOnCircle") return;
  const guide = sketch.curves.find(c => c.id === onGuide.circle);
  if (guide?.type !== "circle" || !guide.construction) return;
  if (!sketch.constraints.some(c => c.type === "diameter" && c.circle === guide.id && c.driving !== false)) return;
  const centre = findSketchPoint(sketch, guide.center);
  if (!centre) return;

  const onCircle = new Set(sketch.constraints.flatMap(c =>
    c.type === "pointOnCircle" && c.circle === guide.id ? [c.point] : []));
  const chords = sketch.curves.filter(c => c.type === "line").filter(c => onCircle.has(c.a) && onCircle.has(c.b));
  const edge = chords.find(c => targets.every(t => t.pointId === c.a || t.pointId === c.b));
  if (!edge) return;

  const equalSides = new Set([edge.id]);
  const equal = sketch.constraints.flatMap(c => c.type === "equal" ? [[c.a, c.b] as const] : []);
  for (const id of equalSides) {
    for (const [a, b] of equal) {
      if (a === id) equalSides.add(b);
      if (b === id) equalSides.add(a);
    }
  }
  const sides = chords.filter(c => equalSides.has(c.id));
  if (sides.length < 3 || sides.length !== equalSides.size) return;
  // Follow the physical loop too: separate rings can share an Equal constraint.
  const corners = new Set([first.pointId]);
  for (const id of corners) {
    const incident = sides.filter(c => c.a === id || c.b === id);
    if (incident.length !== 2) return;
    for (const c of incident) corners.add(c.a === id ? c.b : c.a);
  }
  if (corners.size !== sides.length) return;

  const vertices = sketch.points.filter(p => corners.has(p.id));
  if (vertices.length !== corners.size || vertices.some(p => p.fixed || frozen?.has(p.id))) return;
  if (sketch.curves.some(c => !equalSides.has(c.id) && (c.type === "line"
    ? corners.has(c.a) || corners.has(c.b)
    : corners.has(c.center) || (c.type === "arc" && (corners.has(c.start) || corners.has(c.end)))))) return;
  // An extra dimension, snap or fixed corner can lock the orientation. Leave
  // those sketches to the normal constrained drag.
  const members = new Set([...corners, ...equalSides]);
  for (const c of sketch.constraints) {
    if (c.type === "equal" && equalSides.has(c.a)) continue;
    if (c.type === "pointOnCircle" && c.circle === guide.id) continue;
    if ("driving" in c && c.driving === false) continue;
    if (("point" in c && members.has(c.point)) || ("line" in c && members.has(c.line)) ||
        ("a" in c && (members.has(c.a) || members.has(c.b))) || ("about" in c && members.has(c.about))) return;
  }

  // A line drag supplies the same translation at both endpoints. Its midpoint
  // gives the requested direction while leaving the side free to turn.
  let fromX = 0, fromY = 0, toX = 0, toY = 0;
  for (const target of targets) {
    const p = vertices.find(p => p.id === target.pointId)!;
    fromX += p.x - centre.x;
    fromY += p.y - centre.y;
    toX += target.x - centre.x;
    toY += target.y - centre.y;
  }
  if (Math.hypot(toX, toY) < 1e-8 || Math.hypot(fromX, fromY) < 1e-8) return sketch;
  const angle = Math.atan2(toY, toX) - Math.atan2(fromY, fromX);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { ...sketch, points: sketch.points.map(p => {
    if (!corners.has(p.id)) return p;
    const dx = p.x - centre.x, dy = p.y - centre.y;
    return { ...p, x: centre.x + cos * dx - sin * dy, y: centre.y + sin * dx + cos * dy };
  }) };
}
