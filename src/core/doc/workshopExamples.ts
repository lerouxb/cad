import pcbStepSource from "#pocket-controller-step";
import { patternInstances, splitOutputId } from "./bodies";
import { addArc, addCircle, addPoint, addPolyline, addRegularPolygon, addSlot, emptySketch } from "../sketch/create";
import { withLayout } from "../sketch/layout";
import { regionsFromSketch } from "../sketch/loops";
import type { Sketch } from "../sketch/types";
import type { Vec2 } from "../types";
import { createExtrudeFeature, createRevolveFeature, createSketchFeature } from "./create";
import { CURRENT_SCHEMA_VERSION, type BodyPatternFeature, type Doc, type ExtrudeFeature, type WorldPlane } from "./types";

type Segment = Vec2 | { via: Vec2; to: Vec2 };

/** Trace a closed outline in sketch coordinates, keeping curved edges exact. */
function outline(start: Vec2, segments: Segment[], sketch = emptySketch()): Sketch {
  let previous = start;
  for (const segment of segments) {
    if ("via" in segment) {
      sketch = addArc(sketch, { point: previous }, { point: segment.to }, segment.via);
      previous = segment.to;
    } else {
      sketch = addPolyline(sketch, [{ point: previous }, { point: segment }], false);
      previous = segment;
    }
  }
  if (previous[0] !== start[0] || previous[1] !== start[1]) {
    sketch = addPolyline(sketch, [{ point: previous }, { point: start }], false);
  }
  return sketch;
}

function materialRegions(sketch: Sketch): string[] {
  return regionsFromSketch(sketch)
    .filter((region) => region.kind === "material")
    .map((region) => region.id);
}

function pad(
  sketch: Sketch,
  plane: WorldPlane,
  profileName: string,
  stepName: string,
  height: number,
  options: Partial<Pick<ExtrudeFeature, "operation" | "symmetric" | "end" | "targetBodyId">> = {},
) {
  const profile = createSketchFeature(sketch, {
    name: profileName,
    support: { kind: "world", plane },
  });
  return [
    profile,
    {
      ...createExtrudeFeature(profile.id, { name: stepName, height }),
      regions: materialRegions(sketch),
      ...options,
    },
  ] as const;
}

function turn(sketch: Sketch, profileName: string, stepName: string) {
  const profile = createSketchFeature(sketch, {
    name: profileName,
    support: { kind: "world", plane: "XZ" },
  });
  return [
    profile,
    {
      ...createRevolveFeature(profile.id, {
        name: stepName,
        axis: { kind: "reference", axis: "y" },
      }),
      regions: materialRegions(sketch),
    },
  ] as const;
}

export function pcbStandoff(): Doc {
  const ring = (outer: number) => {
    const sketch = emptySketch();
    const centre = { point: [0, 0] as Vec2, existingPointId: sketch.references!.origin.id };
    return addCircle(addCircle(sketch, centre, outer), centre, 1.7);
  };
  const [section, tube] = pad(ring(3.2), "XY", "Sleeve section", "Sleeve through board plane", 6);
  const [shoulder, collar] = pad(ring(4.5), "XY", "Shoulder section", "Seat against board", 1,
    { operation: "join", targetBodyId: tube.id });
  return { schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-pcb-standoff", name: "PCB standoff",
    features: [{ ...section, hidden: true }, { ...tube, reverseHeight: 2, bodyName: "Standoff" },
      { ...shoulder, hidden: true }, collar] };
}

export function captiveNutPlate(): Doc {
  const blank = outline([-12, -8], [[12,-8],[12,8],[-12,8]]);
  const [profile, plate] = pad(addCircle(blank, { point: [0,0] }, 1.7), "XY", "Drilled blank", "Clamp plate", 5);
  const sketch = emptySketch();
  const hex = addRegularPolygon(sketch, { point: [0,0], existingPointId: sketch.references!.origin.id },
    { point: [0, 5.6 / Math.sqrt(3)] }, 6);
  const [seat, pocket] = pad(hex, "XY", "Nut outline", "Cut nut pocket", 2.5,
    { operation: "cut", targetBodyId: plate.id });
  return { schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-captive-nut-plate", name: "Captive nut plate",
    features: [{ ...profile, hidden: true }, plate, { ...seat, hidden: true }, { ...pocket, startOffset: 2.5 }] };
}

export function pogoRow(): Doc {
  const pitch = 2.54;
  const halfSpan = 4.5 * pitch;
  const holder = outline([-14, -3], [[14, -3], [14, 3], [-14, 3]]);
  const [baseSketch, base] = pad(holder, "XY", "Insulator outline", "Connector body", 3);
  const [holeSketch, cut] = pad(addCircle(emptySketch(), { point: [-halfSpan, 0] }, 0.65),
    "XY", "Socket diameter", "Bore first socket", 3, { operation: "cut", end: "throughAll", targetBodyId: base.id });
  const [pinSketch, pin] = pad(addCircle(emptySketch(), { point: [halfSpan, 0] }, 0.6),
    "XY", "Pin section", "First pogo pin", 4);
  const pins: BodyPatternFeature = { type: "pattern", id: "pogo-pins", name: "Six populated pins",
    targetBodyId: pin.id, axis: "X", pitch: -pitch, count: 10, skippedInstances: [4, 5, 6, 7] };
  return { schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-pogo-row", name: "Pogo connector",
    features: [{ ...baseSketch, hidden: true }, { ...base, bodyName: "Insulator" },
      { ...holeSketch, hidden: true }, cut, { type: "pattern", id: "pogo-bores", name: "Six sockets",
        targetBodyId: base.id, cutFeatureId: cut.id, axis: "X", pitch, count: 10, skippedInstances: [4, 5, 6, 7] },
      { ...pinSketch, hidden: true }, { ...pin, bodyName: "Pogo pin", appearance: { material: "metal", finish: "satin", color: "#b78b41" } },
      pins, { type: "move", id: "pogo-tip", name: "Raise end pin", targetBodyId: patternInstances(pins).at(-1)!.id, delta: [0, 0, 0.3] }] };
}

export function nutPocketRing(): Doc {
  const rim = addCircle(emptySketch(), { point: [0, 0] }, 15);
  const [outline, plate] = pad(rim, "XZ", "Insert carrier outline", "Case insert carrier", 4);
  const hex = addRegularPolygon(emptySketch(), { point: [9, 0] }, { point: [12, 0] }, 6);
  const [profile, seed] = pad(hex, "XZ", "Nut outline", "Seat one nut", 1.6,
    { operation: "cut", targetBodyId: plate.id });
  return { schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-nut-pocket-ring", name: "Nut pocket ring",
    features: [{ ...outline, hidden: true }, plate, { ...profile, hidden: true }, { ...seed, id: "nut-seat" },
      { type: "pattern", id: "nut-stations", name: "Four captive nuts", cutFeatureId: "nut-seat",
        targetBodyId: plate.id, axis: "Y", pitch: 0, count: 4, circular: { pivot: [0, 0, 0], sweep: 360 } }] };
}

export function boltCircleFlange(): Doc {
  const ring = addCircle(addCircle(emptySketch(), { point: [0, 0] }, 30), { point: [0, 0] }, 12);
  const [outline, plate] = pad(ring, "XY", "Annular blank", "Flange", 5);
  const bore = addCircle(emptySketch(), { point: [22, 0] }, 2);
  const [section, cut] = pad(bore, "XY", "Bolt hole diameter", "Drill one hole", 5,
    { operation: "cut", targetBodyId: plate.id, end: "throughAll" });
  return { schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-bolt-circle-flange", name: "Bolt-circle flange",
    features: [{ ...outline, hidden: true }, { ...plate, bodyName: "Flange" },
      { type: "datumAxis", id: "flange-bore-axis", name: "Bore centreline", targetBodyId: plate.id, hidden: true,
        face: { kind: "face", source: plate.id, role: "extrude:face_1",
          hint: { entityType: "face", surfaceType: "CYLINDRE", radialSign: -1, radius: 12, centroid: [0, 0, 2.5] } } },
      { ...section, hidden: true }, cut,
      { type: "pattern", id: "bolt-circle", name: "Bolt circle", cutFeatureId: cut.id, targetBodyId: plate.id,
        axis: "Z", pitch: 0, count: 6, circular: { datumAxisId: "flange-bore-axis", pivot: [0, 0, 0], sweep: 360 } }] };
}

export function drumPadSampler(): Doc {
  const panel = outline([-35, -28], [[35, -28], [38, -25], [38, 25], [35, 28],
    [-35, 28], [-38, 25], [-38, -25]]);
  const [panelSketch, deck] = pad(panel, "XY", "Clipped panel outline", "Anodised deck", 5);

  // The first key sits at (-24, -16). Four tangent quarter-circles soften its corners.
  const k = 2 * Math.SQRT1_2;
  const key = outline([-29, -23], [[-19, -23], { via: [-19 + k, -21 - k], to: [-17, -21] },
    [-17, -11], { via: [-19 + k, -11 + k], to: [-19, -9] },
    [-29, -9], { via: [-29 - k, -11 + k], to: [-31, -11] },
    [-31, -21], { via: [-29 - k, -21 - k], to: [-29, -23] }]);
  const [keySketch, cap] = pad(key, "XY", "Soft-corner pad outline", "Mould one pad", 4);
  const bank: BodyPatternFeature = { type: "pattern", id: "pad-bank", name: "Pattern the pad bank",
    targetBodyId: cap.id, axis: "X", pitch: 16, count: 4, secondDirection: { axis: "Y", pitch: 16, count: 3 } };
  const accent = patternInstances(bank).find(cell => cell.column === 3 && cell.row === 2)!.id;
  return {
    id: "doc-drum-pad-sampler", name: "Drum pad sampler", schemaVersion: CURRENT_SCHEMA_VERSION,
    features: [
      { ...panelSketch, hidden: true }, { ...deck, bodyName: "Deck",
        appearance: { material: "metal", color: "#365e60", finish: "satin" } },
      { ...keySketch, hidden: true }, { ...cap, startOffset: 5, bodyName: "Pad",
        appearance: { material: "plastic", color: "#dedac5", finish: "matte" } },
      { ...bank, outputProperties: { [accent]: { bodyName: "Accent pad",
        appearance: { material: "plastic", color: "#d56c45", finish: "matte" } } } },
      { type: "move", id: "lift-accent", name: "Lift the accent pad", targetBodyId: accent, delta: [0, 0, 4] },
    ],
  };
}

export function cathedralRadio(): Doc {
  const cabinet = outline([-26, 2], [[26, 2], [26, 40], { via: [0, 66], to: [-26, 40] }]);
  let grille = emptySketch();
  for (const x of [-16, -8, 0, 8, 16]) {
    const crown = 57 - Math.abs(x) / 2;
    const r = 2.5;
    grille = outline(
      [x + r, 24],
      [
        [x + r, crown],
        { via: [x, crown + r], to: [x - r, crown] },
        [x - r, 24],
        { via: [x, 24 - r], to: [x + r, 24] },
      ],
      grille,
    );
  }
  const plinth = outline(
    [-29, -21],
    [
      [29, -21],
      [29, 3],
      [-29, 3],
    ],
  );
  let knobs = addCircle(emptySketch(), { point: [-15, 13] }, 4.5);
  knobs = addCircle(knobs, { point: [15, 13] }, 4.5);
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: "doc-cathedral-radio",
    name: "Cathedral radio",
    features: [
      ...pad(cabinet, "XZ", "Arched cabinet", "Cabinet depth", 18),
      ...pad(plinth, "XY", "Footprint", "Stepped plinth", 4, { operation: "join" }),
      ...pad(grille, "XZ", "Five organ pipes", "Pierce the grille", 18, {
        operation: "cut",
        end: "throughAll",
      }),
      ...pad(knobs, "XZ", "Twin dials", "Tuning knobs", 22, { operation: "join" }),
    ],
  };
}

export function cantileverChair(): Doc {
  // Concentric pairs of bends leave a 3 mm ribbon from the runner to the seat.
  const k = Math.SQRT1_2;
  const side = outline(
    [18, 0],
    [
      [-12, 0],
      { via: [-12 - 9 * k, 9 - 9 * k], to: [-21, 9] },
      [-21, 17],
      { via: [-13 - 8 * k, 17 + 8 * k], to: [-13, 25] },
      [11, 25],
      { via: [14.5, 26], to: [16, 29] },
      [21, 50],
      [24, 49.3],
      [19, 28.3],
      { via: [16, 23.5], to: [11, 22] },
      [-13, 22],
      { via: [-13 - 5 * k, 17 + 5 * k], to: [-18, 17] },
      [-18, 9],
      { via: [-12 - 6 * k, 9 - 6 * k], to: [-12, 3] },
      [18, 3],
    ],
  );
  const handle = outline(
    [-7, 41],
    [[7, 41], { via: [9, 43], to: [7, 45] }, [-7, 45], { via: [-9, 43], to: [-7, 41] }],
  );
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: "doc-ribbon-chair",
    name: "Cantilever chair",
    features: [
      ...pad(side, "XZ", "Bent ribbon", "Seat width", 33, { symmetric: true }),
      ...pad(handle, "YZ", "Carry slot", "Pierce the backrest", 3, {
        operation: "cut",
        end: "throughAll",
      }),
    ],
  };
}

function polar(radius: number, degrees: number): Vec2 {
  const angle = (degrees * Math.PI) / 180;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

export function flywheel(): Doc {
  // A single turned section establishes the heavy rim, thin web and bored hub.
  const blank = outline(
    [4, -8],
    [
      [10, -8],
      [10, -2.5],
      [28, -2.5],
      [28, -6],
      [33, -6],
      [35, -4],
      [35, 4],
      [33, 6],
      [28, 6],
      [28, 2.5],
      [10, 2.5],
      [10, 8],
      [4, 8],
    ],
  );
  let windows = emptySketch();
  for (let i = 0; i < 5; i++) {
    const a = i * 72;
    windows = outline(
      polar(12, a),
      [
        polar(25, a + 13),
        polar(27, a + 35),
        polar(25, a + 57),
        polar(12, a + 44),
        polar(11, a + 22),
      ],
      windows,
    );
  }
  const key = outline(
    [-1.5, 3],
    [
      [1.5, 3],
      [1.5, 5.5],
      [-1.5, 5.5],
    ],
  );
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: "doc-spoked-flywheel",
    name: "Spoked flywheel",
    features: [
      ...turn(blank, "Rim and hub section", "Turn the blank"),
      ...pad(windows, "XY", "Five swept windows", "Open the spokes", 5, {
        operation: "cut",
        end: "throughAll",
      }),
      ...pad(key, "XY", "Keyway", "Broach the bore", 16, { operation: "cut", end: "throughAll" }),
    ],
  };
}

export function bishop(): Doc {
  const section = outline(
    [0, 0],
    [
      [14, 0],
      [15, 2],
      [15, 4],
      { via: [14, 6], to: [11, 7] },
      [11, 9],
      [12, 10],
      [12, 12],
      [10, 13],
      { via: [6.2, 23], to: [5.8, 33] },
      [9, 34.5],
      [9, 36.5],
      [6.2, 38],
      { via: [9, 44], to: [6.8, 51] },
      [2, 57],
      { via: [2.4, 59], to: [0, 61] },
    ],
  );
  const mitre = outline(
    [-2, 43],
    [
      [0.2, 42],
      [12, 59],
      [9.8, 60],
    ],
  );
  const doc: Doc = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: "doc-mitre-bishop",
    name: "Mitre bishop",
    features: [
      ...turn(section, "Foot, collar and crown", "Turn the bishop"),
      ...pad(mitre, "XZ", "Diagonal notch", "Slit the mitre", 20, {
        operation: "cut",
        end: "throughAll",
      }),
    ],
  };
  for (const feature of doc.features) {
    if (feature.type === "sketch") feature.hidden = true;
  }
  return doc;
}

/** A miniature open-front room. The rear wall is pierced after the lamp and
 * sofa exist; cutting through the room must leave the furnishings intact. */
export function listeningRoom(): Doc {
  const floor = pad(
    outline(
      [-55, -2],
      [
        [55, -2],
        [55, 0],
        [-55, 0],
      ],
    ),
    "XZ",
    "Floor section",
    "Room shell",
    78,
    { symmetric: true },
  );
  const walls = pad(
    outline(
      [-55, -39],
      [
        [-52, -39],
        [-52, 36],
        [55, 36],
        [55, 39],
        [-55, 39],
      ],
    ),
    "XY",
    "Corner walls",
    "Raise the walls",
    48,
    { operation: "join", targetBodyId: floor[1].id },
  );
  const sofa = pad(
    outline(
      [-46, 0],
      [
        [-42, 0],
        [-42, 3],
        [-17, 3],
        [-17, 0],
        [-13, 0],
        [-13, 15],
        { via: [-15, 17], to: [-17, 15] },
        [-17, 10],
        [-42, 10],
        [-42, 15],
        { via: [-44, 17], to: [-46, 15] },
      ],
    ),
    "XZ",
    "Arms and seat",
    "Settee",
    16,
  );
  const back = pad(
    outline(
      [-46, -3],
      [
        [-13, -3],
        [-13, 0],
        [-46, 0],
      ],
    ),
    "XY",
    "Back cushion",
    "Raise the back",
    21,
    { operation: "join", targetBodyId: sofa[1].id },
  );
  const lamp = turn(
    outline(
      [0, 0],
      [
        [6, 0],
        [6, 1.5],
        [2, 2.5],
        [1, 3],
        [1, 25],
        [8, 25],
        [4.5, 34],
        [0, 34],
      ],
    ),
    "Lamp silhouette",
    "Reading lamp",
  );
  const consoleTable = pad(
    outline(
      [15, 0],
      [
        [17.5, 0],
        [17.5, 13],
        [40.5, 13],
        [40.5, 0],
        [43, 0],
        [43, 16],
        [15, 16],
      ],
    ),
    "XZ",
    "Bentwood section",
    "Console table",
    10,
  );
  const window = pad(
    addCircle(emptySketch(), { point: [-28, 32] }, 10),
    "XZ",
    "Round window",
    "Pierce the rear wall",
    1,
    { operation: "cut", end: "throughAll", targetBodyId: floor[1].id },
  );
  const features = [...floor, ...walls, ...sofa, ...back, ...lamp, ...consoleTable, ...window];
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: "doc-listening-room",
    name: "Listening room",
    features: features.map((f) => (f.type === "sketch" ? { ...f, hidden: true } : f)),
  };
}

/** The counterbore starts on the underside. Its tool passes through the
 * locating pin too, but belongs to the plate. */
export function locatingPlate(): Doc {
  let footprint = outline(
    [-25, -16],
    [
      [25, -16],
      [28, -13],
      [28, 13],
      [25, 16],
      [-25, 16],
      [-28, 13],
      [-28, -13],
    ],
  );
  footprint = addCircle(footprint, { point: [0, 0] }, 4.5);
  for (const x of [-19, 19]) footprint = addCircle(footprint, { point: [x, 0] }, 2.5);
  const plate = pad(footprint, "XY", "Drilled outline", "Locating plate", 12);
  const pin = turn(
    outline(
      [0, 0],
      [
        [3, 0],
        [4, 1],
        [4, 13],
        [7, 13],
        [7, 16],
        [6, 17],
        [0, 17],
      ],
    ),
    "Shouldered section",
    "Loose pin",
  );
  const seat = pad(
    addCircle(emptySketch(), { point: [0, 0] }, 8),
    "XY",
    "Counterbore rim",
    "Counterbore the plate",
    3,
    { operation: "cut", targetBodyId: plate[1].id },
  );
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: "doc-locating-plate",
    name: "Locating plate and pin",
    features: [...plate, ...pin, ...seat].map((f) =>
      f.type === "sketch" ? { ...f, hidden: true } : f,
    ),
  };
}

/** One stock width controls both pieces. The top of the PCB sets the lid seam. */
export function pocketEnclosure(): Doc {
  const corner = 3 * Math.SQRT1_2;
  const section = outline([-17, -10], [
    [17, -10], { via: [17 + corner, -7 - corner], to: [20, -7] },
    [20, 0], { via: [17 + corner, corner], to: [17, 3] },
    [-17, 3], { via: [-17 - corner, corner], to: [-20, 0] },
    [-20, -7], { via: [-17 - corner, -7 - corner], to: [-17, -10] },
  ]);
  const [profile, stock] = pad(section, "YZ", "Rounded section", "Enclosure width", 62, { symmetric: true });
  const pcb = "pocket-controller";
  // The key enters the case by 3 mm and overlaps the lid by 1 mm.
  // Both key pockets are cut in the closed position before the lid moves aside.
  const [keyProfile, key] = pad(outline([25,8], [[25,6],[28,8]]),
    "XY", "Locating key footprint", "First locating key", 4);
  const mirrorId = "opposite-key";
  const split = "case-parting";
  const base = splitOutputId(split, "negative"), lid = splitOutputId(split, "positive");
  const slot = addSlot(emptySketch(), { point: [-14, 9] }, { point: [-14, 13] }, 2);
  // Locate the seed on the lid so changing its width keeps the row registered.
  for (const curve of slot.curves) {
    if (curve.type === "arc") slot.constraints.push({ id: `fix-${curve.center}`, type: "fix", point: curve.center });
  }
  const [ventSketch, vent] = pad(slot, "XY", "Vent slot", "Cut first vent", 3,
    { operation: "cut", end: "throughAll", targetBodyId: lid });
  // The straight end rails leave stock around each screw, clear of the board and keys.
  let mountingSketch = emptySketch();
  for (const x of [-27.5, 27.5]) {
    for (const y of [-13, 13]) mountingSketch = addPoint(mountingSketch, [x, y]);
  }
  const mounts = createSketchFeature(mountingSketch, { id: "lid-screw-centres", name: "Lid screw centres" });
  const centres = mountingSketch.points.map(point => ({ sketchId: mounts.id, pointId: point.id }));
  return {
    id: "doc-pocket-enclosure", name: "Pocket enclosure", schemaVersion: CURRENT_SCHEMA_VERSION,
    features: [
      { ...profile, hidden: true }, stock,
      { id: pcb, type: "stepImport", name: "Import controller PCB", bodyName: "Controller PCB",
        filename: "pocket-controller.step", source: pcbStepSource },
      { id: split, type: "split", name: "Part at PCB surface", targetBodyId: stock.id,
        plane: { kind: "face", bodyId: pcb, ref: { kind: "face", source: pcb, role: "stepImport:face_2",
          hint: { entityType: "face", surfaceType: "PLANE", centroid: [-0.901465, -0.030386, 0], normal: [0, 0, 1], area: 1332.830091 } } },
        outputProperties: { [base]: { bodyName: "Case", appearance: { material: "plastic", color: "#667ea1", finish: "matte" } },
          [lid]: { bodyName: "Lid", appearance: { material: "plastic", color: "#d8d0b9", finish: "satin" } } } },
      { id: "pcb-pocket", type: "combine", name: "Cut PCB pocket", targetBodyId: base, toolBodyId: pcb, operation: "cut", keepTool: true },
      { id: "pocket-clearance", type: "offset", name: "Board end clearance", distance: -0.5,
        faces: [{ kind: "face", source: "pcb-pocket", role: JSON.stringify([pcb, "stepImport:face_5"]),
          hint: { entityType: "face", surfaceType: "PLANE", centroid: [24,0,-1], normal: [-1,0,0], area: 64 } }] },
      { id: "pcb-lid", type: "combine", name: "Clear lid for components", targetBodyId: lid, toolBodyId: pcb, operation: "cut", keepTool: true },
      { ...keyProfile, hidden: true }, { ...key, startOffset: -3 },
      { id: "clock-key", type: "move", name: "Turn key into rim", targetBodyId: key.id, delta: [0,0,0],
        rotation: { axis: "Z", pivot: [25,8,0], angle: 90 } },
      { id: mirrorId, type: "mirror", name: "Opposite locating key", targetBodyId: key.id, plane: { kind: "world", plane: "YZ" } },
      { id: "key-seat", type: "combine", name: "Seat right key", targetBodyId: base, toolBodyId: key.id, operation: "cut", keepTool: true },
      { id: "opposite-seat", type: "combine", name: "Seat left key", targetBodyId: base, toolBodyId: mirrorId, operation: "cut", keepTool: true },
      { id: "attach-key", type: "combine", name: "Join right key to lid", targetBodyId: lid, toolBodyId: key.id, operation: "join", keepTool: false },
      { id: "attach-opposite", type: "combine", name: "Join left key to lid", targetBodyId: lid, toolBodyId: mirrorId, operation: "join", keepTool: false },
      { ...mounts, hidden: true },
      { id: "lid-clearances", type: "hole", name: "Drill lid clearances", targetBodyId: lid,
        centres, size: "m3-clearance", end: "throughAll", depth: 3, seat: { kind: "counterbore", diameter: 6.4, depth: 2 } },
      { id: "case-tap-drills", type: "hole", name: "Drill case for tapping", targetBodyId: base,
        centres, size: "m3-tap", end: "blind", depth: 6 },
      { ...ventSketch, hidden: true }, { ...vent, id: "lid-vent-cut" },
      { id: "lid-vent-row", type: "pattern", name: "Lid vent row", cutFeatureId: "lid-vent-cut",
        targetBodyId: lid, axis: "X", pitch: 7, count: 5, skippedInstances: [4] },
      { id: "lid-vent-mirror", type: "mirror", name: "Opposite vent row", cutFeatureId: "lid-vent-row",
        targetBodyId: lid, plane: { kind: "world", plane: "XZ" } },
      { id: "display-lid", type: "move", name: "Set lid beside case", targetBodyId: lid, delta: [0,48,0] },
    ],
    groups: [{ id: "lid-keys", name: "Lid registration", members: [
      keyProfile.id, key.id, "clock-key", mirrorId, "key-seat", "opposite-seat", "attach-key", "attach-opposite",
    ] }],
  };
}

/** The punch cuts its matching die, then retracts as a separate body. */
export function punchAndDie(): Doc {
  const [blank, die] = pad(outline([-30,-20], [[30,-20],[30,20],[-30,20]]), "XY", "Die blank", "Die plate", 12);
  const [circle, punch] = pad(addCircle(emptySketch(), {point:[0,0]}, 8), "XY", "Punch section", "Round punch", 24);
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION, id:"doc-punch-and-die", name:"Punch and die",
    features:[
      {...blank,hidden:true}, die, {...circle,hidden:true},
      {...punch, appearance:{material:"metal", color:"#c29c66", finish:"satin"}},
      {id:"cut-die", name:"Pierce the die", type:"combine", targetBodyId:die.id, toolBodyId:punch.id, operation:"cut", keepTool:true},
      {id:"retract-punch", name:"Retract punch", type:"move", targetBodyId:punch.id, delta:[0,0,28]},
    ],
  };
}

/** Two circles in one extrude; each pin keeps its own body identity. */
export function gaugePins(): Doc {
  const circles = addCircle(addCircle(emptySketch(), { point: [-10, 0] }, 4), { point: [10, 0] }, 6);
  const [sketch, pins] = pad(circles, "XY", "Pin diameters", "Ground pins", 18);
  return { schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-gauge-pins", name: "Gauge pins",
    features: [{ ...sketch, hidden: true }, { ...pins, primaryRegion: pins.regions[0]!, bodyName: "Large pin" }] };
}

/** The palette straddles XY so a blind cut starting at XY leaves a solid floor. */
export function watercolourPalette(): Doc {
  const rim = outline([-32, -22], [
    [32, -22], { via: [54, 0], to: [32, 22] }, [-32, 22], { via: [-54, 0], to: [-32, -22] },
  ]);
  const [blank, tray] = pad(addCircle(rim, { point: [39, 0] }, 7), "XY",
    "Rim and thumb hole", "Palette blank", 10, { symmetric: true });
  const seed = addCircle(emptySketch(), { point: [-34, -9] }, 6.5);
  const wells = withLayout(seed, {
    id: "paint-wells", kind: "rectangular", source: [seed.curves[0]!.id],
    direction: "x", count: 4, spacing: 17, rows: 2, rowSpacing: 18,
  });
  const [grid, pockets] = pad(wells, "XY", "Paint well grid", "Sink the wells", 5,
    { operation: "cut", targetBodyId: tray.id });
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-watercolour-palette", name: "Watercolour palette",
    features: [{ ...blank, hidden: true }, { ...tray, appearance: { material: "plastic", color: "#d6e4da", finish: "satin" } },
      { ...grid, hidden: true }, pockets],
  };
}

/** A partial sweep leaves a gap for the raised finger stop. */
export function rotaryDial(): Doc {
  const [section, wheel] = turn(outline([5, 0], [
    [36, 0], [36, 4], [33, 5], [21, 5], [19, 7], [5, 7],
  ]), "Stepped dial section", "Turn the finger wheel");
  const seed = addCircle(emptySketch(), { point: [27, 0] }, 4.5);
  const ring = withLayout(seed, {
    id: "finger-holes", kind: "circular", source: [seed.curves[0]!.id],
    center: "origin", count: 10, angle: 270, rotate: true,
  });
  const [holes, bore] = pad(ring, "XY", "Finger hole arc", "Bore the finger holes", 5,
    { operation: "cut", targetBodyId: wheel.id, end: "throughAll" });
  const [tab, stop] = pad(outline([22, -9], [[31, -9], [31, -6], [22, -6]]),
    "XY", "Finger stop footprint", "Raise the stop", 10, { operation: "join", targetBodyId: wheel.id });
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-rotary-dial", name: "Rotary dial",
    features: [{ ...section, hidden: true }, { ...wheel, appearance: { material: "metal", color: "#b39160", finish: "satin" } },
      { ...holes, hidden: true }, bore, { ...tab, hidden: true }, stop],
  };
}

export function butterflyWindingKey(): Doc {
  const [section, stem] = turn(outline([0, 0], [[5.5, 0], [5.5, 4], [4.5, 5], [4.5, 20], [0, 20]]),
    "Socket section", "Turn the stem");
  const [socket, broach] = pad(outline([-2, -2], [[2, -2], [2, 2], [-2, 2]]),
    "XY", "Square arbor socket", "Broach the socket", 14, { operation: "cut", targetBodyId: stem.id });
  const seed = addCircle(outline([1, 16], [
    [3.5, 16], [7, 24], [13, 22], { via: [22, 28], to: [18, 37] },
    { via: [9, 40], to: [4, 35] }, [1.6, 28],
  ]), { point: [13, 31] }, 4.5);
  const mirrored = withLayout(seed, {
    id: "key-wings", kind: "mirror", source: seed.curves.map(c => c.id), axis: "axis-y",
  });
  const [wings, bow] = pad(mirrored, "XZ", "Mirrored key wings", "Join the bow", 4,
    { operation: "join", symmetric: true, targetBodyId: stem.id });
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION, id: "doc-butterfly-winding-key", name: "Butterfly winding key",
    features: [{ ...section, hidden: true }, { ...stem, appearance: { material: "metal", color: "#a26e56", finish: "satin" } },
      { ...socket, hidden: true }, broach, { ...wings, hidden: true }, bow],
  };
}
