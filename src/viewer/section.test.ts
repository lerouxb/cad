import { sketchBodyReference } from "./sketchBodyReference";
import type { PlaneFrame } from "../core/types";
import { expect, it } from "vitest";
import { ExtrudeGeometry, Path, Plane, Shape, Vector3 } from "three";
import { sectionGeometry } from "./section";

it("hatches a cut through the material while leaving the through-hole open on either side", () => {
  const ring = new Shape();
  const hole = new Path();
  for (const [path, size] of [[ring, 5], [hole, 2]] as const) {
    path.moveTo(-size, -size); path.lineTo(size, -size); path.lineTo(size, size); path.lineTo(-size, size); path.closePath();
  }
  ring.holes.push(hole);
  const extrusion = new ExtrudeGeometry(ring, { bevelEnabled: false, depth: 1 });
  const vertices = extrusion.getAttribute("position");
  const mesh = { positions: new Float32Array(vertices.array), indices: Uint32Array.from({ length: vertices.count }, (_, i) => i) };
  extrusion.dispose();
  for (const sign of [-1, 1]) {
    const [cap] = sectionGeometry(mesh, new Plane(new Vector3(0, 0, sign), -0.5 * sign));
    let area = 0;
    for (let i = 0; i < cap!.fill.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map(k => new Vector3().fromArray(cap!.fill, i + k)) as [Vector3, Vector3, Vector3];
      area += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    expect(area).toBeCloseTo(84, 5);
    for (let i = 0; i < cap!.lines.length; i += 6) {
      const a = new Vector3().fromArray(cap!.lines, i), b = new Vector3().fromArray(cap!.lines, i + 3);
      a.lerp(b, 0.5);
      expect(Math.max(Math.abs(a.x), Math.abs(a.y))).toBeGreaterThanOrEqual(2 - 1e-6);
    }
  }
});

it("clips sketch references in the support frame and keeps projection unchanged with Slice off", () => {
  const mesh = { positions: new Float32Array(), indices: new Uint32Array(),
    edgePositions: new Float32Array([0,2,1, 4,6,1, 3,1,0, 3,9,0, 1,3,7, 1,4,8]) };
  // Looking along world X, local sketch X and Y are world Y and Z.
  const frame: PlaneFrame = { origin: [2,0,0], normal: [1,0,0], xAxis: [0,1,0], yAxis: [0,0,1] };
  expect(sketchBodyReference(mesh, frame, true).edges).toEqual([[2,1,4,1], [3,7,4,8]]);
  expect(sketchBodyReference(mesh, frame, false).edges).toEqual([[2,1,6,1], [1,0,9,0], [3,7,4,8]]);
});
