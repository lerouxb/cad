import type { Sketch } from "../sketch/types";
import type { PlaneFrame, Vec2, Vec3 } from "../types";
import type { EdgeRef, TopoRef } from "../kernel/protocol";

/** The document schema version. Bump this on every shape change. */
export const CURRENT_SCHEMA_VERSION = 65;

export type WorldPlane = "XY" | "XZ" | "YZ";

export type ExtrudeEnd = "blind" | "throughAll" | "toPlane";

export interface BodyFaceTarget { bodyId: string; ref: TopoRef }
export type ExtrudeLimit = { kind: "face" } & BodyFaceTarget | { kind: "datum"; featureId: string };

/**
 * Where a sketch lives. World planes are intrinsic; a face support stores the
 * JSON-safe TopoRef plus the last-known frame (M4's cached-frame fallback); a
 * datum support points at a datum-plane feature and keeps the last-known frame.
 */
export type PlaneRef =
  | { kind: "profile"; featureId: string; regionId: string; label: string; frame: PlaneFrame }
  | { kind: "world"; plane: WorldPlane }
  | { kind: "face"; ref: TopoRef; frame: PlaneFrame }
  | {
      kind: "datum";
      featureId: string;
      label: string;
      frame: PlaneFrame;
    };

/** How a datum plane is derived from existing supports. */
export type DatumPlaneDefinition =
  | { kind: "offset"; base: PlaneRef; distance: number }
  | { kind: "threePoints"; pointIds: [string, string, string] }
  | { kind: "angled"; base: PlaneRef; axisId: string; angle: number }
  | { kind: "midplane"; a: PlaneRef; b: PlaneRef };

export function datumPlaneRefs(definition: DatumPlaneDefinition): PlaneRef[] {
  if (definition.kind === "threePoints") return [];
  return definition.kind === "midplane" ? [definition.a, definition.b] : [definition.base];
}

export function mapDatumPlaneRefs(definition: DatumPlaneDefinition, update: (ref: PlaneRef) => PlaneRef): DatumPlaneDefinition {
  if (definition.kind === "threePoints") return definition;
  if (definition.kind === "midplane") {
    const a = update(definition.a), b = update(definition.b);
    return a === definition.a && b === definition.b ? definition : { ...definition, a, b };
  }
  const base = update(definition.base);
  return base === definition.base ? definition : { ...definition, base };
}

export interface DatumPlaneFeature {
  id: string;
  type: "datum";
  name: string;
  definition: DatumPlaneDefinition;
  /** Last-known resolved frame, used for display/recovery before rebuild. */
  frame: PlaneFrame;
  /** Hidden in the model view only; still rebuilds and supports sketches. */
  hidden?: boolean;
  suppressed?: boolean;
}

export interface SketchCurveLink {
  id: string;
  sketchId: string;
  curveId: string;
  curveType: "line" | "circle" | "arc";
  label: string;
}

export interface SketchFeature {
  curveLinks?: SketchCurveLink[];
  hidden?: boolean;
  id: string;
  type: "sketch";
  name: string;
  support: PlaneRef;
  sketch: Sketch;
  /** Derived face outlines, cached for rendering/solver recovery. */
  projections?: FaceProjection[];
  suppressed?: boolean;
}

export interface FaceProjection {
  id: string;
  /** A face boundary (one or more closed loops) or a picked edge path. */
  kind: "faceBoundary" | "edgeBoundary" | "vertex";
  /** Two incident edges identify the vertex independently of edge orientation. */
  secondEdge?: EdgeRef;
  /** For an edge, its first adjacent face; it drives the source-face action. */
  source: TopoRef;
  /** The picked edge, when kind is edgeBoundary. */
  edge?: EdgeRef;
  label: string;
  /** Projected loops/paths in sketch-local millimetres; the last known cache. */
  loops: Vec2[][];
  /** An edge path is open unless the edge is a full closed curve. */
  closed?: boolean;
  /** True when the live source changed topologically and the cache was kept. */
  stale?: boolean;
}

export interface BodyAppearance {
  color: string;
  material: "plastic" | "metal" | "wood";
  finish: "matte" | "satin" | "gloss";
}

export interface BodyProperties {
  bodyHidden?: boolean;
  bodyName?: string;
  appearance?: BodyAppearance;
}

export type ExtrudeOperation = "new" | "join" | "cut" | "intersect";

/** A revolve is a profile swept around an in-plane sketch axis. */
export type ModelAxisRef = { kind: "edge"; bodyId: string; edge: EdgeRef } | { kind: "datum"; featureId: string };
export function axisDependencies(axis: RevolveAxis): string[] {
  if (axis.kind === "datum") return [axis.featureId];
  return axis.kind === "edge" ? [axis.bodyId, ...axis.edge.faces.map(face => face.source)] : [];
}

export type RevolveAxis =
  | ModelAxisRef
  | { kind: "line"; curveId: string }
  | { kind: "reference"; axis: "x" | "y" };

export interface RevolveFeature {
  /** Visibility of the body created by a new-body operation. */
  bodyHidden?: boolean;
  bodyName?: string;
  appearance?: BodyAppearance;
  targetBodyId?: string;
  id: string;
  type: "revolve";
  name: string;
  sketchId: string;
  regions: string[];
  axis: RevolveAxis;
  /** Degrees, 1–360. */
  angle: number;
  direction: "ccw" | "cw";
  operation: ExtrudeOperation;
  suppressed?: boolean;
}

export interface ExtrudeFeature {
  /** Region bound to the original body ID when a new-body extrude gains multiple profiles. */
  primaryRegion?: string;
  /** Presentation of additional outputs, keyed by stable output ID. */
  outputProperties?: Record<string, BodyProperties>;
  /** Visibility of the body created by a new-body operation. */
  bodyHidden?: boolean;
  bodyName?: string;
  appearance?: BodyAppearance;
  targetBodyId?: string;
  id: string;
  type: "extrude";
  name: string;
  /** The sketch feature this extrude consumes. */
  sketchId: string;
  /** Selected region ids; empty means the current auto/largest fallback. */
  regions: string[];
  height: number;
  /** Signed displacement along the support normal for blind extrudes. */
  reverseHeight?: number;
  startOffset?: number;
  operation: ExtrudeOperation;
  /** Two-sided extrude (the sketch plane is the midplane). */
  symmetric: boolean;
  /** Blind uses `height`; throughAll cuts through the current body. */
  end: ExtrudeEnd;
  limit?: ExtrudeLimit;
  startLimit?: ExtrudeLimit;
  endOffset?: number;
  suppressed?: boolean;
}

/**
 * A constant-radius fillet on edges of the current body. The edges are stable
 * face-pair refs, never kernel hashes; the worker resolves them against the
 * prefix solid at rebuild time.
 */
export interface FilletFeature {
  id: string;
  type: "fillet";
  name: string;
  edges: EdgeRef[];
  radius: number;
  suppressed?: boolean;
}

/** A constant-distance chamfer on edges of the current body. */
export interface ChamferFeature {
  id: string;
  type: "chamfer";
  name: string;
  edges: EdgeRef[];
  distance: number;
  suppressed?: boolean;
}

/**
 * A shell (hollow) operation on the current body. `faces` are the faces to
 * remove, i.e. the openings; `thickness` is the wall left behind. Faces are
 * stable refs, never kernel hashes.
 */
export interface ShellFeature {
  /** Whole-body shell with a sealed cavity; face-based shells omit this field. */
  targetBodyId?: string;
  id: string;
  type: "shell";
  name: string;
  faces: TopoRef[];
  thickness: number;
  suppressed?: boolean;
}

/**
 * Move planar faces along their normal. A positive distance pushes outward;
 * a negative distance cuts inward. Faces are stable refs and must all be
 * parallel; the worker rejects non-prismatic neighbours instead of producing a
 * step.
 */
export interface OffsetFaceFeature {
  id: string;
  type: "offset";
  name: string;
  faces: TopoRef[];
  distance: number;
  suppressed?: boolean;
}

export interface SeamFeature {
  type: "seam";
  id: string;
  name: string;
  targetBodyId: string;
  rim: TopoRef;
  mate?: BodyFaceTarget;
  clearance: number;
  suppressed?: boolean;
}

export interface CombineFeature {
  id: string;
  type: "combine";
  name: string;
  targetBodyId: string;
  toolBodyId: string;
  operation: Exclude<ExtrudeOperation, "new">;
  keepTool: boolean;
  suppressed?: boolean;
}

export interface BodyRotation {
  axis: "X" | "Y" | "Z";
  pivot: Vec3;
  angle: number;
}

export interface StepImportFeature extends BodyProperties {
  id: string;
  type: "stepImport";
  name: string;
  filename: string;
  partKey?: string;
  parts?: { key: string; name: string }[];
  outputProperties?: Record<string, BodyProperties>;
  source: string;
  suppressed?: boolean;
}

export interface MirrorBodyFeature extends BodyProperties {
  id: string;
  type: "mirror";
  cutFeatureId?: string;
  name: string;
  targetBodyId: string;
  plane: SplitPlane;
  suppressed?: boolean;
}

export interface FaceAlignment {
  source?: BodyFaceTarget;
  destination?: BodyFaceTarget;
  clearance: number;
}

export interface MoveBodyFeature extends BodyProperties {
  /** Keep the source and create an independent body with a stable output ID derived from this step. */
  copy?: boolean;
  id: string;
  type: "move";
  name: string;
  targetBodyId: string;
  /** Translation along the world X, Y and Z axes, in millimetres. */
  delta: Vec3;
  rotation?: BodyRotation;
  alignment?: FaceAlignment;
  suppressed?: boolean;
}

export type SplitPlane = { kind: "world"; plane: WorldPlane } | { kind: "datum"; featureId: string };

export interface SplitBodyFeature {
  type: "split";
  id: string;
  name: string;
  targetBodyId: string;
  plane: SplitPlane | ({ kind: "face" } & BodyFaceTarget);
  outputProperties?: Record<string, BodyProperties>;
  suppressed?: boolean;
}

export interface BodyPatternFeature {
  /** Extrude cut or its reflected layout on the same target. */
  cutFeatureId?: string;
  /** When the source is a Mirror cut, also repeat the original in each instance. */
  includeOriginalCut?: boolean;
  /** One-based stations in a single-row linear pattern or a circular cut pattern. The source occupies station 1. */
  skippedInstances?: number[];
  type: "pattern";
  id: string;
  name: string;
  targetBodyId: string;
  axis: "X" | "Y" | "Z";
  pitch: number;
  circular?: { pivot: Vec3; sweep: number; datumAxisId?: string };
  secondDirection?: { axis: "X" | "Y" | "Z"; count: number; pitch: number };
  /** Total instances including the source. */
  count: number;
  outputProperties?: Record<string, BodyProperties>;
  suppressed?: boolean;
}

export interface HoleCentre {
  sketchId: string;
  pointId: string;
}

export type HoleSeat =
  | { kind: "counterbore"; diameter: number; depth: number }
  | { kind: "countersink"; diameter: number; angle: number };

export interface HoleFeature {
  seat?: HoleSeat;
  type: "hole";
  id: string;
  name: string;
  targetBodyId: string;
  centres: HoleCentre[];
  size: "m3-clearance" | "m3-tap" | number;
  end: "blind" | "throughAll";
  depth: number;
  suppressed?: boolean;
}

export interface DatumPointFeature {
  type: "datumPoint";
  id: string;
  name: string;
  sketchId: string;
  pointId: string;
  hidden?: boolean;
  suppressed?: boolean;
}

export type DatumAxisSource = { edge: EdgeRef; face?: never } | { face: TopoRef; edge?: never };

export function datumAxisDependencies(axis: DatumAxisSource & { targetBodyId: string }): string[] {
  return [axis.targetBodyId, ...(axis.face ? [axis.face.source] : axis.edge.faces.map(f => f.source))];
}

export type DatumAxisFeature = DatumAxisSource & {
  type: "datumAxis";
  id: string;
  name: string;
  targetBodyId: string;
  suppressed?: boolean;
  hidden?: boolean;
};

export type Feature =
  | DatumPointFeature
  | DatumAxisFeature
  | HoleFeature
  | StepImportFeature
  | MirrorBodyFeature
  | BodyPatternFeature
  | SplitBodyFeature
  | SeamFeature
  | CombineFeature
  | MoveBodyFeature
  | SketchFeature
  | ExtrudeFeature
  | RevolveFeature
  | DatumPlaneFeature
  | FilletFeature
  | ChamferFeature
  | ShellFeature
  | OffsetFaceFeature;

export interface SavedSection {
  name: string;
  planeLabel: string;
  frame: PlaneFrame;
  offset: number;
  flip: boolean;
}

export interface TimelineGroup {
  id: string;
  name: string;
  members: string[];
}

/**
 * The whole persisted part. Plain JSON only: no kernel handles, no solver
 * output, no class instances. It must survive JSON.stringify -> JSON.parse.
 */
export interface Doc {
  schemaVersion: number;
  id: string;
  name: string;
  features: Feature[];
  groups?: TimelineGroup[];
  sections?: SavedSection[];
}

export function isSketchFeature(feature: Feature): feature is SketchFeature {
  return feature.type === "sketch";
}

export function isExtrudeFeature(feature: Feature): feature is ExtrudeFeature {
  return feature.type === "extrude";
}

export function isRevolveFeature(feature: Feature): feature is RevolveFeature {
  return feature.type === "revolve";
}

export function isDatumPlaneFeature(
  feature: Feature,
): feature is DatumPlaneFeature {
  return feature.type === "datum";
}

export function isFilletFeature(feature: Feature): feature is FilletFeature {
  return feature.type === "fillet";
}

export function isChamferFeature(feature: Feature): feature is ChamferFeature {
  return feature.type === "chamfer";
}

export function isShellFeature(feature: Feature): feature is ShellFeature {
  return feature.type === "shell";
}

export function isOffsetFaceFeature(
  feature: Feature,
): feature is OffsetFaceFeature {
  return feature.type === "offset";
}

/** A fillet or chamfer: both consume the current body along selected edges. */
export type EdgeBlendFeature = FilletFeature | ChamferFeature;

export function isEdgeBlendFeature(
  feature: Feature,
): feature is EdgeBlendFeature {
  return feature.type === "fillet" || feature.type === "chamfer";
}
