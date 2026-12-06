import { frameFromNormalAndOrigin } from "../doc/support";
import { circumcenter } from "../sketch/geometry";
import { projectPointToPlane } from "../sketch/projection";
import type { Vec2, Vec3 } from "../types";

export interface CircularRim {
  center: Vec3;
  normal: Vec3;
}

export function measureBoltCircle(rims: readonly CircularRim[]) {
  if (rims.length < 3) return undefined;
  const { center: origin, normal } = rims[0]!;
  // Choose the same traversal direction for rims whose topological orientations differ.
  const dominant = normal.reduce((a, b) => Math.abs(a) > Math.abs(b) ? a : b);
  const frame = frameFromNormalAndOrigin(dominant < 0 ? [-normal[0], -normal[1], -normal[2]] : normal, origin);
  if (!frame) return undefined;
  const points: Vec2[] = [];
  for (const rim of rims) {
    const alignment = rim.normal.reduce((sum, n, i) => sum + n * frame.normal[i]!, 0);
    const height = rim.center.reduce((sum, n, i) => sum + (n - origin[i]!) * frame.normal[i]!, 0);
    if (Math.abs(alignment) < 1 - 1e-8 || Math.abs(height) > 1e-6) return undefined;
    points.push(projectPointToPlane(rim.center, frame));
  }
  // With the first centre at the origin, choose a long chord and largest triangle.
  const b = points.reduce((a, p) => Math.hypot(...a) > Math.hypot(...p) ? a : p);
  const area = (p: Vec2) => Math.abs(b[0] * p[1] - b[1] * p[0]);
  const c = points.reduce((a, p) => area(a) > area(p) ? a : p);
  const center = circumcenter([0, 0], b, c);
  if (!center) return undefined;
  const radius = Math.hypot(...center);
  const angles: number[] = [];
  for (const [x, y] of points) {
    if (Math.abs(Math.hypot(x - center[0], y - center[1]) - radius) > Math.max(1e-6, radius * 1e-8)) return undefined;
    angles.push(Math.atan2(y - center[1], x - center[0]));
  }
  angles.sort((a, b) => a - b);
  const gaps = angles.map((angle, i) => ((angles[i + 1] ?? angles[0]! + 2 * Math.PI) - angle) * 180 / Math.PI);
  if (gaps.some(gap => gap < 1e-7)) return undefined;
  return { diameter: 2 * radius, gaps };
}
