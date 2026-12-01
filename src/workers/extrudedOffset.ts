import type { ProfileLoop, ProfileSegment, Vec2, Vec3 } from "../core/types";
import type { ExtrudeParams } from "../core/kernel/protocol";
import { signedArea } from "../core/sketch/geometry";
import {
  arcSweep,
  cross,
  difference,
  dot,
  end,
  joinPoint,
  sampleSegment,
  start,
  trim,
} from "./profileSegments";

type Arc = Extract<ProfileSegment, { kind: "arc" }>;
type Line = Extract<ProfileSegment, { kind: "line" }>;
const eps = 1e-6;
const zero: Vec2 = [0, 0];
const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
const scale = (v: Vec2, k: number): Vec2 => [v[0] * k, v[1] * k];
const unit = (v: Vec2) => scale(v, 1 / Math.hypot(...v));

export function sectionPoint(frame: ExtrudeParams["frame"], p: Vec3): Vec2 {
  if (!frame) return [p[0], p[1]];
  const component = (axis: Vec3) => axis.reduce((v, n, i) => v + n * (p[i]! - frame.origin[i]!), 0);
  return [component(frame.xAxis), component(frame.yAxis)];
}

/** A side wall projects onto its generating segment, even when a later cut trims its depth. */
export function onSegment(s: ProfileSegment, p: Vec2) {
  if (s.kind === "line") {
    const v = difference(s.b, s.a),
      d = difference(p, s.a),
      length = Math.hypot(...v);
    return (
      Math.abs(cross(v, d)) < eps * length &&
      dot(d, v) >= -eps * length &&
      dot(d, v) <= (length + eps) * length
    );
  }
  const v = difference(p, s.center);
  if (Math.abs(Math.hypot(...v) - s.radius) > eps) return false;
  const { from, sweep } = arcSweep(s);
  const a = (Math.sign(sweep) * (Math.atan2(v[1], v[0]) - from) + 4 * Math.PI) % (2 * Math.PI);
  return a <= Math.abs(sweep) + eps / s.radius || (2 * Math.PI - a) * s.radius < eps;
}

function wallContact(arc: Arc, line: Line, p: Vec2) {
  const radial = unit(difference(p, arc.center));
  const direction = unit(difference(line.b, line.a));
  const normal: Vec2 = [direction[1], -direction[0]];
  return { normal, radialProjection: dot(normal, radial) };
}

function resizeArc(arc: Arc, shift: Vec2, dr: number): Arc {
  const radius = arc.radius + dr;
  if (radius <= eps)
    throw new Error("The offset would collapse a curved wall. Reduce the distance.");
  const center = add(arc.center, shift);
  const move = (p: Vec2) => add(center, scale(difference(p, arc.center), radius / arc.radius));
  return { ...arc, radius, center, start: move(arc.start), end: move(arc.end), mid: move(arc.mid) };
}

/** Keep the radius between angled walls. Between parallel walls solve for the
 * new radius and centre together, preserving the original contact angles. */
function fitArc(
  arc: Arc,
  contacts: { normal: Vec2; radialProjection: number; delta: number }[],
): Arc {
  const [a, b] = contacts;
  if (!a) return arc;
  if (!b) return resizeArc(arc, scale(a.normal, a.delta), 0);
  const det = cross(a.normal, b.normal);
  if (Math.abs(det) > eps)
    return resizeArc(
      arc,
      [
        (a.delta * b.normal[1] - b.delta * a.normal[1]) / det,
        (a.normal[0] * b.delta - b.normal[0] * a.delta) / det,
      ],
      0,
    );
  // n·centreShift + k·radiusChange = wallShift at each original contact.
  const sign = Math.sign(dot(a.normal, b.normal));
  const denominator = b.radialProjection - sign * a.radialProjection;
  if (Math.abs(denominator) < eps)
    throw new Error("The curved wall cannot keep both junctions. Edit the source sketch.");
  const dr = (b.delta - sign * a.delta) / denominator;
  return resizeArc(arc, scale(a.normal, a.delta - a.radialProjection * dr), dr);
}

export function offsetSectionWall(
  loop: Extract<ProfileLoop, { kind: "path" }>,
  index: number,
  distance: number,
) {
  const src = loop.segments,
    count = src.length;
  const prev = (i: number) => (i + count - 1) % count,
    next = (i: number) => (i + 1) % count;
  if (count < 3) return;
  const shifts = new Map<number, Vec2>();
  const selected = src[index]!;
  const out = Math.sign(signedArea(loop.points)) * distance;
  const moved = [...src];
  if (selected.kind === "line") {
    const v = unit(difference(selected.b, selected.a));
    shifts.set(index, scale([v[1], -v[0]], out));
    if (![prev(index), next(index)].some((i) => src[i]!.kind === "arc")) return;
  } else {
    const dr = Math.sign(arcSweep(selected).sweep) * out;
    moved[index] = resizeArc(selected, zero, dr);
    for (const [j, p] of [
      [prev(index), selected.start],
      [next(index), selected.end],
    ] as const) {
      const line = src[j]!;
      if (line.kind !== "line") continue;
      const { normal, radialProjection } = wallContact(selected, line, p);
      shifts.set(j, scale(normal, dr * radialProjection));
    }
    if (!shifts.size) return;
  }
  for (const [i, v] of shifts) {
    const line = src[i] as Line;
    moved[i] = { kind: "line", a: add(line.a, v), b: add(line.b, v) };
  }
  for (const [i, arc] of src.entries()) {
    if (arc.kind !== "arc" || i === index) continue;
    const contacts = [];
    for (const [j, p] of [
      [prev(i), arc.start],
      [next(i), arc.end],
    ] as const) {
      const line = src[j]!;
      if (line.kind !== "line") continue;
      const contact = wallContact(arc, line, p);
      contacts.push({ ...contact, delta: dot(contact.normal, shifts.get(j) ?? zero) });
    }
    if (contacts.some((c) => Math.abs(c.delta) > eps)) moved[i] = fitArc(arc, contacts);
  }
  const junctions = moved.map((b, i) => {
    const j = prev(i),
      a = moved[j]!,
      p = start(src[i]!);
    if (a === src[j] && b === src[i]) return p;
    // Refitting preserves the contact angle, so the exact arc endpoint also lies
    // on the continuing line. Avoid intersecting a line with a tangent double root.
    if (a.kind === "arc" && b.kind === "line") return a.end;
    if (a.kind === "line" && b.kind === "arc") return b.start;
    return joinPoint(a, b, p);
  });
  const segments = moved.map((s, i) => {
    const a = junctions[i]!,
      b = junctions[next(i)]!;
    if (
      s === src[i] &&
      Math.hypot(...difference(a, start(s))) < eps &&
      Math.hypot(...difference(b, end(s))) < eps
    )
      return s;
    return trim(s, a, b);
  });
  return { kind: "path" as const, segments, points: segments.flatMap(sampleSegment) };
}
