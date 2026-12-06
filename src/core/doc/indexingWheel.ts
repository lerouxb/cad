import type { EdgeRef, TopoRef } from "../kernel/protocol";
import { addArc, addCircle, addPolyline, addRectangle, emptySketch } from "../sketch/create";
import { regionsFromSketch } from "../sketch/loops";
import type { Sketch } from "../sketch/types";
import { createDatumPlaneFeature, createExtrudeFeature, createRevolveFeature, createSketchFeature } from "./create";
import { frameFromHint } from "./support";
import { CURRENT_SCHEMA_VERSION, type Doc, type PlaneRef } from "./types";

function profile(id: string, name: string, sketch: Sketch, support?: PlaneRef) {
  return { ...createSketchFeature(sketch, { id, name, support }), hidden: true };
}

function material(sketch: Sketch) {
  return regionsFromSketch(sketch).filter(region => region.kind === "material").map(region => region.id);
}

export function indexingWheel(): Doc {
  // One quadrant is open along the entire spindle. Its two radial faces meet
  // on a real, selectable edge at (12, 0), the centre of rotation.
  const sides = addPolyline(emptySketch(), [{ point: [17, 0] }, { point: [12, 0] }, { point: [12, 5] }], false);
  const shaft = profile("spindle-outline", "Three-quarter spindle", addArc(sides, { point: [12, 5] }, { point: [17, 0] }, [7, 0]));
  const spindle = createExtrudeFeature(shaft.id, { id: "spindle", name: "Cutaway spindle", height: 14 });
  const radialFace: TopoRef = { kind: "face", source: spindle.id, role: "extrude:face_0",
    hint: { entityType: "face", surfaceType: "PLANE", centroid: [14.5, 0, 7], normal: [0, 1, 0], area: 70 } };
  const otherFace: TopoRef = { kind: "face", source: spindle.id, role: "extrude:face_1",
    hint: { entityType: "face", surfaceType: "PLANE", centroid: [12, 2.5, 7], normal: [1, 0, 0], area: 70 } };
  const centreEdge: EdgeRef = { kind: "edge", faces: [radialFace, otherFace],
    hint: { entityType: "edge", midpoint: [12, 0, 7], length: 14 } };
  const frame = frameFromHint(radialFace.hint)!;
  const section = createDatumPlaneFeature({ kind: "offset", base: { kind: "face", ref: radialFace, frame }, distance: 0 },
    frame, { id: "section", name: "Spindle section", hidden: true });
  const washer = profile("washer-section", "Washer section", addRectangle(emptySketch(), [17.2, 0], [22, 2]), { kind: "world", plane: "XZ" });
  // Local X increases to the right of the radial face. Local Y points down from z = 7.
  const wheel = profile("wheel-section", "Wheel section", addRectangle(emptySketch(), [2.7, 0], [17.5, 4]),
    { kind: "datum", featureId: section.id, label: section.name, frame });
  const circle = (radius: number) => addCircle(emptySketch(), { point: [27, 0] }, radius);
  const bore = profile("bore", "Index bore", circle(2));
  const pin = profile("pin-outline", "Dowel section", circle(1.8));
  const spindleAxis = "spindle-axis";
  const circular = { datumAxisId: spindleAxis, pivot: [0, 0, 0] as [number, number, number], sweep: 360 };
  return {
    id: "doc-cutaway-indexing-wheel", name: "Cutaway indexing wheel", schemaVersion: CURRENT_SCHEMA_VERSION,
    sections: [{ name: "Dowel and empty bore", planeLabel: section.name, frame, offset: 0, flip: false }],
    features: [
      shaft, { ...spindle, regions: material(shaft.sketch), bodyName: "Spindle" },
      { type: "datumAxis", id: spindleAxis, name: "Spindle axis", targetBodyId: spindle.id, edge: centreEdge, hidden: true },
      section, washer,
      { ...createRevolveFeature(washer.id, { id: "washer", name: "Turn thrust washer",
        axis: { kind: "edge", bodyId: spindle.id, edge: centreEdge } }), regions: material(washer.sketch), bodyName: "Thrust washer" },
      wheel, { ...createRevolveFeature(wheel.id, { id: "wheel", name: "Turn index wheel", axis: { kind: "datum", featureId: spindleAxis } }),
        regions: material(wheel.sketch), bodyName: "Wheel", appearance: { material: "metal", color: "#b89154", finish: "satin" } },
      bore, { ...createExtrudeFeature(bore.id, { id: "first-bore", name: "Drill one bore" }),
        regions: material(bore.sketch), operation: "cut", targetBodyId: "wheel", end: "throughAll" },
      { type: "pattern", id: "bore-circle", name: "Six index bores", targetBodyId: "wheel", cutFeatureId: "first-bore",
        axis: "Z", pitch: 0, count: 6, circular },
      pin, { ...createExtrudeFeature(pin.id, { id: "pin", name: "Fit one dowel", height: 7 }), startOffset: 3,
        regions: material(pin.sketch), bodyName: "Dowel" },
      { type: "pattern", id: "dowel-circle", name: "Three locating dowels", targetBodyId: "pin", axis: "Z", pitch: 0, count: 3, circular },
    ],
  };
}
