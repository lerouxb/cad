import { newId } from "./create";
import { allPoints, type Sketch, type SketchCurve, type SketchPoint } from "./types";

type Line = Extract<SketchCurve, { type: "line" }>;

export function chamferCorner(sketch: Sketch, first: Line, second: Line) {
  if (first === second || first.construction || second.construction || first.reference || second.reference) return null;
  const shared = [first.a, first.b].find(id => id === second.a || id === second.b);
  const points = allPoints(sketch);
  const corner = points.find(p => p.id === shared);
  if (!corner) return null;
  function side(line: Line, origin: SketchPoint) {
    const far = points.find(p => p.id === (line.a === origin.id ? line.b : line.a));
    if (!far) return null;
    const dx = far.x - origin.x, dy = far.y - origin.y;
    const length = Math.hypot(dx, dy);
    return length > 1e-6 ? { line, length, dx: dx / length, dy: dy / length } : null;
  }
  const a = side(first, corner), b = side(second, corner);
  if (!a || !b || Math.abs(a.dx * b.dy - a.dy * b.dx) < 1e-6) return null;
  return { corner, a, b, limit: Math.min(a.length, b.length) };
}

export function addChamfer(sketch: Sketch, first: Line, second: Line, setback: number): Sketch {
  const shape = chamferCorner(sketch, first, second);
  if (!shape || !Number.isFinite(setback) || setback <= 0 || setback >= shape.limit) return sketch;
  const { corner, a, b } = shape;
  const points = [...sketch.points];
  const curves = [...sketch.curves];
  const constraints = [...sketch.constraints];
  function trim(side: typeof a) {
    const point = { id: newId("p"), x: corner.x + setback * side.dx, y: corner.y + setback * side.dy };
    points.push(point);
    const line = side.line;
    curves[curves.findIndex(c => c.id === line.id)] =
      line.a === corner.id ? { ...line, a: point.id } : { ...line, b: point.id };
    const leg: Line = { id: newId("l"), type: "line", a: corner.id, b: point.id, construction: true };
    curves.push(leg);
    if (!constraints.some(c => c.type === "pointOnLine" && c.point === corner.id && c.line === line.id)) {
      constraints.push({ id: newId("c"), type: "pointOnLine", point: corner.id, line: line.id });
    }
    return leg;
  }
  const left = trim(a), right = trim(b);
  curves.push({ id: newId("l"), type: "line", a: left.b, b: right.b });
  constraints.push({ id: newId("c"), type: "equal", a: left.id, b: right.id },
    { id: newId("c"), type: "distance", a: corner.id, b: left.b, value: setback });
  return { ...sketch, points, curves, constraints };
}
