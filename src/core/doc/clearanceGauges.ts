import { addCircle, addPolyline, addRectangle, emptySketch } from "../sketch/create";
import { regionsFromSketch } from "../sketch/loops";
import type { Sketch } from "../sketch/types";
import { createDocument, createExtrudeFeature, createSketchFeature } from "./create";
import type { TopoHint } from "../kernel/protocol";
import type { Vec2 } from "../types";
import type { Doc } from "./types";

/** Five trial fits in one plate. The inserts share a seating plane at Z = 2 mm. */
export function clearanceGauges(): Doc {
  const rect = (x: number) => addRectangle(emptySketch(), [x - 6, -4], [x + 6, 4]);
  const disc = (x: number, radius: number) => addCircle(emptySketch(), { point: [x, 0] }, radius);
  const plate = createDocument(addRectangle(emptySketch(), [-40, -10], [60, 10]), { extrudeId: "plate", height: 5, name: "Enclosure clearance gauges" });
  plate.id = "doc-enclosure-clearances";
  for (const step of plate.features) {
    if (step.type === "sketch") step.hidden = true;
    if (step.type === "extrude") step.bodyName = "Gauge plate";
  }
  function seat(id: string, label: string, sketch: Sketch, editTool?: Doc["features"][number]) {
    const section = createSketchFeature(sketch, { name: label + " outline" });
    section.hidden = true;
    const insert = createExtrudeFeature(section.id, { id, name: label, height: 4 });
    plate.features.push(section, { ...insert, bodyName: label, bodyHidden: true, startOffset: 2,
      regions: regionsFromSketch(sketch).filter(r => r.kind === "material").map(r => r.id) },
      ...(editTool ? [editTool] : []),
      { type: "combine", id: id + "-seat", name: label + " pocket", targetBodyId: "plate", toolBodyId: id, operation: "cut", keepTool: true });
  }
  function relieve(id: string, distance: number, walls: [number, Omit<TopoHint, "entityType">][]) {
    plate.features.push({
      type: "offset", id: id + "-clearance", name: id.toUpperCase() + " allowance", distance: -distance,
      faces: walls.map(([role, hint]) => ({
        source: id + "-seat", kind: "face", role: JSON.stringify([id, "extrude:face_" + role]),
        hint: { entityType: "face", ...hint },
      })),
    });
  }
  seat("pcb", "PCB", rect(-30));
  relieve("pcb", 0.25, [
    [0, { surfaceType: "PLANE", centroid: [-30, -4, 3.5], normal: [0, 1, 0] }],
    [1, { surfaceType: "PLANE", centroid: [-24, 0, 3.5], normal: [-1, 0, 0] }],
    [2, { surfaceType: "PLANE", centroid: [-30, 4, 3.5], normal: [0, -1, 0] }],
    [3, { surfaceType: "PLANE", centroid: [-36, 0, 3.5], normal: [1, 0, 0] }],
  ]);
  seat("glass", "Glass", disc(-10, 6));
  relieve("glass", 0.2, [[0, { surfaceType: "CYLINDRE", centroid: [-10, 0, 3.5], radius: 6, radialSign: -1 }]]);
  seat("gasket", "Gasket", addCircle(disc(10, 5), { point: [10, 0] }, 4));
  relieve("gasket", 0.15, [[0, { surfaceType: "CYLINDRE", centroid: [10, 0, 3.5], radius: 5, radialSign: -1 }]]);
  seat("battery", "Battery", rect(30));
  relieve("battery", 0.5, [
    [1, { surfaceType: "PLANE", centroid: [36, 0, 3.5], normal: [-1, 0, 0] }],
    [4, { surfaceType: "PLANE", centroid: [30, 0, 2], normal: [0, 0, 1] }],
  ]);

  const corners: Vec2[] = [[46, -5], [54, -5], [56, -3], [56, 3], [54, 5], [46, 5], [44, 3], [44, -3]];
  const gasket = addPolyline(emptySketch(), corners.map(point => ({ point })), true);
  seat("seal", "Clipped gasket", gasket, {
    type: "offset", id: "seal-allowance", name: "Inset gasket perimeter", distance: -0.15,
    faces: corners.map(([x, y], i) => {
      const [x2, y2] = corners[(i + 1) % corners.length]!;
      const length = Math.hypot(x2 - x, y2 - y);
      return { source: "seal", kind: "face", role: "extrude:face_" + i,
        hint: { entityType: "face", surfaceType: "PLANE", centroid: [(x + x2) / 2, (y + y2) / 2, 4],
          normal: [(y2 - y) / length, (x - x2) / length, 0] } };
    }),
  });
  return plate;
}
