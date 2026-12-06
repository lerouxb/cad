import { expect, it } from "vitest";
import { measureBoltCircle, type CircularRim } from "./boltCircle";

it("requires distinct, coplanar rims with concyclic centres", () => {
  const rim = (x: number, y: number, z = 0): CircularRim => ({ center: [x,y,z], normal: [0,0,1] });
  const three = [rim(2,0), rim(0,2), rim(-2,0)];
  expect(measureBoltCircle(three)?.diameter).toBe(4);
  expect(measureBoltCircle([...three, rim(0,2)])).toBeUndefined();
  expect(measureBoltCircle([...three, rim(0,-1)])).toBeUndefined();
  expect(measureBoltCircle([...three, rim(0,-2,1)])).toBeUndefined();
  expect(measureBoltCircle([...three, { center: [0,-2,0], normal: [1,0,0] }])).toBeUndefined();
  expect(measureBoltCircle([rim(1,0),rim(2,0),rim(3,0)])).toBeUndefined();
});
