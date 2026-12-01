import type { GeometricHint } from "brepjs";
import type { RevolveParams } from "../core/kernel/protocol";
import { signedArea } from "../core/sketch/geometry";
import type { ProfileSegment, Vec2, Vec3 } from "../core/types";

import { difference, cross, dot, tolerance, arcSweep, radialPoint, joinPoint, start, end, trim, sampleSegment } from "./profileSegments";

/** Integrate circumference along the meridian to identify a complete face
 * by its area and axial centroid. A trimmed patch has different moments.
 * Quadrature is only used for identification. The solid uses exact arcs. */
function turnedSurface(params: RevolveParams, segment: ProfileSegment) {
  const { at, direction } = params.axis;
  const length = Math.hypot(...direction);
  const axis: Vec2 = [direction[0] / length, direction[1] / length];
  let area: number, z: number, types: string[];
  if (segment.kind === "line") {
    const a = difference(segment.a, at),
      b = difference(segment.b, at);
    const r1 = Math.abs(cross(a, axis)),
      r2 = Math.abs(cross(b, axis));
    area = Math.PI * (r1 + r2) * Math.hypot(...difference(b, a));
    if (area < tolerance) return;
    const t = (r1 + 2 * r2) / (3 * (r1 + r2));
    z = (1 - t) * dot(a, axis) + t * dot(b, axis);
    types = [
      Math.abs(dot(difference(b, a), axis)) < tolerance
        ? "PLANE"
        : Math.abs(r1 - r2) < tolerance
          ? "CYL"
          : "CONE",
    ];
  } else {
    const { from, sweep } = arcSweep(segment);
    let sum = 0,
      moment = 0;
    const n = 96;
    for (let i = 0; i <= n; i++) {
      const p = difference(radialPoint(segment, from + (sweep * i) / n), at);
      const weight = i === 0 || i === n ? 1 : i % 2 === 0 ? 2 : 4;
      const mass = weight * Math.abs(cross(p, axis));
      sum += mass;
      moment += mass * dot(p, axis);
    }
    area = (2 * Math.PI * segment.radius * Math.abs(sweep) * sum) / (3 * n);
    z = moment / sum;
    types = ["TOR", "SPHER", "REVOLUTION"];
  }
  const x = at[0] + z * axis[0],
    y = at[1] + z * axis[1];
  const f = params.frame;
  const coord = (i: 0 | 1 | 2) => f!.origin[i] + x * f!.xAxis[i] + y * f!.yAxis[i];
  const center: Vec3 = f ? [coord(0), coord(1), coord(2)] : [x, y, 0];
  return (hint: GeometricHint) =>
    types.some((type) => String(hint.surfaceType).startsWith(type)) &&
    Math.abs((hint.area ?? 0) - area) <= tolerance * Math.max(1, area) &&
    !!hint.centroid &&
    Math.hypot(...center.map((v, i) => v - hint.centroid![i]!)) <= tolerance;
}

export function offsetTurnedSection(params: RevolveParams, face: GeometricHint, distance: number) {
  const region = params.regions[0];
  if (
    params.angle !== 360 ||
    params.regions.length !== 1 ||
    !region ||
    region.holes.length ||
    region.outer.kind === "circle"
  )
    return;
  const loop = region.outer;
  const segments: ProfileSegment[] =
    loop.kind === "path"
      ? [...loop.segments]
      : loop.points.map((a, i) => ({
          kind: "line",
          a,
          b: loop.points[(i + 1) % loop.points.length]!,
        }));
  const matches = segments.flatMap((s, i) => (turnedSurface(params, s)?.(face) ? [i] : []));
  if (matches.length !== 1) return;
  const i = matches[0]!,
    prev = (i + segments.length - 1) % segments.length,
    next = (i + 1) % segments.length;
  const source = segments[i]!,
    left = segments[prev]!,
    right = segments[next]!;
  const outward = Math.sign(signedArea(loop.points)) * distance;
  let shifted: ProfileSegment;
  if (source.kind === "line") {
    const d = difference(source.b, source.a),
      scale = outward / Math.hypot(...d);
    const translate = (p: Vec2): Vec2 => [p[0] + scale * d[1], p[1] - scale * d[0]];
    shifted = { kind: "line", a: translate(source.a), b: translate(source.b) };
  } else {
    const { from, sweep } = arcSweep(source);
    const arc = { ...source, radius: source.radius + outward * Math.sign(sweep) };
    if (arc.radius <= tolerance)
      throw new Error("The offset would collapse the profile arc. Reduce the distance.");
    shifted = {
      ...arc,
      start: radialPoint(arc, from),
      end: radialPoint(arc, from + sweep),
      mid: radialPoint(arc, from + sweep / 2),
    };
  }
  const a = joinPoint(shifted, left, start(source)),
    b = joinPoint(shifted, right, end(source));
  const moved = trim(shifted, a, b);
  if (prev === next) {
    segments[prev] = trim(left, b, a);
  } else {
    segments[prev] = trim(left, start(left), a);
    segments[next] = trim(right, b, end(right));
  }
  segments[i] = moved;
  const points = segments.flatMap(sampleSegment);
  const radial = (p: Vec2) => cross(difference(p, params.axis.at), params.axis.direction);
  const side = Math.sign(loop.points.map(radial).find((r) => Math.abs(r) > tolerance) ?? 0);
  if (points.some((p) => side * radial(p) < -tolerance))
    throw new Error("The offset crosses the revolve axis. Reduce the distance.");
  const matchesResult = turnedSurface(params, moved);
  if (!matchesResult) throw new Error("The offset would remove this face. Reduce the distance.");
  return {
    params: {
      ...params,
      regions: [{ ...region, outer: { kind: "path" as const, segments, points } }],
    },
    matchesResult,
  };
}
