import { describe, expect, it } from "vitest";
import { Euler, Quaternion, Vector3 } from "three";
import { orbitRotation } from "./navigation";

describe("model orbit", () => {
  const box = { left: 0, top: 0, width: 200, height: 200 } as DOMRect;
  it("keeps the heading through the top pole without locking to a world plane", () => {
    const top = new Quaternion().setFromEuler(new Euler(0, 0, 0.53));
    const before = orbitRotation(top, "upright", { x: 100, y: 100 }, { x: 100, y: 98 }, box, 3.3);
    const after = orbitRotation(before, "upright", { x: 100, y: 98 }, { x: 100, y: 103 }, box, 3.3);
    expect(after.angleTo(before)).toBeCloseTo((5 * 3.3) / 200, 6);
    expect(
      new Vector3(1, 0, 0)
        .applyQuaternion(after)
        .distanceTo(new Vector3(1, 0, 0).applyQuaternion(top)),
    ).toBeLessThan(1e-8);
  });
  it("allows a rim drag to roll the free camera around its sightline", () => {
    const q = orbitRotation(
      new Quaternion(),
      "free",
      { x: 200, y: 100 },
      { x: 100, y: 0 },
      box,
      3.3,
    );
    expect(new Vector3(0, 0, 1).applyQuaternion(q).z).toBeCloseTo(1);
    expect(Math.abs(new Vector3(0, 1, 0).applyQuaternion(q).x)).toBeCloseTo(1);
  });
});
