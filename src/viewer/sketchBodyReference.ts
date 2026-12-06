import { Plane, Vector3 } from "three";
import type { BodyMesh } from "../core/kernel/protocol";
import type { PlaneFrame } from "../core/types";
import { sectionGeometry } from "./section";

/** Draw the visible history prefix in sketch coordinates. Slice retains the side behind the paper. */
export function sketchBodyReference(mesh: Pick<BodyMesh, "edgePositions" | "bodyRanges" | "positions" | "indices">, frame: PlaneFrame, slice: boolean) {
  const origin = new Vector3(...frame.origin);
  const u = new Vector3(...frame.xAxis);
  const v = new Vector3(...frame.yAxis);
  const plane = new Plane().setFromNormalAndCoplanarPoint(new Vector3(...frame.normal), origin);
  const a = new Vector3(), b = new Vector3();
  const edges: [number, number, number, number][] = [];
  const positions = mesh.edgePositions;
  for (let i = 0; i + 5 < positions.length; i += 6) {
    a.fromArray(positions, i);
    b.fromArray(positions, i + 3);
    if (slice) {
      const da = plane.distanceToPoint(a), db = plane.distanceToPoint(b);
      if (da > 1e-7 && db > 1e-7) continue;
      if (da > 1e-7) a.lerp(b, Math.min(1, da / (da - db)));
      else if (db > 1e-7) b.lerp(a, Math.min(1, db / (db - da)));
    }
    a.sub(origin); b.sub(origin);
    edges.push([a.dot(u), a.dot(v), b.dot(u), b.dot(v)]);
  }
  const segments: string[] = [];
  if (slice) {
    for (const { lines } of sectionGeometry(mesh, plane)) {
      for (let i = 0; i < lines.length; i += 6) {
        a.fromArray(lines, i).sub(origin);
        b.fromArray(lines, i + 3).sub(origin);
        segments.push(`M${a.dot(u)} ${a.dot(v)}L${b.dot(u)} ${b.dot(v)}`);
      }
    }
  }
  return { edges, section: segments.join(" ") };
}
