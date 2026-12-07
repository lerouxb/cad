// Run with node scripts/trial-selected-offsets.mjs. Dimensions match Enclosure clearance gauges.
import assert from "node:assert/strict";
import process from "node:process";
import { OcctKernel } from "occt-wasm";

const kernel = await OcctKernel.init();
const hashLimit = 2147483647;
const point = (x, y, z) => ({ x, y, z });
function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `Expected ${expected}, measured ${actual}`);
}

function offsetAndFollow(solid, walls, distance) {
  const inputs = kernel.subShapeHashes(solid, "face", hashLimit);
  const history = kernel.offsetFacesWithHistory(solid, walls, distance, 1e-6, inputs, hashLimit);
  assert.ok(kernel.isValid(history.result));
  assert.equal(kernel.subShapeCount(history.result, "solid"), 1);
  const successors = new Map();
  for (let cursor = 0; cursor < history.generated.length;) {
    const source = history.generated[cursor++];
    const count = history.generated[cursor++];
    successors.set(source, history.generated.slice(cursor, cursor + count));
    cursor += count;
  }
  const faces = kernel.getSubShapes(history.result, "face");
  const followed = walls.map(wall => {
    const hashes = successors.get(kernel.hashCode(wall, hashLimit));
    const matches = faces.filter(face => hashes?.includes(kernel.hashCode(face, hashLimit)));
    assert.equal(matches.length, 1, "Each selected face must have one successor on the result");
    return matches[0];
  });
  return { solid: history.result, followed };
}

try {
  const plate = kernel.makeBoxFromCorners(point(-40, -10, 0), point(60, 10, 5));
  const glass = kernel.translate(kernel.makeCylinder(6, 4), -10, 0, 2);
  const seat = kernel.cut(plate, glass);
  const boreWalls = kernel.getSubShapes(seat, "face").filter(f => kernel.surfaceType(f) === "cylinder");
  assert.equal(boreWalls.length, 1);
  const bore = offsetAndFollow(seat, boreWalls, -0.2);
  close(kernel.surfaceData(bore.followed[0]).radius, 6.2);
  close(kernel.getVolume(seat) - kernel.getVolume(bore.solid), Math.PI * (6.2 ** 2 - 6 ** 2) * 3);
  const nextBore = offsetAndFollow(bore.solid, bore.followed, -0.05);
  close(kernel.surfaceData(nextBore.followed[0]).radius, 6.25);

  const corners = [[46, -5], [54, -5], [56, -3], [56, 3], [54, 5], [46, 5], [44, 3], [44, -3]];
  const edges = corners.map(([x, y], i) =>
    kernel.makeLineEdge(point(x, y, 2), point(...corners[(i + 1) % corners.length], 2)));
  const gasket = kernel.extrude(kernel.makeFace(kernel.makeWire(edges)), 0, 0, 4);
  const walls = kernel.getSubShapes(gasket, "face").filter(f => Math.abs(kernel.getSurfaceCenterOfMass(f).z - 4) < 1e-6);
  assert.equal(walls.length, 8);
  const relieved = offsetAndFollow(gasket, walls, -0.15);
  for (const [i, wall] of walls.entries()) {
    const before = kernel.getSurfaceCenterOfMass(wall);
    const after = kernel.getSurfaceCenterOfMass(relieved.followed[i]);
    const n = kernel.surfaceData(wall).normal;
    const outward = Math.sign((before.x - 50) * n.x + before.y * n.y);
    close(outward * ((after.x - before.x) * n.x + (after.y - before.y) * n.y), -0.15);
  }
  const pocket = kernel.cut(plate, relieved.solid);
  assert.ok(kernel.isValid(pocket));
  close(kernel.getVolume(plate) - kernel.getVolume(pocket), kernel.getVolume(relieved.solid) * 3 / 4);

  const blank = kernel.makeBox(20, 18, 4);
  const uprights = kernel.getSubShapes(blank, "edge").filter(e => Math.abs(kernel.getLinearCenterOfMass(e).z - 2) < 1e-6);
  const rounded = kernel.fillet(blank, uprights, 3);
  const side = kernel.getSubShapes(rounded, "face").find(f => Math.abs(kernel.getSurfaceCenterOfMass(f).x - 20) < 1e-6);
  const singlePick = offsetAndFollow(rounded, [side], -0.15);
  const box = kernel.getBoundingBox(singlePick.solid);
  close(box.xmax, 19.85);
  close(box.xmin, 0.15);
  close(box.ymin, 0.15);
  close(box.ymax, 17.85);
  process.stdout.write("Bore, eight gasket walls, downstream picks and tangent-chain propagation verified.\n");
} finally {
  kernel[Symbol.dispose]();
}
