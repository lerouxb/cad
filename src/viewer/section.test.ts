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
