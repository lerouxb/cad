import type { StepPart } from "../kernel/protocol";
import { importedBodyId } from "./bodies";
import { offsetFrame, worldPlaneFrame } from "./support";
import { createDatumPlaneFeature, createExtrudeFeature, createSketchFeature } from "./create";
import { CURRENT_SCHEMA_VERSION, type Doc, type ExtrudeFeature } from "./types";
import { addCircle, addRectangle, emptySketch } from "../sketch/create";
import { regionsFromSketch } from "../sketch/loops";
import type { Sketch } from "../sketch/types";

const boardKey = "/wristle%201:1/wristle_PCB:1/1";
const switchKey = "/wristle%201:1/SW1:1/4";

/** Keep the supplied STEP placement. Dimensions around it are trial dimensions in mm. */
export function wristleEnclosure(source: string, parts: readonly StepPart[]): Doc {
  const doc: Doc = { schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-wristle-fit", name: "Wristle enclosure fit", features: [] };
  const rect = (x0: number, y0: number, x1: number, y1: number) => addRectangle(emptySketch(), [x0, y0], [x1, y1]);
  function pad(id: string, name: string, outline: Sketch, z: number, height: number, options: Partial<ExtrudeFeature>) {
    const sketch = createSketchFeature(outline, { name: name + " profile" });
    sketch.hidden = true;
    const feature = createExtrudeFeature(sketch.id, { id, name, height });
    doc.features.push(sketch, { ...feature, startOffset: z, regions: regionsFromSketch(outline).filter(r => r.kind === "material").map(r => r.id), ...options });
  }
  const blank = () => rect(22, -65.4, 63.5, -23.9);
  const join = { targetBodyId: "case", operation: "join" } as const;
  const cut = { targetBodyId: "case", operation: "cut" } as const;
  pad("case", "Case floor", blank(), -4.5, 1.5, { bodyName: "Case" });
  pad("rim", "Board pocket walls", addRectangle(blank(), [23.98, -63.39], [61.49, -25.88]), -3, 6, join);
  const pcb = importedBodyId("reference", boardKey);
  if (!parts.some(p => p.key === boardKey) || !parts.some(p => p.key === switchKey)) {
    throw new Error("The Wristle STEP is missing its board or SW1 housing.");
  }
  doc.features.push({ id: "reference", type: "stepImport", name: "Populated Wristle PCB", filename: "wristle.step", source,
    parts: parts.map(({ key, name }) => ({ key, name: key === boardKey ? "Wristle PCB" : key === switchKey ? "SW1 housing" : name })) });

  // Four Ø2 mm bores from the board. The supports have matching open bores.
  let posts = emptySketch();
  for (const x of [28.1, 57.362564]) for (const y of [-30, -59.262564]) {
    posts = addCircle(addCircle(posts, { point: [x, y] }, 2.2), { point: [x, y] }, 1);
  }
  pad("posts", "Mounting standoffs", posts, -3, 3, { ...join, end: "toPlane", limit: { kind: "face", bodyId: pcb,
    ref: { kind: "face", source: pcb, role: "stepImport:face_3", hint: { entityType: "face", surfaceType: "PLANE", normal: [0,0,-1], centroid: [42.73,-44.63,0] } } } });
  pad("switch-land", "Switch surround", rect(22.5, -40, 27.5, -34), 0.72, 2.28, join);
  doc.features.push({ id: "switch-fit", type: "combine", name: "Fit SW1 housing", targetBodyId: "case",
    toolBodyId: importedBodyId("reference", switchKey), operation: "cut", keepTool: true });
  pad("access", "Switch access opening", rect(21, -38.715, 26.5, -35.265), 0.745, 1.6, cut);
  pad("lid", "Removable lid", blank(), 3, 1.5, { bodyName: "Lid", bodyHidden: true });
  // Reliefs are ordinary editable sketch/extrude steps. Round the STEP
  // bounds to micrometres before adding the trial allowance on each wall.
  const gap = 0.2;
  const mm = (value: number) => Math.round(value * 1000) / 1000;
  function relief(id: string, name: string, key: string, targetBodyId: string, underside?: number) {
    const part = parts.find(p => p.key === key);
    if (!part) throw new Error(`The Wristle STEP is missing the component for ${name}.`);
    const outline = rect(mm(part.min[0]) - gap, mm(part.min[1]) - gap,
      mm(part.max[0]) + gap, mm(part.max[1]) + gap);
    const start = underside ?? mm(part.min[2]) - gap;
    pad(id, name, outline, start, mm(part.max[2]) + gap - start, { operation: "cut", targetBodyId });
  }
  relief("switch-relief", "SW1 surround relief", "/wristle%201:1/SW1:1/5", "case");
  relief("lid-recess", "U4 lid recess", "/wristle%201:1/U4:1/1", "lid", 3);
  doc.features.push(createDatumPlaneFeature(
    { kind: "offset", base: { kind: "world", plane: "YZ" }, distance: 28.1 },
    offsetFrame(worldPlaneFrame("YZ"), 28.1),
    { id: "mount-plane", name: "Mounting hole centres", hidden: true },
  ));
  doc.sections = [
    { name: "Switch surround", planeLabel: "XZ", frame: worldPlaneFrame("XZ"), offset: 38.85, flip: false },
    { name: "Lid underside", planeLabel: "XY", frame: worldPlaneFrame("XY"), offset: 3.15, flip: true },
  ];
  return doc;
}
