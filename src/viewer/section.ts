import { type Plane, Vector3 } from "three";
import type { BodyMesh } from "../core/kernel/protocol";

type Point = { x: number; y: number };
type Segment = { low: Point; high: Point };

/** Tessellated section for display only. Sweep each body's contours separately so
 * holes stay empty and two fitted parts can share the same cutting plane. */
export function sectionGeometry(mesh: Pick<BodyMesh, "bodyRanges" | "positions" | "indices">, plane: Plane) {
  const n = plane.normal, origin = plane.coplanarPoint(new Vector3());
  const u = new Vector3().crossVectors(n, Math.abs(n.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)).normalize().applyAxisAngle(n, Math.PI / 4);
  const v = new Vector3().crossVectors(n, u);
  // Slider movement touches every triangle. Classify shared vertices once and
  // allocate intersection points only on triangles the plane actually cuts.
  const distances = new Float64Array(mesh.positions.length / 3);
  for (let j = 0; j < distances.length; j++) {
    distances[j] = n.x * mesh.positions[3 * j]! + n.y * mesh.positions[3 * j + 1]! + n.z * mesh.positions[3 * j + 2]! + plane.constant;
  }
  const vertex = (index: number) => new Vector3().fromArray(mesh.positions, index * 3);
  const flatten = (p: Vector3): Point => ({ x: p.dot(u), y: p.dot(v) });
  const result = [];
  for (const range of mesh.bodyRanges ?? [{ id: "", start: 0, count: mesh.indices.length }]) {
    const edges: Segment[] = [], lines: number[] = [], fill: number[] = [];
    // Move the overlay just inside the retained half to tolerate GPU rounding.
    const put = (out: number[], x: number, y: number) => {
      for (const axis of ["x", "y", "z"] as const) out.push(origin[axis] + x * u[axis] + y * v[axis] + 0.0001 * n[axis]);
    };
    for (let i = range.start; i < range.start + range.count; i += 3) {
      const aIndex = mesh.indices[i]!, bIndex = mesh.indices[i + 1]!, cIndex = mesh.indices[i + 2]!;
      const da = distances[aIndex]!, db = distances[bIndex]!, dc = distances[cIndex]!;
      if ((da < 0) === (db < 0) && (db < 0) === (dc < 0)) continue;
      const corners = [vertex(aIndex), vertex(bIndex), vertex(cIndex)];
      const d = [da, db, dc];
      const cut: Point[] = [];
      for (let j = 0; j < 3; j++) {
        const k = (j + 1) % 3;
        if ((d[j]! < 0) === (d[k]! < 0)) continue;
        cut.push(flatten(corners[j]!.clone().lerp(corners[k]!, d[j]! / (d[j]! - d[k]!))));
      }
      if (cut.length !== 2) continue;
      const [a, b] = cut as [Point, Point];
      put(lines, a.x, a.y); put(lines, b.x, b.y);
      if (Math.abs(a.y - b.y) > 1e-8) edges.push(a.y < b.y ? { low: a, high: b } : { low: b, high: a });
    }
    const levels = [...new Set(edges.flatMap(e => [e.low.y, e.high.y]))].sort((a, b) => a - b);
    edges.sort((a, b) => a.low.y - b.low.y);
    const xAt = (e: Segment, y: number) => e.low.x + (e.high.x - e.low.x) * (y - e.low.y) / (e.high.y - e.low.y);
    let next = 0, active: Segment[] = [];
    const spacing = Math.max(0.5, ((levels.at(-1) ?? 0) - (levels[0] ?? 0)) / 40);
    for (let i = 1; i < levels.length; i++) {
      const lo = levels[i - 1]!, hi = levels[i]!, mid = (lo + hi) / 2;
      if (hi - lo < 1e-8) continue;
      while (next < edges.length && edges[next]!.low.y <= mid) active.push(edges[next++]!);
      active = active.filter(e => e.high.y > mid).sort((a, b) => xAt(a, mid) - xAt(b, mid));
      for (let j = 0; j + 1 < active.length; j += 2) {
        const left = active[j]!, right = active[j + 1]!;
        const a = xAt(left, lo), b = xAt(right, lo), c = xAt(left, hi), d = xAt(right, hi);
        put(fill, a, lo); put(fill, b, lo); put(fill, d, hi);
        put(fill, a, lo); put(fill, d, hi); put(fill, c, hi);
        for (let h = Math.ceil(lo / spacing) * spacing; h < hi; h += spacing) {
          put(lines, xAt(left, h), h); put(lines, xAt(right, h), h);
        }
      }
    }
    if (fill.length) result.push({ id: range.id, fill, lines });
  }
  return result;
}

/** Clip a convex polygon (or one edge) to the same half-space as the renderer. */
export function clipPolygon(points: Vector3[], plane: Plane): Vector3[] {
  const result: Vector3[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!;
    const da = plane.distanceToPoint(a), db = plane.distanceToPoint(b);
    if (da >= 0) result.push(a);
    if ((da < 0) !== (db < 0)) result.push(a.clone().lerp(b, da / (da - db)));
  }
  return result;
}
