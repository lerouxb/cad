import type { ProfileSegment, Vec2 } from "../core/types";

type Line = Extract<ProfileSegment, { kind: "line" }>;
export const difference = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const tolerance = 1e-6;

function intersection(a: Line, b: Line): Vec2 {
  const u = difference(a.b, a.a);
  const v = difference(b.b, b.a);
  const det = cross(u, v);
  if (Math.abs(det) <= tolerance * Math.hypot(...u) * Math.hypot(...v))
    throw new Error("The neighbouring profile lines are parallel. Edit the generating sketch.");
  const t = cross(difference(b.a, a.a), v) / det;
  return [a.a[0] + t * u[0], a.a[1] + t * u[1]];
}

type Arc = Extract<ProfileSegment, { kind: "arc" }>;
export const start = (s: ProfileSegment) => (s.kind === "line" ? s.a : s.start);
export const end = (s: ProfileSegment) => (s.kind === "line" ? s.b : s.end);
const ccw = (angle: number) => (angle + 2 * Math.PI) % (2 * Math.PI);

export function arcSweep(arc: Arc) {
  const angle = (p: Vec2) => Math.atan2(p[1] - arc.center[1], p[0] - arc.center[0]);
  const from = angle(arc.start);
  const positive = ccw(angle(arc.end) - from);
  return { from, sweep: ccw(angle(arc.mid) - from) < positive ? positive : positive - 2 * Math.PI };
}

export function radialPoint(arc: Arc, angle: number): Vec2 {
  return [
    arc.center[0] + arc.radius * Math.cos(angle),
    arc.center[1] + arc.radius * Math.sin(angle),
  ];
}

export function joinPoint(a: ProfileSegment, b: ProfileSegment, old: Vec2): Vec2 {
  if (a.kind === "line" && b.kind === "line") return intersection(a, b);
  const line = a.kind === "line" ? a : b;
  const arc = a.kind === "arc" ? a : b;
  if (line.kind !== "line" || arc.kind !== "arc")
    throw new Error("Two curved profile segments meet here. Edit the generating sketch.");
  const d = difference(line.b, line.a),
    len = Math.hypot(...d);
  const u: Vec2 = [d[0] / len, d[1] / len];
  const t = dot(difference(arc.center, line.a), u);
  const foot: Vec2 = [line.a[0] + t * u[0], line.a[1] + t * u[1]];
  const h2 = arc.radius ** 2 - dot(difference(foot, arc.center), difference(foot, arc.center));
  if (h2 < -tolerance)
    throw new Error("The moved profile no longer meets its neighbour. Reduce the distance.");
  const h = Math.sqrt(Math.max(0, h2));
  const branch = dot(difference(old, foot), u) < 0 ? -h : h;
  return [foot[0] + branch * u[0], foot[1] + branch * u[1]];
}

export function trim(s: ProfileSegment, a: Vec2, b: Vec2): ProfileSegment {
  if (s.kind === "line") {
    if (dot(difference(b, a), difference(s.b, s.a)) <= tolerance)
      throw new Error("The offset would collapse a neighbouring wall. Reduce the distance.");
    return { kind: "line", a, b };
  }
  const arc = { ...s, start: a, end: b };
  const { from, sweep } = arcSweep(arc);
  if (Math.sign(sweep) !== Math.sign(arcSweep(s).sweep) || Math.abs(sweep) < tolerance)
    throw new Error("The offset would cross the end of a curved wall. Reduce the distance.");
  return { ...arc, mid: radialPoint(arc, from + sweep / 2) };
}

export function sampleSegment(s: ProfileSegment): Vec2[] {
  if (s.kind === "line") return [s.a];
  const { from, sweep } = arcSweep(s);
  const n = Math.max(4, Math.ceil(Math.abs(sweep) / (Math.PI / 36)));
  return Array.from({ length: n }, (_, i) => radialPoint(s, from + (sweep * i) / n));
}
