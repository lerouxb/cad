import { indexingWheel } from "./indexingWheel";
import { clearanceGauges } from "./clearanceGauges";
import { bindSingleBodyTargets } from "./bodies";
import {
  addArc,
  addPoint,
  addPolyline,
  emptySketch,
} from "../sketch/create";
import { regionsFromSketch } from "../sketch/loops";
import {
  createChamferFeature,
  createDocument,
  createFilletFeature,
  createRevolveFeature,
  createShellFeature,
  createSketchFeature,
} from "./create";
import type { EdgeRef, TopoRef } from "../kernel/protocol";
import { createExampleDocument } from "./example";
import type { Doc } from "./types";
import { CURRENT_SCHEMA_VERSION } from "./types";

import { pcbStandoff, captiveNutPlate, pogoRow, nutPocketRing, boltCircleFlange, drumPadSampler, pocketEnclosure, watercolourPalette, rotaryDial, butterflyWindingKey, bishop, cantileverChair, cathedralRadio, flywheel, listeningRoom, locatingPlate, gaugePins, punchAndDie } from "./workshopExamples";

export type ExampleId =
  | "cutaway-indexing-wheel"
  | "enclosure-clearances"
  | "pocket-enclosure"
  | "pcb-standoff"
  | "captive-nut-plate"
  | "pogo-row"
  | "nut-pocket-ring"
  | "bolt-circle-flange"
  | "drum-pad-sampler"
  | "watercolour-palette"
  | "rotary-dial"
  | "butterfly-winding-key"
  | "cathedral-radio"
  | "cantilever-chair"
  | "spoked-flywheel"
  | "mitre-bishop"
  | "listening-room"
  | "locating-plate"
  | "gauge-pins"
  | "punch-and-die"
  | "plate"
  | "revolve-tube"
  | "revolve-half"
  | "revolve-cone"
  | "revolve-stepped-shaft"
  | "d-boss"
  | "blind-hole"
  | "chamfered-plate"
  | "top-edge-fillet-plate"
  | "shelled-tray"
  | "rounded-plate"
  | "beveled-plate";

export interface ExampleDefinition {
  id: ExampleId;
  label: string;
  description: string;
  create: () => Doc;
}

export const DEFAULT_EXAMPLE_ID: ExampleId = "mitre-bishop";

function boxSketch() {
  return addPolyline(
    emptySketch(),
    [
      { point: [-30, -20] },
      { point: [30, -20] },
      { point: [30, 20] },
      { point: [-30, 20] },
    ],
    true,
  );
}

function boxDocument(id: string, name: string): Doc {
  return createDocument(boxSketch(), {
    id,
    name,
    height: 12,
    sketchId: `${id}-sketch`,
    extrudeId: `${id}-extrude`,
  });
}

function boxRefs(extrudeId: string) {
  const face = (
    role: string,
    normal: [number, number, number],
    centroid: [number, number, number],
    area: number,
  ): TopoRef => ({
    source: extrudeId,
    kind: "face",
    role,
    hint: {
      entityType: "face",
      surfaceType: "PLANE",
      normal,
      centroid,
      area,
    },
  });
  const top = face("extrude:face_top", [0, 0, 1], [0, 0, 12], 60 * 40);
  const bottom = face("extrude:face_bottom", [0, 0, -1], [0, 0, 0], 60 * 40);
  const right = face("extrude:face_right", [1, 0, 0], [30, 0, 6], 40 * 12);
  const left = face("extrude:face_left", [-1, 0, 0], [-30, 0, 6], 40 * 12);
  const front = face("extrude:face_front", [0, -1, 0], [0, -20, 6], 60 * 12);
  const back = face("extrude:face_back", [0, 1, 0], [0, 20, 6], 60 * 12);
  const edge = (
    a: TopoRef,
    b: TopoRef,
    midpoint: [number, number, number],
  ): EdgeRef => ({
    kind: "edge",
    faces: [a, b],
    hint: { entityType: "edge", length: 60, midpoint },
  });
  return {
    top,
    bottom,
    left,
    right,
    front,
    back,
    topFront: edge(top, front, [0, -20, 12]),
    topBack: edge(top, back, [0, 20, 12]),
  };
}

function withToggledDefault(
  name: string,
  id: string,
  featureName: string,
): Doc {
  const base = createExampleDocument();
  return {
    ...base,
    id,
    name,
    features: base.features.map((feature) =>
      feature.name === featureName
        ? { ...feature, suppressed: false }
        : feature,
    ),
  };
}

function revolveExample(
  id: string,
  name: string,
  sketchPoints: Array<{ point: [number, number] }>,
  angle: number,
): Doc {
  const sketch = addPolyline(emptySketch(), sketchPoints, true);
  const profile = regionsFromSketch(sketch)[0];
  if (!profile) throw new Error(`${name}: no profile`);
  const sketchFeature = createSketchFeature(sketch, {
    id: `${id}-sketch`,
    name: "Profile",
  });
  const revolve = {
    ...createRevolveFeature(sketchFeature.id, {
      id: `${id}-revolve`,
      name: "Revolve",
      axis: { kind: "reference", axis: "y" },
      angle,
    }),
    regions: [profile.id],
  };
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    name,
    features: [sketchFeature, revolve],
  };
}

function steppedShaftSketch() {
  let sketch = addPolyline(
    emptySketch(),
    [
      { point: [0, 0] },
      { point: [14, 0] },
      { point: [14, 3] },
      { point: [20, 3] },
      { point: [20, 7] },
      { point: [12, 7] },
      { point: [12, 11] },
    ],
    false,
  );
  sketch = addArc(
    sketch,
    { point: [12, 11] },
    { point: [12, 15] },
    [10, 13],
  );
  sketch = addPolyline(
    sketch,
    [
      { point: [12, 15] },
      { point: [14, 17] },
      { point: [14, 20] },
      { point: [8, 20] },
      { point: [8, 24] },
      { point: [0, 24] },
    ],
    false,
  );
  // Close the profile along the axis; this is the revolved centreline edge.
  return addPolyline(
    sketch,
    [{ point: [0, 24] }, { point: [0, 0] }],
    false,
  );
}

function revolveFromSketch(
  id: string,
  name: string,
  sketch: ReturnType<typeof emptySketch>,
  angle = 360,
): Doc {
  const profile = regionsFromSketch(sketch)[0];
  if (!profile) throw new Error(`${name}: no profile`);
  const sketchFeature = createSketchFeature(sketch, {
    id: `${id}-sketch`,
    name: "Profile",
  });
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    name,
    features: [
      sketchFeature,
      {
        ...createRevolveFeature(sketchFeature.id, {
          id: `${id}-revolve`,
          name: "Revolve",
          axis: { kind: "reference", axis: "y" },
          angle,
        }),
        regions: [profile.id],
      },
    ],
  };
}

function dShapeSketch() {
  const base = addPolyline(
    emptySketch(),
    [{ point: [-10, 0] }, { point: [10, 0] }],
    false,
  );
  return addArc(base, { point: [10, 0] }, { point: [-10, 0] }, [0, 10]);
}

function blindHoleDocument(): Doc {
  const base = createDocument(boxSketch(), {
    id: "doc-example-blind-hole", name: "Blind hole plate", height: 12,
    sketchId: "blind-sketch", extrudeId: "blind-extrude",
  });
  const centre = createSketchFeature(addPoint(emptySketch(), [0, 0]), {
    id: "bore-centre", name: "Bore centre",
  });
  return {
    ...base,
    features: [
      ...base.features.map(f => f.type === "sketch" ? { ...f, hidden: true } : f),
      { ...centre, hidden: true },
      { type: "hole", id: "blind-bore", name: "Drill blind bore", targetBodyId: "blind-extrude",
        centres: [{ sketchId: centre.id, pointId: centre.sketch.points[0]!.id }],
        size: 16, end: "blind", depth: 5 },
    ],
  };
}

export const WORKSHOP_PARTS: readonly ExampleDefinition[] = [
  { id: "pocket-enclosure", label: "Pocket enclosure", description: "A fitted PCB pocket with recessed M3 screws and two mirrored rows of lid vents", create: pocketEnclosure },
  { id: "drum-pad-sampler", label: "Drum pad sampler", description: "A two-direction body pattern with twelve pads and one lifted accent key", create: drumPadSampler },
  { id: "cathedral-radio", label: "Cathedral radio", description: "Arched cabinet, organ-pipe grille and twin tuning knobs", create: cathedralRadio },
  { id: "cantilever-chair", label: "Cantilever chair", description: "A bent ribbon curls from the floor into the seat and backrest", create: cantileverChair },
  { id: "spoked-flywheel", label: "Spoked flywheel", description: "Five swept spokes connect a keyed hub to a turned rim", create: flywheel },
  { id: "watercolour-palette", label: "Watercolour palette", description: "Rectangular sketch pattern · two rows of recessed paint wells", create: watercolourPalette },
  { id: "rotary-dial", label: "Rotary dial", description: "Circular sketch pattern · ten finger holes around a brass dial", create: rotaryDial },
  { id: "butterfly-winding-key", label: "Butterfly winding key", description: "Sketch mirror · a pierced wing reflected across the key stem", create: butterflyWindingKey },
  { id: "listening-room", label: "Listening room", description: "A miniature corner room with a settee, reading lamp and bentwood console", create: listeningRoom },
  { id: "gauge-pins", label: "Gauge pins", description: "Two pin diameters extruded as independent bodies in one step", create: gaugePins },
  { id: "punch-and-die", label: "Punch and die", description: "A round punch cuts its die plate and retracts", create: punchAndDie },
  { id: "locating-plate", label: "Locating plate and pin", description: "A turned pin slips through a plate with a targeted counterbore", create: locatingPlate },
  { id: "mitre-bishop", label: "Mitre bishop", description: "Turn a chess piece, then slit its crown on the diagonal", create: bishop },
  {
    id: "plate",
    label: "Plate",
    description: "A dimensioned plate with a central through hole",
    create: createExampleDocument,
  },
];

export const GEOMETRY_STUDIES: readonly ExampleDefinition[] = [
  { id: "cutaway-indexing-wheel", label: "Cutaway indexing wheel", description: "Turn a washer on a spindle edge, then use its datum axis for a wheel, six bores and three dowels", create: indexingWheel },
  { id: "pcb-standoff", label: "PCB standoff", description: "An M3 sleeve extending 6 mm above and 2 mm below its board plane", create: pcbStandoff },
  { id: "captive-nut-plate", label: "Captive nut plate", description: "An M3 clearance bore and a hexagonal nut pocket", create: captiveNutPlate },
  { id: "pogo-row", label: "Pogo connector", description: "Matching rows of six pins and sockets on a ten-station connector", create: pogoRow },
  { id: "nut-pocket-ring", label: "Nut pocket ring", description: "Four blind hexagonal seats driven by one pocket around the Y axis", create: nutPocketRing },
  { id: "bolt-circle-flange", label: "Bolt-circle flange", description: "Six bolt holes driven by one through cut and a circular feature pattern", create: boltCircleFlange },
  { id: "enclosure-clearances", label: "Enclosure clearance gauges", description: "PCB, glass, gasket and battery pocket allowances", create: clearanceGauges },
  {
    id: "revolve-tube",
    label: "Revolve tube",
    description: "Full 360° tube; the profile sits off the Y axis",
    create: () =>
      revolveExample(
        "doc-example-revolve-tube",
        "Revolve tube",
        [
          { point: [10, -10] },
          { point: [20, -10] },
          { point: [20, 10] },
          { point: [10, 10] },
        ],
        360,
      ),
  },
  {
    id: "revolve-half",
    label: "Revolve half",
    description: "180° half tube; same profile, partial revolve",
    create: () =>
      revolveExample(
        "doc-example-revolve-half",
        "Revolve half",
        [
          { point: [10, -10] },
          { point: [20, -10] },
          { point: [20, 10] },
          { point: [10, 10] },
        ],
        180,
      ),
  },
  {
    id: "revolve-cone",
    label: "Revolve cone",
    description: "Triangle touching the Y axis, full 360° cone",
    create: () =>
      revolveExample(
        "doc-example-revolve-cone",
        "Revolve cone",
        [
          { point: [0, 0] },
          { point: [10, 0] },
          { point: [0, 10] },
        ],
        360,
      ),
  },
  {
    id: "revolve-stepped-shaft",
    label: "Revolve stepped shaft",
    description: "Multi-shoulder shaft with a flange, taper and rounded groove",
    create: () =>
      revolveFromSketch(
        "doc-example-revolve-shaft",
        "Revolve stepped shaft",
        steppedShaftSketch(),
      ),
  },
  {
    id: "d-boss",
    label: "D-shaped boss",
    description: "Partial cylinder with a flat radial cap; test partial offsets",
    create: () =>
      createDocument(dShapeSketch(), {
        id: "doc-example-d-boss",
        name: "D-shaped boss",
        height: 10,
        sketchId: "d-boss-sketch",
        extrudeId: "d-boss-extrude",
      }),
  },
  {
    id: "blind-hole",
    label: "Blind hole plate",
    description: "Edit a custom Ø16 mm bore drilled 5 mm into a solid plate",
    create: blindHoleDocument,
  },
  {
    id: "chamfered-plate",
    label: "Chamfered plate",
    description: "Top-edge chamfers; test an offset following slanted planar walls",
    create: () => {
      const base = boxDocument("doc-example-chamfered", "Chamfered plate");
      const extrude = base.features[1];
      if (extrude?.type !== "extrude") throw new Error("Missing extrude");
      const refs = boxRefs(extrude.id);
      return {
        ...base,
        features: [
          ...base.features,
          createChamferFeature([refs.topFront, refs.topBack], 2, {
            id: "chamfered-top",
            name: "Top chamfers",
          }),
        ],
      };
    },
  },
  {
    id: "top-edge-fillet-plate",
    label: "Top-edge fillet plate",
    description: "Top-edge rounds; offsetting the top face reports the undercut",
    create: () => {
      const base = boxDocument("doc-example-top-fillet", "Top-edge fillet plate");
      const extrude = base.features[1];
      if (extrude?.type !== "extrude") throw new Error("Missing extrude");
      const refs = boxRefs(extrude.id);
      return {
        ...base,
        features: [
          ...base.features,
          createFilletFeature([refs.topFront, refs.topBack], 2, {
            id: "top-fillet",
            name: "Top rounds",
          }),
        ],
      };
    },
  },
  {
    id: "shelled-tray",
    label: "Shelled tray",
    description: "Open-top box; test offsets on shell-generated inner walls",
    create: () => {
      const base = boxDocument("doc-example-shelled", "Shelled tray");
      const extrude = base.features[1];
      if (extrude?.type !== "extrude") throw new Error("Missing extrude");
      const refs = boxRefs(extrude.id);
      return {
        ...base,
        features: [
          ...base.features,
          createShellFeature([refs.top], 2, {
            id: "tray-shell",
            name: "Open tray",
          }),
        ],
      };
    },
  },
  {
    id: "rounded-plate",
    label: "Rounded plate",
    description: "Dimensioned plate with the four vertical fillets unsuppressed",
    create: () =>
      withToggledDefault(
        "Rounded plate",
        "doc-example-rounded",
        "Rounded plate",
      ),
  },
  {
    id: "beveled-plate",
    label: "Beveled plate",
    description: "Dimensioned plate with the four vertical chamfers unsuppressed",
    create: () =>
      withToggledDefault(
        "Beveled plate",
        "doc-example-beveled",
        "Beveled plate",
      ),
  },
];

export const EXAMPLES = [...WORKSHOP_PARTS, ...GEOMETRY_STUDIES];

export function createExampleDocumentById(id: string): Doc {
  const example =
    EXAMPLES.find((candidate) => candidate.id === id) ??
    EXAMPLES.find((candidate) => candidate.id === DEFAULT_EXAMPLE_ID)!;
  return bindSingleBodyTargets(example.create());
}
