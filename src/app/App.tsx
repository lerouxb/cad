import { datumPlaneRefs } from "../core/doc/types";
import { linkLabel, parallelSketchPlanes, projectLinkedCurve } from "../core/sketch/linkedCurve";
import type { SketchCurveLink } from "../core/doc/types";
import { addChamfer, chamferCorner } from "../core/sketch/chamfer";
import { RebuildTimings } from "./RebuildTimings";
import type { BodyFaceTarget } from "../core/doc/types";
import { ExtrudeReferenceRow } from "./ExtrudeReferenceRow";
import { planeLabel, PlanarFaceChoices } from "./PlanarFaceChoices";
import { ModelPointPicks } from "./ModelPointPicks";
import { HoleControls, HolePointPicks, sameCentre, type HolePointOption } from "./HoleControls";
import { holeDiameter } from "../core/features/hole";
import { BodyPatternControls, patternTitle } from "./BodyPatternControls";
import { offsetSources } from "../core/sketch/offset";
import { SketchLayoutPopover } from "./SketchLayoutPopover";
import { expandLayouts, layoutCopies, layoutNames, withLayout, type SketchLayout } from "../core/sketch/layout";
import { DocumentHeader } from "./DocumentHeader";
import { loopSample, resolveRevolveAxis, revolveEndPreview } from "./revolvePreview";
import { PlaneBodyControls } from "./PlaneBodyControls";
import { SeamControls, opposingRim } from "./SeamControls";
import { CombineControls } from "./CombineControls";
import { objectNameInput } from "../ui/objectNameInput";
import { importedBodyId, type BodyOwner, patternInstances, patternParameterError, copyOutputId, splitOutputId, bodyCreatorId, createsBody, profileBodyId, supportBodySources, updateBodyProperties } from "../core/doc/bodies";
import { sketchBodyReference } from "../viewer/sketchBodyReference";
import { meshForBodies } from "../core/kernel/bodyMeshes";
import type { RenderedBody } from "../core/kernel/protocol";
import { AppearanceControls, BodyControls, MoveBodyControls } from "./BodyControls";
import { ModelNavigation } from "./ModelNavigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { FeatureDrawing } from "./FeatureDrawing";
import { DialogAnchorContext } from "./DialogLeader";
import { geometryOrigins } from "./geometryOrigins";
import { TimelineContents } from "./TimelineContents";
import { disbandGroup, groupSteps, liftFromGroup, renameGroup, stepGroup } from "../core/doc/groups";
import { TimelinePanel } from "./TimelinePanel";
import { useTimelineDrag } from "./useTimelineDrag";
import { copyDocument, createBlankDocument } from "../core/doc/create";
import {
  DEFAULT_EXAMPLE_ID,
  createExampleDocumentById,
} from "../core/doc/examples";
import {
  collectDatumFaceRefs,
  faceRefKey,
  refreshDatumFrames,
} from "../core/doc/datum";
import {
  datumDefinitionFrame, threePointPlane,
  flipFrame,
  frameFromHint,
  frameFromNormalAndOrigin,
  framesClose,
  isDefaultSupport,
  stabilizeFrame,
  supportFrame,
  supportLabel,
  offsetFrame,
  worldPlaneFrame,
  sketchToWorld,
} from "../core/doc/support";
import {
  applyProjectionGeometry, sharedVertex,
  newProjectionId,
  projectPointToPlane,
  projectedCircle,
  projectionHasDependents,
  sameProjectedLoops,
} from "../core/sketch/projection";
import {
  deleteLocalFile,
  type SaveResult,
  loadFileIndex,
  loadLocalFile,
  saveDoc,

  serializeDoc,
  type LocalFileEntry,
} from "../core/doc/persistence";
import {
  addChamferFeature,
  addDatumPlaneFeature,
  addExtrudeFeature,
  placeBodyOperation,
  addFilletFeature,
  addOffsetFaceFeature,
  addSketchFeature,
  datumPlaneFeatures,
  deleteFeature,
  extrudesForSketch,
  findFeature,
  moveFeature,
  insertFeature,
  nextFeatureName,
  featureInsertionIndex,
  primaryExtrudeFeature,
  primarySketch,
  primarySketchFeature,
  addRevolveFeature,
  addShellFeature,
  renameDocument,
  renameFeature,
  setDatumPlaneHidden,
  setFeatureSuppressed,
  sketchFeatureById,
  updateChamferFeature,
  updateDatumPlaneFeature,
  updateEdgeBlendFeature,
  updateExtrudeFeature,
  updateFeature,
  updateFilletFeature,
  updateOffsetFaceFeature,
  updateRevolveFeature,
  updateShellFeature,
  updateSketchFeature,
} from "../core/doc/selectors";
import {
  isChamferFeature,
  isDatumPlaneFeature,
  isEdgeBlendFeature,
  isExtrudeFeature,
  isFilletFeature,
  isOffsetFaceFeature,
  isRevolveFeature,
  isShellFeature,
  isSketchFeature,
  datumAxisDependencies, type DatumAxisSource, type DatumPlaneDefinition,
  type DatumPlaneFeature,
  type Doc,
  type EdgeBlendFeature,
  type ExtrudeFeature,
  type Feature,
  type OffsetFaceFeature,
  type MoveBodyFeature,
  type SeamFeature,
  type CombineFeature,
  type SplitBodyFeature,
  type MirrorBodyFeature,
  type StepImportFeature,
  type BodyPatternFeature,
  type HoleFeature,
  type HoleCentre,
  type BodyAppearance,
  type PlaneRef,
  type RevolveAxis,
  type RevolveFeature,
  type ShellFeature,
  type SketchFeature,
  type WorldPlane,
} from "../core/doc/types";
import { extrudeOutputGroups, selectExtrudeRegions } from "../core/features/extrude";
import { revolveProfileError } from "../core/features/revolve";
import { replacePickedInput } from "./pickRecovery";
import { KernelClient } from "../core/kernel/client";
import type {
  BodyMesh,
  EdgeRef,
  FeatureBuildStatus,
  KernelFeature,
  MeasureResult,
  MeasureTarget,
  TopoRef,
} from "../core/kernel/protocol";
import { edgeRefKey } from "../core/kernel/protocol";
import { formatArea, formatLength } from "../core/format";
import { extractKernelFeatures, featureCacheKey, rootCacheKey, rebuildDocument } from "../core/rebuild/engine";
import { canonicalJson, stableHash } from "../core/rebuild/hash";
import {
  RebuildCache,
  type FeatureResult,
  type FeatureStatus,
} from "../core/rebuild/types";
import {
  addArc,
  addCenterArc,
  addCenterRectangle,
  addCircle,
  addCircleByDiameter,
  addCircleThroughPoints,
  addFillet,
  addOrientedRectangle,
  addPoint,
  addPolyline,
  addRectangle,
  addSlot,
  addRegularPolygon,
  addTangentArc,
  emptySketch,
  newId,
  type DraftVertex,
} from "../core/sketch/create";
import {
  applicableConstraints,
  applyConstraint,
  constraintLabel,
  constructionState,
  toggleConstruction,
  type ConstraintAction,
} from "../core/sketch/constraints";
import {
  addDimension,
  dimensionCanDrive,
  dimensionTargetForSelection,
  removeConstraint,
  setDimensionDriving,
  setDimensionPlacement,
  type DimensionPlacement,
  type DimensionTarget,
} from "../core/sketch/dimensions";
import { clampDemoDrag, isDemoSketch } from "../core/sketch/demo";
import { deleteEntities } from "../core/sketch/edit";
import {
  applySolution,
  arcGeometry,
  arcPointAt,
  curveRadius,
  distance,
  sketchGeometry,
  updateConstraintValue,
} from "../core/sketch/geometry";
import { formatGridStep, type GridStep } from "../core/sketch/grid";
import {
  regionAtPoint,
  regionsFullyInsidePolygon,
  canonicalRegionIds,
  regionsFromSketch,
  regionsIntersectingPolygon,
} from "../core/sketch/loops";
import { frozenSupportPoints } from "../core/sketch/drag";
import {
  initSolver,
  isSolverReady,
  solveDragTargets,
  solveSketch,
  type DragTarget,
  type SolveOutcome,
} from "../core/sketch/solver";
import { splitCurveAt, trimCurveAt } from "../core/sketch/trim";
import { findSketchPoint, type Sketch } from "../core/sketch/types";
import type { PlaneFrame, Vec2, Vec3 } from "../core/types";
import { constraintParticipantSummary } from "../sketch/constraintMarks";
import {
  SketchCanvas,
  type ArcSpec,
  type ArcVariant,
  type CircleSpec,
  type CircleVariant,
  type RectangleSpec,
  type RectangleVariant,
  type SketchTool,
  type SketchTone,
} from "../sketch/SketchCanvas";
import { useHistory } from "../ui/useHistory";
import {
  applyTheme,
  highlighterColor,
  loadTheme,
  sketchPalette,
  type ThemeSettings,
} from "./theme";
import {
  Viewport,
  type BodyPick,
  type ModelPickFilter,
  type ExtrudeHandle,
  type ModelPickTool,
  type PickInfo,
  type SketchOverlayData,
} from "../viewer/Viewport";
import { offsetHintFor } from "../viewer/offsetHint";
import { FeaturePopover } from "./FeaturePopover";
import { SupportPopover } from "./SupportPopover";
import {
  DatumPlanePopover, draftPlaneDefinition,
  type DatumPlaneDraft,
  type DatumSupportOption,
} from "./DatumPlanePopover";
import { SelectionPopover } from "./SelectionPopover";
import { ProfilePopover } from "./ProfilePopover";
import { BodySelectionPopover } from "./BodySelectionPopover";
import { FitCheck } from "./FitCheck";
import { SectionControls } from "./SectionControls";
import { ExportPopover } from "./ExportPopover";
import { MeasurePopover } from "./MeasurePopover";
import { FaceSelectionPopover } from "./FaceSelectionPopover";
import { ShellPopover } from "./ShellPopover";
import { OffsetFacePopover } from "./OffsetFacePopover";
import { RevolvePopover } from "./RevolvePopover";
import { SolidBlendPopover } from "./SolidBlendPopover";
import { FilletPopover } from "./FilletPopover";
import { ProjectPopover } from "./ProjectPopover";
import type { PopoverPosition } from "./StagePopover";

type LoadState = "loading" | "ready" | "error";

interface EditorState {
  doc: Doc;
  /** Solver output for the sketch the editor last solved. Derived, not persisted. */
  solved: SolveOutcome | null;
  /** Which sketch feature `solved` belongs to. */
  solvedFor: string | null;
}

interface TreeFeatureState {
  status: FeatureStatus | "pending";
  messages: string[];
  result: FeatureResult | null;
  worker: FeatureBuildStatus | null;
  cached: boolean;
}

function sketchGeometryLabel(sketch: Sketch): string {
  const curves = sketch.curves.length;
  if (curves) return `${curves} curve${curves === 1 ? "" : "s"}`;
  const points = sketch.points.filter(point => !point.reference).length;
  return points ? `${points} point${points === 1 ? "" : "s"}` : "empty";
}

function datumDefinitionLabel(definition: DatumPlaneDefinition): string {
  if (definition.kind === "threePoints") return "through 3 points";
  if (definition.kind === "angled") return `${definition.angle}° about axis`;
  return definition.kind === "offset"
    ? `offset ${definition.distance} mm`
    : "midplane";
}

/** Resolve the selected step; null means "no step selected, show the end". */
function resolveActiveFeature(doc: Doc, featureId: string | null): Feature | null {
  return featureId ? findFeature(doc, featureId) ?? null : null;
}

/** A sketch feature is edited directly; an extrude edits the sketch it consumes. */
function sketchForFeature(doc: Doc, feature: Feature | null): SketchFeature | null {
  if (!feature) return null;
  if (feature.type === "sketch") return feature;
  if (feature.type === "extrude" || feature.type === "revolve") {
    return sketchFeatureById(doc, feature.sketchId) ?? null;
  }
  return null;
}

/** What a step creates or references, shown as a chip on the step. */
type TimelineOutput = {
  op: "+" | "→";
  kind: "sketch" | "plane" | "point" | "axis" | "body";
  name: string;
};

const outputMarks = {
  "+": { label: "Creates", path: "M2 4h6 M5 1v6" },
  "→": { label: "References", path: "M0.5 4h9 M6.5 1l3 3-3 3" },
  "−": { label: "Consumes", path: "M2 4h6" },
};

function featureTimelineOutput(feature: Feature): TimelineOutput {
  if (isSketchFeature(feature)) {
    return { op: "+", kind: "sketch", name: feature.name };
  }
  if (feature.type === "datumPoint") return { op: "+", kind: "point", name: feature.name };
  if (feature.type === "datumAxis") return { op: "+", kind: "axis", name: feature.name };
  if (isDatumPlaneFeature(feature)) {
    return { op: "+", kind: "plane", name: feature.name };
  }
  if (feature.type === "move" && feature.copy) return { op: "+", kind: "body", name: "body" };
  if (
    feature.type === "hole" || feature.type === "seam" || feature.type === "combine" || feature.type === "move" || ((feature.type === "pattern" || feature.type === "mirror") && feature.cutFeatureId) ||
    isEdgeBlendFeature(feature) ||
    isShellFeature(feature) ||
    isOffsetFaceFeature(feature)
  ) {
    return { op: "→", kind: "body", name: "body" };
  }
  if (feature.type === "stepImport" || feature.type === "mirror" || feature.type === "pattern" || feature.type === "split") return { op: "+", kind: "body", name: "body" };
  if (isRevolveFeature(feature)) {
    return {
      op: feature.operation === "new" ? "+" : "→",
      kind: "body",
      name: "body",
    };
  }
  return {
    op: feature.operation === "new" ? "+" : "→",
    kind: "body",
    name: "body",
  };
}

/**
 * The extrude whose parameters the toolbar/region picker edits. Only an active
 * extrude step owns profile selection. A sketch step does not silently edit its
 * first consumer; use `extrude` to start a new draft or select the extrude step.
 */
function activeExtrudeFor(
  _doc: Doc,
  feature: Feature | null,
  _sketchFeature: SketchFeature | null,
): ExtrudeFeature | null {
  return feature?.type === "extrude" ? feature : null;
}

/**
 * What the feature popover should restore if the user cancels: the feature's
 * parameters and the mode from when the popover opened.
 */
type EditorBaseline = {
  feature: ExtrudeFeature;
  returnMode: "model" | "sketch";
};

/** A new extrude that exists only in the UI until profiles and parameters are
 * chosen. Nothing is written to the document until `extrude` is applied. */
interface ExtrudeDraft {
  id: string;
  sketchId: string;
  regions: string[];
  height: number;
  reverseHeight?: number;
  startOffset?: number;
  symmetric: boolean;
  operation: ExtrudeFeature["operation"];
  targetBodyId?: string;
  end: ExtrudeFeature["end"];
  limit?: ExtrudeFeature["limit"];
  startLimit?: ExtrudeFeature["limit"];
  endOffset?: number;
}

function usesExtrudeReference(feature: Pick<ExtrudeFeature, "end" | "startLimit">) {
  return feature.end === "toPlane" || (feature.end === "blind" && !!feature.startLimit);
}

interface RevolveDraft {
  mode: "new" | "edit";
  featureId: string;
  sketchId: string;
  regions: string[];
  axis: RevolveAxis | null;
  angle: number;
  direction: "ccw" | "cw";
  operation: ExtrudeFeature["operation"];
  targetBodyId?: string;
  anchorId: string | null;
}

function insertDraftExtrude(doc: Doc, draft: ExtrudeDraft) {
  return addExtrudeFeature(doc, draft.sketchId, draft);
}

function insertDraftRevolve(doc: Doc, draft: RevolveDraft) {
  if (!draft.axis || !draft.regions.length) return null;
  return addRevolveFeature(doc, draft.sketchId, draft.regions, draft.axis, draft.angle,
    draft.operation, draft.direction, { id: draft.featureId, afterFeatureId: draft.anchorId, targetBodyId: draft.targetBodyId });
}

/**
 * The 3D fillet/chamfer form. A new blend is a UI-only draft that previews
 * through the kernel; editing an existing one commits value/edge changes live
 * and `cancel` restores its baseline.
 */
interface BlendDraft {
  replaceEdgeKey?: string;
  kind: "fillet" | "chamfer";
  mode: "new" | "edit";
  featureId: string | null;
  edges: EdgeRef[];
  /** Fillet radius or chamfer distance, in millimetres. */
  value: number;
  /** Where a new feature is inserted; null appends at the end. */
  anchorId: string | null;
}

/** What the sketch cursor may pick. One filter at a time, from the tool row. */
type SketchSelectionFilter = "all" | "points" | "curves" | "dimensions";

/** Default size: a fraction of the shortest selected edge, clamped to sane mm. */
function defaultBlendValue(
  mesh: BodyMesh | null,
  edges: readonly EdgeRef[],
): number {
  const lengths = edges
    .map((edge) => edge.hint.length)
    .filter((length): length is number => (length ?? 0) > 1e-6);
  const bounds = mesh?.stats.bounds;
  const minBody = bounds
    ? Math.min(bounds[3] - bounds[0], bounds[4] - bounds[1], bounds[5] - bounds[2])
    : 12;
  const basedOnEdge =
    lengths.length > 0 ? Math.min(...lengths) * 0.15 : minBody * 0.1;
  return Math.max(0.5, Math.min(5, Math.round(basedOnEdge * 10) / 10));
}

/** A plausible starting wall: 10% of the body's shortest dimension. */
function defaultOffsetDistance(mesh: BodyMesh | null): number {
  const bounds = mesh?.stats.bounds;
  const shortest = bounds
    ? Math.min(bounds[3] - bounds[0], bounds[4] - bounds[1], bounds[5] - bounds[2])
    : 12;
  return Math.max(0.5, Math.min(5, Math.round(shortest * 0.1 * 10) / 10));
}

function defaultShellThickness(mesh: BodyMesh | null): number {
  const bounds = mesh?.stats.bounds;
  const shortest = bounds
    ? Math.min(bounds[3] - bounds[0], bounds[4] - bounds[1], bounds[5] - bounds[2])
    : 12;
  return Math.max(0.5, Math.min(5, Math.round(shortest * 0.1 * 10) / 10));
}

function edgeBodyPick(edge: EdgeRef): BodyPick {
  return {
    kind: "edge",
    id: `edge-${edgeRefKey(edge)}`,
    edgeRef: edge,
  };
}

function measureTargetKey(pick: BodyPick): string {
  if (pick.kind === "face" && pick.ref) return `face:${faceRefKey(pick.ref)}`;
  if (pick.kind === "edge" && pick.edgeRef) {
    return `edge:${edgeRefKey(pick.edgeRef)}`;
  }
  return pick.id;
}

function faceBodyPick(ref: TopoRef): BodyPick {
  return {
    kind: "face",
    id: `face-${faceRefKey(ref)}`,
    ref,
  };
}

function revolveAxisForPick(
  sketch: Sketch,
  entityId: string,
): RevolveAxis | null {
  if (entityId === "axis-x") return { kind: "reference", axis: "x" };
  if (entityId === "axis-y") return { kind: "reference", axis: "y" };
  const curve = sketch.curves.find(
    (candidate) =>
      candidate.id === entityId &&
      candidate.type === "line" &&
      candidate.reference !== true,
  );
  return curve ? { kind: "line", curveId: entityId } : null;
}

function pointToSegmentDistance(
  point: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq,
          ),
        );
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

/**
 * The model axis pick: the nearest sketch line or X/Y reference within a small
 * plane-local tolerance. A line must be clicked on its drawn segment, not its
 * infinite extension; the X/Y references are the drawn axes.
 */
function revolveAxisKey(axis: RevolveAxis | null): string {
  if (!axis) return "";
  if (axis.kind === "edge") return edgeRefKey(axis.edge);
  if (axis.kind === "datum") return axis.featureId;
  return axis.kind === "line" ? `line:${axis.curveId}` : `ref:${axis.axis}`;
}

function revolveAxisAtPoint(
  sketch: Sketch,
  point: readonly [number, number],
): RevolveAxis | null {
  const candidateIds = new Set(sketch.curves.map(c => c.id));
  sketch = expandLayouts(sketch).sketch;
  const points = sketchGeometry(sketch).points;
  let best: { axis: RevolveAxis; distance: number } | null = null;
  for (const curve of sketch.curves) {
    if (curve.type !== "line" || curve.reference === true || !candidateIds.has(curve.id)) continue;
    const a = points[curve.a];
    const b = points[curve.b];
    if (!a || !b) continue;
    const distance = pointToSegmentDistance(point, a, b);
    if (!best || distance < best.distance) {
      best = { axis: { kind: "line", curveId: curve.id }, distance };
    }
  }
  const toX = Math.abs(point[1]);
  if (!best || toX < best.distance) {
    best = { axis: { kind: "reference", axis: "x" }, distance: toX };
  }
  const toY = Math.abs(point[0]);
  if (!best || toY < best.distance) {
    best = { axis: { kind: "reference", axis: "y" }, distance: toY };
  }
  return best && best.distance <= 2.5 ? best.axis : null;
}


/** Local sketch point -> world, using the resolved plane frame. */
function sketchDrawingCurves(sketch: Sketch, geometry: ReturnType<typeof sketchGeometry>,
  revolveAxisPicking = false, draftAxisHover: RevolveAxis | null = null) {
  const axisCandidates = revolveAxisPicking ? new Set(sketch.curves.map(c => c.id)) : null;
  if (sketch.layouts?.length) {
    sketch = expandLayouts(applySolution(sketch, geometry)).sketch;
    geometry = sketchGeometry(sketch);
  }
  const curves: Array<SketchOverlayData["curves"][number]> = [];
  const points = geometry.points;
  for (const curve of sketch.curves) {
    if (curve.type === "line") {
      const a = points[curve.a];
      const b = points[curve.b];
      if (a && b) {
        curves.push({
          points: [a, b],
          ...(curve.construction ? { construction: true } : {}),
          ...(axisCandidates?.has(curve.id) ? { candidate: true } : {}),
          ...(draftAxisHover?.kind === "line" &&
          draftAxisHover.curveId === curve.id
            ? { hover: true }
            : {}),
        });
      }
    } else if (curve.type === "circle") {
      const center = points[curve.center];
      const radius = geometry.radii[curve.id] ?? curve.radius;
      if (!center) continue;
      const samples: Array<[number, number]> = [];
      for (let index = 0; index <= 64; index++) {
        const angle = (index / 64) * Math.PI * 2;
        samples.push([
          center[0] + Math.cos(angle) * radius,
          center[1] + Math.sin(angle) * radius,
        ]);
      }
      curves.push({
        points: samples,
        ...(curve.construction ? { construction: true } : {}),
      });
    } else {
      const arc = arcGeometry(curve, points);
      if (!arc) continue;
      curves.push({
        points: Array.from({ length: 33 }, (_, index) =>
          arcPointAt(arc, index / 32),
        ),
        ...(curve.construction ? { construction: true } : {}),
      });
    }
  }
  return curves;
}

interface ShellDraft {
  /** Whole-body shell with a sealed cavity; face-based shells omit this field. */
  targetBodyId?: string;
  replaceFaceKey?: string;
  mode: "new" | "edit";
  featureId: string | null;
  faces: TopoRef[];
  thickness: number;
  anchorId: string | null;
}

interface OffsetDraft {
  replaceFaceKey?: string;
  mode: "new" | "edit";
  featureId: string | null;
  faces: TopoRef[];
  /** Signed: positive is out along each face normal. */
  distance: number;
  anchorId: string | null;
}

/** Project picked body faces into the active sketch as fixed references. */
interface ProjectDraft {
  vertex?: boolean;
  repairVertexId?: string;
  curves: SketchCurveLink[];
  sketchId: string;
  faces: TopoRef[];
  edges: EdgeRef[];
  returnMode: "model" | "sketch";
}

const PENDING_CONFLICT_ID = "pending-conflict";

export function App({ saved }: { saved: Doc | null }) {
  const [initialEditor] = useState<EditorState>(() => {
    if (saved) return { doc: saved, solved: null, solvedFor: null };
    return {
      doc: createExampleDocumentById(DEFAULT_EXAMPLE_ID),
      solved: null,
      solvedFor: null,
    };
  });
  const history = useHistory<EditorState>(initialEditor);
  const { state: editor, getState, commit, replace, reset, undo, redo, endMerge } =
    history;
  const doc = editor.doc;
  const [openedSavedDocument, setOpenedSavedDocument] = useState(Boolean(saved));
  const needsSave = !openedSavedDocument || history.canUndo || history.canRedo;
  // Opening a document leaves the history cursor empty; selecting a step is
  // explicit (TIMELINE.md).
  const [activeFeatureId, setActiveFeatureId] = useState<string | null>(null);
  const activeFeature = useMemo(
    () => resolveActiveFeature(doc, activeFeatureId),
    [doc, activeFeatureId],
  );
  const activeFeatureIndex = useMemo(
    () =>
      activeFeature
        ? doc.features.findIndex((feature) => feature.id === activeFeature.id)
        : -1,
    [doc, activeFeature],
  );
  const activeSketchFeature = useMemo(
    () => sketchForFeature(doc, activeFeature),
    [doc, activeFeature],
  );
  const activeExtrude = useMemo(
    () => activeExtrudeFor(doc, activeFeature, activeSketchFeature),
    [doc, activeFeature, activeSketchFeature],
  );
  const sketch = activeSketchFeature?.sketch ?? primarySketch(doc);
  const primarySketchId = primarySketchFeature(doc)?.id ?? null;
  const primaryExtrudeId = primaryExtrudeFeature(doc)?.id ?? null;
  const [extrudeDraft, setExtrudeDraft] = useState<ExtrudeDraft | null>(null);
  const [revolveDraft, setRevolveDraft] = useState<RevolveDraft | null>(null);
  const [revolveBaseline, setRevolveBaseline] =
    useState<RevolveFeature | null>(null);
  const [axisSource, setAxisSource] = useState<"sketch" | "edge">("sketch");
  const [revolveAxisPicking, setRevolveAxisPicking] = useState(false);
  /** A new draft's model profile pick (DRAFT_VIEW §5). */
  const [draftProfilePicking, setDraftProfilePicking] = useState(false);
  /** The draft region under the cursor while that pick is armed. */
  const [draftProfileHover, setDraftProfileHover] = useState<string | null>(
    null,
  );
  /** The axis candidate under the cursor while the axis pick is armed. */
  const [draftAxisHover, setDraftAxisHover] = useState<RevolveAxis | null>(
    null,
  );
  const [datumDraft, setDatumDraft] = useState<DatumPlaneDraft | null>(null);
  const storedRegionIds = revolveDraft
    ? revolveDraft.regions
    : extrudeDraft
      ? extrudeDraft.regions
      : activeExtrude?.regions;

  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => loadTheme());
  const palette = useMemo(() => sketchPalette(themeSettings), [themeSettings]);
  const [mode, setMode] = useState<"model" | "sketch">("model");
  const sketchContext = mode === "sketch" && activeFeature?.type === "sketch"
    ? JSON.stringify([doc.id, activeFeature.id]) : null;
  const [slicedSketch, setSlicedSketch] = useState<string | null>(null);
  if (slicedSketch !== null && slicedSketch !== sketchContext) setSlicedSketch(null);
  const sketchSliced = sketchContext !== null && slicedSketch === sketchContext;
  const [tool, setTool] = useState<SketchTool>("select");
  const [dimensionRequest, setDimensionRequest] = useState<{
    target: DimensionTarget;
    seq: number;
  } | null>(null);
  const dimensionRequestSeq = useRef(0);
  const [filletRadius, setFilletRadius] = useState(5);
  const [cornerKind, setCornerKind] = useState<"fillet" | "chamfer">("fillet");
  const [filletOpen, setFilletOpen] = useState(false);
  const [filletRadiusBefore, setFilletRadiusBefore] = useState<number | null>(
    null,
  );
  const [layoutDraft, setLayoutDraft] = useState<SketchLayout | null>(null);
  const [layoutPicking, setLayoutPicking] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  /** The profile family: filled regions selected in ordinary sketch editing. */
  const [modelProfileSource, setModelProfileSource] = useState<string | null>(null);
  const modelDraftOrigin = useRef<{ cursor: string | null } | null>(null);
  const [profileSelection, setProfileSelection] = useState<string[]>([]);
  /** A constraint selected through its mark; ephemeral, like geometry selection. */
  const [selectedConstraintId, setSelectedConstraintId] = useState<
    string | null
  >(null);
  const [cancelToken, setCancelToken] = useState(0);
  const [fitToken, setFitToken] = useState(0);
  const [referenceDimensions, setReferenceDimensions] = useState(false);
  const [gridStep, setGridStep] = useState<GridStep>("auto");
  const [resolvedGridStep, setResolvedGridStep] = useState(10);
  const [gridPixels, setGridPixels] = useState(20);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [zoomPreset, setZoomPreset] = useState("fit");
  const handleZoomChange = useCallback((percent: number): void => {
    setZoomPreset(String(percent));
  }, []);
  const [zoomRequest, setZoomRequest] = useState<{
    seq: number;
    value: "fit" | number;
  } | null>(null);
  const [solveError, setSolveError] = useState<SolveOutcome | null>(null);
  const [lostFaceRefs, setLostFaceRefs] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const markFaceRefLost = useCallback((key: string, lost: boolean): void => {
    setLostFaceRefs((current) => {
      if (current.has(key) === lost) return current;
      const next = new Set(current);
      if (lost) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  /** A constraint that would be valid on its own but made the sketch
   * inconsistent. It is shown as an active chip so the same click releases it;
   * it is not written to the document. */
  const [pendingConstraint, setPendingConstraint] =
    useState<ConstraintAction | null>(null);
  const dimensionEditSeq = useRef(0);
  const [dimensionEditRequest, setDimensionEditRequest] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const [trimNotice, setTrimNotice] = useState<string | null>(null);
  /** Result of a delete that skipped fixed reference geometry (SELECTION O9). */
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);
  const [solverState, setSolverState] = useState<LoadState>("loading");
  const [solverError, setSolverError] = useState<string | null>(null);
  const [renderedBodies, setRenderedBodies] = useState<RenderedBody[]>([]);
  const mesh = useMemo(() => meshForBodies(renderedBodies), [renderedBodies]);
  const [isolatedBody, setIsolatedBody] = useState<string | null>(null);
  const [roundTripMs, setRoundTripMs] = useState<number | null>(null);
  const [assemblyProgress, setAssemblyProgress] = useState<string | null>(null);
  const [readingExample, setReadingExample] = useState(false);
  const exampleRequest = useRef(0);
  const [kernelState, setKernelState] = useState<LoadState>("loading");
  const [kernelError, setKernelError] = useState<string | null>(null);
  const [consumedAt, setConsumedAt] = useState<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  const [axesByBuildKey, setAxesByBuildKey] = useState<ReadonlyMap<string, [Vec3, Vec3]>>(new Map());
  const [workerStatuses, setWorkerStatuses] = useState<FeatureBuildStatus[]>([]);
  const [stepDrawings, setStepDrawings] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [kernelVersion, setKernelVersion] = useState(0);
  const [bodyPick, setBodyPick] = useState<BodyPick | null>(null);
  /** Ephemeral model edge multi-selection; App owns the policy. */
  const [edgeSelection, setEdgeSelection] = useState<BodyPick[]>([]);
  /** Ephemeral model face multi-selection; the shell's open-face input. */
  const [faceSelection, setFaceSelection] = useState<BodyPick[]>([]);
  const [modelFilter, setModelFilter] = useState<ModelPickFilter>("all");
  const [modelTool, setModelTool] = useState<ModelPickTool>("select");
  const [sketchFilter, setSketchFilter] =
    useState<SketchSelectionFilter>("all");
  const [rectVariant, setRectVariant] = useState<RectangleVariant>("corner");
  const [polygonSides, setPolygonSides] = useState(6);
  const [circleVariant, setCircleVariant] = useState<CircleVariant>("center");
  const [arcVariant, setArcVariant] = useState<ArcVariant>("3-point");
  const [selectOther, setSelectOther] = useState<PickInfo | null>(null);
  const [bodyPopoverPosition, setBodyPopoverPosition] =
    useState<PopoverPosition>({ x: 22, y: 138 });
  const [blendDraft, setBlendDraft] = useState<BlendDraft | null>(null);
  const [blendBaseline, setBlendBaseline] = useState<EdgeBlendFeature | null>(
    null,
  );
  const [shellDraft, setShellDraft] = useState<ShellDraft | null>(null);
  const [shellBaseline, setShellBaseline] = useState<ShellFeature | null>(null);
  const [offsetDraft, setOffsetDraft] = useState<OffsetDraft | null>(null);
  const [offsetBaseline, setOffsetBaseline] =
    useState<OffsetFaceFeature | null>(null);
  /** The body before the offset draft; shown as a ghost while previewing. */
  const [offsetGhostMesh, setOffsetGhostMesh] = useState<BodyMesh | null>(null);
  const [projectDraft, setProjectDraft] = useState<ProjectDraft | null>(null);
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);
  const projectApplySeq = useRef(0);
  const [editorOpen, setEditorOpen] = useState(false);
  /** An extrude/revolve preview owns the model canvas (see DRAFT_VIEW D10). */
  const draftStageOpen =
    extrudeDraft !== null ||
    revolveDraft !== null ||
    (editorOpen &&
      (activeFeature?.type === "extrude" ||
        activeFeature?.type === "revolve"));
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportEditId, setSupportEditId] = useState<string | null>(null);
  const [planePick, setPlanePick] = useState<{ id: string; row: "start" | "end" | "source" | "destination" | "rim" | "mate" | "split" } | null>(null);
  const [supportPicking, setSupportPicking] = useState(false);
  const [supportPlane, setSupportPlane] = useState<WorldPlane>("XY");
  const [supportDatumId, setSupportDatumId] = useState<string | null>(null);
  const [supportFaceFlipped, setSupportFaceFlipped] = useState(false);
  const [creationAnchorId, setCreationAnchorId] = useState<string | null>(null);
  const [creationAtStart, setCreationAtStart] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState(new Set<string>());
  const [timelineMenu, setTimelineMenu] = useState<{
    anchorId: string | null;
    atStart: boolean;
    pointSource?: HoleCentre;
    editPointId?: string;
    kind: "datumPoint" | "hole" | "repairBody" | "outputs" | "insert" | "actions" | "delete" | "group" | "body" | "move" | "combine" | "seam" | "split" | "mirror" | "pattern" | "appearance";
    bodyId?: string;
    listScroll?: number;
    appearance?: BodyAppearance;
    pickingHoleTarget?: boolean;
    bodyOperation?: SeamFeature | HoleFeature | MoveBodyFeature | CombineFeature | MirrorBodyFeature | SplitBodyFeature | BodyPatternFeature;
    trigger: HTMLElement;
  } | null>(null);
  const [editorBaseline, setEditorBaseline] = useState<EditorBaseline | null>(
    null,
  );
  const [popoverPosition, setPopoverPosition] = useState<PopoverPosition>({
    x: 22,
    y: 138,
  });
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);
  const [lastDurableDocument, setLastDurableDocument] = useState<Doc | null>(saved);
  const [saveResult, setSaveResult] = useState<SaveResult>("saved");
  const autosaveFailed = saveResult !== "saved";
  const storageMessage = saveResult === "conflict" ? "Another tab changed or removed this file. Make a copy to save your edits, or download editable .cad." : autosaveFailed ? "Browser storage could not save this document. Download editable .cad to keep your changes." : null;
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [stepImportPreview, setStepImportPreview] = useState<StepImportFeature | null>(null);
  const modeBeforeImport = useRef<typeof mode | null>(null);
  const importDraft = fileMenuOpen ? stepImportPreview : null;
  const [exampleMenuOpen, setExampleMenuOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [exportBodyId, setExportBodyId] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"stl" | "step" | null>(null);
  const [exportPosition, setExportPosition] = useState<PopoverPosition>({
    x: 22,
    y: 96,
  });
  const [measureOpen, setMeasureOpen] = useState(false);
  const [measureTargets, setMeasureTargets] = useState<BodyPick[]>([]);
  const [measureAnswer, setMeasureAnswer] = useState<{
    picks: readonly BodyPick[]; key: string; result?: MeasureResult; error?: string;
  } | null>(null);
  const [measurePosition, setMeasurePosition] = useState<PopoverPosition>({
    x: 22,
    y: 138,
  });
  /** A sketch draft/marquee/dimension target owns the canvas (MODES R1). */
  const [sketchGesture, setSketchGesture] = useState(false);
  const [fileIndex, setFileIndex] = useState<LocalFileEntry[]>([]);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(
    null,
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timelineTrackRef = useRef<HTMLDivElement>(null);

  const scrollTimelineToEnd = useCallback((): void => {
    const scroll = (): void => {
      const track = timelineTrackRef.current;
      if (!track) return;
      track.scrollLeft = track.scrollWidth - track.clientWidth;
    };
    scroll();
    requestAnimationFrame(() => requestAnimationFrame(scroll));
  }, []);
  useEffect(() => {
    scrollTimelineToEnd();
  }, [scrollTimelineToEnd]);
  const clientRef = useRef<KernelClient | null>(null);
  const viewportRef = useRef<Viewport | null>(null);
  const [navigationViewport, setNavigationViewport] = useState<Viewport | null>(null);
  const [fitSection, setFitSection] = useState("");
  const [sectionFace, setSectionFace] = useState<TopoRef | null>(null);
  const [fitOpen, setFitOpen] = useState(false);
  const [fitLocation, setFitLocation] = useState<{ id: string; bodies: RenderedBody[] } | null>(null);
  const locatedBody = fitOpen && mode === "model" && fitLocation?.bodies === renderedBodies ? fitLocation.id : null;
  const clearFitLocation = useCallback(() => setFitLocation(null), []);
  const closeFit = () => { setFitOpen(false); clearFitLocation(); };
  const [sectionOpen, setSectionOpen] = useState(false);
  const [viewOptionsOpen, setViewOptionsOpen] = useState(false);
  const handleBodyPickRef = useRef<
    (pick: BodyPick | null, additive: boolean, info?: PickInfo) => void
  >(() => {});
  const handleMarqueeRef = useRef<
    (picks: readonly BodyPick[], additive: boolean) => void
  >(() => {});
  const handleProfilePickRef = useRef<
    (point: readonly [number, number] | null, additive: boolean) => void
  >(() => {});
  const handleProfileHoverRef = useRef<
    (point: readonly [number, number] | null) => void
  >(() => {});
  const handleProfileMarqueeRef = useRef<
    (
      points: ReadonlyArray<readonly [number, number]>,
      additive: boolean,
      tool: "box" | "lasso",
    ) => void
  >(() => {});
  const extrudeHandleHeightRef = useRef<(height: number, reverse?: boolean) => void>(() => {});
  const extrudeHandleEndRef = useRef<() => void>(() => {});
  const angleHandleAngleRef = useRef<(angle: number) => void>(() => {});
  const angleHandleEndRef = useRef<() => void>(() => {});
  const cancelBlendRef = useRef<() => void>(() => {});
  const blendDraftOpenRef = useRef(false);
  const shellDraftOpenRef = useRef(false);
  const offsetDraftOpenRef = useRef(false);
  const cancelShellRef = useRef<() => void>(() => {});
  const cancelOffsetRef = useRef<() => void>(() => {});
  const exportOpenRef = useRef(false);
  const measureOpenRef = useRef(false);
  const toggleMeasureRef = useRef<() => void>(() => {});
  const endMeasureRef = useRef<() => void>(() => {});
  const cancelOpenOperationRef = useRef<
    (options?: { history?: boolean }) => void
  >(() => {});
  const faceBoundaryCache = useRef(
    new Map<string, { frame: PlaneFrame; loops: Vec3[][] }>(),
  );
  const faceBoundaryPending = useRef(new Set<string>());
  const edgeBoundaryCache = useRef(
    new Map<string, { points: Vec3[]; closed: boolean }>(),
  );
  const edgeBoundaryPending = useRef(new Set<string>());
  const [rebuildCache] = useState(() => new RebuildCache());

  const geometry = useMemo(() => sketchGeometry(sketch), [sketch]);
  // Region fills can render from the raw sketch before the solver is ready.
  // Once it is, the ordered rebuild owns the solved sketch and its regions.
  const localRegions = useMemo(() => regionsFromSketch(sketch), [sketch]);
  const sketchOutcomes = useMemo(() => {
    const outcomes = new Map<string, SolveOutcome>();
    if (activeSketchFeature && editor.solvedFor === activeSketchFeature.id && editor.solved) {
      outcomes.set(activeSketchFeature.id, editor.solved);
    }
    return outcomes;
  }, [activeSketchFeature, editor.solved, editor.solvedFor]);
  // Selection is the history cursor: the stage always renders the prefix
  // through the selected step. Downstream steps stay in the timeline, paused.
  const buildDoc = useMemo(
    () =>
      activeFeatureIndex >= 0 &&
      activeFeatureIndex < doc.features.length - 1
        ? { ...doc, features: doc.features.slice(0, activeFeatureIndex + 1) }
        : doc,
    [doc, activeFeatureIndex],
  );
  // A new extrude appends to the document. A revolve inserts at its anchor.
  // Evaluate the same ordered prefix that editing the applied step will show.
  const bodyOperation = timelineMenu?.bodyOperation;
  const holeDraft = bodyOperation?.type === "hole" ? bodyOperation : undefined;
  const [linkedHolePoint, setLinkedHolePoint] = useState<HoleCentre>();
  const [linkedHoleTarget, setLinkedHoleTarget] = useState<string>();
  const pickingHoleTarget = !!holeDraft && timelineMenu?.pickingHoleTarget === true;
  const moveDraft = bodyOperation?.type === "move" ? bodyOperation : undefined;
  const seamDraft = bodyOperation?.type === "seam" ? bodyOperation : undefined;
  const combineDraft = bodyOperation?.type === "combine" ? bodyOperation : undefined;
  const patternDraft = bodyOperation?.type === "pattern" ? bodyOperation : undefined;
  const planeDraft = bodyOperation?.type === "mirror" || bodyOperation?.type === "split" ? bodyOperation : undefined;
  const previewTargetId = seamDraft?.targetBodyId ?? combineDraft?.targetBodyId ?? holeDraft?.targetBodyId;
  const previewToolId = combineDraft?.keepTool ? combineDraft.toolBodyId : undefined;
  const movePreviewId = moveDraft?.copy ? copyOutputId(moveDraft.id) : moveDraft?.targetBodyId;
  const visibleMesh = useMemo(() => {
    if (locatedBody) return meshForBodies(renderedBodies.filter(b => b.id === locatedBody));
    const hiddenIds = new Set(doc.features.flatMap(f => [
      ...(createsBody(f) && f.bodyHidden ? [f.type === "move" ? copyOutputId(f.id) : f.id] : []),
      ...Object.entries("outputProperties" in f ? f.outputProperties ?? {} : {}).filter(([, p]) => p.bodyHidden).map(([id]) => id),
    ]));
    const isolate = renderedBodies.some(body => body.id === isolatedBody);
    const visible = renderedBodies.filter(body =>
      (importDraft && bodyCreatorId(body.id) === importDraft.id) || (planeDraft?.type === "mirror" && body.id === (planeDraft.cutFeatureId ? planeDraft.targetBodyId : planeDraft.id)) || body.id === previewTargetId || body.id === seamDraft?.mate?.bodyId || body.id === movePreviewId || (patternDraft?.cutFeatureId && body.id === patternDraft.targetBodyId) || (patternDraft && bodyCreatorId(body.id) === patternDraft.id) || (isolate ? body.id === isolatedBody : !hiddenIds.has(body.id)));
    return visible.length === renderedBodies.length ? mesh : meshForBodies(visible);
  }, [mesh, renderedBodies, doc.features, isolatedBody, locatedBody, previewTargetId, seamDraft?.mate?.bodyId, movePreviewId, patternDraft, planeDraft, importDraft]);
  const pickingPlane = planePick?.id === (bodyOperation?.id ?? extrudeDraft?.id ?? (editorOpen ? activeFeatureId : null)) ? planePick : null;
  const modelAxisPicking = revolveAxisPicking && axisSource === "edge" && !!revolveDraft;
  const revolvePrefix = revolveDraft ? doc.features.slice(0, revolveDraft.mode === "edit"
    ? doc.features.findIndex(f => f.id === revolveDraft.featureId)
    : featureInsertionIndex(doc, revolveDraft.anchorId, [revolveDraft.sketchId])) : [];
  const previewDoc = useMemo(() => {
    if (modelAxisPicking && revolveDraft) {
      const index = revolveDraft.mode === "edit" ? doc.features.findIndex(f => f.id === revolveDraft.featureId)
        : featureInsertionIndex(doc, revolveDraft.anchorId, [revolveDraft.sketchId]);
      return { ...doc, features: doc.features.slice(0, index) };
    }
    if (importDraft) return { ...doc, features: [...doc.features, importDraft] };
    if (pickingHoleTarget && holeDraft) {
      const index = buildDoc.features.findIndex(f => f.id === holeDraft.id);
      return index < 0 ? buildDoc : { ...buildDoc, features: buildDoc.features.slice(0, index) };
    }
    if (pickingPlane) {
      const index = doc.features.findIndex(f => f.id === pickingPlane.id);
      if (index >= 0) return { ...doc, features: doc.features.slice(0, index) };
      return bodyOperation ? buildDoc : doc;
    }
    if (bodyOperation) {
      const part = placeBodyOperation(buildDoc, bodyOperation, activeFeatureId);
      const end = part.features.findIndex(feature => feature.id === bodyOperation.id) + 1;
      return { ...part, features: part.features.slice(0, end) };
    }
    if (extrudeDraft) {
      return extrudeDraft.regions.length
        ? insertDraftExtrude(doc, extrudeDraft)?.doc ?? doc
        : doc;
    }
    if (revolveDraft?.mode === "new") {
      const inserted = insertDraftRevolve(doc, revolveDraft);
      if (inserted) {
        const end = inserted.doc.features.indexOf(inserted.feature) + 1;
        return { ...doc, features: inserted.doc.features.slice(0, end) };
      }
    }
    return buildDoc;
  }, [doc, buildDoc, extrudeDraft, revolveDraft, bodyOperation, activeFeatureId, importDraft, pickingPlane, pickingHoleTarget, holeDraft, modelAxisPicking]);
  const transientId = extrudeDraft?.id ?? (revolveDraft?.mode === "new" ? revolveDraft.featureId : null);
  const previewFeatureId = bodyOperation?.id ?? transientId ?? (draftStageOpen ? activeFeature?.id : undefined);
  // Lost support is reported per face ref. Undo, document switches and deleted
  // features leave keys behind that no longer belong to this history; only
  // refs that still exist may affect diagnostics and cache keys.
  const currentFaceRefKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const feature of buildDoc.features) {
      if (isSketchFeature(feature) && feature.support.kind === "face") {
        keys.add(faceRefKey(feature.support.ref));
      }
    }
    for (const ref of collectDatumFaceRefs(buildDoc)) {
      keys.add(faceRefKey(ref));
    }
    return keys;
  }, [buildDoc]);
  const activeLostFaceRefs = useMemo(() => {
    if (lostFaceRefs.size === 0) return lostFaceRefs;
    let stale = false;
    const next = new Set<string>();
    for (const key of lostFaceRefs) {
      if (currentFaceRefKeys.has(key)) next.add(key);
      else stale = true;
    }
    return stale ? next : lostFaceRefs;
  }, [lostFaceRefs, currentFaceRefKeys]);
  const rebuild = useMemo(() => {
    if (solverState !== "ready") return null;
    return rebuildDocument(previewDoc, {
      cache: rebuildCache,
      sketchOutcomes,
      lostFaceRefs: activeLostFaceRefs,
      axesByBuildKey, consumedAt,
    });
  }, [
    previewDoc,
    solverState,
    sketchOutcomes,
    rebuildCache,
    activeLostFaceRefs, axesByBuildKey,
    consumedAt,
  ]);
  // Paused steps keep their drawings. An upstream geometry change gives every
  // dependent drawing a new key, even before that step is built again.
  const drawingKeys = useMemo(() => {
    let key = rootCacheKey(activeLostFaceRefs);
    const keys: string[] = [];
    for (const feature of doc.features) {
      key = featureCacheKey(feature, key);
      keys.push(key);
    }
    return keys;
  }, [doc.features, activeLostFaceRefs]);
  const wantedDrawingKeys = useMemo(() => new Set(drawingKeys), [drawingKeys]);
  const acceptStepDrawing = useEffectEvent((rawKey: string, path: string | null) => {
    const key = rawKey.replace(/\|preview$/, "");
    if (!wantedDrawingKeys.has(key)) return;
    setStepDrawings(previous => {
      const next = new Map([...previous].filter(([k]) => wantedDrawingKeys.has(k)));
      next.set(key, path);
      return next;
    });
  });
  // Let the stage present the new solid first. Request one hidden-line drawing
  // at a time and give fresh handle/slider input priority over the next one.
  useEffect(() => {
    for (const status of workerStatuses) {
      const rawKey = status.drawingKey;
      if (!rawKey) continue;
      const key = rawKey.replace(/\|preview$/, "");
      if (!wantedDrawingKeys.has(key) || stepDrawings.has(key)) continue;
      const timer = window.setTimeout(() => clientRef.current?.requestStepDrawing(rawKey), 100);
      return () => window.clearTimeout(timer);
    }
  }, [workerStatuses, stepDrawings, wantedDrawingKeys]);

  const activeSketchBuild = activeSketchFeature
    ? rebuild?.sketchById.get(activeSketchFeature.id) ?? null
    : null;
  const regions = activeSketchBuild?.regions ?? localRegions;
  const regionSelection = useMemo(() => {
    if (!storedRegionIds) return { ids: [], regions: [] };
    if (revolveDraft || extrudeDraft) {
      const wanted = new Set(canonicalRegionIds(regions, storedRegionIds));
      const selected = regions.filter(region => wanted.has(region.id));
      return { ids: selected.map(region => region.id), regions: selected };
    }
    return selectExtrudeRegions(regions, storedRegionIds);
  }, [regions, storedRegionIds, extrudeDraft, revolveDraft]);
  const activeRegionIds = regionSelection.ids;
  const activeRegions = regionSelection.regions;
  const selectedRegions = useMemo(
    () =>
      new Set(
        activeExtrude || extrudeDraft || revolveDraft
          ? activeRegionIds
          : profileSelection,
      ),
    [
      activeExtrude,
      extrudeDraft,
      revolveDraft,
      activeRegionIds,
      profileSelection,
    ],
  );
  const revolveSketch = revolveDraft
    ? rebuild?.sketchById.get(revolveDraft.sketchId)?.sketch ?? null
    : null;
  const revolveAxisCandidates = useMemo(
    () =>
      revolveSketch?.curves.filter((curve) => curve.type === "line") ?? [],
    [revolveSketch],
  );
  const revolveSelectedRegions = useMemo(() => {
    if (!revolveDraft) return [];
    const source = rebuild?.sketchById.get(revolveDraft.sketchId)?.regions ?? regions;
    const wanted = new Set(canonicalRegionIds(source, revolveDraft.regions));
    return source
      .filter((region) => wanted.has(region.id));
  }, [rebuild, regions, revolveDraft]);
  const revolveDraftError = useMemo(() => {
    if (!revolveDraft?.axis || !revolveSketch || revolveDraft.axis.kind === "edge" || revolveDraft.axis.kind === "datum") return null;
    const axis = resolveRevolveAxis(revolveSketch, revolveDraft.axis);
    if (!axis) return "The revolve axis is not available in this sketch.";
    return revolveProfileError(revolveSelectedRegions, axis);
  }, [revolveDraft, revolveSelectedRegions, revolveSketch]);
  const modelSketchOverlay = useMemo<SketchOverlayData | null>(() => {
    if (
      mode !== "model" ||
      (supportOpen && !supportEditId) ||
      datumDraft !== null ||
      !activeSketchFeature ||
      activeSketchFeature.suppressed ||
      (activeSketchFeature.hidden && !draftStageOpen && !supportOpen)
    ) {
      return null;
    }
    const points = geometry.points;
    const curves: Array<SketchOverlayData["curves"][number]> = [];
    const frame =
      activeSketchBuild?.frame ??
      (isDefaultSupport(activeSketchFeature.support)
        ? undefined
        : supportFrame(activeSketchFeature.support));

    // When a feature step or an open draft is active, show only the profile
    // loops that feature actually uses. The full sketch is still visible in
    // profile-selection mode.
    const usedProfiles =
      ((activeFeature?.type === "extrude" ||
        activeFeature?.type === "revolve") &&
        activeRegions.length > 0) ||
      ((extrudeDraft !== null || revolveDraft !== null) &&
        activeRegions.length > 0);
    const draftPicking =
      draftProfilePicking &&
      mode === "model" &&
      (extrudeDraft !== null ||
        revolveDraft !== null ||
        (editorOpen && activeFeature?.type === "extrude"));

    // A draft shows the sketch's fixed X/Y references as quiet dashed lines,
    // clipped to the drawn extent so the ±1000 mm construction axes never
    // dominate the model view. They are a view aid, not profile geometry.
    const draftOpen = draftStageOpen;
    const draftAxis =
      draftOpen && revolveDraft?.axis && revolveSketch
        ? resolveRevolveAxis(revolveSketch, revolveDraft.axis)
        : null;
    const external = revolveDraft?.axis?.kind === "edge" || revolveDraft?.axis?.kind === "datum";
    const endpoints = external && workerStatuses.find(s => s.featureId === revolveDraft.featureId &&
      s.buildKey === rebuild?.features.find(f => f.featureId === revolveDraft.featureId)?.cacheKey + "|preview")?.axis;
    const previewAxis = draftAxis ?? (endpoints ? { endpoints } : null);
    const revolveEnd =
      revolveDraft &&
      previewAxis &&
      revolveSelectedRegions.length > 0 &&
      !draftProfilePicking &&
      !revolveAxisPicking
        ? revolveEndPreview(
            revolveSelectedRegions,
            previewAxis,
            revolveDraft.angle,
            revolveDraft.direction,
            frame,
          )
        : null;
    const pushDraftReferences = (): void => {
      if (!draftOpen) return;
      let extent = 0;
      for (const curve of curves) {
        for (const [x, y] of curve.points) {
          extent = Math.max(extent, Math.abs(x), Math.abs(y));
        }
      }
      const span = Math.max(30, extent * 1.15);
      curves.push({
        points: [
          [-span, 0],
          [span, 0],
        ],
        reference: true,
        ...(revolveAxisPicking ? { candidate: true } : {}),
        ...(draftAxisHover?.kind === "reference" &&
        draftAxisHover.axis === "x"
          ? { hover: true }
          : {}),
      });
      curves.push({
        points: [
          [0, -span],
          [0, span],
        ],
        reference: true,
        ...(revolveAxisPicking ? { candidate: true } : {}),
        ...(draftAxisHover?.kind === "reference" &&
        draftAxisHover.axis === "y"
          ? { hover: true }
          : {}),
      });
    };
    const pushUserCurves = () =>
      curves.push(...sketchDrawingCurves(activeSketchFeature.sketch, geometry, revolveAxisPicking, draftAxisHover));
    const userPointOverlays = (): Array<{
      position: Vec2;
      construction?: boolean;
    }> =>
      activeSketchFeature.sketch.points.flatMap((point) => {
        const position = points[point.id];
        return position
          ? [
              {
                position,
                ...(point.construction ? { construction: true } : {}),
              },
            ]
          : [];
      });
    if (usedProfiles || draftPicking) {
      const seen = new Set<string>();
      const closeRing = (
        source: ReadonlyArray<Vec2>,
      ): Array<[number, number]> => {
        const closed = source.map(([x, y]) => [x, y] as [number, number]);
        if (closed.length > 1) {
          const first = closed[0]!;
          const last = closed[closed.length - 1]!;
          if (first[0] !== last[0] || first[1] !== last[1]) {
            closed.push([first[0], first[1]]);
          }
        }
        return closed;
      };
      const pushCurve = (source: ReadonlyArray<Vec2>): void => {
        if (source.length < 2) return;
        const closed = closeRing(source);
        const key = closed
          .map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`)
          .join(";");
        if (seen.has(key)) return;
        seen.add(key);
        curves.push({ points: closed });
      };
      const fills: Array<{
        outer: Array<[number, number]>;
        holes: Array<Array<[number, number]>>;
        selected: boolean;
        hover: boolean;
        kind: "material" | "void";
      }> = [];
      // While picking, every face is visible: the selected ones stay the
      // highlighter, the rest are a quiet wash, voids fainter still. An
      // ordinary feature step shows only the profiles it uses.
      const fillRegions = draftPicking ? regions : activeRegions;
      for (const region of fillRegions) {
        const outer = loopSample(region.outer);
        const holes = region.holes.map(loopSample);
        if (outer.length >= 3) {
          fills.push({
            outer: closeRing(outer),
            holes: holes
              .filter((hole) => hole.length >= 3)
              .map(closeRing),
            selected: draftPicking ? activeRegionIds.includes(region.id) : true,
            hover: draftPicking && draftProfileHover === region.id,
            kind: region.kind,
          });
        }
        pushCurve(outer);
        for (const hole of holes) pushCurve(hole);
      }
      if (draftOpen) pushUserCurves();
      pushDraftReferences();
      return {
        curves,
        points: draftOpen ? userPointOverlays() : [],
        fills,
        ...(frame ? { frame } : {}),
        ...(draftOpen ? { planeQuad: true } : {}),
        ...(draftAxis ? { axis: draftAxis } : {}),
        ...(revolveEnd ? { revolveEnd } : {}),
      };
    }

    pushUserCurves();
    pushDraftReferences();
    return {
      curves,
      points: userPointOverlays(),
      ...(frame ? { frame } : {}),
      ...(draftOpen ? { planeQuad: true } : {}),
      ...(draftAxis ? { axis: draftAxis } : {}),
      ...(revolveEnd ? { revolveEnd } : {}),
    };
  }, [
    mode, workerStatuses, rebuild,
    activeSketchFeature,
    activeFeature,
    activeRegions,
    geometry,
    activeSketchBuild,
    supportEditId,
    supportOpen,
    datumDraft,
    extrudeDraft,
    revolveDraft,
    revolveSketch,
    revolveSelectedRegions,
    draftProfilePicking,
    draftProfileHover,
    draftAxisHover,
    revolveAxisPicking,
    editorOpen,
    regions,
    activeRegionIds,
    draftStageOpen,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.dataset.profileHover =
      draftProfilePicking && mode === "model" ? draftProfileHover ?? "" : "";
    canvas.dataset.axisPick =
      revolveAxisPicking && mode === "model" ? "on" : "off";
    canvas.dataset.axisHover =
      revolveAxisPicking && mode === "model"
        ? revolveAxisKey(draftAxisHover)
        : "";
  }, [
    draftProfileHover,
    draftProfilePicking,
    draftAxisHover,
    revolveAxisPicking,
    mode,
  ]);

  // Profile picking is a model-stage draft mode: the viewport maps clicks onto
  // the resolved plane. Leaving the model/draft clears the flag at the cancel,
  // apply and stage-switch sites (no setState in this effect).
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (
      (!draftProfilePicking && (!revolveAxisPicking || modelAxisPicking)) ||
      mode !== "model" ||
      !draftStageOpen
    ) {
      viewport.setProfilePick(false);
      return;
    }
    viewport.setProfilePick(true, modelSketchOverlay?.frame ?? null);
  }, [
    draftProfilePicking,
    revolveAxisPicking,
    mode,
    draftStageOpen, modelAxisPicking,
    modelSketchOverlay,
  ]);
  /**
   * The on-geometry height arrow. It is only unambiguous for a blind,
   * one-sided extrude: symmetric/through-all have no single distance, and a
   * profile pick owns the canvas.
   */
  const extrudeHandleData = useMemo<ExtrudeHandle | null>(() => {
    const feature =
      extrudeDraft ??
      (editorOpen && activeFeature?.type === "extrude"
        ? activeFeature
        : null);
    if (
      mode !== "model" ||
      !draftStageOpen ||
      !feature ||
      feature.symmetric ||
      feature.end !== "blind" ||
      activeRegions.length === 0 ||
      draftProfilePicking ||
      revolveAxisPicking
    ) {
      return null;
    }
    const support = modelSketchOverlay?.frame;
    const distance = feature.startLimit
      ? workerStatuses.find(status => status.featureId === feature.id)?.extrudeStart
      : feature.startOffset ?? 0;
    if (distance === undefined) return null;
    const frame = distance ? offsetFrame(support ?? worldPlaneFrame("XY"), distance) : support;
    const outer = activeRegions[0]!.outer;
    const anchor: Vec2 =
      outer.kind === "circle" ? outer.center : outer.points[0] ?? [0, 0];
    const origin: Vec3 = frame
      ? [
          frame.origin[0] +
            anchor[0] * frame.xAxis[0] +
            anchor[1] * frame.yAxis[0],
          frame.origin[1] +
            anchor[0] * frame.xAxis[1] +
            anchor[1] * frame.yAxis[1],
          frame.origin[2] +
            anchor[0] * frame.xAxis[2] +
            anchor[1] * frame.yAxis[2],
        ]
      : [anchor[0], anchor[1], 0];
    return {
      origin,
      direction: frame ? frame.normal : [0, 0, 1],
      height: feature.height,
      reverseHeight: feature.reverseHeight,
    };
  }, [
    mode,
    draftStageOpen,
    extrudeDraft,
    editorOpen,
    activeFeature,
    activeRegions,
    draftProfilePicking,
    revolveAxisPicking,
    modelSketchOverlay, workerStatuses,
  ]);
  useEffect(() => {
    viewportRef.current?.setExtrudeHandle(extrudeHandleData);
  }, [extrudeHandleData]);

  const hasVoids = useMemo(
    () => regions.some((region) => region.kind === "void"),
    [regions],
  );
  const selectedEdgeRefs = useMemo(
    () =>
      edgeSelection
        .map((pick) => pick.edgeRef)
        .filter((ref): ref is EdgeRef => ref !== undefined),
    [edgeSelection],
  );
  const selectedFaceRefs = useMemo(
    () =>
      faceSelection
        .map((pick) => pick.ref)
        .filter((ref): ref is TopoRef => ref !== undefined),
    [faceSelection],
  );
  // The quick-adjust ceiling for a fillet/chamfer: a blend larger than half
  // the shortest selected edge or body dimension stops being plausible. The
  // number field still accepts a larger value for an explicit failure test.
  const blendValueMax = useMemo(() => {
    const lengths = (blendDraft?.edges ?? [])
      .map((edge) => edge.hint.length)
      .filter((length): length is number => (length ?? 0) > 1e-6);
    const bounds = mesh?.stats.bounds;
    const minBody = bounds
      ? Math.min(
          bounds[3] - bounds[0],
          bounds[4] - bounds[1],
          bounds[5] - bounds[2],
        )
      : 12;
    const shortest = lengths.length > 0 ? Math.min(...lengths) : minBody;
    const ceiling = Math.min(shortest, minBody) * 0.5;
    return Math.max(1, Math.round(ceiling * 10) / 10);
  }, [blendDraft, mesh]);
  // The offset quick-adjust ceiling: half the body's shortest dimension.
  const offsetDistanceMax = useMemo(() => {
    const bounds = mesh?.stats.bounds;
    const shortest = bounds
      ? Math.min(
          bounds[3] - bounds[0],
          bounds[4] - bounds[1],
          bounds[5] - bounds[2],
        )
      : 12;
    return Math.max(1, Math.round(shortest * 0.5 * 10) / 10);
  }, [mesh]);
  const offsetPreviewError = useMemo(() => {
    if (!offsetDraft) return null;
    const featureId =
      offsetDraft.mode === "new" ? "offset-draft" : offsetDraft.featureId;
    if (!featureId) return null;
    const status = workerStatuses.find(
      (candidate) => candidate.featureId === featureId,
    );
    return status && status.status !== "ok"
      ? (status.message ?? "Solid build failed.")
      : null;
  }, [offsetDraft, workerStatuses]);
  // The shell quick-adjust ceiling: half the body's shortest dimension.
  const shellThicknessMax = useMemo(() => {
    const bounds = mesh?.stats.bounds;
    const shortest = bounds
      ? Math.min(
          bounds[3] - bounds[0],
          bounds[4] - bounds[1],
          bounds[5] - bounds[2],
        )
      : 12;
    return Math.max(1, Math.round(shortest * 0.5 * 10) / 10);
  }, [mesh]);
  const solidFeatures = useMemo<KernelFeature[]>(() => {
    let features = rebuild ? extractKernelFeatures(rebuild) : [];
    // Preview a new fillet/chamfer through the kernel without writing it to
    // the document. The draft sits after the rendered prefix, exactly where
    // apply will insert it.
    if (
      blendDraft?.mode === "new" &&
      blendDraft.edges.length > 0 &&
      blendDraft.value > 0 &&
      features.length > 0
    ) {
      const draft = blendDraft;
      const common = {
        featureId: `${draft.kind}-draft`,
        cacheKey: `${draft.kind}-draft-${stableHash(
          canonicalJson({
            kind: draft.kind,
            edges: draft.edges,
            value: draft.value,
            upstream: features.map((feature) => feature.cacheKey),
          }),
        )}`,
        edges: draft.edges,
      };
      features = [
        ...features,
        draft.kind === "fillet"
          ? { kind: "fillet", ...common, radius: draft.value }
          : { kind: "chamfer", ...common, distance: draft.value },
      ];
    }
    // A new shell previews the same way: a synthetic feature after the prefix.
    if (
      shellDraft?.mode === "new" &&
      (shellDraft.targetBodyId || shellDraft.faces.length > 0) &&
      shellDraft.thickness > 0 &&
      features.length > 0
    ) {
      const draft = shellDraft;
      features = [
        ...features,
        {
          kind: "shell",
          featureId: "shell-draft",
          cacheKey: `shell-draft-${stableHash(
            canonicalJson({
              targetBodyId: draft.targetBodyId,
              faces: draft.faces,
              thickness: draft.thickness,
              upstream: features.map((feature) => feature.cacheKey),
            }),
          )}`,
          targetBodyId: draft.targetBodyId,
          faces: draft.faces,
          thickness: draft.thickness,
        },
      ];
    }
    // A new offset face previews through the kernel too.
    if (
      offsetDraft?.mode === "new" &&
      offsetDraft.faces.length > 0 &&
      offsetDraft.distance !== 0 &&
      features.length > 0
    ) {
      const draft = offsetDraft;
      features = [
        ...features,
        {
          kind: "offsetFace",
          featureId: "offset-draft",
          cacheKey: `offset-draft-${stableHash(
            canonicalJson({
              faces: draft.faces,
              distance: draft.distance,
              upstream: features.map((feature) => feature.cacheKey),
            }),
          )}`,
          faces: draft.faces,
          distance: draft.distance,
          preview: true,
        },
      ];
    }
    if (previewFeatureId) {
      features = features.map(feature => feature.featureId === previewFeatureId
        ? { ...feature, preview: true, cacheKey: `${feature.cacheKey}|preview` }
        : feature);
    }
    if (offsetDraft?.mode === "edit" && offsetDraft.featureId) {
      const id = offsetDraft.featureId;
      features = features.map((feature) =>
        feature.kind === "offsetFace" && feature.featureId === id
          ? { ...feature, preview: true }
          : feature,
      );
    }
    return features;
  }, [
    rebuild,
    blendDraft,
    shellDraft,
    offsetDraft,
    previewFeatureId,
  ]);
  // The final solid in the rendered prefix, for export. Drafts are not in the
  // document, so they are excluded: export is always the applied body.
  const activeCacheKey = useMemo(() => {
    if (!rebuild) return null;
    for (let index = rebuild.features.length - 1; index >= 0; index -= 1) {
      const feature = rebuild.features[index]!;
      if (feature.featureId === bodyOperation?.id || feature.featureId === transientId || feature.status !== "ok" || !feature.output) continue;
      if (
        feature.output.kind === "extrude" ||
        feature.output.kind === "revolve" ||
        feature.output.kind === "fillet" ||
        feature.output.kind === "chamfer" ||
        feature.output.kind === "shell" ||
        feature.output.kind === "hole" || feature.output.kind === "stepImport" || feature.output.kind === "mirror" || feature.output.kind === "pattern" || feature.output.kind === "offsetFace" || feature.output.kind === "move" || feature.output.kind === "seam" || feature.output.kind === "combine" || feature.output.kind === "split"
      ) {
        return feature.cacheKey;
      }
    }
    return null;
  }, [rebuild, transientId, bodyOperation]);



  const canSliceSketch = !!sketchContext && !!visibleMesh?.indices.length && solidFeatures.length > 0;
  const bodyReference = useMemo(() => {
    if (!canSliceSketch || !visibleMesh || !activeSketchFeature ||
      (activeSketchFeature.support.kind === "face" && !sketchSliced)) return undefined;
    const frame = activeSketchBuild?.frame ?? supportFrame(activeSketchFeature.support);
    return sketchBodyReference(visibleMesh, frame ?? worldPlaneFrame("XY"), sketchSliced);
  }, [canSliceSketch, visibleMesh, activeSketchFeature, activeSketchBuild, sketchSliced]);
  const rebuildDiagnostics = useMemo(
    () =>
      rebuild?.features
        .flatMap((feature) =>
          feature.diagnostics.map((diagnostic) => ({
            feature: feature.name,
            diagnostic,
          })),
        ) ?? [],
    [rebuild],
  );
  const activeWorkerStatuses = useMemo(
    () =>
      workerStatuses.filter((status) =>
        solidFeatures.some((feature) => feature.featureId === status.featureId),
      ),
    [workerStatuses, solidFeatures],
  );
  const featureStates = useMemo(() => {
    const states = new Map<string, TreeFeatureState>();
    for (const feature of doc.features) {
      const result =
        rebuild?.features.find((candidate) => candidate.featureId === feature.id) ??
        null;
      const worker =
        activeWorkerStatuses.find((status) => status.featureId === feature.id) ??
        null;
      const messages: string[] = [];
      for (const diagnostic of result?.diagnostics ?? []) {
        if (diagnostic.severity === "error") messages.push(diagnostic.message);
      }
      if (worker && worker.status !== "ok") {
        messages.push(worker.message ?? `Solid build ${worker.status}.`);
      }
      const status: TreeFeatureState["status"] =
        worker && worker.status !== "ok"
          ? worker.status
          : result
            ? result.status
            : worker
              ? worker.status
              : "pending";
      states.set(feature.id, {
        status,
        messages,
        result,
        worker,
        cached: result?.cached ?? worker?.cached ?? false,
      });
    }
    return states;
  }, [doc.features, rebuild, activeWorkerStatuses]);
  const createdBodies = useMemo(() => {
    const map = new Map<string, BodyOwner[]>();
    for (const step of doc.features) {
      if (step.type === "pattern" && !step.cutFeatureId) {
        const input = map.get(bodyCreatorId(step.targetBodyId))?.find(body => body.id === step.targetBodyId);
        map.set(step.id, patternInstances(step).map(({ id, column, row }) => {
          const properties = step.outputProperties?.[id];
          return { type: "body", id, name: `${input?.bodyName ?? input?.name ?? "Body"} · ${column + 1}${row ? ", " + (row + 1) : ""}`, suppressed: step.suppressed,
            ...properties, inheritedAppearance: input?.appearance, appearance: properties?.appearance ?? input?.appearance };
        }));
        continue;
      }
      if (step.type === "split") {
        const input = map.get(bodyCreatorId(step.targetBodyId))?.find(body => body.id === step.targetBodyId);
        map.set(step.id, (["positive", "negative"] as const).map(side => {
          const id = splitOutputId(step.id, side);
          const base = input?.bodyName ?? input?.name ?? step.name;
          const properties = step.outputProperties?.[id];
          return { type: "body", id, name: `${base} · ${side}`, suppressed: step.suppressed,
            ...properties, inheritedAppearance: input?.appearance, appearance: properties?.appearance ?? input?.appearance };
        }));
        continue;
      }
      if (!createsBody(step)) continue;
      if (step.type === "move" || step.type === "mirror") {
        const input = map.get(bodyCreatorId(step.targetBodyId))?.find(body => body.id === step.targetBodyId);
        map.set(step.id, [{ ...step, type: "body", id: step.type === "mirror" ? step.id : copyOutputId(step.id), name: `${input?.bodyName ?? input?.name ?? "Body"} copy`,
          inheritedAppearance: input?.appearance, appearance: step.appearance ?? input?.appearance }]);
        continue;
      }
      if (step.type === "stepImport") {
        const status = featureStates.get(step.id)?.worker;
        const outputs = step.parts?.map(p => ({ id: importedBodyId(step.id, p.key), name: p.name })) ?? [{ id: step.id, name: step.name }];
        map.set(step.id, outputs.map(({ id, name }) => {
          const color = step.parts ? status?.importedColors?.[id] : status?.importedColor;
          const inheritedAppearance: BodyAppearance | undefined = color ? { color, material: "plastic", finish: "matte" } : undefined;
          const properties = step.parts ? step.outputProperties?.[id] : step;
          return { ...properties, type: "body", id, name, suppressed: step.suppressed, inheritedAppearance, appearance: properties?.appearance ?? inheritedAppearance };
        }));
        continue;
      }
      if (step.type !== "extrude" || !step.primaryRegion) { map.set(step.id, [{ ...step, type: "body" }]); continue; }
      const result = featureStates.get(step.id)?.result?.output;
      let ids = result?.kind === "extrude" ? result.outputs?.map(o => o.id) : undefined;
      if (!ids) {
        const sketch = sketchFeatureById(doc, step.sketchId);
        const regions = selectExtrudeRegions(sketch ? regionsFromSketch(sketch.sketch) : [], step.regions).regions;
        ids = extrudeOutputGroups(regions).map(group => profileBodyId(step.id, step.primaryRegion!, group.map(i => regions[i]!.id)));
      }
      ids.sort((a, b) => a === step.id ? -1 : b === step.id ? 1 : a.localeCompare(b));
      map.set(step.id, ids.map((id, i) => ({
        ...step, type: "body", id, name: ids.length > 1 ? `${step.name} · ${i + 1}` : step.name,
        ...(id !== step.id && { bodyHidden: false, bodyName: undefined, appearance: undefined, ...step.outputProperties?.[id] }),
      })));
    }
    return map;
  }, [doc, featureStates]);
  const availableBodyCreators = (features: readonly Feature[]) => {
    const consumed = new Set(features.flatMap(step =>
      (step.type === "split" || (step.type === "combine" && !step.keepTool)) && !step.suppressed && featureStates.get(step.id)?.worker?.status === "ok"
        ? [step.type === "split" ? step.targetBodyId : step.toolBodyId] : []));
    return features.flatMap(step => {
      const status = featureStates.get(step.id)?.status;
      if (step.suppressed || status === "error" || status === "skipped") return [];
      return (createdBodies.get(step.id) ?? []).filter(body => !consumed.has(body.id));
    });
  };
  const bodyOwners = useMemo(() => {
    const owners = new Map<string, BodyOwner>();
    for (const step of doc.features) {
      if (createsBody(step) || (step.type === "pattern" && !step.cutFeatureId) || step.type === "split") {
        for (const body of createdBodies.get(step.id) ?? []) owners.set(body.id, body);
        continue;
      }
      let source = featureStates.get(step.id)?.worker?.bodyId;
      if (!source && "targetBodyId" in step) source = step.targetBodyId;
      // Paused and suppressed refinements have no current worker status. Their
      // face references still identify which earlier body owns the chip.
      if (!source && ("edges" in step || "faces" in step)) {
        const refs = "edges" in step ? step.edges.flatMap(edge => edge.faces) : step.faces;
        const ids = new Set(refs.map(ref => owners.get(ref.source)?.id));
        if (ids.size === 1) source = ids.values().next().value;
      }
      const owner = source && owners.get(source);
      if (owner) owners.set(step.id, owner);
    }
    return owners;
  }, [doc.features, featureStates, createdBodies]);

  // A new extrude appends, while revolve inserts just after its anchor.
  // Existing editors see only bodies created before their step.
  const formId = extrudeDraft?.id ?? revolveDraft?.featureId ?? activeFeatureId;
  const index = previewDoc.features.findIndex(step => step.id === formId);
  const formPrefix = index >= 0 ? previewDoc.features.slice(0, index) : previewDoc.features;
  const targetBodies = availableBodyCreators(formPrefix);
  const onlyTarget = targetBodies.length === 1 ? targetBodies[0]!.id : undefined;
  const formSolid = extrudeDraft ?? revolveDraft ?? (activeFeature?.type === "extrude" ? activeFeature : null);
  const formKey = solidFeatures.find(feature => feature.featureId === formId)?.cacheKey;
  const formStatus = formKey ? workerStatuses.find(status => status.buildKey === formKey) : undefined;
  const formResult = rebuild?.features.find(feature => feature.featureId === formId);
  const previewError = formResult?.status === "error"
    ? formResult.diagnostics[0]?.message ?? "Feature rebuild failed."
    : formStatus?.status === "error" ? formStatus.message ?? "Solid build failed." : undefined;
  const joinUnavailable = formSolid?.operation === "join" && formStatus?.status !== "ok";
  const targetId = formSolid?.targetBodyId;
  const targetLost = Boolean(targetId && !targetBodies.some(step => step.id === targetId));
  const targetRequired = formSolid?.operation !== "new" && (targetLost || (targetBodies.length > 1 && !targetId));

  const toggleBodyVisibility = (owner: BodyOwner): void => {
    setIsolatedBody(null);
    const current = getState();
    const next = updateBodyProperties(current.doc, owner.id, { bodyHidden: !owner.bodyHidden });
    commit({ ...current, doc: next });
    if (!owner.bodyHidden) {
      setBodyPick(null);
      setFaceSelection([]);
      setEdgeSelection([]);
      setSelectOther(null);
      setMeasureTargets([]);
    }
  };

  const blendError = blendDraft?.mode === "edit" && blendDraft.featureId
    ? featureStates.get(blendDraft.featureId)?.messages[0]
    : activeWorkerStatuses.find(status =>
        blendDraft && status.featureId === `${blendDraft.kind}-draft` && status.status === "error"
      )?.message;
  const sourceUnavailable = (id: string) => {
    const source = featureStates.get(bodyCreatorId(id));
    return Boolean(rebuild && (!source?.result || source.status === "skipped" || source.status === "error"));
  };
  const blendStatusId = blendDraft?.mode === "new" ? `${blendDraft.kind}-draft` : blendDraft?.featureId;
  const missingBlendEdges = new Set(activeWorkerStatuses.find(status => status.featureId === blendStatusId)?.missingEdgeKeys);
  for (const edge of blendDraft?.edges ?? []) {
    if (edge.faces.some(face => sourceUnavailable(face.source))) missingBlendEdges.add(edgeRefKey(edge));
  }
  const missingFacesFor = (draft: ShellDraft | OffsetDraft | null, newId: string) => {
    const id = draft?.mode === "new" ? newId : draft?.featureId;
    const missing = new Set(activeWorkerStatuses.find(status => status.featureId === id)?.missingFaceKeys);
    for (const face of draft?.faces ?? []) {
      if (sourceUnavailable(face.source)) missing.add(faceRefKey(face));
    }
    return missing;
  };
  const shellStatusId = shellDraft?.mode === "new" ? "shell-draft" : shellDraft?.featureId;
  const shellBuildKey = shellDraft?.targetBodyId && solidFeatures.find(feature => feature.featureId === shellStatusId)?.cacheKey;
  const closedShellReady = !shellDraft?.targetBodyId || activeWorkerStatuses.some(status =>
    status.featureId === shellStatusId && status.buildKey === shellBuildKey && status.status === "ok");
  const missingShellFaces = missingFacesFor(shellDraft, "shell-draft");
  const missingOffsetFaces = missingFacesFor(offsetDraft, "offset-draft");
  const workerDiagnostics = useMemo(
    () =>
      activeWorkerStatuses
        .filter((status) => status.status !== "ok")
        .map((status) => ({
          feature: doc.features.find((feature) => feature.id === status.featureId)
            ?.name ?? status.featureId,
          diagnostic: {
            severity: "error" as const,
            code: `worker-${status.status}`,
            message: status.message ?? "Solid build failed.",
          },
        })),
    [activeWorkerStatuses, doc.features],
  );
  const allDiagnostics = useMemo(
    () => [
      ...rebuildDiagnostics,
      ...workerDiagnostics,
      ...(kernelError
        ? [
            {
              feature: "Kernel",
              diagnostic: {
                severity: "error" as const,
                code: "kernel-error",
                message: kernelError,
              },
            },
          ]
        : []),
    ],
    [rebuildDiagnostics, workerDiagnostics, kernelError],
  );
  const firstRebuildError = allDiagnostics.find(
    ({ diagnostic }) => diagnostic.severity === "error",
  );
  const rebuildStatus =
    kernelError || rebuild?.status === "error" ||
    activeWorkerStatuses.some((s) => s.status !== "ok")
      ? "error"
      : rebuild
        ? "ok"
        : "pending";

  const selectedInfo = useMemo(
    () => describeSelection(sketch, geometry, selection),
    [sketch, geometry, selection],
  );
  const projectedSourceFace = useMemo(() => {
    if (!activeSketchFeature || selection.length === 0) return null;
    for (const projection of activeSketchFeature.projections ?? []) {
      const prefix = `${projection.id}-`;
      if (selection.some((id) => id.startsWith(prefix))) {
        return projection.source;
      }
    }
    return null;
  }, [activeSketchFeature, selection]);

  const selectedConstraint = useMemo(
    () =>
      selectedConstraintId
        ? sketch.constraints.find(
            (constraint) => constraint.id === selectedConstraintId,
          ) ?? null
        : null,
    [sketch.constraints, selectedConstraintId],
  );
  const constraintSelectionInfo = useMemo(() => {
    if (!selectedConstraint) return [];
    return [
      {
        id: selectedConstraint.id,
        kind: "constraint",
        label: constraintLabel(selectedConstraint.type),
        detail: constraintParticipantSummary(sketch, selectedConstraint.id),
      },
    ];
  }, [selectedConstraint, sketch]);
  const constraintSelected = constraintSelectionInfo.length > 0;
  const popoverInfo = constraintSelected
    ? constraintSelectionInfo
    : selectedInfo;
  const selectedDimensions = useMemo(
    () => selectedInfo.filter((info) => info.kind === "dimension"),
    [selectedInfo],
  );
  const selectedSet = useMemo(() => new Set(selectedInfo.map((info) => info.id)), [selectedInfo]);
  const constraintActions = useMemo(() => {
    const actions = applicableConstraints(sketch, selection);
    const pending = pendingConstraint;
    if (!pending) return actions;
    return actions.map((action) =>
      action.type === pending.type && !action.applied
        ? { ...action, applied: true, id: PENDING_CONFLICT_ID }
        : action,
    );
  }, [sketch, selection, pendingConstraint]);

  const clearTransientSolve = (): void => {
    setPendingConstraint(null);
    setSolveError(null);
  };
  const construction = useMemo(
    () => constructionState(sketch, selection),
    [sketch, selection],
  );
  const dimensionTarget = useMemo(
    () => dimensionTargetForSelection(sketch, selection),
    [sketch, selection],
  );
  const radiusTarget = useMemo(
    () => dimensionTargetForSelection(sketch, selection, true),
    [sketch, selection],
  );
  const trimCurve = useMemo(() => {
    if (selection.length !== 1) return null;
    const curve = sketch.curves.find((candidate) => candidate.id === selection[0]);
    if (!curve) return null;
    if (curve.type === "line" && curve.reference) return null;
    return curve.type === "circle" && curve.construction ? null : curve;
  }, [sketch.curves, selection]);
  const filletSelection = useMemo(() => {
    const lines = sketch.curves.filter(
      (curve): curve is Extract<typeof curve, { type: "line" }> =>
        curve.type === "line" && selectedSet.has(curve.id),
    );
    if (lines.length !== 2) return null;
    const [a, b] = lines;
    if (!a || !b) return null;
    const shared = [a.a, a.b].find((id) => id === b.a || id === b.b);
    return shared ? { a, b } : null;
  }, [sketch, selectedSet]);
  const chamfer = filletSelection && chamferCorner(sketch, filletSelection.a, filletSelection.b);
  const filletRadiusMax = useMemo(() => {
    if (!filletSelection) return 10;
    const lengths = [filletSelection.a, filletSelection.b].map((line) => {
      const a = geometry.points[line.a];
      const b = geometry.points[line.b];
      return a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 10;
    });
    const ceiling = Math.min(...lengths) * 0.45;
    return Math.max(1, Math.round(ceiling * 10) / 10);
  }, [filletSelection, geometry.points]);

  const resolveCurrent = () => {
    const current = getState();
    const feature = resolveActiveFeature(current.doc, activeFeatureId);
    const sketchFeature = sketchForFeature(current.doc, feature);
    const extrude = activeExtrudeFor(current.doc, feature, sketchFeature);
    return { current, feature, sketchFeature, extrude };
  };
  const currentSketch = (): Sketch =>
    resolveCurrent().sketchFeature?.sketch ?? emptySketch();
  const currentSolve = (): SolveOutcome | null => {
    const { current, sketchFeature: target } = resolveCurrent();
    return target && current.solvedFor === target.id ? current.solved : null;
  };

  const commitDoc = (
    nextSketch: Sketch,
    outcome: SolveOutcome | null,
    mergeKey?: string,
  ): void => {
    const { current, sketchFeature: target } = resolveCurrent();
    if (!target) return;
    commit(
      {
        doc: updateSketchFeature(current.doc, target.id, nextSketch),
        solved: outcome,
        solvedFor: target.id,
      },
      mergeKey,
    );
    setSolveError(null);
    setPendingConstraint(null);
  };

  /** Solve, then commit both the geometry and its diagnostics. */
  const solveAndCommit = (next: Sketch, mergeKey?: string): boolean => {
    if (!isSolverReady()) return false;
    const outcome = solveSketch(next);
    if (!outcome.ok) {
      setSolveError(outcome);
      return false;
    }
    commitDoc(applySolution(next, outcome), outcome, mergeKey);
    return true;
  };

  const layoutError = useMemo(() => layoutDraft ? layoutCopies(sketch, layoutDraft).error : null, [sketch, layoutDraft]);
  function closeLayout() {
    setLayoutDraft(null);
    setLayoutPicking(false);
  }
  function editLayout(op: SketchLayout) {
    setLayoutDraft(op);
    setSelection(op.source);
    setSelectedConstraintId(null);
    setProfileSelection([]);
    setTool("select");
    setLayoutPicking(false);
  }
  function startLayout(kind: SketchLayout["kind"]) {
    const source = sketch.curves.filter(c => selection.includes(c.id)).map(c => c.id);
    if (!source.length) return;
    const base = {id:newId("layout"), source};
    if (kind === "rectangular") editLayout({...base,kind,direction:"x",count:3,spacing:10,rows:1,rowSpacing:10});
    if (kind === "circular") editLayout({...base,kind,center:sketch.references?.origin.id ?? "",count:4,angle:360,rotate:true});
    if (kind === "offset") editLayout({...base, kind, source: offsetSources(sketch, source), distance: 2, side: "out", corner: "miter"});
    if (kind === "translate") editLayout({ ...base, kind, dx: 10, dy: 0, mode: "move" });
    if (kind === "mirror") editLayout({...base,kind,axis:"axis-y"});
  }
  function applyLayout() {
    if (!layoutDraft || layoutError) return;
    const source = currentSketch();
    if (!source.layouts?.includes(layoutDraft)) commitDoc(withLayout(source, layoutDraft), currentSolve());
    setSelection([]);
    closeLayout();
  }
  function pickLayoutEntity(id: string | null) {
    if (!layoutDraft) return;
    if (layoutPicking && id) {
      if (layoutDraft.kind === "circular" && findSketchPoint(sketch,id)) {
        setLayoutDraft({...layoutDraft,center:id});
      } else if (layoutDraft.kind === "mirror" && !layoutDraft.source.includes(id) &&
          [...sketch.curves,...(sketch.references?.lines ?? [])].some(c => c.type === "line" && c.id === id)) {
        setLayoutDraft({...layoutDraft,axis:id});
      } else return;
      setLayoutPicking(false);
    } else if (!id) {
      if (layoutPicking) setLayoutPicking(false);
      else closeLayout();
    }
  }

  const changeTool = (
    next: SketchTool,
    options?: { cancelOperation?: boolean },
  ): void => {
    setSelectedConstraintId(null);
    setProfileSelection([]);
    // D6: a tool button/key while a form is open cancels the form, then arms.
    // The shortcut path cancels explicitly so it can choose the stage after
    // the cancel (the cancel restores its own baseline mode). Profile
    // selection is the exception: the sketch tools are inputs to the open
    // extrude form (box/lasso pick regions), so they never cancel it.
    const selectingProfiles =
      mode === "sketch" && (editorOpen || extrudeDraft !== null);
    if (options?.cancelOperation !== false && !selectingProfiles) {
      cancelOpenOperationRef.current();
    }
    clearTransientSolve();
    setTool(next);
    setDimensionRequest(null);
    setSelection([]);
    setTrimNotice(null);
  };

  const requestZoom = (value: string): void => {
    setZoomPreset(value);
    setZoomRequest((current) => ({
      seq: (current?.seq ?? 0) + 1,
      value: value === "fit" ? "fit" : Number(value),
    }));
  };

  const handleExtrudeHeight = (height: number): void => {
    const { current, extrude } = resolveCurrent();
    if (!extrude) return;
    const next = updateExtrudeFeature(current.doc, extrude.id, (feature) =>
      feature.height === height ? feature : { ...feature, height },
    );
    if (next === current.doc) return;
    commit(
      { doc: next, solved: current.solved, solvedFor: current.solvedFor },
      "extrude-height",
    );
  };

  const updateActiveExtrude = (
    update: (feature: ExtrudeFeature) => ExtrudeFeature,
    mergeKey?: string,
  ): void => {
    const { current, extrude } = resolveCurrent();
    if (!extrude) return;
    const next = updateExtrudeFeature(current.doc, extrude.id, update);
    if (next === current.doc) return;
    commit(
      { doc: next, solved: current.solved, solvedFor: current.solvedFor },
      mergeKey,
    );
  };

  const dismissEditor = (): void => {
    setEditorOpen(false);
    setEditorBaseline(null);
    setExtrudeDraft(null);
    setBlendDraft(null);
    setBlendBaseline(null);
    setShellDraft(null);
    setShellBaseline(null);
    setOffsetDraft(null);
    setOffsetBaseline(null);
    setOffsetGhostMesh(null);
    setRevolveDraft(null);
    setRevolveBaseline(null);
    setRevolveAxisPicking(false);
    setDraftProfilePicking(false);
  };

  /** Filters and Select Other are ephemeral; a new/loaded document starts clean. */
  const resetSelectionFilters = (): void => {
    setModelFilter("all");
    setModelTool("select");
    setSketchFilter("all");
    setSelectOther(null);
    setSelectedConstraintId(null);
    setProfileSelection([]);
  };

  /** Leave the measure mode and drop its targets/overlays. */
  const endMeasure = (): void => {
    setMeasureOpen(false);
    setMeasureTargets([]);
    viewportRef.current?.setEdgeSelection([]);
    viewportRef.current?.setFaceSelection([]);
  };

  /** Enter measure mode: it is page-level, so editors/drafts and the
   * selection close first (their edits are already committed). */
  const toggleMeasure = (): void => {
    if (measureOpen) {
      endMeasure();
      return;
    }
    cancelOpenOperationRef.current();
    setSupportOpen(false);
    setExportOpen(false);
    setFileMenuOpen(false);
    setExampleMenuOpen(false);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    setModelTool("select");
    setMeasureTargets([]);
    setMeasureOpen(true);
  };

  const openBlendEditor = (feature: EdgeBlendFeature): void => {
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setBlendBaseline(feature);
    setBlendDraft({
      kind: feature.type === "fillet" ? "fillet" : "chamfer",
      mode: "edit",
      featureId: feature.id,
      edges: [...feature.edges],
      value: feature.type === "fillet" ? feature.radius : feature.distance,
      anchorId: null,
    });
    const picks = feature.edges.map(edgeBodyPick);
    setEdgeSelection(picks);
    viewportRef.current?.setEdgeSelection(picks);
    setModelFilter("edges");
    setMode("model");
    setSelection([]);
    setBodyPick(null);
  };

  /**
   * Footer cancel / background click restores an edge blend's edges and size as
   * opened. Suppression and the name are timeline actions, not form fields, so
   * they are left as the user set them.
   */
  const cancelBlendEditor = (history = true): void => {
    const baseline = blendBaseline;
    dismissEditor();
    if (baseline) {
      const current = getState();
      const next = updateEdgeBlendFeature(
        current.doc,
        baseline.id,
        (feature) => {
          if (feature.type === "fillet" && baseline.type === "fillet") {
            return {
              ...feature,
              edges: baseline.edges,
              radius: baseline.radius,
            };
          }
          if (feature.type === "chamfer" && baseline.type === "chamfer") {
            return {
              ...feature,
              edges: baseline.edges,
              distance: baseline.distance,
            };
          }
          return feature;
        },
      );
      if (next !== current.doc) {
        const state = {
          doc: next,
          solved: current.solved,
          solvedFor: current.solvedFor,
        };
        if (history) commit(state);
        else replace(state);
      }
      setActiveFeatureId(baseline.id);
    }
    setEdgeSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setSelection([]);
    setModelFilter("all");
  };

  const edgeSetSequence = useRef(0);
  useEffect(() => {
    edgeSetSequence.current++;
  }, [faceSelection, edgeSelection, activeCacheKey, activeFeatureId, mode, doc]);
  const expandBlendSelection = async (family: "face" | "edge"): Promise<void> => {
    const picks = family === "face" ? faceSelection : edgeSelection;
    if (!activeCacheKey || !clientRef.current || !picks.length) return;
    const seq = ++edgeSetSequence.current;
    try {
      const edges = await clientRef.current.blendEdges(activeCacheKey,
        family === "face" ? selectedFaceRefs : selectedEdgeRefs, picks[0]?.bodyId);
      if (seq !== edgeSetSequence.current) return;
      const selection = edges.map(edge => ({ ...edgeBodyPick(edge), bodyId: picks[0]?.bodyId }));
      setFaceSelection([]);
      setBodyPick(null);
      setSelectOther(null);
      setEdgeSelection(selection);
      setModelFilter("edges");
      viewportRef.current?.setFaceSelection([]);
      viewportRef.current?.setEdgeSelection(selection);
    } catch (error) {
      if (seq === edgeSetSequence.current) setHistoryNotice(error instanceof Error ? error.message : "The edge selection could not be expanded.");
    }
  };

  /** Start a UI-only fillet/chamfer draft from the selected edges. */
  const beginBlendDraft = (kind: "fillet" | "chamfer"): void => {
    const edges = selectedEdgeRefs;
    if (edges.length === 0) return;
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setHistoryNotice(null);
    setBlendDraft({
      kind,
      mode: "new",
      featureId: null,
      edges: [...edges],
      value: defaultBlendValue(mesh, edges),
      anchorId: activeFeatureId,
    });
    setModelFilter("edges");
    setMode("model");
    setSelection([]);
    setBodyPick(null);
  };

  const updateBlendValue = (value: number): void => {
    if (!blendDraft || !Number.isFinite(value) || value <= 0) return;
    setBlendDraft({ ...blendDraft, value });
    if (blendDraft.mode === "edit" && blendDraft.featureId) {
      const current = getState();
      const id = blendDraft.featureId;
      const next =
        blendDraft.kind === "fillet"
          ? updateFilletFeature(current.doc, id, (feature) => ({
              ...feature,
              radius: value,
            }))
          : updateChamferFeature(current.doc, id, (feature) => ({
              ...feature,
              distance: value,
            }));
      if (next !== current.doc) {
        commit(
          { doc: next, solved: current.solved, solvedFor: current.solvedFor },
          `${blendDraft.kind}-size`,
        );
      }
    }
  };

  const updateBlendEdges = (edges: EdgeRef[]): void => {
    if (!blendDraft) return;
    setBlendDraft({ ...blendDraft, edges, replaceEdgeKey: undefined });
    const picks = edges.map(edgeBodyPick);
    setEdgeSelection(picks);
    viewportRef.current?.setEdgeSelection(picks);
    if (blendDraft.mode === "edit" && blendDraft.featureId) {
      const current = getState();
      const next = updateEdgeBlendFeature(
        current.doc,
        blendDraft.featureId,
        (feature) => ({ ...feature, edges }),
      );
      if (next !== current.doc) {
        commit({ doc: next, solved: current.solved, solvedFor: current.solvedFor });
      }
    }
  };

  const replaceBlendEdge = (edge: EdgeRef): void => {
    if (!blendDraft?.replaceEdgeKey) return;
    const next = replacePickedInput(blendDraft.edges, blendDraft.replaceEdgeKey, edge, edgeRefKey);
    if (next) updateBlendEdges(next);
  };

  /** Open the shell feature form; edits commit live like the blend form. */
  const openShellEditor = (feature: ShellFeature): void => {
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setShellBaseline(feature);
    setShellDraft({
      targetBodyId: feature.targetBodyId,
      mode: "edit",
      featureId: feature.id,
      faces: [...feature.faces],
      thickness: feature.thickness,
      anchorId: null,
    });
    const picks = feature.faces.map(faceBodyPick);
    setFaceSelection(picks);
    viewportRef.current?.setFaceSelection(picks);
    setModelFilter("faces");
    setMode("model");
    setSelection([]);
    setBodyPick(null);
  };

  /** Cancel restores the shell's open faces and thickness, never suppression. */
  const cancelShellEditor = (history = true): void => {
    const baseline = shellBaseline;
    setShellDraft(null);
    setShellBaseline(null);
    if (baseline) {
      const current = getState();
      const next = updateShellFeature(current.doc, baseline.id, (feature) => ({
        ...feature,
        faces: baseline.faces,
        targetBodyId: baseline.targetBodyId,
        thickness: baseline.thickness,
      }));
      if (next !== current.doc) {
        const state = {
          doc: next,
          solved: current.solved,
          solvedFor: current.solvedFor,
        };
        if (history) commit(state);
        else replace(state);
      }
      setActiveFeatureId(baseline.id);
    }
    setFaceSelection([]);
    viewportRef.current?.setFaceSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setSelection([]);
    setModelFilter("all");
  };

  /** Start a UI-only shell draft from the selected faces. */
  const beginShellDraft = (targetBodyId?: string): void => {
    const faces = targetBodyId ? [] : selectedFaceRefs;
    if (!targetBodyId && faces.length === 0) return;
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setHistoryNotice(null);
    setTimelineMenu(null);
    setShellDraft({
      targetBodyId,
      mode: "new",
      featureId: null,
      faces: [...faces],
      thickness: defaultShellThickness(mesh),
      anchorId: activeFeatureId,
    });
    setModelFilter("faces");
    setMode("model");
    setSelection([]);
    setBodyPick(null);
  };

  const updateShellValue = (value: number): void => {
    if (!shellDraft || !Number.isFinite(value) || value <= 0) return;
    setShellDraft({ ...shellDraft, thickness: value });
    if (shellDraft.mode === "edit" && shellDraft.featureId) {
      const current = getState();
      const next = updateShellFeature(
        current.doc,
        shellDraft.featureId,
        (feature) => ({ ...feature, thickness: value }),
      );
      if (next !== current.doc) {
        commit(
          { doc: next, solved: current.solved, solvedFor: current.solvedFor },
          "shell-thickness",
        );
      }
    }
  };

  const updateShellFaces = (faces: TopoRef[]): void => {
    if (!shellDraft) return;
    setShellDraft({ ...shellDraft, faces, replaceFaceKey: undefined });
    const picks = faces.map(faceBodyPick);
    setFaceSelection(picks);
    viewportRef.current?.setFaceSelection(picks);
    if (shellDraft.mode === "edit" && shellDraft.featureId) {
      const current = getState();
      const next = updateShellFeature(
        current.doc,
        shellDraft.featureId,
        (feature) => ({ ...feature, faces }),
      );
      if (next !== current.doc) {
        commit({
          doc: next,
          solved: current.solved,
          solvedFor: current.solvedFor,
        });
      }
    }
  };

  const replaceShellOpening = (face: TopoRef): void => {
    if (!shellDraft?.replaceFaceKey) return;
    const next = replacePickedInput(shellDraft.faces, shellDraft.replaceFaceKey, face, faceRefKey);
    if (next) updateShellFaces(next);
  };

  const applyShellDraft = (): void => {
    const draft = shellDraft;
    if (!draft || !closedShellReady || missingShellFaces.size || draft.replaceFaceKey || (!draft.targetBodyId && draft.faces.length === 0) || !(draft.thickness > 0)) return;
    const current = getState();
    if (draft.mode === "new") {
      const result = addShellFeature(
        current.doc,
        draft.faces,
        draft.thickness,
        { targetBodyId: draft.targetBodyId, afterFeatureId: draft.anchorId },
      );
      commit({
        doc: result.doc,
        solved: current.solved,
        solvedFor: current.solvedFor,
      });
      setActiveFeatureId(result.feature.id);
    } else if (draft.featureId) {
      setActiveFeatureId(draft.featureId);
    }
    dismissEditor();
    setFaceSelection([]);
    viewportRef.current?.setFaceSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setMode("model");
    setSelection([]);
    setHistoryNotice(null);
    setModelFilter("all");
  };

  /** Open the offset-face form; edits commit live like the shell form. */
  const openOffsetEditor = (feature: OffsetFaceFeature): void => {
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setOffsetBaseline(feature);
    setOffsetGhostMesh(mesh);
    setOffsetDraft({
      mode: "edit",
      featureId: feature.id,
      faces: [...feature.faces],
      distance: feature.distance,
      anchorId: null,
    });
    const picks = feature.faces.map(faceBodyPick);
    setFaceSelection(picks);
    viewportRef.current?.setFaceSelection(picks);
    setModelFilter("faces");
    setMode("model");
    setSelection([]);
    setBodyPick(null);
  };

  /** Cancel restores the offset's faces and distance, never suppression. */
  const cancelOffsetEditor = (history = true): void => {
    const baseline = offsetBaseline;
    setOffsetDraft(null);
    setOffsetBaseline(null);
    setOffsetGhostMesh(null);
    if (baseline) {
      const current = getState();
      const next = updateOffsetFaceFeature(
        current.doc,
        baseline.id,
        (feature) => ({
          ...feature,
          faces: baseline.faces,
          distance: baseline.distance,
        }),
      );
      if (next !== current.doc) {
        const state = {
          doc: next,
          solved: current.solved,
          solvedFor: current.solvedFor,
        };
        if (history) commit(state);
        else replace(state);
      }
      setActiveFeatureId(baseline.id);
    }
    setFaceSelection([]);
    viewportRef.current?.setFaceSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setSelection([]);
    setModelFilter("all");
  };

  /**
   * Project arbitrary body faces into the active sketch. This is a sketch edit:
   * it switches to the model to pick, then writes fixed reference loops back
   * into the same sketch and returns to it.
   */
  const beginProjectDraft = (): void => {
    const { feature } = resolveCurrent();
    if (!feature || feature.type !== "sketch") return;
    const current = getState();
    const target = findFeature(current.doc, feature.id);
    if (!target || !isSketchFeature(target)) return;
    cancelOpenOperationRef.current();
    setSelectedConstraintId(null);
    setProfileSelection([]);
    setProjectError(null);
    setProjectBusy(false);
    projectApplySeq.current += 1;
    setProjectDraft({
      sketchId: target.id,
      curves: [],
      faces: [],
      edges: [],
      returnMode: mode,
    });
    setMode("model");
    setModelTool("select");
    setModelFilter("all");
    setSelection([]);
    setFaceSelection([]);
    setEdgeSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    setCancelToken((token) => token + 1);
    setFitToken((token) => token + 1);
  };

  const projectTarget = projectDraft && sketchFeatureById(doc, projectDraft.sketchId);
  const projectCurves = projectTarget ? doc.features.slice(0, doc.features.indexOf(projectTarget)).flatMap(step => {
    const source = step.type === "sketch" && !step.suppressed && rebuild?.sketchById.get(step.id);
    if (!source || !parallelSketchPlanes(source.frame ?? worldPlaneFrame("XY"), supportFrame(projectTarget.support))) return [];
    return source.sketch.curves.map((curve, i) => ({ sketchId: step.id, curveId: curve.id,
      curveType: curve.type, label: linkLabel(step.name, curve, i) }));
  }) : [];

  const cancelProjectDraft = (): void => {
    const draft = projectDraft;
    if (!draft) return;
    projectApplySeq.current += 1;
    setProjectDraft(null);
    setProjectBusy(false);
    setProjectError(null);
    setFaceSelection([]);
    setEdgeSelection([]);
    viewportRef.current?.setFaceSelection([]);
    viewportRef.current?.setEdgeSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setSelection([]);
    setModelFilter("all");
    if (draft.returnMode === "sketch") {
      setMode("sketch");
      setTool("select");
      setFitToken((token) => token + 1);
    }
  };

  const projectLoop = async (
    client: KernelClient,
    cacheKey: string,
    face: TopoRef,
    frame: PlaneFrame,
  ): Promise<{ face: TopoRef; loops: Vec2[][] }> => {
    const boundary = await client.requestFaceBoundary(cacheKey, face);
    return {
      face,
      loops: boundary.loops.map((loop) =>
        loop.map((point) => projectPointToPlane(point, frame)),
      ),
    };
  };

  const projectEdgeLoop = async (
    client: KernelClient,
    cacheKey: string,
    edge: EdgeRef,
    frame: PlaneFrame,
  ): Promise<{ edge: EdgeRef; points: Vec2[]; world: Vec3[]; closed: boolean }> => {
    const boundary = await client.requestEdgeBoundary(cacheKey, edge);
    return {
      edge, world: boundary.points,
      points: boundary.points.map((point) =>
        projectPointToPlane(point, frame),
      ),
      closed: boundary.closed,
    };
  };

  const applyProjectDraft = (): void => {
    const draft = projectDraft;
    const client = clientRef.current;
    if (
      !draft ||
      (draft.faces.length === 0 && draft.edges.length === 0 && draft.curves.length === 0) ||
      projectBusy
    ) {
      return;
    }
    const seq = ++projectApplySeq.current;
    const latest = getState();
    const target = findFeature(latest.doc, draft.sketchId);
    if (!target || !isSketchFeature(target)) {
      cancelProjectDraft();
      return;
    }
    const frame =
      rebuild?.sketchById.get(target.id)?.frame ??
      (isDefaultSupport(target.support)
        ? worldPlaneFrame("XY")
        : supportFrame(target.support));
    setProjectBusy(true);
    setProjectError(null);

    // Project the body as it exists at this sketch's step, not the source
    // feature: a later boolean may have trimmed or split it.
    const bodyKey = activeCacheKey;
    if ((!bodyKey || !client) && (draft.faces.length || draft.edges.length)) {
      setProjectBusy(false);
      setProjectError("There is no body at this step to project.");
      return;
    }

    void Promise.all([
      Promise.all(
        draft.faces.map((face) => projectLoop(client!, bodyKey!, face, frame)),
      ),
      Promise.all(
        draft.edges.map((edge) =>
          projectEdgeLoop(client!, bodyKey!, edge, frame),
        ),
      ),
    ])
      .then(([faceResults, edgeResults]) => {
        if (seq !== projectApplySeq.current) return null;
        const current = getState();
        const sketchFeature = findFeature(current.doc, draft.sketchId);
        if (!sketchFeature || !isSketchFeature(sketchFeature)) return null;
        let sketch = sketchFeature.sketch;
        const projections = [...(sketchFeature.projections ?? [])];
        const added: string[] = [];
        const curveLinks = [...(sketchFeature.curveLinks ?? [])];
        for (const link of draft.curves) {
          const source = rebuild?.sketchById.get(link.sketchId);
          const next = source && projectLinkedCurve(sketch, frame, source.sketch, source.frame ?? worldPlaneFrame("XY"), link);
          if (!next) throw new Error(`Cannot project ${link.label} onto this plane.`);
          const index = curveLinks.findIndex(existing => existing.id === link.id);
          if (index < 0) curveLinks.push(link);
          else curveLinks[index] = link;
          sketch = next;
          added.push(link.id);
        }
        for (const result of faceResults) {
          if (result.loops.length === 0) continue;
          const id = newProjectionId();
          const label = `Projected ${result.face.role}`;
          const next = applyProjectionGeometry(sketch, id, label, result.loops);
          if (!next) continue;
          sketch = next;
          projections.push({
            id,
            kind: "faceBoundary",
            source: result.face,
            label,
            loops: result.loops,
          });
          added.push(id);
        }
        if (draft.vertex) {
          const [a, b] = edgeResults;
          const point = a && b && !a.closed && !b.closed && sharedVertex(a.world, b.world);
          if (!point || edgeResults.length !== 2) throw new Error("Pick two edges that share one vertex.");
          const id = draft.repairVertexId ?? newProjectionId();
          const loops = [[projectPointToPlane(point, frame)]];
          const next = applyProjectionGeometry(sketch, id, "Projected vertex", loops, false, false);
          if (!next) throw new Error("The projected vertex could not be updated.");
          sketch = next;
          const record = { id, kind: "vertex" as const, label: "Projected vertex", source: a.edge.faces[0],
            edge: a.edge, secondEdge: b.edge, loops, closed: false };
          const index = projections.findIndex(p => p.id === id);
          if (index >= 0) projections[index] = record;
          else projections.push(record);
          added.push(id);
        }
        for (const result of draft.vertex ? [] : edgeResults) {
          if (result.points.length < 2) continue;
          const id = newProjectionId();
          const label = "Projected edge";
          const next = applyProjectionGeometry(
            sketch,
            id,
            label,
            [result.points],
            false,
            result.closed,
          );
          if (!next) continue;
          sketch = next;
          projections.push({
            id,
            kind: "edgeBoundary",
            source: result.edge.faces[0],
            edge: result.edge,
            label,
            loops: [result.points],
            closed: result.closed,
          });
          added.push(id);
        }
        if (added.length === 0) {
          throw new Error("No boundary could be projected from that selection.");
        }
        const outcome = isSolverReady() ? solveSketch(sketch) : null;
        const nextDoc = {
          ...current.doc,
          features: current.doc.features.map((feature) =>
            feature.id === sketchFeature.id
              ? {
                  ...sketchFeature,
                  sketch: outcome?.ok ? applySolution(sketch, outcome) : sketch,
                  projections,
                  ...(curveLinks.length && { curveLinks }),
                }
              : feature,
          ),
        };
        return { nextDoc, outcome, sketchFeatureId: sketchFeature.id };
      })
      .then((result) => {
        if (!result || seq !== projectApplySeq.current) return;
        commit({
          doc: result.nextDoc,
          solved: result.outcome,
          solvedFor: result.sketchFeatureId,
        });
        setProjectDraft(null);
        setProjectBusy(false);
        setProjectError(null);
        setFaceSelection([]);
        setEdgeSelection([]);
        viewportRef.current?.setFaceSelection([]);
        viewportRef.current?.setEdgeSelection([]);
        setBodyPick(null);
        setSelectOther(null);
        viewportRef.current?.clearPick();
        setSelection([]);
        setModelFilter("all");
        if (draft.returnMode === "sketch") {
          setMode("sketch");
          setTool("select");
          setFitToken((token) => token + 1);
        }
      })
      .catch((error: unknown) => {
        if (seq !== projectApplySeq.current) return;
        setProjectBusy(false);
        setProjectError(
          error instanceof Error ? error.message : String(error),
        );
      });
  };

  /** Start a UI-only offset-face draft from the selected faces. */
  const beginOffsetDraft = (): void => {
    const faces = selectedFaceRefs;
    if (faces.length === 0) return;
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setHistoryNotice(null);
    setOffsetGhostMesh(mesh);
    setOffsetDraft({
      mode: "new",
      featureId: null,
      faces: [...faces],
      distance: defaultOffsetDistance(mesh),
      anchorId: activeFeatureId,
    });
    setModelFilter("faces");
    setMode("model");
    setSelection([]);
    setBodyPick(null);
  };

  const updateOffsetValue = (value: number): void => {
    if (!offsetDraft || !Number.isFinite(value) || value <= 0) return;
    const signed = offsetDraft.distance < 0 ? -value : value;
    setOffsetDraft({ ...offsetDraft, distance: signed });
    if (offsetDraft.mode === "edit" && offsetDraft.featureId) {
      const current = getState();
      const next = updateOffsetFaceFeature(
        current.doc,
        offsetDraft.featureId,
        (feature) => ({ ...feature, distance: signed }),
      );
      if (next !== current.doc) {
        commit(
          { doc: next, solved: current.solved, solvedFor: current.solvedFor },
          "offset-distance",
        );
      }
    }
  };

  const updateOffsetDirection = (direction: "out" | "in"): void => {
    if (!offsetDraft) return;
    const magnitude = Math.abs(offsetDraft.distance);
    if (magnitude === 0) return;
    const signed = direction === "in" ? -magnitude : magnitude;
    if (signed === offsetDraft.distance) return;
    setOffsetDraft({ ...offsetDraft, distance: signed });
    if (offsetDraft.mode === "edit" && offsetDraft.featureId) {
      const current = getState();
      const next = updateOffsetFaceFeature(
        current.doc,
        offsetDraft.featureId,
        (feature) => ({ ...feature, distance: signed }),
      );
      if (next !== current.doc) {
        commit({
          doc: next,
          solved: current.solved,
          solvedFor: current.solvedFor,
        });
      }
    }
  };

  const updateOffsetFaces = (faces: TopoRef[]): void => {
    if (!offsetDraft) return;
    setOffsetDraft({ ...offsetDraft, faces, replaceFaceKey: undefined });
    const picks = faces.map(faceBodyPick);
    setFaceSelection(picks);
    viewportRef.current?.setFaceSelection(picks);
    if (offsetDraft.mode === "edit" && offsetDraft.featureId) {
      const current = getState();
      const next = updateOffsetFaceFeature(
        current.doc,
        offsetDraft.featureId,
        (feature) => ({ ...feature, faces }),
      );
      if (next !== current.doc) {
        commit({
          doc: next,
          solved: current.solved,
          solvedFor: current.solvedFor,
        });
      }
    }
  };

  const replaceOffsetFace = (face: TopoRef): void => {
    if (!offsetDraft?.replaceFaceKey) return;
    const next = replacePickedInput(offsetDraft.faces, offsetDraft.replaceFaceKey, face, faceRefKey);
    if (next) updateOffsetFaces(next);
  };

  const applyOffsetDraft = (): void => {
    const draft = offsetDraft;
    if (!draft || missingOffsetFaces.size || draft.replaceFaceKey || offsetPreviewError || draft.faces.length === 0 || draft.distance === 0) return;
    const current = getState();
    if (draft.mode === "new") {
      const result = addOffsetFaceFeature(
        current.doc,
        draft.faces,
        draft.distance,
        { afterFeatureId: draft.anchorId },
      );
      commit({
        doc: result.doc,
        solved: current.solved,
        solvedFor: current.solvedFor,
      });
      setActiveFeatureId(result.feature.id);
    } else if (draft.featureId) {
      setActiveFeatureId(draft.featureId);
    }
    dismissEditor();
    setOffsetGhostMesh(null);
    setFaceSelection([]);
    viewportRef.current?.setFaceSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setMode("model");
    setSelection([]);
    setHistoryNotice(null);
    setModelFilter("all");
  };

  /**
   * Which feature sources may be inputs right now? Edges/faces from a draft's
   * generated geometry, or from the feature being edited, would reference
   * their own output.
   */
  const sourceKnown = (source: string): boolean => {
    source = bodyCreatorId(source);
    if (source === "fillet-draft" || source === "chamfer-draft") return false;
    if (source === "shell-draft" || source === "offset-draft") return false;
    if (blendDraft?.featureId === source) return false;
    if (shellDraft?.featureId === source) return false;
    if (offsetDraft?.featureId === source) return false;
    return doc.features.some((feature) => feature.id === source);
  };

  /**
   * A pick from the 3D stage. Edges and faces are separate multi-sets: Shift
   * (or an open blend/shell draft) adds or toggles within the kind that is
   * already collecting, and a plain pick replaces the other set. Mixed sets are
   * not supported yet, so an additive pick of the other kind is ignored.
   */
  const changeExtrudeLimit = (side: "start" | "end", limit: ExtrudeFeature["limit"]) => {
    const key = side === "start" ? "startLimit" : "limit";
    if (extrudeDraft) setExtrudeDraft(draft => draft && ({ ...draft, [key]: limit }));
    else updateActiveExtrude(feature => ({ ...feature, [key]: limit }));
    setPlanePick(null);
  };
  const pickSeamFace = (row: "rim" | "mate", face: BodyFaceTarget) => {
    if (!timelineMenu || !seamDraft) return;
    if (row === "mate" && !opposingRim(seamDraft, face, renderedBodies)) return;
    setTimelineMenu({ ...timelineMenu, bodyOperation: row === "mate" ? { ...seamDraft, mate: face }
      : { ...seamDraft, targetBodyId: face.bodyId, rim: face.ref, mate: undefined } });
    setPlanePick(null);
  };
  const pickSplitFace = (face: BodyFaceTarget) => {
    if (!timelineMenu || planeDraft?.type !== "split") return;
    setTimelineMenu({ ...timelineMenu, bodyOperation: { ...planeDraft, plane: { kind: "face", ...face } } });
    setPlanePick(null);
  };
  const pickAlignmentFace = (row: "source" | "destination", face: BodyFaceTarget) => {
    if (!moveDraft?.alignment || !timelineMenu || (face.bodyId === moveDraft.targetBodyId) !== (row === "source")) return;
    setTimelineMenu({ ...timelineMenu, bodyOperation: { ...moveDraft, alignment: { ...moveDraft.alignment, [row]: face } } });
    setPlanePick(null);
  };
  const updateRevolveDraft = (
    update: (draft: RevolveDraft) => RevolveDraft,
    mergeKey?: string,
  ): void => {
    const currentDraft = revolveDraft;
    if (!currentDraft) return;
    const next = update(currentDraft);
    setRevolveDraft(next);
    if (next.mode !== "edit" || next.axis === null) return;
    const current = getState();
    const doc = updateRevolveFeature(
      current.doc,
      next.featureId,
      (feature) => ({
        ...feature,
        regions: next.regions,
        axis: next.axis!,
        angle: next.angle,
        direction: next.direction,
        operation: next.operation,
        targetBodyId: next.targetBodyId,
      }),
    );
    if (doc !== current.doc) {
      commit(
        { doc, solved: current.solved, solvedFor: current.solvedFor },
        mergeKey,
      );
    }
  };

  const handleBodyPick = (
    pick: BodyPick | null,
    additive: boolean,
    info?: PickInfo,
  ): void => {
    // A filtered-out hit is not a background click: keep the selection.
    if (info?.blocked || (pick && shellDraft?.targetBodyId)) return;
    if (modelAxisPicking) {
      if (pick?.kind === "edge" && pick.edgeRef && pick.bodyId) {
        const axis: RevolveAxis = { kind: "edge", bodyId: pick.bodyId, edge: pick.edgeRef };
        updateRevolveDraft(draft => ({ ...draft, axis }));
        setRevolveAxisPicking(false);
        setDraftAxisHover(null);
      }
      return;
    }
    if (holeDraft && timelineMenu) {
      if (pickingHoleTarget && pick?.kind === "face" && pick.bodyId) {
        setTimelineMenu({ ...timelineMenu, pickingHoleTarget: false, bodyOperation: { ...holeDraft, targetBodyId: pick.bodyId } });
      }
      viewportRef.current?.clearPick();
      return;
    }
    if (pickingPlane && pick?.ref && pick.kind === "face") {
      const ref = pick.ref;
      const owner = renderedBodies.find(b => b.mesh.faceGroups.some(group => group.ref && faceRefKey(group.ref) === faceRefKey(ref)));
      if (owner && ref.hint.surfaceType === "PLANE" && frameFromHint(ref.hint) && (pickingPlane.row === "end" || pickingPlane.row === "start")) {
        changeExtrudeLimit(pickingPlane.row, { kind: "face", bodyId: owner.id, ref });
        setPlanePick(null);
      } else if (owner && ref.hint.surfaceType === "PLANE" && pickingPlane.row !== "end" && pickingPlane.row !== "start") {
        if (pickingPlane.row === "rim" || pickingPlane.row === "mate") pickSeamFace(pickingPlane.row, { bodyId: owner.id, ref });
        else if (pickingPlane.row === "split") pickSplitFace({ bodyId: owner.id, ref });
        else pickAlignmentFace(pickingPlane.row, { bodyId: owner.id, ref });
      }
      return;
    }
    if (supportOpen) {
      if (supportPicking && pick?.kind === "face" && pick.ref && sourceKnown(pick.ref.source)) {
        setBodyPick(pick);
        setSupportDatumId(null);
        setSupportFaceFlipped(false);
        setSupportPicking(!frameFromHint(pick.ref.hint));
      } else if (supportPicking && pick?.kind === "datum" && pick.datumId) {
        setBodyPick(pick);
        setSupportDatumId(pick.datumId);
        setSupportPicking(false);
      } else {
        viewportRef.current?.setPickedFace(bodyPick);
      }
      return;
    }
    // An extrude/revolve preview owns the canvas. Ordinary face/edge picking
    // is suspended until the form closes (DRAFT_VIEW D10).
    if (
      mode === "model" &&
      (extrudeDraft !== null ||
        revolveDraft !== null ||
        (editorOpen &&
          (activeFeature?.type === "extrude" ||
            activeFeature?.type === "revolve")))
    ) {
      setSelectOther(null);
      setBodyPick(null);
      setEdgeSelection([]);
      setFaceSelection([]);
      viewportRef.current?.setEdgeSelection([]);
      viewportRef.current?.setFaceSelection([]);
      return;
    }
    if (measureOpen) {
      // Measure mode consumes face/edge picks; clicking a target toggles it
      // and three or more closed edges can define a bolt circle.
      setSelectOther(null);
      if (!pick) return;
      if (!(pick.kind === "face" && pick.ref) && !(pick.kind === "edge" && pick.edgeRef)) {
        return;
      }
      const key = measureTargetKey(pick);
      const selected = measureTargets.some(
        (target) => measureTargetKey(target) === key,
      );
      setMeasureTargets(
        selected
          ? measureTargets.filter(
              (target) => measureTargetKey(target) !== key,
            )
          : pick.closed && measureTargets.every(target => target.closed) ? [...measureTargets, pick] : [...measureTargets, pick].slice(-2),
      );
      setBodyPick(null);
      return;
    }
    if (projectDraft) {
      // The project form is a multi-face input: every click toggles a face in
      // its list; the canvas stays a pick surface until the form closes. An
      // empty click has nothing left to apply, so it cancels the form (PICKS
      // O1 / MODES D8) instead of silently keeping an empty picker.
      setSelectOther(null);
      setBodyPick(null);
      if (!pick) {
        cancelProjectDraft();
        return;
      }
      let faces = projectDraft.faces;
      let edges = projectDraft.edges;
      if (pick.kind === "face" && pick.ref) {
        if (!sourceKnown(pick.ref.source)) return;
        const key = faceRefKey(pick.ref);
        const selected = faces.some((face) => faceRefKey(face) === key);
        faces = selected
          ? faces.filter((face) => faceRefKey(face) !== key)
          : [...faces, pick.ref];
      } else if (pick.kind === "edge" && pick.edgeRef) {
        const ref = pick.edgeRef;
        if (
          !sourceKnown(ref.faces[0].source) ||
          !sourceKnown(ref.faces[1].source)
        ) {
          return;
        }
        const key = edgeRefKey(ref);
        const selected = edges.some((edge) => edgeRefKey(edge) === key);
        edges = selected
          ? edges.filter((edge) => edgeRefKey(edge) !== key)
          : [...edges, ref];
      } else {
        return;
      }
      setProjectDraft({ ...projectDraft, faces, edges });
      setProjectError(null);
      const facePicks = faces.map(faceBodyPick);
      const edgePicks = edges.map(edgeBodyPick);
      setFaceSelection(facePicks);
      viewportRef.current?.setFaceSelection(facePicks);
      setEdgeSelection(edgePicks);
      viewportRef.current?.setEdgeSelection(edgePicks);
      viewportRef.current?.setPickedFace(null);
      return;
    }
    setSelectOther(
      info &&
      info.candidates.length > 1 &&
      !blendDraft &&
      !shellDraft &&
      !offsetDraft &&
      !projectDraft
        ? info
        : null,
    );
    if (pick?.kind === "profile" && pick.sketchId && pick.regionId) {
      const source = pick.sketchId, region = pick.regionId;
      if (additive && (edgeSelection.length || faceSelection.length || (profileSelection.length && source !== modelProfileSource))) return;
      setModelProfileSource(source);
      setProfileSelection(previous => additive && source === modelProfileSource
        ? previous.includes(region) ? previous.filter(id => id !== region) : [...previous, region]
        : [region]);
      setBodyPick(null);
      setFaceSelection([]);
      setEdgeSelection([]);
      viewportRef.current?.setFaceSelection([]);
      viewportRef.current?.setEdgeSelection([]);
      return;
    }
    if (profileSelection.length && modelProfileSource) {
      if (additive) return;
      setProfileSelection([]);
      setModelProfileSource(null);
    }
    setSupportDatumId(
      pick?.kind === "datum" ? pick.datumId ?? null : null,
    );
    if (!pick) {
      if (blendDraft) {
        cancelBlendEditor();
        return;
      }
      if (shellDraft) {
        cancelShellEditor();
        return;
      }
      if (offsetDraft) {
        cancelOffsetEditor();
        return;
      }
      // A Shift-click on empty space is additive too: it must not throw away
      // the selection collected so far (a draft would lose its inputs).
      if (additive && (edgeSelection.length > 0 || faceSelection.length > 0)) {
        return;
      }
      setBodyPick(null);
      setEdgeSelection([]);
      setFaceSelection([]);
      viewportRef.current?.setEdgeSelection([]);
      viewportRef.current?.setFaceSelection([]);
      return;
    }
    if (pick.kind === "edge" && pick.edgeRef) {
      // Mixed sets are not a thing yet.
      if (additive && faceSelection.length > 0) return;
      const ref = pick.edgeRef;
      // The stage may be previewing the draft itself. Edges on its generated
      // rounds (or on the feature being edited) cannot be inputs.
      if (
        !sourceKnown(ref.faces[0].source) ||
        !sourceKnown(ref.faces[1].source)
      ) {
        return;
      }

      if (blendDraft?.replaceEdgeKey) {
        replaceBlendEdge(ref);
        return;
      }
      const key = edgeRefKey(ref);
      const selected = edgeSelection.some(
        (item) =>
          item.edgeRef !== undefined && edgeRefKey(item.edgeRef) === key,
      );
      const toggle = additive || blendDraft !== null;
      let next: BodyPick[];
      if (toggle && selected) {
        next = edgeSelection.filter(
          (item) =>
            item.edgeRef === undefined || edgeRefKey(item.edgeRef) !== key,
        );
      } else if (toggle) {
        next = [...edgeSelection, pick];
      } else {
        next = [pick];
      }
      const stillSelected = next.some(
        (item) =>
          item.edgeRef !== undefined && edgeRefKey(item.edgeRef) === key,
      );
      // The badge names the last picked edge; a toggled-off edge must not stay
      // as the anchor, or it reads as selected while the set no longer has it.
      const anchor = stillSelected
        ? pick
        : ([...next].reverse().find((item) => item.edgeRef !== undefined) ??
          null);
      // While the blend form is open it is the readout; the small pick badge
      // would overlap it and repeat the same selection.
      setBodyPick(!blendDraft && anchor ? anchor : null);
      setEdgeSelection(next);
      viewportRef.current?.setEdgeSelection(next);
      if (!toggle) {
        setFaceSelection([]);
        viewportRef.current?.setFaceSelection([]);
        // The edge pick replaces the face set; drop its single overlay too.
        viewportRef.current?.setPickedFace(null);
      }
      if (blendDraft) {
        updateBlendEdges(
          next
            .map((item) => item.edgeRef)
            .filter((edge): edge is EdgeRef => edge !== undefined),
        );
      }
      return;
    }
    if (pick.kind === "face" && pick.ref) {
      if (additive && edgeSelection.length > 0) return;
      const ref = pick.ref;
      if (!sourceKnown(ref.source)) return;
      if (shellDraft?.replaceFaceKey) {
        replaceShellOpening(ref);
        return;
      }
      if (offsetDraft?.replaceFaceKey) {
        replaceOffsetFace(ref);
        return;
      }
      const key = faceRefKey(ref);
      const selected = faceSelection.some(
        (item) => item.ref !== undefined && faceRefKey(item.ref) === key,
      );
      const toggle = additive || shellDraft !== null || offsetDraft !== null;
      let next: BodyPick[];
      if (toggle && selected) {
        next = faceSelection.filter(
          (item) => item.ref === undefined || faceRefKey(item.ref) !== key,
        );
      } else if (toggle) {
        next = [...faceSelection, pick];
      } else {
        next = [pick];
      }
      const stillSelected = next.some(
        (item) => item.ref !== undefined && faceRefKey(item.ref) === key,
      );
      const anchor = stillSelected
        ? pick
        : (next[next.length - 1] ?? null);
      // The single overlay mirrors the face set's anchor; leaving the clicked
      // (now removed) face there kept it washed until the next click.
      setBodyPick(!shellDraft && !offsetDraft && anchor ? anchor : null);
      setFaceSelection(next);
      viewportRef.current?.setFaceSelection(next);
      viewportRef.current?.setPickedFace(
        shellDraft || offsetDraft ? null : anchor,
      );
      if (!toggle) {
        setEdgeSelection([]);
        viewportRef.current?.setEdgeSelection([]);
      }
      if (shellDraft) {
        updateShellFaces(
          next
            .map((item) => item.ref)
            .filter((item): item is TopoRef => item !== undefined),
        );
      } else if (offsetDraft) {
        updateOffsetFaces(
          next
            .map((item) => item.ref)
            .filter((item): item is TopoRef => item !== undefined),
        );
      }
      return;
    }

    // A datum/body pick is a single selection: drop both sets.
    setBodyPick(pick);
    setEdgeSelection([]);
    setFaceSelection([]);
    viewportRef.current?.setEdgeSelection([]);
    viewportRef.current?.setFaceSelection([]);
  };

  /**
   * A box/lasso gesture over the model. Which kind it collects follows the
   * pick filter: `faces` yields faces (the shell input), anything else edges.
   * An empty marquee is a no-op, never "select nothing".
   */
  const handleBodyMarquee = (
    picks: readonly BodyPick[],
    additive: boolean,
  ): void => {
    if (supportOpen || shellDraft?.targetBodyId) return;
    // An extrude/revolve preview owns the canvas; a marquee is not a pick
    // surface (DRAFT_VIEW D10). The tool row is disabled, but a stale armed
    // tool can still deliver one.
    if (
      mode === "model" &&
      (extrudeDraft !== null ||
        revolveDraft !== null ||
        (editorOpen &&
          (activeFeature?.type === "extrude" ||
            activeFeature?.type === "revolve")))
    ) {
      return;
    }
    const kind = picks[0]?.kind;
    if (kind === "face") {
      const usable = picks.filter(
        (pick): pick is BodyPick & { ref: TopoRef } =>
          pick.kind === "face" &&
          pick.ref !== undefined &&
          sourceKnown(pick.ref.source),
      );
      if (usable.length === 0) return;
      if (shellDraft?.replaceFaceKey) {
        if (usable.length === 1) replaceShellOpening(usable[0]!.ref);
        return;
      }
      if (offsetDraft?.replaceFaceKey) {
        if (usable.length === 1) replaceOffsetFace(usable[0]!.ref);
        return;
      }
      if (projectDraft) {
        const merged = new Map<string, TopoRef>();
        if (additive) {
          for (const face of projectDraft.faces) {
            merged.set(faceRefKey(face), face);
          }
        }
        for (const item of usable) merged.set(faceRefKey(item.ref), item.ref);
        const faces = [...merged.values()];
        setProjectDraft({ ...projectDraft, faces });
        setProjectError(null);
        const picks = faces.map(faceBodyPick);
        const edgePicks = projectDraft.edges.map(edgeBodyPick);
        setBodyPick(null);
        setSelectOther(null);
        setFaceSelection(picks);
        viewportRef.current?.setFaceSelection(picks);
        viewportRef.current?.setPickedFace(null);
        setEdgeSelection(edgePicks);
        viewportRef.current?.setEdgeSelection(edgePicks);
        return;
      }
      const merged = new Map<string, BodyPick>();
      if (additive || shellDraft || offsetDraft) {
        for (const item of faceSelection) {
          if (item.ref) merged.set(faceRefKey(item.ref), item);
        }
      }
      for (const item of usable) {
        merged.set(faceRefKey(item.ref), item);
      }
      const next = [...merged.values()];
      const anchor = next[next.length - 1] ?? null;
      setSelectOther(null);
      setBodyPick(shellDraft || offsetDraft ? null : anchor);
      setFaceSelection(next);
      viewportRef.current?.setFaceSelection(next);
      viewportRef.current?.setPickedFace(
        shellDraft || offsetDraft ? null : anchor,
      );
      setEdgeSelection([]);
      viewportRef.current?.setEdgeSelection([]);
      if (shellDraft) {
        updateShellFaces(
          next
            .map((item) => item.ref)
            .filter((item): item is TopoRef => item !== undefined),
        );
      } else if (offsetDraft) {
        updateOffsetFaces(
          next
            .map((item) => item.ref)
            .filter((item): item is TopoRef => item !== undefined),
        );
      }
      return;
    }
    const usable = picks.filter(
      (pick): pick is BodyPick & { edgeRef: EdgeRef } =>
        pick.kind === "edge" &&
        pick.edgeRef !== undefined &&
        sourceKnown(pick.edgeRef.faces[0].source) &&
        sourceKnown(pick.edgeRef.faces[1].source),
    );
    if (usable.length === 0) return;
    if (blendDraft?.replaceEdgeKey) {
      if (usable.length === 1) replaceBlendEdge(usable[0]!.edgeRef);
      return;
    }
    if (projectDraft) {
      const merged = new Map<string, EdgeRef>();
      if (additive) {
        for (const edge of projectDraft.edges) {
          merged.set(edgeRefKey(edge), edge);
        }
      }
      for (const item of usable) merged.set(edgeRefKey(item.edgeRef), item.edgeRef);
      const edges = [...merged.values()];
      setProjectDraft({ ...projectDraft, edges });
      setProjectError(null);
      const facePicks = projectDraft.faces.map(faceBodyPick);
      const edgePicks = edges.map(edgeBodyPick);
      setBodyPick(null);
      setSelectOther(null);
      setFaceSelection(facePicks);
      viewportRef.current?.setFaceSelection(facePicks);
      viewportRef.current?.setPickedFace(null);
      setEdgeSelection(edgePicks);
      viewportRef.current?.setEdgeSelection(edgePicks);
      return;
    }
    const merged = new Map<string, BodyPick>();
    // A blend form always accumulates: losing inputs mid-edit is never useful.
    if (additive || blendDraft) {
      for (const item of edgeSelection) {
        if (item.edgeRef) merged.set(edgeRefKey(item.edgeRef), item);
      }
    }
    for (const item of usable) {
      merged.set(edgeRefKey(item.edgeRef), item);
    }
    const next = [...merged.values()];
    setSelectOther(null);
    setBodyPick(blendDraft ? null : (next[next.length - 1] ?? null));
    setEdgeSelection(next);
    viewportRef.current?.setEdgeSelection(next);
    setFaceSelection([]);
    viewportRef.current?.setFaceSelection([]);
    viewportRef.current?.setPickedFace(null);
    if (blendDraft) {
      updateBlendEdges(
        next
          .map((item) => item.edgeRef)
          .filter((edge): edge is EdgeRef => edge !== undefined),
      );
    }
  };
  // The viewport and the global keyboard effect are created once; a ref keeps
  // them pointed at the current handlers without re-registering listeners.
  useEffect(() => {
    handleBodyPickRef.current = handleBodyPick;
    handleMarqueeRef.current = handleBodyMarquee;
    cancelBlendRef.current = cancelBlendEditor;
    blendDraftOpenRef.current = blendDraft !== null;
    cancelShellRef.current = cancelShellEditor;
    shellDraftOpenRef.current = shellDraft !== null;
    cancelOffsetRef.current = cancelOffsetEditor;
    offsetDraftOpenRef.current = offsetDraft !== null;
    exportOpenRef.current = exportOpen;
    measureOpenRef.current = measureOpen;
    toggleMeasureRef.current = toggleMeasure;
    endMeasureRef.current = endMeasure;
  });

  const applyBlendDraft = (): void => {
    const draft = blendDraft;
    if (!draft || blendError || missingBlendEdges.size || draft.replaceEdgeKey || draft.edges.length === 0 || !(draft.value > 0)) return;
    const current = getState();
    if (draft.mode === "new") {
      const result =
        draft.kind === "fillet"
          ? addFilletFeature(current.doc, draft.edges, draft.value, {
              afterFeatureId: draft.anchorId,
            })
          : addChamferFeature(current.doc, draft.edges, draft.value, {
              afterFeatureId: draft.anchorId,
            });
      commit({
        doc: result.doc,
        solved: current.solved,
        solvedFor: current.solvedFor,
      });
      setActiveFeatureId(result.feature.id);
    } else if (draft.featureId) {
      setActiveFeatureId(draft.featureId);
    }
    dismissEditor();
    setEdgeSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setMode("model");
    setSelection([]);
    setHistoryNotice(null);
    setModelFilter("all");
  };

  const openExtrudeEditor = (
    feature: ExtrudeFeature,
    returnMode: "model" | "sketch" = mode,
  ): void => {
    setEditorBaseline({ feature, returnMode });
    setEditorOpen(true);
  };

  /**
   * Cancel restores the *parameters* the popover edits, as they were when it
   * opened. History actions taken while it was open (suppress, rename) are not
   * part of the form and must survive: restoring the whole feature re-suppressed
   * a step that the user had just unsuppressed from the same timeline detail.
   */
  const cancelFeatureEditor = (history = true): void => {
    setPlanePick(null);
    const baseline = editorBaseline;
    setEditorOpen(false);
    setEditorBaseline(null);
    if (!baseline) return;
    const original = baseline.feature;
    const current = getState();
    const next = updateExtrudeFeature(
      current.doc,
      original.id,
      (feature) => ({
        ...feature,
        sketchId: original.sketchId,
        regions: original.regions,
        primaryRegion: original.primaryRegion,
        height: original.height,
        startOffset: original.startOffset,
        reverseHeight: original.reverseHeight,
        operation: original.operation,
        targetBodyId: original.targetBodyId,
        end: original.end,
        limit: original.limit,
        startLimit: original.startLimit,
        endOffset: original.endOffset,
        symmetric: original.symmetric,
      }),
    );
    if (next !== current.doc) {
      const state = {
        doc: next,
        solved: current.solved,
        solvedFor: current.solvedFor,
      };
      // Undo/redo cancel first and must not make the cancel itself the entry
      // that the undo then pops (D9/F13).
      if (history) commit(state);
      else replace(state);
    }
    setMode(baseline.returnMode);
    setSelection([]);
    setFitToken((token) => token + 1);
  };

  const handleExtrudeOperation = (
    operation: ExtrudeFeature["operation"],
  ): void => {
    updateActiveExtrude((feature) => ({
      ...feature,
      operation,
      targetBodyId: operation === "new" ? undefined : feature.targetBodyId ?? onlyTarget,
      // Through-all is only meaningful for a cut.
      end: operation !== "cut" && feature.end === "throughAll" ? "blind" : feature.end,
    }));
  };

  const handleExtrudeSketch = (sketchId: string): void => {
    updateActiveExtrude((feature) =>
      feature.sketchId === sketchId
        ? feature
        : { ...feature, sketchId, regions: [] },
    );
    setSelection([]);
    setFitToken((token) => token + 1);
  };

  const setExtrudeDirection = (direction: "one side" | "symmetric" | "two sides") => {
    function change<T extends ExtrudeDraft | ExtrudeFeature>(f: T): T {
      const height = direction === "two sides" && f.symmetric ? f.height / 2 : f.height;
      return { ...f, height, symmetric: direction === "symmetric",
        reverseHeight: direction === "two sides" ? f.reverseHeight ?? height : undefined };
    }
    if (extrudeDraft) updateExtrudeDraft(change);
    else updateActiveExtrude(change);
  };

  const handleExtrudeEnd = (end: ExtrudeFeature["end"]): void => {
    if (end === "throughAll") {
      updateActiveExtrude((feature) => ({
        ...feature,
        operation: "cut",
        targetBodyId: feature.targetBodyId ?? onlyTarget,
        end, reverseHeight: undefined,
      }));
      return;
    }
    updateActiveExtrude((feature) => ({ ...feature, end, reverseHeight: end === "blind" ? feature.reverseHeight : undefined, symmetric: end === "toPlane" ? false : feature.symmetric }));
  };

  const toggleSketchVisibility = (feature: SketchFeature): void => {
    const current = getState();
    const next = updateFeature(current.doc, feature.id, f => ({ ...f, hidden: !feature.hidden }));
    commit({ ...current, doc: next });
    if (modelProfileSource === feature.id) {
      setModelProfileSource(null);
      setProfileSelection([]);
    }
    setSelectOther(null);
  };

  const handleToggleDatumVisibility = (feature: Feature): void => {
    if (!isDatumPlaneFeature(feature) && feature.type !== "datumAxis" && feature.type !== "datumPoint") return;
    const current = getState();
    const next = setDatumPlaneHidden(
      current.doc,
      feature.id,
      feature.hidden !== true,
    );
    if (next === current.doc) return;
    commit({ doc: next, solved: current.solved, solvedFor: current.solvedFor });
    if (bodyPick?.kind === "datum" && bodyPick.datumId === feature.id) {
      setBodyPick(null);
      setEdgeSelection([]);
      setSelectOther(null);
      viewportRef.current?.clearPick();
    }
  };

  const handleToggleSuppress = (feature: Feature): void => {
    const current = getState();
    const next = setFeatureSuppressed(
      current.doc,
      feature.id,
      feature.suppressed !== true,
    );
    if (next === current.doc) return;
    commit({ doc: next, solved: current.solved, solvedFor: current.solvedFor });
  };

  const handleDeleteFeature = (feature: Feature): void => {
    // Delete the committed feature so undo restores its pre-editor parameters.
    clearActiveFeature(false);
    const current = getState();
    const result = deleteFeature(current.doc, feature.id);
    if (result.removedIds.length === 0) return;
    commit({
      doc: result.doc,
      solved: current.solved,
      solvedFor: current.solvedFor,
    });
    if (result.removedIds.length > 1) {
      setHistoryNotice(
        `Deleted ${result.removedIds.length} features including dependants.`,
      );
    }
  };

  const handleMoveFeature = (featureId: string, toIndex: number): void => {
    const current = getState();
    const result = moveFeature(current.doc, featureId, toIndex);
    if ("error" in result) {
      setHistoryNotice(result.error);
      return;
    }
    if (result.doc === current.doc) return;
    commit({
      doc: result.doc,
      solved: current.solved,
      solvedFor: current.solvedFor,
    });
    setHistoryNotice(null);
  };

  /** Clear the history cursor: keep the whole document, select no step. */
  const clearActiveFeature = (scrollToEnd = true): void => {
    clearTransientSolve();
    setSelectedConstraintId(null);
    setProfileSelection([]);
    cancelOpenOperationRef.current();
    endMeasure();
    setExportOpen(false);
    setTimelineMenu(null);
    setFileMenuOpen(false);
    setDatumDraft(null);
    setSupportOpen(false);
    setSupportDatumId(null);
    setSupportFaceFlipped(false);
    setCreationAnchorId(null);
    setCreationAtStart(false);
    setFilletOpen(false);
    setFilletRadiusBefore(null);
    setActiveFeatureId(null);
    setMode("model");
    setSelection([]);
    setTrimNotice(null);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    // Abort any hidden sketch gesture (MODES F4/R6).
    setCancelToken((token) => token + 1);
    if (scrollToEnd) scrollTimelineToEnd();
  };

  const activateFeature = (feature: Feature, openEditor = true): void => {
    clearTransientSolve();
    setSelectedConstraintId(null);
    setProfileSelection([]);
    // Timeline navigation leaves the current operation exactly as its cancel
    // would (MODES D5/R9) and never keeps a hidden draft (F4/R6).
    cancelOpenOperationRef.current();
    endMeasure();
    setExportOpen(false);
    setTimelineMenu(null);
    setFileMenuOpen(false);
    setDatumDraft(null);
    setSupportOpen(false);
    setSupportDatumId(null);
    setSupportFaceFlipped(false);
    setCreationAtStart(false);
    setFilletOpen(false);
    setFilletRadiusBefore(null);
    setActiveFeatureId(feature.id);
    setMode(feature.type === "sketch" ? "sketch" : "model");
    setSelection([]);
    setTrimNotice(null);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    setCancelToken((token) => token + 1);
    if (feature.type === "sketch") {
      setTool("select");
      setCancelToken((token) => token + 1);
      return;
    }
    if (!openEditor) return;
    // Selecting a step is how you edit it: a sketch opens its canvas, an
    // extrude or datum opens its parameter popover. There is no separate
    // "edit" command.
    if (feature.type === "datumPoint") {
      const trigger = timelineTrackRef.current?.querySelector<HTMLElement>(`[data-feature-id="${CSS.escape(feature.id)}"]`);
      if (trigger) setTimelineMenu({ kind: "datumPoint", editPointId: feature.id, anchorId: feature.id, atStart: false, trigger,
        pointSource: { sketchId: feature.sketchId, pointId: feature.pointId } });
      return;
    }
    if (feature.type === "seam" || feature.type === "hole" || feature.type === "mirror" || feature.type === "pattern" || feature.type === "move" || feature.type === "combine" || feature.type === "split") {
      const trigger = timelineTrackRef.current?.querySelector<HTMLElement>(
        `[data-feature-id="${CSS.escape(feature.id)}"]`);
      if (trigger) {
        trigger.scrollIntoView({ block: "nearest", inline: "nearest" });
        setTimelineMenu({ kind: feature.type, anchorId: feature.id, atStart: false, trigger, bodyOperation: feature });
      }
    } else if (feature.type === "extrude") {
      openExtrudeEditor(feature, "model");
    } else if (isEdgeBlendFeature(feature)) {
      openBlendEditor(feature);
    } else if (isShellFeature(feature)) {
      openShellEditor(feature);
    } else if (isOffsetFaceFeature(feature)) {
      openOffsetEditor(feature);
    } else if (isRevolveFeature(feature)) {
      openRevolveEditor(feature);
    } else if (feature.type === "datum") {
      openDatumEditor(feature);
    }
  };

  const finishSketch = (): void => {
    setSelectedConstraintId(null);
    setProfileSelection([]);
    const { current, sketchFeature: currentSketchFeatureValue } = resolveCurrent();
    const consumers = currentSketchFeatureValue
      ? extrudesForSketch(current.doc, currentSketchFeatureValue.id).filter(
          (extrude) => extrude.suppressed !== true,
        )
      : [];
    // Only auto-select an extrude when the sketch has one clear consumer.
    // With multiple, staying on the sketch avoids editing a random extrude.
    if (consumers.length === 1) setActiveFeatureId(consumers[0]!.id);
    dismissEditor();
    // Leaving the sketch stage aborts any gesture and disarms the tool (R6);
    // the sketch canvas stays mounted but must not keep a hidden draft.
    setCancelToken((token) => token + 1);
    setTool("select");
    setDimensionRequest(null);
    setTrimNotice(null);
    setMode("model");
    setSelection([]);
  };

  /** Enter/Done while an extrude is active returns to the model without
   * switching the active feature to a different consuming extrude. */
  const finishActiveMode = (): void => {
    closeLayout();
    setSelectedConstraintId(null);
    setProfileSelection([]);
    if (revolveDraft) {
      commitRevolveDraft();
      return;
    }
    if (extrudeDraft) {
      commitExtrudeDraft();
      return;
    }
    if (activeFeature?.type === "extrude" || activeFeature?.type === "revolve") {
      if (targetRequired || joinUnavailable || (activeFeature.type === "extrude" && usesExtrudeReference(activeFeature) && formStatus?.status !== "ok")) return;
      setPlanePick(null);
      dismissEditor();
      setCancelToken((token) => token + 1);
      setTool("select");
      setMode("model");
      setSelection([]);
      return;
    }
    finishSketch();
  };

  /**
   * Model profile picking for a draft/editor (DRAFT_VIEW §5). The profile row
   * is `pick`/`done`; it never switches to the sketch stage.
   */
  const toggleDraftProfilePick = (): void => {
    setPlanePick(null);
    if (draftProfilePicking) {
      setDraftProfilePicking(false);
      setDraftProfileHover(null);
      return;
    }
    setDraftProfilePicking(true);
    setDraftProfileHover(null);
    setRevolveAxisPicking(false);
    setModelTool("select");
    setSelection([]);
    setSelectedConstraintId(null);
    setProfileSelection([]);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
  };

  const exitDraftPointPick = (): void => {
    setDraftProfilePicking(false);
    setDraftProfileHover(null);
    setDraftAxisHover(null);
    setRevolveAxisPicking(false);
  };

  const selectExtrudeProfiles = (): void => {
    // The profile input is always the model pick. It never leaves the preview
    // for the sketch stage (Fusion-style region picking in 3D).
    if (
      extrudeDraft !== null ||
      (editorOpen && activeFeature?.type === "extrude")
    ) {
      setMode("model");
      toggleDraftProfilePick();
    }
  };

  const resolvedDatumFrame = useCallback(
    (feature: DatumPlaneFeature): PlaneFrame => {
      const result = featureStates.get(feature.id)?.result;
      if (result?.status === "ok" && result.output?.kind === "datum") {
        return result.output.frame;
      }
      return feature.frame;
    },
    [featureStates],
  );

  const datumPlaneOverlays = useMemo(
    () =>
      datumPlaneFeatures(buildDoc)
        .filter((feature) => feature.suppressed !== true && feature.hidden !== true)
        .map((feature) => ({
          featureId: feature.id,
          frame: resolvedDatumFrame(feature),
        })),
    [buildDoc, resolvedDatumFrame],
  );

  const openDatumEditor = (feature: DatumPlaneFeature): void => {
    const definition = feature.definition;
    setDatumDraft({
      id: feature.id,
      name: feature.name,
      kind: definition.kind,
      base: definition.kind === "midplane" ? definition.a : definition.kind === "threePoints" ? { kind: "world", plane: "XY" } : definition.base,
      pointIds: definition.kind === "threePoints" ? definition.pointIds : ["", "", ""],
      axisId: definition.kind === "angled" ? definition.axisId : "",
      angle: definition.kind === "angled" ? definition.angle : 45,
      second:
        definition.kind === "midplane"
          ? definition.b
          : { kind: "world", plane: "XZ" },
      distance: definition.kind === "offset" ? definition.distance : 10,
    });
    dismissEditor();
    setCreationAtStart(false);
    setActiveFeatureId(feature.id);
    setMode("model");
    setSelection([]);
    setBodyPick(null);
    setEdgeSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
  };

  const openDatumDraft = (
    anchorId: string | null = activeFeatureId,
    atStart = false,
    base?: Extract<PlaneRef, { kind: "face" | "profile" }>,
  ): void => {
    dismissEditor();
    setExtrudeDraft(null);
    setDraftProfilePicking(false);
    setCreationAnchorId(atStart ? null : anchorId);
    setCreationAtStart(atStart);
    setDatumDraft({
      id: null,
      kind: "offset",
      base: base ?? { kind: "world", plane: "XY" },
      second: { kind: "world", plane: "YZ" },
      distance: base ? 0 : 10, axisId: "", angle: 45, pointIds: ["", "", ""],
    });
    setSupportOpen(false);
    setFileMenuOpen(false);
    setHistoryNotice(null);
    setSelection([]);
    setMode("model");
  };

  const startProfilePlane = (sketch: SketchFeature, regionId: string): void => {
    const frame = rebuild?.sketchById.get(sketch.id)?.frame ?? supportFrame(sketch.support);
    openDatumDraft(sketch.id, false, { kind: "profile", featureId: sketch.id, regionId, label: sketch.name, frame });
    setProfileSelection([]);
  };

  /** Move the history cursor without opening an editor; used by insert gaps. */
  const moveCursor = (feature: Feature): void => {
    clearTransientSolve();
    setSelectedConstraintId(null);
    setProfileSelection([]);
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setActiveFeatureId(feature.id);
    setMode("model");
    setSelection([]);
  };

  const editGroups = (change: (doc: Doc) => Doc): void => {
    const current = getState();
    const next = change(current.doc);
    if (next !== current.doc) commit({ ...current, doc: next });
    setHistoryNotice(null);
  };

  const cancelTimelineDrag = useTimelineDrag(
    timelineTrackRef,
    doc,
    handleMoveFeature,
    (id, target) => editGroups(part => groupSteps(part, id, target)),
    id => editGroups(part => liftFromGroup(part, id)),
    () => setTimelineMenu(null),
    setHistoryNotice,
  );
  const menuFeature = doc.features.find((feature) => feature.id === timelineMenu?.anchorId);
  // Count every chip the step shows, including a consumed tool or split input.
  function timelineOutputs(step: Feature, index = doc.features.indexOf(step)) {
    const state = featureStates.get(step.id);
    const paused = activeFeatureIndex >= 0 && index > activeFeatureIndex;
    const missing = !paused && state?.worker?.missingBodyId;
    const outputs: { owner?: BodyOwner; consumed?: boolean; repair?: boolean }[] = [];
    if (missing && !(step.type === "combine" && step.toolBodyId === missing)) {
      outputs.push({ repair: true });
    } else {
      const created = createdBodies.get(step.id);
      if (created?.length) outputs.push(...created.map(owner => ({ owner })));
      else outputs.push({ owner: bodyOwners.get(step.id) });
    }
    if (step.type === "seam" && step.mate) outputs.push({ owner: bodyOwners.get(step.mate.bodyId) });
    if (step.type === "combine") outputs.push({
      owner: bodyOwners.get(step.toolBodyId), repair: step.toolBodyId === missing,
      consumed: !step.keepTool && !step.suppressed && (paused || state?.status !== "error"),
    });
    if (step.type === "split" && !step.suppressed && (paused || state?.status === "ok")) {
      outputs.push({ owner: bodyOwners.get(step.targetBodyId), consumed: true });
    }
    return outputs;
  }
  const menuBody = bodyOwners.get(timelineMenu?.bodyId ?? timelineMenu?.anchorId ?? "");
  const repairCreator = timelineMenu?.kind === "repairBody" && timelineMenu.bodyId
    ? findFeature(doc, bodyCreatorId(timelineMenu.bodyId)) : undefined;
  const repairSketch = repairCreator && sketchForFeature(doc, repairCreator);
  const replacingAxis = activeFeature?.type === "datumAxis" && !activeFeature.suppressed;
  function saveDatumAxis(source: DatumAxisSource, bodyId?: string) {
    const targetBodyId = bodyId ?? (renderedBodies.length === 1 ? renderedBodies[0]!.id : undefined);
    if (!targetBodyId) return;
    const current = getState();
    const axis = { type: "datumAxis" as const, id: replacingAxis ? activeFeature.id : newId("axis"),
      name: replacingAxis ? activeFeature.name : nextFeatureName(current.doc, "datumAxis"),
      ...(replacingAxis && activeFeature.hidden && { hidden: true }), ...source, targetBodyId };
    const next = replacingAxis ? updateFeature(current.doc, axis.id, () => axis)
      : insertFeature(current.doc, axis, activeFeatureId, datumAxisDependencies(axis));
    commit({ ...current, doc: next });
    activateFeature(axis, false);
  }
  const selectedBodyId = timelineMenu?.kind === "body" ? menuBody?.id ?? null : null;
  const bodyPreviewKey = bodyOperation && solidFeatures.find(f => f.featureId === bodyOperation.id)?.cacheKey;
  const bodyPreviewIndex = bodyOperation ? previewDoc.features.findIndex(f => f.id === bodyOperation.id) : -1;
  const bodyOperationPrefix = bodyPreviewIndex >= 0 ? previewDoc.features.slice(0, bodyPreviewIndex) : buildDoc.features;
  const combineBodies = availableBodyCreators(bodyOperationPrefix);
  const beginCombine = (targetId?: string) => {
    if (!timelineMenu || combineBodies.length < 2) return;
    const target = combineBodies.find(body => body.id === targetId) ?? combineBodies[0]!;
    const tool = combineBodies.find(body => body.id !== target.id)!;
    setMode("model");
    setTimelineMenu({ ...timelineMenu, kind: "combine", bodyOperation: {
      type: "combine", id: newId("feat"), name: "Combine", targetBodyId: target.id,
      toolBodyId: tool.id, operation: "cut", keepTool: false,
    } });
  };
  const splitDatums = bodyOperationPrefix.filter(isDatumPlaneFeature).filter(d => !d.suppressed);
  const beginSeam = (target: BodyFaceTarget) => {
    const trigger = timelineTrackRef.current?.querySelector<HTMLElement>(`[data-body-trigger="${CSS.escape(target.bodyId)}"], [data-feature-id="${CSS.escape(bodyCreatorId(target.bodyId))}"]`);
    if (!trigger) return;
    const id = newId("feat");
    setSectionOpen(false);
    setFaceSelection([]);
    setBodyPick(null);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    setTimelineMenu({ kind: "seam", anchorId: activeFeatureId, trigger, atStart: false, bodyOperation: {
      type: "seam", id, name: "Lip and groove", targetBodyId: target.bodyId, rim: target.ref, clearance: 0.25,
    } });
    setPlanePick({ id, row: "mate" });
  };
  const beginHole = (targetBodyId: string) => {
    setLinkedHolePoint(undefined);
    setLinkedHoleTarget(undefined);
    const trigger = timelineMenu?.trigger ?? timelineTrackRef.current?.querySelector<HTMLElement>(
      `[data-body-trigger="${CSS.escape(targetBodyId)}"], [data-feature-id="${CSS.escape(bodyCreatorId(targetBodyId))}"]`);
    if (!trigger) return;
    setMode("model");
    setModelTool("select");
    setBodyPick(null);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    setTimelineMenu({ kind: "hole", anchorId: activeFeatureId, atStart: false, trigger, bodyOperation: {
      type: "hole", id: newId("feat"), name: "Hole", targetBodyId, centres: [], size: "m3-clearance", end: "throughAll", depth: 4,
    } });
  };
  function saveDatumPoint(source: HoleCentre, afterId: string | null, editId?: string) {
    const current = getState();
    const previous = editId ? findFeature(current.doc, editId) : undefined;
    const point = { ...(previous?.type === "datumPoint" ? previous : {
      type: "datumPoint" as const, id: newId("feat"), name: nextFeatureName(current.doc, "datumPoint"),
    }), sketchId: source.sketchId, pointId: source.pointId };
    const next = editId ? updateFeature(current.doc, editId, () => point)
      : insertFeature(current.doc, point, afterId, [source.sketchId]);
    commit({ ...current, doc: next });
    activateFeature(point, false);
  }
  const pointMenu = timelineMenu?.kind === "datumPoint" ? timelineMenu : null;
  const pointAnchor = pointMenu?.anchorId ? doc.features.findIndex(f => f.id === pointMenu.anchorId) : -1;
  const pointPrefix = pointMenu && pointAnchor >= 0 ? doc.features.slice(0, pointAnchor + (pointMenu.editPointId ? 0 : 1)) : bodyOperationPrefix;
  const holePoints: HolePointOption[] = holeDraft || pointMenu ? pointPrefix.flatMap(feature => {
    if (feature.type !== "sketch" || feature.suppressed) return [];
    const state = featureStates.get(feature.id)?.result;
    const result = state?.status === "ok" && state.output?.kind === "sketch" ? state.output : null;
    return result?.sketch.points.filter(p => !p.reference).map((p, index) => ({
      sketchId: feature.id, pointId: p.id, position: sketchToWorld(result.frame, [p.x, p.y]),
      visible: !feature.hidden, label: `${feature.name} · Point ${index + 1}`,
    })) ?? [];
  }) : [];
  const patternSource = patternDraft?.cutFeatureId ? findFeature(doc, patternDraft.cutFeatureId) : undefined;
  const originalCut = patternSource?.type === "mirror" && patternSource.cutFeatureId ? findFeature(doc, patternSource.cutFeatureId) : undefined;
  const beginPattern = (targetBodyId: string, circular = false, cutFeatureId?: string) => {
    if (!timelineMenu) return;
    setMode("model");
    setTimelineMenu({ ...timelineMenu, kind: "pattern", bodyOperation: {
      type: "pattern", id: newId("feat"), name: cutFeatureId ? "Circular cut pattern" : circular ? "Circular pattern" : "Linear pattern", cutFeatureId, targetBodyId, axis: circular ? "Z" : "X", pitch: 20, count: circular ? 4 : 3,
      ...(circular && { circular: { pivot: [0, 0, 0], sweep: 360 } }),
    } });
  };
  const beginPlaneOperation = (targetId: string, type: "split" | "mirror", cutFeatureId?: string) => {
    if (!timelineMenu) return;
    setMode("model");
    const datum = splitDatums.at(-1);
    setTimelineMenu({ ...timelineMenu, kind: type, bodyOperation: {
      type, id: newId("feat"), name: type === "split" ? "Split body" : cutFeatureId ? "Mirror cut" : "Mirror body", ...(cutFeatureId && { cutFeatureId }), targetBodyId: targetId,
      plane: datum ? { kind: "datum", featureId: datum.id } : { kind: "world", plane: "XZ" },
    } });
  };
  const affectedByCombine = combineDraft ? doc.features.slice(bodyPreviewIndex + (doc.features[bodyPreviewIndex]?.id === combineDraft.id ? 1 : 0))
    .filter(step => !step.suppressed && (step.type === "combine" && step.toolBodyId === combineDraft.toolBodyId ||
      (step.type === "mirror" || step.type === "pattern" || step.type === "split" || step.type === "move") && step.targetBodyId === combineDraft.toolBodyId ||
      !createsBody(step) && bodyOwners.get(step.id)?.id === combineDraft.toolBodyId ||
      supportBodySources(step).some(source => bodyOwners.get(source)?.id === combineDraft.toolBodyId)))
    .map(step => step.name) : [];
  const applyBodyOperation = () => {
    if (!bodyOperation || !bodyPreviewReady) return;
    const current = getState();
    commit({ ...current, doc: placeBodyOperation(current.doc, bodyOperation, activeFeatureId) });
    setTimelineMenu(null);
    setActiveFeatureId(bodyOperation.id);
  };
  const bodyPreviewReady = Boolean(bodyPreviewKey && workerStatuses.some(s => s.buildKey === bodyPreviewKey && s.status === "ok"));
  const removedSteps = useMemo(() => {
    if (timelineMenu?.kind !== "delete" || !timelineMenu.anchorId) return [];
    const { removedIds } = deleteFeature(doc, timelineMenu.anchorId);
    return doc.features.filter((feature) => removedIds.includes(feature.id));
  }, [doc, timelineMenu]);
  const closeTimelineMenu = (): void => {
    setPlanePick(null);
    setTimelineMenu(null);
    timelineMenu?.trigger.focus({ preventScroll: true });
  };
  const openStepMenu = (feature: Feature, trigger: HTMLButtonElement): void => {
    if (timelineMenu?.trigger === trigger) {
      closeTimelineMenu();
      return;
    }
    if (activeFeatureId !== feature.id) activateFeature(feature, false);
    setTimelineMenu({ kind: "actions", anchorId: feature.id, atStart: false, trigger });
  };
  const paperPress = useRef<{ x: number; y: number; scroll: number } | null>(null);
  const gapButton = (index: number, before?: Feature) => {
    const edge = index === 0 || index === doc.features.length;
    const open = timelineMenu?.kind === "insert" && timelineMenu.anchorId === (before?.id ?? null);
    return (
      <button
        className={`insert-gap${edge ? " endpoint" : ""}${open ? " is-open" : ""}`}
        type="button"
        data-insert-index={index}
        data-gap={before?.id ?? "start"}
        data-testid={before ? "insert-gap" : "insert-gap-start"}
        aria-expanded={open}
        aria-label={before ? `Insert after ${before.name}` : "Insert before first step"}
        title="Insert a step here"
        onClick={(event) => {
          if (open) closeTimelineMenu();
          else if (before) openInsertMenu(before, event.currentTarget);
          else openStartInsertMenu(event.currentTarget);
        }}
      >
        <span className="pencil-join" aria-hidden="true">
          {!edge && (
            <svg className="pencil-arrow" viewBox="0 0 84 12">
              <path d="M1 7 81 5m-7-4 7 4-7 5" />
            </svg>
          )}
          <svg className="insert-mark" viewBox="-9.5 -9.5 19 19">
            {edge && <circle r="2" fill="currentColor" />}
            <path d="M-3.5 0h7 M0 -3.5v7" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
      </button>
    );
  };

  const openInsertMenu = (feature: Feature, target: HTMLButtonElement): void => {
    cancelOpenOperationRef.current();
    endMeasure();
    setExportOpen(false);
    setCancelToken((token) => token + 1);
    moveCursor(feature);
    setTimelineMenu({
      anchorId: feature.id,
      atStart: false,
      kind: "insert",
      trigger: target,
    });
  };

  const openStartInsertMenu = (target: HTMLButtonElement): void => {
    // The start gap has no step before it: keep the cursor where it is, but
    // leave the sketch canvas so the support picker is visible.
    cancelOpenOperationRef.current();
    endMeasure();
    setExportOpen(false);
    setCancelToken((token) => token + 1);
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setSelection([]);
    setMode("model");
    setTimelineMenu({
      anchorId: null,
      atStart: true,
      kind: "insert",
      trigger: target,
    });
  };

  const chooseSupportPlane = (datumId: string | null): void => {
    setSupportDatumId(datumId);
    setBodyPick(null);
    viewportRef.current?.clearPick();
    setSupportFaceFlipped(false);
    setSupportPicking(false);
  };

  const openInsertSketch = (
    anchorId: string | null,
    atStart = false,
  ): void => {
    dismissEditor();
    setDatumDraft(null);
    setSupportEditId(null);
    setSupportPlane("XY");
    setSupportDatumId(
      bodyPick?.kind === "datum" ? bodyPick.datumId ?? null : null,
    );
    setSupportFaceFlipped(false);
    setCreationAnchorId(atStart ? null : anchorId);
    setCreationAtStart(atStart);
    // Keep the picked face as the support candidate, but the face multi-set is
    // a shell input, not a support choice; its popover would overlap this one.
    setFaceSelection([]);
    viewportRef.current?.setFaceSelection([]);
    setEdgeSelection([]);
    viewportRef.current?.setEdgeSelection([]);
    setSelectOther(null);
    setModelTool("select");
    setSupportPicking(false);
    setSupportOpen(true);
    setFileMenuOpen(false);
    setTimelineMenu(null);
  };

  const editSketchSupport = (feature: SketchFeature): void => {
    moveCursor(feature);
    openInsertSketch(feature.id);
    setSupportEditId(feature.id);
    const support = feature.support;
    setSupportPlane(support.kind === "world" ? support.plane : "XY");
    setSupportDatumId(support.kind === "datum" ? support.featureId : null);
    setBodyPick(support.kind === "face" ? faceBodyPick(support.ref) : null);
    const normal = support.kind === "face" && support.ref.hint.normal;
    setSupportFaceFlipped(Boolean(support.kind === "face" && normal &&
      normal.reduce((sum, value, i) => sum + value * support.frame.normal[i]!, 0) < 0));
  };

  const openInsertPlane = (
    anchorId: string | null,
    atStart = false,
  ): void => {
    openDatumDraft(anchorId, atStart);
    setTimelineMenu(null);
  };

  const commitDatumDraft = (): void => {
    if (!datumDraft) return;
    const definition = draftPlaneDefinition(datumDraft);
    const frame = supportPreviewFrame ? structuredClone(supportPreviewFrame) : null;
    if (!frame) {
      setHistoryNotice(
        datumDraft.kind === "midplane"
          ? "A midplane needs two parallel supports."
          : "The datum plane base could not be resolved.",
      );
      return;
    }
    const current = getState();
    if (datumDraft.id) {
      const next = updateDatumPlaneFeature(current.doc, datumDraft.id, (feature) => ({
        ...feature,
        definition,
        frame,
      }));
      if (next === current.doc) {
        setDatumDraft(null);
        return;
      }
      commit({ doc: next, solved: current.solved, solvedFor: current.solvedFor });
      setActiveFeatureId(datumDraft.id);
    } else {
      const { doc, feature } = addDatumPlaneFeature(
        current.doc,
        definition,
        frame,
        { afterFeatureId: creationAnchorId, atStart: creationAtStart },
      );
      commit({ doc, solved: current.solved, solvedFor: current.solvedFor });
      setActiveFeatureId(feature.id);
    }
    setDatumDraft(null);
    setCreationAnchorId(null);
    setCreationAtStart(false);
    setHistoryNotice(null);
    setSelection([]);
    // The support pick that seeded this datum is no longer the subject.
    setBodyPick(null);
    setEdgeSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
  };

  const cancelDatumDraft = (): void => {
    setDatumDraft(null);
    setCreationAnchorId(null);
    setHistoryNotice(null);
  };

  /** Recover a sketch/datum whose live face support disappeared. */
  const reselectActiveSupport = (): void => {
    if (!activeFeature) return;
    if (activeFeature.type === "datum") {
      openDatumEditor(activeFeature);
      return;
    }
    if (activeFeature.type !== "sketch") return;
    const support = activeFeature.support;
    if (support.kind === "datum") {
      const datum = findFeature(getState().doc, support.featureId);
      if (datum?.type === "datum") openDatumEditor(datum);
      return;
    }
    if (support.kind !== "face") return;
    const faceRef = bodyPick?.kind === "face" ? (bodyPick.ref ?? null) : null;
    const rawFrame = faceRef ? frameFromHint(faceRef.hint) : null;
    const frame = rawFrame
      ? stabilizeFrame(rawFrame, support.frame)
      : null;
    if (!faceRef || !frame) {
      setHistoryNotice("Pick a planar face first, then reselect.");
      return;
    }
    const current = getState();
    markFaceRefLost(faceRefKey(support.ref), false);
    const nextDoc = updateFeature(current.doc, activeFeature.id, (feature) =>
      feature.type === "sketch"
        ? { ...feature, support: { kind: "face", ref: faceRef, frame } }
        : feature,
    );
    commit({ doc: nextDoc, solved: current.solved, solvedFor: current.solvedFor });
    setBodyPick(null);
    setEdgeSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setHistoryNotice(null);
  };

  const handleNewSketch = (): boolean => {
    const current = getState();
    const faceRef =
      bodyPick?.kind === "face" ? (bodyPick.ref ?? null) : null;
    if (bodyPick?.kind === "face" && !faceRef) {
      setHistoryNotice("This face has no stable reference; choose a world plane.");
      return false;
    }
    const hintFrame = faceRef ? frameFromHint(faceRef.hint) : null;
    if (faceRef && !hintFrame) {
      setHistoryNotice("Only planar faces can support a sketch.");
      return false;
    }
    const frame =
      hintFrame && supportFaceFlipped ? flipFrame(hintFrame) : hintFrame;
    const datumFeature =
      !faceRef && supportDatumId
        ? findFeature(current.doc, supportDatumId)
        : null;
    if (supportDatumId && (!datumFeature || !isDatumPlaneFeature(datumFeature))) {
      setHistoryNotice("The selected datum plane no longer exists.");
      return false;
    }
    const datumFrame =
      datumFeature && isDatumPlaneFeature(datumFeature)
        ? resolvedDatumFrame(datumFeature)
        : null;
    if (datumFeature && !datumFrame) {
      setHistoryNotice("The selected datum plane could not be resolved.");
      return false;
    }
    const support =
      faceRef && frame
        ? ({ kind: "face", ref: faceRef, frame } as const)
        : datumFeature && datumFrame
          ? ({
              kind: "datum",
              featureId: datumFeature.id,
              label: datumFeature.name,
              frame: datumFrame,
            } as const)
          : ({ kind: "world", plane: supportPlane } as const);
    if (supportEditId) {
      const index = current.doc.features.findIndex(feature => feature.id === supportEditId);
      const feature = current.doc.features[index];
      if (feature?.type !== "sketch") return false;
      const source = support.kind === "face" ? support.ref.source
        : support.kind === "datum" ? support.featureId : null;
      if (source && !current.doc.features.slice(0, index).some(step => step.id === bodyCreatorId(source) && !step.suppressed)) {
        setHistoryNotice("Choose a support earlier in this sketch’s history.");
        return false;
      }
      const oldSupport = feature.support;
      const sameFace = oldSupport.kind === "face" && support.kind === "face" &&
        faceRefKey(oldSupport.ref) === faceRefKey(support.ref);
      const boundary = oldSupport.kind === "face" && !sameFace
        ? feature.projections?.find(p => p.kind === "faceBoundary" && faceRefKey(p.source) === faceRefKey(oldSupport.ref))
        : undefined;
      // A constrained boundary remains an explicit projection with its original IDs.
      const removeBoundary = boundary && !projectionHasDependents(feature.sketch, boundary.id);
      const updated = { ...feature, support, ...(removeBoundary ? {
        sketch: applyProjectionGeometry(feature.sketch, boundary.id, boundary.label, []) ?? feature.sketch,
        projections: feature.projections?.filter(p => p.id !== boundary.id),
      } : {}) };
      const next = updateFeature(current.doc, feature.id, () => updated);
      commit({ doc: next, solved: null, solvedFor: null });
      clearActiveFeature(false);
      return true;
    }
    // The projected boundary arrives from the kernel's exact face wire via the
    // live-reference effect below; do not materialize a mesh approximation here
    // or its first exact update would look like a topology change.
    const { doc: nextDoc, feature } = addSketchFeature(current.doc, {
      support,
      afterFeatureId: creationAnchorId,
      atStart: creationAtStart,
    });
    const outcome = isSolverReady() ? solveSketch(feature.sketch) : null;
    commit({ doc: nextDoc, solved: outcome, solvedFor: feature.id });
    setActiveFeatureId(feature.id);
    dismissEditor();
    setSupportOpen(false);
    setSupportDatumId(null);
    setSupportFaceFlipped(false);
    setCreationAnchorId(null);
    setCreationAtStart(false);
    setHistoryNotice(null);
    setMode("sketch");
    setSelection([]);
    setSolveError(null);
    setTool("select");
    setZoomPreset("fit");
    setFitToken((token) => token + 1);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    return true;
  };

  function revealDraftSlot(current: Doc, index: number) {
    const group = stepGroup(current, current.features[index - 1]?.id);
    if (group && collapsedGroups.has(group.id)) {
      setCollapsedGroups(previous => {
        const expanded = new Set(previous);
        expanded.delete(group.id);
        return expanded;
      });
    }
  }

  const beginExtrudeDraft = (regions: readonly string[] = [], modelSource?: SketchFeature): void => {
    modelDraftOrigin.current = modelSource ? { cursor: activeFeatureId } : null;
    setSelectedConstraintId(null);
    setProfileSelection([]);
    const { current, sketchFeature } = resolveCurrent();
    const source = modelSource ?? sketchFeature;
    if (!source) return;
    cancelOpenOperationRef.current();
    setDatumDraft(null);
    setSupportOpen(false);
    setFilletOpen(false);
    setFilletRadiusBefore(null);
    setActiveFeatureId(source.id);
    // A new extrude appends to the end of history, so "is there a body to join"
    // is a document-level question (and a revolve body counts).
    const bodies = availableBodyCreators(current.doc.features);
    revealDraftSlot(current.doc, current.doc.features.length);
    setExtrudeDraft({
      id: newId("feat"),
      sketchId: source.id,
      regions: [...regions],
      height: primaryExtrudeFeature(current.doc)?.height ?? 12,
      symmetric: false,
      operation: bodies.length ? "join" : "new",
      targetBodyId: bodies.length === 1 ? bodies[0]!.id : undefined,
      end: "blind",
    });
    setDraftProfilePicking(false);
    // The draft opens on the model: the sketch is the input, the solid is the
    // subject. The form's profile row can switch to the sketch when the user
    // wants to add/remove profiles until the model pick mode lands.
    setMode("model");
    setModelTool("select");
    setTool("select");
    setSelection([]);
    setTrimNotice(null);
    setBodyPick(null);
    setEdgeSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setZoomPreset("fit");
    setFitToken((token) => token + 1);
  };

  const handleNewExtrude = (): void => {
    beginExtrudeDraft();
    setCancelToken((token) => token + 1);
    setZoomPreset("fit");
    setFitToken((token) => token + 1);
  };

  const updateExtrudeDraft = (
    update: (draft: ExtrudeDraft) => ExtrudeDraft,
  ): void => {
    setExtrudeDraft((draft) => (draft ? update(draft) : draft));
  };

  /** The height arrow: drafts are UI-only, editors commit live with a merge. */
  const applyExtrudeHandleHeight = (height: number, reverse = false): void => {
    if (reverse) {
      if (extrudeDraft) updateExtrudeDraft(draft => ({ ...draft, reverseHeight: height }));
      else if (editorOpen) updateActiveExtrude(f => ({ ...f, reverseHeight: height }), "extrude-reverse-height");
      return;
    }
    if (extrudeDraft) {
      updateExtrudeDraft((draft) => ({ ...draft, height }));
      return;
    }
    if (editorOpen && activeExtrude) handleExtrudeHeight(height);
  };
  const endExtrudeHandle = (): void => {
    if (!extrudeDraft) endMerge();
  };
  useEffect(() => {
    extrudeHandleHeightRef.current = applyExtrudeHandleHeight;
    extrudeHandleEndRef.current = endExtrudeHandle;
  });

  const commitExtrudeDraft = (): void => {
    const draft = extrudeDraft;
    // A profile is the one thing a new extrude cannot infer. Do not create the
    // feature until the user has explicitly chosen at least one region.
    if (!draft || draft.regions.length === 0 || targetRequired || joinUnavailable || (usesExtrudeReference(draft) && formStatus?.status !== "ok")) return;
    const current = getState();
    const result = insertDraftExtrude(current.doc, { ...draft, targetBodyId: draft.targetBodyId ?? onlyTarget });
    if (!result) return;
    commit({ doc: result.doc, solved: current.solved, solvedFor: current.solvedFor });
    setExtrudeDraft(null);
    setDraftProfilePicking(false);
    setActiveFeatureId(result.feature.id);
    setMode("model");
    setSelection([]);
  };

  const cancelExtrudeDraft = (): void => {
    setPlanePick(null);
    const draft = extrudeDraft;
    setExtrudeDraft(null);
    setDraftProfilePicking(false);
    setSelection([]);
    // A new draft originated in the seed sketch; cancelling returns there.
    if (draft && modelDraftOrigin.current) {
      setActiveFeatureId(modelDraftOrigin.current.cursor);
      modelDraftOrigin.current = null;
      setMode("model");
    } else if (draft) {
      setMode("sketch");
      setTool("select");
      setFitToken((token) => token + 1);
    }
  };

  const beginRevolveDraft = (regions: string[], modelSource?: SketchFeature): void => {
    modelDraftOrigin.current = modelSource ? { cursor: activeFeatureId } : null;
    const source = modelSource ?? activeSketchFeature;
    if (!source) return;
    setCancelToken((token) => token + 1);
    // A new revolve is inserted after its sketch, so the prefix through that
    // sketch is its base. A join with no base is disabled in the form.
    setSupportOpen(false);
    setDatumDraft(null);
    setHistoryNotice(null);
    const anchor = modelSource?.id ?? activeFeatureId;
    revealDraftSlot(doc, featureInsertionIndex(doc, anchor, [source.id]));
    const prefix = anchor ? doc.features.slice(0, doc.features.findIndex(f => f.id === anchor) + 1) : doc.features;
    const bodies = availableBodyCreators(prefix);
    setRevolveDraft({
      mode: "new",
      featureId: newId("feat"),
      sketchId: source.id,
      regions,
      axis: null,
      angle: 360,
      direction: "ccw",
      operation: bodies.length ? "join" : "new",
      targetBodyId: bodies.length === 1 ? bodies[0]!.id : undefined,
      anchorId: anchor,
    });
    setRevolveAxisPicking(false);
    setDraftProfilePicking(regions.length === 0);
    setProfileSelection([]);
    setSelection([]);
    setSelectedConstraintId(null);
    setActiveFeatureId(source.id);
    setTool("select");
    setMode("model");
    setModelTool("select");
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setZoomPreset("fit");
    setFitToken((token) => token + 1);
  };

  /**
   * A click projected onto the draft sketch plane. Plain toggles the face under
   * the cursor; Shift only adds. An empty area (or a parallel ray) is a no-op so
   * an orbit-like click never cancels the draft.
   */
  const handleDraftProfilePick = (
    point: readonly [number, number] | null,
    additive: boolean,
  ): void => {
    if (!point) return;
    if (revolveAxisPicking && revolveDraft && revolveSketch) {
      const axis = revolveAxisAtPoint(revolveSketch, point);
      if (!axis) return;
      updateRevolveDraft((draft) => ({ ...draft, axis }));
      setRevolveAxisPicking(false);
      setDraftAxisHover(null);
      return;
    }
    if (!draftProfilePicking) return;
    const sourceRegions = revolveDraft
      ? rebuild?.sketchById.get(revolveDraft.sketchId)?.regions ?? regions
      : regions;
    const region = regionAtPoint(sourceRegions, [point[0], point[1]]);
    if (!region) return;
    const toggle = (stored: readonly string[]): string[] => {
      const ids = canonicalRegionIds(sourceRegions, stored);
      if (ids.includes(region.id)) {
        return additive ? [...ids] : ids.filter((id) => id !== region.id);
      }
      return [...ids, region.id];
    };
    if (extrudeDraft) {
      updateExtrudeDraft((draft) => ({
        ...draft,
        regions: toggle(draft.regions),
      }));
      return;
    }
    if (revolveDraft) {
      updateRevolveDraft((draft) => ({
        ...draft,
        regions: toggle(draft.regions),
      }));
      return;
    }
    if (editorOpen && activeExtrude) {
      updateActiveExtrude((feature) => {
        // A legacy feature with an empty list means "auto largest material".
        // The first plain click replaces that derived set (it was not an
        // explicit choice); later clicks toggle the explicit list.
        if (feature.regions.length === 0 && !additive) {
          return { ...feature, regions: [region.id] };
        }
        return {
          ...feature,
          regions: toggle(
            feature.regions.length > 0 ? feature.regions : activeRegionIds,
          ),
        };
      });
    }
  };

  /**
   * The region under the cursor while picking, so the all-region wash can
   * emphasize one face. The id is also published on the canvas for tests.
   */
  const handleDraftProfileHover = (
    point: readonly [number, number] | null,
  ): void => {
    if (revolveAxisPicking && revolveDraft && revolveSketch && point) {
      setDraftAxisHover(revolveAxisAtPoint(revolveSketch, point));
      setDraftProfileHover(null);
      return;
    }
    setDraftAxisHover(null);
    if (!draftProfilePicking || !point) {
      setDraftProfileHover(null);
      return;
    }
    const sourceRegions = revolveDraft
      ? rebuild?.sketchById.get(revolveDraft.sketchId)?.regions ?? regions
      : regions;
    const id =
      regionAtPoint(sourceRegions, [point[0], point[1]])?.id ?? null;
    setDraftProfileHover((current) => (current === id ? current : id));
  };

  // The viewport is created once; keep the profile-pick callbacks current.
  useEffect(() => {
    handleProfilePickRef.current = handleDraftProfilePick;
    handleProfileHoverRef.current = handleDraftProfileHover;
  });

  /** The angle arc knob: reuse the angle merge key and end on pointer-up. */
  const applyRevolveAngleHandle = (angle: number): void => {
    updateRevolveDraft(
      (draft) => ({
        ...draft,
        angle,
        direction: angle >= 360 ? "ccw" : draft.direction,
      }),
      "revolve-angle",
    );
  };
  const endRevolveAngleHandle = (): void => {
    endMerge();
  };
  useEffect(() => {
    angleHandleAngleRef.current = applyRevolveAngleHandle;
    angleHandleEndRef.current = endRevolveAngleHandle;
  });

  const cancelRevolveEditor = (history = true): void => {
    const baseline = revolveBaseline;
    const draft = revolveDraft;
    setRevolveDraft(null);
    setRevolveBaseline(null);
    setRevolveAxisPicking(false);
    setDraftProfilePicking(false);
    if (draft?.mode === "edit" && baseline) {
      const current = getState();
      const doc = updateRevolveFeature(current.doc, baseline.id, (feature) => ({
        ...feature,
        regions: baseline.regions,
        axis: baseline.axis,
        angle: baseline.angle,
        direction: baseline.direction,
        operation: baseline.operation,
        targetBodyId: baseline.targetBodyId,
      }));
      if (doc !== current.doc) {
        const state = {
          doc,
          solved: current.solved,
          solvedFor: current.solvedFor,
        };
        if (history) commit(state);
        else replace(state);
      }
      setActiveFeatureId(baseline.id);
      setMode("model");
    } else if (draft?.mode === "new" && modelDraftOrigin.current) {
      setActiveFeatureId(modelDraftOrigin.current.cursor);
      modelDraftOrigin.current = null;
      setMode("model");
    } else if (draft?.mode === "new") {
      // A new revolve came from the seed sketch; leave the user back there.
      setMode("sketch");
      setTool("select");
      setFitToken((token) => token + 1);
    }
    setSelection([]);
  };

  const openRevolveEditor = (feature: RevolveFeature): void => {
    dismissEditor();
    setDatumDraft(null);
    setSupportOpen(false);
    setRevolveBaseline(feature);
    setRevolveDraft({
      mode: "edit",
      featureId: feature.id,
      sketchId: feature.sketchId,
      regions: [...feature.regions],
      axis: feature.axis,
      angle: feature.angle,
      direction: feature.direction,
      operation: feature.operation,
      targetBodyId: feature.targetBodyId,
      anchorId: null,
    });
    setRevolveAxisPicking(false);
    setDraftProfilePicking(false);
    setActiveFeatureId(feature.id);
    setMode("model");
    setModelTool("select");
    setTool("select");
    setSelection([]);
    setProfileSelection([]);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
  };

  const commitRevolveDraft = (): void => {
    const draft = revolveDraft;
    if (!draft || draft.regions.length === 0 || draft.axis === null) return;
    if (!(draft.angle >= 1 && draft.angle <= 360)) return;
    if (revolveDraftError || targetRequired || joinUnavailable) return;
    const current = getState();
    if (draft.mode === "new") {
      const result = insertDraftRevolve(current.doc, { ...draft, targetBodyId: draft.targetBodyId ?? onlyTarget });
      if (!result) return;
      commit({
        doc: result.doc,
        solved: current.solved,
        solvedFor: current.solvedFor,
      });
      setActiveFeatureId(result.feature.id);
    } else if (draft.featureId) {
      setActiveFeatureId(draft.featureId);
    }
    setRevolveDraft(null);
    setRevolveBaseline(null);
    setRevolveAxisPicking(false);
    setDraftProfilePicking(false);
    setSelection([]);
    setProfileSelection([]);
    setMode("model");
  };

  const beginRename = (feature: Feature): void => {
    setRenaming({ id: feature.id, value: feature.name });
  };

  const commitRename = (): void => {
    if (!renaming) return;
    const current = getState();
    const next = renameFeature(current.doc, renaming.id, renaming.value);
    setRenaming(null);
    if (next === current.doc) return;
    commit({
      doc: next,
      solved: current.solved,
      solvedFor: current.solvedFor,
    });
  };

  const handleSelect = (entityId: string | null, additive: boolean): void => {
    clearTransientSolve();
    if (revolveDraft) {
      // The revolve form is the active surface. Only the explicit axis pick
      // mode consumes a line/reference click; every other sketch click is
      // swallowed so a second selection popover cannot stack over the form.
      if (revolveAxisPicking && entityId) {
        const axis = revolveAxisForPick(revolveSketch ?? sketch, entityId);
        if (axis) {
          updateRevolveDraft((draft) => ({ ...draft, axis }));
          setRevolveAxisPicking(false);
        }
      }
      setSelection([]);
      setSelectedConstraintId(null);
      setProfileSelection([]);
      return;
    }
    if (additive && (profileSelection.length > 0 || selectedConstraintId)) {
      return;
    }
    setSelectedConstraintId(null);
    setProfileSelection([]);
    if (filletOpen) {
      setFilletOpen(false);
      setFilletRadiusBefore(null);
    }
    if (entityId === null) {
      // D7: an empty click during profile selection clears the regions and
      // keeps the draft; its own footer is the only cancel.
      if (extrudeDraft) {
        updateExtrudeDraft((draft) =>
          draft && draft.regions.length > 0 ? { ...draft, regions: [] } : draft,
        );
        return;
      }
      setSelection((current) => (current.length === 0 ? current : []));
      return;
    }
    setSelection((current) => {
      if (!additive) {
        return current.length === 1 && current[0] === entityId ? current : [entityId];
      }
      return current.includes(entityId)
        ? current.filter((id) => id !== entityId)
        : [...current, entityId];
    });
  };

  const selectConstraint = (
    id: string | null,
    additive = false,
  ): void => {
    // A constraint is one family; Shift from geometry/dimensions/profiles is
    // blocked, and a plain click replaces them (SELECTION.md S2/S8).
    if (additive && (selection.length > 0 || profileSelection.length > 0)) {
      return;
    }
    clearTransientSolve();
    setSelectedConstraintId(id);
    setProfileSelection([]);
    setSelection([]);
    setDimensionRequest(null);
    setPendingConstraint(null);
    setTrimNotice(null);
  };

  const deleteSelection = (): void => {
    if (selectedConstraintId) {
      const constraint = sketch.constraints.find(
        (candidate) => candidate.id === selectedConstraintId,
      );
      setSelectedConstraintId(null);
      setSelection([]);
      if (!constraint) return;
      const base = currentSketch();
      const next = removeConstraint(base, constraint.id);
      if (next === base) return;
      solveAndCommit(next);
      return;
    }
    if (profileSelection.length > 0) {
      setProfileSelection([]);
      return;
    }
    if (filletOpen) {
      setFilletOpen(false);
      setFilletRadiusBefore(null);
    }
    const deletable = selectedInfo.filter((info) => info.kind !== "reference");
    const skippedReferences = selectedInfo.length - deletable.length;
    if (deletable.length === 0) return;
    const base = currentSketch();
    let next = deleteEntities(
      base,
      deletable
        .filter((info) => info.kind !== "dimension")
        .map((info) => info.id),
    );
    for (const info of deletable) {
      if (info.kind === "dimension") {
        next = removeConstraint(next, info.id);
      }
    }
    if (next === base) return;
    setSelection([]);
    setDeleteNotice(null);
    if (!solveAndCommit(next)) return;
    setTrimNotice(null);
    // SELECTION O9: a mixed selection deletes the user geometry but leaves
    // fixed references alone; say so instead of silently doing less than asked.
    if (skippedReferences > 0) {
      setDeleteNotice(
        `${deletable.length} user object${
          deletable.length === 1 ? "" : "s"
        } · ${skippedReferences} reference${
          skippedReferences === 1 ? "" : "s"
        } skipped`,
      );
    }
  };

  // Key handlers are registered once but must see the current selection and
  // active feature. Tool shortcuts enter the active sketch (or its source).
  const pickProjectedSourceFace = (): void => {
    if (!projectedSourceFace) return;
    const pick = faceBodyPick(projectedSourceFace);
    setMode("model");
    setModelFilter("faces");
    setSelection([]);
    setSelectedConstraintId(null);
    setProfileSelection([]);
    setBodyPick(pick);
    setFaceSelection([pick]);
    setEdgeSelection([]);
    setSelectOther(null);
    viewportRef.current?.setFaceSelection([pick]);
    viewportRef.current?.setPickedFace(pick);
  };

  const updateResolvedAxes = useEffectEvent((statuses: FeatureBuildStatus[]) => {
    const ids = new Set(getState().doc.features.filter(f => f.type === "datumAxis").map(f => f.id));
    const axes = new Map<string, [Vec3, Vec3]>();
    for (const status of statuses) if (ids.has(status.featureId) && status.buildKey && status.axis && status.status === "ok") {
      axes.set(status.buildKey, status.axis);
    }
    setAxesByBuildKey(previous => axes.size === previous.size && [...axes.keys()].every(key => previous.has(key)) ? previous : axes);
  });
  const deleteKey = useEffectEvent(() => deleteSelection());
  const enterSketchMode = useEffectEvent(() => {
    const { sketchFeature: target } = resolveCurrent();
    if (target) setActiveFeatureId(target.id);
    setMode("sketch");
  });

  useEffect(() => {
    let cancelled = false;
    initSolver()
      .then(() => {
        if (cancelled) return;
        const current = getState();
        const outcomes = new Map<string, SolveOutcome>();
        let nextDoc = current.doc;
        for (const feature of current.doc.features) {
          if (!isSketchFeature(feature)) continue;
          const outcome = solveSketch(feature.sketch);
          outcomes.set(feature.id, outcome);
          nextDoc = updateSketchFeature(
            nextDoc,
            feature.id,
            outcome.ok ? applySolution(feature.sketch, outcome) : feature.sketch,
          );
        }
        if (cancelled) return;
        // The model view starts on the first extrude, so solve its sketch last
        // for the editor's cached outcome.
        const firstExtrude = current.doc.features.find(isExtrudeFeature);
        const preferred =
          firstExtrude?.sketchId ?? outcomes.keys().next().value ?? null;
        replace({
          doc: nextDoc,
          solved: preferred ? outcomes.get(preferred) ?? null : null,
          solvedFor: preferred ?? null,
        });
        setSolverState("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSolverError(error instanceof Error ? error.message : String(error));
        setSolverState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [getState, replace]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initialTheme = loadTheme();
    const viewport = new Viewport(canvas, {
      theme: initialTheme.mode,
      highlightColor: highlighterColor(
        initialTheme.highlight,
        initialTheme.mode,
      ).color,
      onPick: (pick, additive, info) => {
        // The viewport is created once; route picks through the current
        // handler so edge multi-select sees fresh draft/selection state.
        handleBodyPickRef.current(pick, additive, info);
      },
      onMarquee: (picks, additive) => {
        handleMarqueeRef.current(picks, additive);
      },
      onProfilePick: (point, additive) => {
        handleProfilePickRef.current(point, additive);
      },
      onProfileHover: (point) => {
        handleProfileHoverRef.current(point);
      },
      onProfileMarquee: (points, additive, tool) => {
        handleProfileMarqueeRef.current(points, additive, tool);
      },
      onExtrudeHandleHeight: (height, reverse) => {
        extrudeHandleHeightRef.current(height, reverse);
      },
      onExtrudeHandleEnd: () => {
        extrudeHandleEndRef.current();
      },
      onAngleHandleAngle: (angle) => {
        angleHandleAngleRef.current(angle);
      },
      onAngleHandleEnd: () => {
        angleHandleEndRef.current();
      },
    });
    viewportRef.current = viewport;
    setNavigationViewport(viewport);

    const client = new KernelClient({
      onReady: () => setKernelState("ready"),
      onProgress: setAssemblyProgress,
      onStepDrawing: (key, path) => acceptStepDrawing(key, path),
      onMesh: (bodies, elapsed, features) => {
        setRenderedBodies(bodies);
        setRoundTripMs(elapsed);
        setKernelState("ready");
        setKernelError(null);
        updateResolvedAxes(features);
        setWorkerStatuses(features);
        setConsumedAt(previous => {
          const records = features.filter(s => s.consumedSources && s.buildKey);
          if (records.length === previous.size && records.every(s => previous.has(s.buildKey!))) return previous;
          return new Map(records.map(s => [s.buildKey!, new Set(s.consumedSources!)]));
        });
        setKernelVersion((version) => version + 1);
      },
      onError: (message, features) => {
        if (features && !features.some(feature => feature.status === "ok")) setRenderedBodies([]);
        setKernelError(message);
        setKernelState("error");
        updateResolvedAxes(features ?? []);
        setWorkerStatuses(features ?? []);
      },
    });
    clientRef.current = client;

    return () => {
      client.dispose();
      viewport.dispose();
      clientRef.current = null;
      viewportRef.current = null;
    };
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.setBodyVisible(Boolean(visibleMesh));
    if (visibleMesh && solidFeatures.length) viewport.setMesh(visibleMesh);
  }, [visibleMesh, solidFeatures.length]);

  useEffect(() => {
    const last = solidFeatures.at(-1);
    const stream = last?.preview && (last.kind === "extrude" || last.kind === "revolve")
      ? JSON.stringify([doc.id, last.featureId, last.kind, solidFeatures.at(-2)?.cacheKey])
      : null;
    clientRef.current?.rebuild(solidFeatures, stream);
    if (!last) viewportRef.current?.clearMesh();
  }, [solidFeatures, doc.id]);

  // Re-project face-supported sketches from the body prefix that owns the face.
  // The worker resolves the prefix solid by cacheKey, so downstream booleans
  // cannot move or split the reference outline.
  useEffect(() => {
    const client = clientRef.current;
    if (!client || !rebuild) return;

    const applyBoundary = (
      featureId: string,
      sourceSupport: Extract<PlaneRef, { kind: "face" }>,
      rawFrame: PlaneFrame,
      worldLoops: Vec3[][],
    ): void => {
      const latest = getState();
      const target = findFeature(latest.doc, featureId);
      if (!target || !isSketchFeature(target) || target.support.kind !== "face") {
        return;
      }
      const faceSupport = target.support;
      if (
        faceSupport.ref.source !== sourceSupport.ref.source ||
        faceSupport.ref.role !== sourceSupport.ref.role
      ) {
        return;
      }
      const frame = stabilizeFrame(rawFrame, faceSupport.frame);
      const loops = worldLoops.map((loop) =>
        loop.map((point) => projectPointToPlane(point, frame)),
      );
      // This effect owns only the sketch's supporting-face projection. User
      // projections (the project tool) can share the plane and must survive.
      const projection = target.projections?.find(
        (candidate) =>
          candidate.kind === "faceBoundary" &&
          faceRefKey(candidate.source) === faceRefKey(faceSupport.ref),
      );
      const supportChanged = !framesClose(faceSupport.frame, frame);
      let sketch = target.sketch;
      let nextProjection = projection;
      let projections = target.projections;
      if (projection) {
        // Documents projected before v15 cache polyline chords for circular
        // boundaries. Upgrade the representation once, unless a user already
        // constrained geometry to those chords.
        const wantsCircle = loops.some(
          (loop) => projectedCircle(loop) !== null,
        );
        const hasCircle = (sketch.references?.circles ?? []).some(
          (circle) => circle.projectionId === projection.id,
        );
        const representationStale = wantsCircle !== hasCircle;
        if (
          representationStale &&
          !projectionHasDependents(sketch, projection.id)
        ) {
          const next = applyProjectionGeometry(
            sketch,
            projection.id,
            projection.label,
            loops,
          );
          if (next) {
            sketch = next;
            nextProjection = { ...projection, loops, stale: undefined };
          }
        } else if (!sameProjectedLoops(projection.loops, loops)) {
          const next = applyProjectionGeometry(
            sketch,
            projection.id,
            projection.label,
            loops,
            true,
          );
          if (next) {
            sketch = next;
            nextProjection = { ...projection, loops, stale: undefined };
          } else {
            // The topology changed and the cached reference geometry cannot be
            // rewired. Mark it stale once; retrying with the same cached loops
            // would replace the document forever.
            nextProjection = projection.stale
              ? projection
              : { ...projection, stale: true };
          }
        }
      } else if (loops.length > 0) {
        const id = newProjectionId();
        const next = applyProjectionGeometry(
          sketch,
          id,
          "Projected face",
          loops,
        );
        if (next) {
          sketch = next;
          nextProjection = {
            id,
            kind: "faceBoundary",
            source: faceSupport.ref,
            label: "Projected face",
            loops,
          };
        }
      }
      if (!nextProjection) return;
      if (!supportChanged && nextProjection === projection) return;
      projections = [
        nextProjection,
        ...(projections ?? []).filter(
          (candidate) => candidate.id !== nextProjection!.id,
        ),
      ];
      const nextDoc = {
        ...latest.doc,
        features: latest.doc.features.map((candidate) =>
          candidate.id === target.id
            ? {
                ...target,
                support: { ...faceSupport, frame },
                sketch,
                projections,
              }
            : candidate,
        ),
      };
      // Re-solve so constraints against the moved references (point-on-line,
      // coincident, ...) are satisfied immediately rather than after the next
      // drag. This is a derived update: it must not add an undo step.
      const outcome = isSolverReady() ? solveSketch(sketch) : null;
      replace({
        doc: outcome?.ok
          ? updateSketchFeature(
              nextDoc,
              target.id,
              applySolution(sketch, outcome),
            )
          : nextDoc,
        solved: outcome,
        solvedFor: target.id,
      });
    };

    const current = getState();
    for (const feature of current.doc.features) {
      if (!isSketchFeature(feature) || feature.support.kind !== "face") continue;
      const sourceSupport = feature.support;
      const sourceResult = rebuild.features.find(
        (result) => result.featureId === bodyCreatorId(sourceSupport.ref.source),
      );
      const lostKey = faceRefKey(sourceSupport.ref);
      if (!sourceResult || sourceResult.status !== "ok" || !sourceResult.cacheKey) {
        queueMicrotask(() => markFaceRefLost(lostKey, true));
        continue;
      }
      const key = `${sourceResult.cacheKey}|${faceRefKey(sourceSupport.ref)}`;
      const cached = faceBoundaryCache.current.get(key);
      if (cached) {
        queueMicrotask(() => markFaceRefLost(lostKey, false));
        applyBoundary(feature.id, sourceSupport, cached.frame, cached.loops);
        continue;
      }
      if (faceBoundaryPending.current.has(key)) continue;
      faceBoundaryPending.current.add(key);
      client
        .requestFaceBoundary(sourceResult.cacheKey, sourceSupport.ref)
        .then((result) => {
          faceBoundaryPending.current.delete(key);
          markFaceRefLost(lostKey, false);
          const rawFrame = frameFromNormalAndOrigin(
            result.normal,
            result.centroid,
          );
          if (!rawFrame) return;
          faceBoundaryCache.current.set(key, {
            frame: rawFrame,
            loops: result.loops,
          });
          applyBoundary(feature.id, sourceSupport, rawFrame, result.loops);
        })
        .catch((error: unknown) => {
          faceBoundaryPending.current.delete(key);
          if (
            error instanceof Error &&
            !error.message.includes("no longer cached")
          ) {
            markFaceRefLost(lostKey, true);
          }
        });
    }

    /**
     * User projections are derived references too: re-resolve them against the
     * body as it exists at that sketch's step. The support projection above is
     * owned by the support effect, so the first projection matching the
     * support face is skipped.
     */
    const markProjectionStale = (
      featureId: string,
      projectionId: string,
    ): void => {
      const latest = getState();
      const target = findFeature(latest.doc, featureId);
      if (!target || !isSketchFeature(target)) return;
      const projection = target.projections?.find(
        (candidate) => candidate.id === projectionId,
      );
      if (!projection || projection.stale) return;
      replace({
        doc: {
          ...latest.doc,
          features: latest.doc.features.map((feature) =>
            feature.id === target.id
              ? {
                  ...target,
                  projections: target.projections?.map((candidate) =>
                    candidate.id === projectionId
                      ? { ...candidate, stale: true }
                      : candidate,
                  ),
                }
              : feature,
          ),
        },
        solved: latest.solved,
        solvedFor: latest.solvedFor,
      });
    };

    const applyUserProjection = (
      featureId: string,
      projectionId: string,
      worldLoops: Vec3[][],
      closed: boolean,
    ): void => {
      const latest = getState();
      const target = findFeature(latest.doc, featureId);
      if (!target || !isSketchFeature(target) || target.suppressed) return;
      const projection = target.projections?.find(
        (candidate) => candidate.id === projectionId,
      );
      if (!projection) return;
      const frame =
        rebuild.sketchById.get(featureId)?.frame ??
        (isDefaultSupport(target.support)
          ? worldPlaneFrame("XY")
          : supportFrame(target.support));
      const loops = worldLoops.map((loop) =>
        loop.map((point) => projectPointToPlane(point, frame)),
      );
      const same = sameProjectedLoops(projection.loops, loops);
      const wantsCircle =
        closed &&
        loops.some((loop) => projectedCircle(loop) !== null);
      const hasCircle = (target.sketch.references?.circles ?? []).some(
        (circle) => circle.projectionId === projectionId,
      );
      const representationStale = closed && wantsCircle !== hasCircle;
      if (same && !representationStale && !projection.stale) return;
      let sketch: Sketch | null = null;
      if (
        representationStale &&
        !projectionHasDependents(target.sketch, projectionId)
      ) {
        sketch = applyProjectionGeometry(
          target.sketch,
          projectionId,
          projection.label,
          loops,
          false,
          closed,
        );
      } else if (!same || projection.stale) {
        sketch = applyProjectionGeometry(
          target.sketch,
          projectionId,
          projection.label,
          loops,
          true,
          closed,
        );
      }
      if (!sketch) {
        if (!same) markProjectionStale(featureId, projectionId);
        return;
      }
      const nextProjection = { ...projection, loops, stale: undefined };
      const outcome = isSolverReady() ? solveSketch(sketch) : null;
      replace({
        doc: {
          ...latest.doc,
          features: latest.doc.features.map((feature) =>
            feature.id === target.id
              ? {
                  ...target,
                  sketch: outcome?.ok ? applySolution(sketch, outcome) : sketch,
                  projections:
                    target.projections?.map((candidate) =>
                      candidate.id === projectionId
                        ? nextProjection
                        : candidate,
                    ) ?? [nextProjection],
                }
              : feature,
          ),
        },
        solved: outcome,
        solvedFor: target.id,
      });
    };

    const solidKeys = new Set(extractKernelFeatures(rebuild)
      .filter(step => step.kind !== "datumAxis").map(step => step.cacheKey));

    // The body available to each sketch: the last solid result before it. A
    // sketch after the history cursor is not in `rebuild`, so it is skipped
    // rather than marked stale.
    const prefixBySketch = new Map<string, string | null>();
    let prefixKey: string | null = null;
    for (const result of rebuild.features) {
      if (result.type === "sketch") {
        prefixBySketch.set(result.featureId, prefixKey);
      } else if (
        result.status === "ok" &&
        result.cacheKey &&
        solidKeys.has(result.cacheKey)
      ) {
        prefixKey = result.cacheKey;
      }
    }

    for (const feature of current.doc.features) {
      if (!isSketchFeature(feature) || feature.suppressed) continue;
      const projections = feature.projections ?? [];
      if (projections.length === 0) continue;
      if (!prefixBySketch.has(feature.id)) continue;
      const bodyKey = prefixBySketch.get(feature.id);
      if (!bodyKey) continue;
      const supportKey =
        feature.support.kind === "face"
          ? faceRefKey(feature.support.ref)
          : null;
      let supportProjectionId: string | null = null;
      if (supportKey) {
        supportProjectionId =
          projections.find(
            (projection) =>
              projection.kind === "faceBoundary" &&
              faceRefKey(projection.source) === supportKey,
          )?.id ?? null;
      }
      for (const projection of projections) {
        if (projection.id === supportProjectionId) continue;
        if (projection.kind === "vertex" && projection.edge && projection.secondEdge) {
          const first = projection.edge, second = projection.secondEdge;
          const key = `${bodyKey}|vertex|${edgeRefKey(first)}|${edgeRefKey(second)}`;
          const cached = edgeBoundaryCache.current.get(key);
          if (cached) {
            queueMicrotask(() => applyUserProjection(feature.id, projection.id, [cached.points], false));
          } else if (!edgeBoundaryPending.current.has(key)) {
            edgeBoundaryPending.current.add(key);
            void Promise.all([client.requestEdgeBoundary(bodyKey, first), client.requestEdgeBoundary(bodyKey, second)])
              .then(([a, b]) => {
                const point = !a.closed && !b.closed && sharedVertex(a.points, b.points);
                if (!point) { markProjectionStale(feature.id, projection.id); return; }
                edgeBoundaryCache.current.set(key, { points: [point], closed: false });
                applyUserProjection(feature.id, projection.id, [[point]], false);
              }).catch((error: unknown) => {
                if (!(error instanceof Error && error.message.includes("no longer cached"))) markProjectionStale(feature.id, projection.id);
              }).finally(() => edgeBoundaryPending.current.delete(key));
          }
          continue;
        }
        if (projection.kind === "edgeBoundary") {
          if (!projection.edge) continue;
          const key = `${bodyKey}|edge|${edgeRefKey(projection.edge)}`;
          const cached = edgeBoundaryCache.current.get(key);
          if (cached) {
            queueMicrotask(() =>
              applyUserProjection(
                feature.id,
                projection.id,
                [cached.points],
                cached.closed,
              ),
            );
            continue;
          }
          if (edgeBoundaryPending.current.has(key)) continue;
          edgeBoundaryPending.current.add(key);
          client
            .requestEdgeBoundary(bodyKey, projection.edge)
            .then((result) => {
              edgeBoundaryPending.current.delete(key);
              edgeBoundaryCache.current.set(key, {
                points: result.points,
                closed: result.closed,
              });
              applyUserProjection(
                feature.id,
                projection.id,
                [result.points],
                result.closed,
              );
            })
            .catch((error: unknown) => {
              edgeBoundaryPending.current.delete(key);
              if (
                error instanceof Error &&
                !error.message.includes("no longer cached")
              ) {
                markProjectionStale(feature.id, projection.id);
              }
            });
          continue;
        }
        const key = `${bodyKey}|${faceRefKey(projection.source)}`;
        const cached = faceBoundaryCache.current.get(key);
        if (cached) {
          queueMicrotask(() =>
            applyUserProjection(
              feature.id,
              projection.id,
              cached.loops,
              true,
            ),
          );
          continue;
        }
        if (faceBoundaryPending.current.has(key)) continue;
        faceBoundaryPending.current.add(key);
        client
          .requestFaceBoundary(bodyKey, projection.source)
          .then((result) => {
            faceBoundaryPending.current.delete(key);
            const frame = frameFromNormalAndOrigin(
              result.normal,
              result.centroid,
            );
            if (!frame) return;
            faceBoundaryCache.current.set(key, {
              frame,
              loops: result.loops,
            });
            applyUserProjection(
              feature.id,
              projection.id,
              result.loops,
              true,
            );
          })
          .catch((error: unknown) => {
            faceBoundaryPending.current.delete(key);
            if (
              error instanceof Error &&
              !error.message.includes("no longer cached")
            ) {
              markProjectionStale(feature.id, projection.id);
            }
          });
      }
    }
  }, [rebuild, kernelVersion, getState, replace, markFaceRefLost]);

  // Datum planes can be based on a face. Resolve those frames from the source
  // feature's cached prefix solid (not the final body), then refresh the datum
  // chain and its dependent sketch snapshots. This is derived state: no undo
  // entry and no solver reset.
  useEffect(() => {
    const client = clientRef.current;
    if (!client || !rebuild) return;

    const applyCachedFrames = (): void => {
      const latest = getState();
      const frames = new Map<string, PlaneFrame>();
      for (const ref of collectDatumFaceRefs(latest.doc)) {
        const source = rebuild.features.find(
          (feature) => feature.featureId === bodyCreatorId(ref.source),
        );
        if (!source || source.status !== "ok" || !source.cacheKey) {
          queueMicrotask(() => markFaceRefLost(faceRefKey(ref), true));
          continue;
        }
        const cached = faceBoundaryCache.current.get(
          `${source.cacheKey}|${ref.role}`,
        );
        if (cached) frames.set(faceRefKey(ref), cached.frame);
      }
      const planes = new Map<string, PlaneFrame>();
      for (const result of rebuild.features) if (result.status === "ok" && result.output?.kind === "datum") planes.set(result.featureId, result.output.frame);
      const nextDoc = refreshDatumFrames(latest.doc, frames, planes);
      if (nextDoc === latest.doc) return;
      replace({
        doc: nextDoc,
        solved: latest.solved,
        solvedFor: latest.solvedFor,
      });
    };

    applyCachedFrames();

    for (const ref of collectDatumFaceRefs(getState().doc)) {
      const source = rebuild.features.find(
        (feature) => feature.featureId === bodyCreatorId(ref.source),
      );
      const lostKey = faceRefKey(ref);
      if (!source || source.status !== "ok" || !source.cacheKey) {
        queueMicrotask(() => markFaceRefLost(lostKey, true));
        continue;
      }
      const key = `${source.cacheKey}|${ref.role}`;
      if (faceBoundaryCache.current.has(key)) {
        queueMicrotask(() => markFaceRefLost(lostKey, false));
        continue;
      }
      if (faceBoundaryPending.current.has(key)) continue;
      faceBoundaryPending.current.add(key);
      client
        .requestFaceBoundary(source.cacheKey, ref)
        .then((result) => {
          faceBoundaryPending.current.delete(key);
          markFaceRefLost(lostKey, false);
          const frame = frameFromNormalAndOrigin(result.normal, result.centroid);
          if (!frame) return;
          faceBoundaryCache.current.set(key, { frame, loops: result.loops });
          applyCachedFrames();
        })
        .catch((error: unknown) => {
          faceBoundaryPending.current.delete(key);
          if (
            error instanceof Error &&
            !error.message.includes("no longer cached")
          ) {
            markFaceRefLost(lostKey, true);
          }
        });
    }
  }, [rebuild, kernelVersion, getState, replace, markFaceRefLost]);

  useEffect(() => {
    viewportRef.current?.setActive(mode === "model");
  }, [mode]);

  useEffect(() => {
    viewportRef.current?.setEdgeSelection(edgeSelection);
  }, [edgeSelection]);

  useEffect(() => {
    viewportRef.current?.setFaceSelection(faceSelection);
  }, [faceSelection]);

  // Measure is a mode: its targets drive the same overlays but never the
  // document selection, and the kernel answers exact properties.
  useEffect(() => {
    if (!measureOpen) return;
    viewportRef.current?.setEdgeSelection(
      measureTargets.filter((pick) => pick.kind === "edge"),
    );
    viewportRef.current?.setFaceSelection(
      measureTargets.filter((pick) => pick.kind === "face"),
    );
  }, [measureOpen, measureTargets]);

  const selectionPicks = edgeSelection.length ? edgeSelection : faceSelection;
  const implicitMeasure = mode === "model" && selectionPicks.length > 0 && (selectionPicks.length <= 2 || selectionPicks.every(pick => pick.closed)) &&
    !draftStageOpen && !supportOpen && !projectDraft && !blendDraft && !offsetDraft && !shellDraft && !bodyOperation;
  const picksToMeasure = measureOpen ? measureTargets : implicitMeasure ? selectionPicks : null;
  const exactTargets = useMemo(() => {
    if (!picksToMeasure) return null;
    const targets: MeasureTarget[] = [];
    for (const pick of picksToMeasure) {
      if (pick.kind === "face" && pick.ref) targets.push({ kind: "face", ref: pick.ref });
      else if (pick.kind === "edge" && pick.edgeRef) targets.push({ kind: "edge", ref: pick.edgeRef, bodyId: pick.bodyId });
      else return null;
    }
    return targets;
  }, [picksToMeasure]);
  const measureStatus = workerStatuses.find(status => status.buildKey === activeCacheKey);
  const measurePrefixReady = measureStatus?.status === "ok";
  const fitImports = useMemo(() => {
    const creators = new Set(renderedBodies.map(b => bodyCreatorId(b.id)));
    return creators.size > 1 ? buildDoc.features.filter(f => f.type === "stepImport" && !f.suppressed && creators.has(f.id)) : [];
  }, [buildDoc.features, renderedBodies]);
  const canCheckFit = measurePrefixReady && workerStatuses.filter(status => findFeature(buildDoc, status.featureId)?.type !== "datumAxis").at(-1)?.buildKey === activeCacheKey && !!activeCacheKey && !!fitImports.length && !transientId && !bodyOperation && !importDraft;
  const currentAnswer = measurePrefixReady && measureAnswer?.picks === picksToMeasure && measureAnswer?.key === activeCacheKey ? measureAnswer : null;
  const measurement = currentAnswer?.result ?? null;
  const measureError = currentAnswer?.error ?? (measureStatus?.status === "error" ? measureStatus.message : kernelError)
    ?? (picksToMeasure && !exactTargets ? "This selection has no measurable face or edge reference." : null)
    ?? (measureOpen && !activeCacheKey ? "There is no body at this step to measure." : null);
  const measureBusy = !!picksToMeasure && !currentAnswer && !measureError && !!activeCacheKey;
  useEffect(() => {
    const client = clientRef.current;
    if (!picksToMeasure || !exactTargets || !activeCacheKey || !measurePrefixReady || !client) return;
    const request = { picks: picksToMeasure, key: activeCacheKey };
    let cancelled = false;
    client.measure(activeCacheKey, exactTargets).then(result => {
      if (!cancelled) setMeasureAnswer({ ...request, result });
    }).catch((error: unknown) => {
      if (!cancelled) setMeasureAnswer({ ...request, error: error instanceof Error ? error.message : String(error) });
    });
    return () => { cancelled = true; };
  }, [picksToMeasure, exactTargets, activeCacheKey, measurePrefixReady]);

  useEffect(() => {
    viewportRef.current?.setPickFilter(modelAxisPicking ? "edges" : pickingPlane || pickingHoleTarget ? "faces" : supportOpen ? "support" : modelFilter === "profiles" && modelTool !== "select" ? "all" : modelFilter);
  }, [modelFilter, modelTool, supportOpen, pickingPlane, pickingHoleTarget, modelAxisPicking]);

  useEffect(() => {
    viewportRef.current?.setPickTool(modelTool);
  }, [modelTool]);


  // On an extrude step, the feature it created is the subject of the stage.
  // The sketch overlay still shows the profile it consumed.
  const featureHighlightId = useMemo(() => {
    if (
      mode !== "model" ||
      supportOpen ||
      projectDraft !== null ||
      datumDraft !== null
    ) {
      return null;
    }
    // The draft is a synthetic feature that owns its generated faces while it
    // previews.
    if (blendDraft?.mode === "new") return `${blendDraft.kind}-draft`;
    if (shellDraft?.mode === "new") return "shell-draft";
    if (offsetDraft?.mode === "new") return "offset-draft";
    if (previewFeatureId) return previewFeatureId;
    return activeFeature &&
      (isExtrudeFeature(activeFeature) ||
        isEdgeBlendFeature(activeFeature) ||
        isShellFeature(activeFeature) ||
        isOffsetFaceFeature(activeFeature) ||
        isRevolveFeature(activeFeature)) &&
      !activeFeature.suppressed
      ? activeFeature.id
      : null;
  }, [
    mode,
    supportOpen,
    projectDraft,
    datumDraft,
    previewFeatureId,
    blendDraft,
    shellDraft,
    offsetDraft,
    activeFeature,
  ]);

  const appearanceOwner = timelineMenu?.kind === "appearance" ? menuBody?.id : undefined;
  useEffect(() => {
    const body = locatedBody ?? selectedBodyId ?? (holeDraft?.id === linkedHoleTarget ? holeDraft?.targetBodyId : undefined);
    viewportRef.current?.setFeatureHighlight(body || appearanceOwner || previewTargetId || planeDraft ? null : featureHighlightId, body ?? null);
  }, [featureHighlightId, locatedBody, selectedBodyId, appearanceOwner, previewTargetId, planeDraft, holeDraft, linkedHoleTarget]);

  const previewAppearance = timelineMenu?.appearance ?? menuBody?.inheritedAppearance;
  useEffect(() => {
    const looks = new Map<string, BodyAppearance>();
    for (const feature of [...createdBodies.values()].flat()) {
      const look = feature.id === appearanceOwner ? previewAppearance : feature.appearance;
      if (look) looks.set(feature.id, look);
    }
    if (importDraft) {
      const status = workerStatuses.find(s => s.featureId === importDraft.id);
      for (const [id, color] of Object.entries(status?.importedColors ?? {})) looks.set(id, { color, material: "plastic", finish: "matte" });
      const color = status?.importedColor;
      if (color) looks.set(importDraft.id, { color, material: "plastic", finish: "matte" });
    }
    if (moveDraft?.copy) {
      const appearance = moveDraft.appearance ?? looks.get(moveDraft.targetBodyId);
      if (appearance) looks.set(copyOutputId(moveDraft.id), appearance);
      else looks.delete(copyOutputId(moveDraft.id));
    }
    if (patternDraft && !patternDraft.cutFeatureId && !patternParameterError(patternDraft)) {
      for (const { id } of patternInstances(patternDraft)) {
        const appearance = patternDraft.outputProperties?.[id]?.appearance ?? looks.get(patternDraft.targetBodyId);
        if (appearance) looks.set(id, appearance);
        else looks.delete(id);
      }
    }
    if (planeDraft?.type === "mirror") {
      const appearance = planeDraft.appearance ?? looks.get(planeDraft.targetBodyId);
      if (appearance) looks.set(planeDraft.id, appearance);
    } else if (planeDraft) {
      for (const side of ["positive", "negative"] as const) {
        const id = splitOutputId(planeDraft.id, side);
        const appearance = planeDraft.outputProperties?.[id]?.appearance ?? looks.get(planeDraft.targetBodyId);
        if (appearance) looks.set(id, appearance);
        else looks.delete(id);
      }
    }
    viewportRef.current?.setBodyAppearances(looks, previewToolId);
  }, [createdBodies, appearanceOwner, previewAppearance, navigationViewport, previewToolId, planeDraft, moveDraft, patternDraft, importDraft, workerStatuses]);

  useEffect(() => {
    viewportRef.current?.setGhostMesh(offsetGhostMesh);
  }, [offsetGhostMesh]);

  useEffect(() => {
    const hint =
      offsetDraft && offsetGhostMesh
        ? offsetHintFor(
            offsetGhostMesh,
            offsetDraft.faces,
            offsetDraft.distance,
          )
        : null;
    viewportRef.current?.setOffsetHint(hint);
    // The preview mesh rebuild calls clearBody, which drops the transient hint;
    // re-apply it after every preview response.
  }, [offsetDraft, offsetGhostMesh, mesh]);

  // The timeline only scrolls sideways, so a vertical wheel over it scrolls the
  // real native scroll container horizontally (shift+wheel and trackpad
  // gestures already do this natively). No virtual scrolling: the element
  // itself moves, and the native scrollbar stays the source of truth.
  useEffect(() => {
    const track = timelineTrackRef.current;
    if (!track) return;
    const onWheel = (event: WheelEvent): void => {
      const max = track.scrollWidth - track.clientWidth;
      if (max <= 0) return;
      const raw =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (raw === 0) return;
      const delta = event.deltaMode === 1 ? raw * 16 : raw;
      const next = Math.max(0, Math.min(max, track.scrollLeft + delta));
      if (next === track.scrollLeft) return;
      track.scrollLeft = next;
      event.preventDefault();
    };
    track.addEventListener("wheel", onWheel, { passive: false });
    return () => track.removeEventListener("wheel", onWheel);
  }, []);

  // The insert menu is transient: Escape or a click outside dismisses it.
  // The gap that opened it is exempt so its own click can toggle it.
  useEffect(() => {
    if (!timelineMenu) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Element | null;
      if (((holeDraft || timelineMenu.kind === "datumPoint") && target?.closest(".viewport-canvas, .hole-points, .model-navigation, .chip-eye")) || (pickingPlane && target?.closest(".viewport-canvas")) || target?.closest("[data-insert-menu]") || timelineMenu.trigger.contains(target)) return;
      setTimelineMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, [timelineMenu, pickingPlane, holeDraft]);

  useEffect(() => {
    viewportRef.current?.setDatumPlanes(datumPlaneOverlays);
  }, [datumPlaneOverlays]);


  useEffect(() => {
    applyTheme(themeSettings);
  }, [themeSettings]);

  useEffect(() => {
    viewportRef.current?.setTheme(themeSettings.mode);
    viewportRef.current?.setHighlightColor(
      highlighterColor(themeSettings.highlight, themeSettings.mode).color,
    );
  }, [themeSettings]);

  useEffect(() => {
    const axes = buildDoc.features.flatMap(f => {
      if (f.type !== "datumAxis" || f.hidden || f.suppressed) return [];
      const state = featureStates.get(f.id);
      const axis = state?.worker?.axis;
      return axis && state.worker?.buildKey === state.result?.cacheKey ? [axis] : [];
    });
    navigationViewport?.setDatumAxes(axes);
    const points = buildDoc.features.flatMap(f => {
      if (f.type !== "datumPoint" || f.hidden || f.suppressed) return [];
      const output = featureStates.get(f.id)?.result?.output;
      return output?.kind === "datumPoint" ? [output.position] : [];
    });
    navigationViewport?.setDatumPoints(points);
  }, [navigationViewport, buildDoc.features, featureStates, themeSettings.mode]);

  useEffect(() => {
    if (!trimNotice) return;
    const timer = window.setTimeout(() => setTrimNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [trimNotice]);

  useEffect(() => {
    if (!deleteNotice) return;
    const timer = window.setTimeout(() => setDeleteNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [deleteNotice]);

  useEffect(() => {
    if (!historyNotice) return;
    const timer = window.setTimeout(() => setHistoryNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [historyNotice]);

  useEffect(() => {
    if (!fileMenuOpen) return;
    return () => {
      clientRef.current?.releaseStepInspection();
      setStepImportPreview(null);
      if (modeBeforeImport.current) setMode(modeBeforeImport.current);
      modeBeforeImport.current = null;
    };
  }, [fileMenuOpen]);
  useEffect(() => {
    if (!fileMenuOpen) return;
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".doc-left")) setFileMenuOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [fileMenuOpen]);

  useEffect(() => {
    if (!exampleMenuOpen) return;
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".example-wrap")) setExampleMenuOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [exampleMenuOpen]);

  // The document is the source of truth; keep a local copy for reopening.
  // Debounce because a drag commits a new document on every pointer move.
  useEffect(() => {
    if (!needsSave) return;
    let current = true;
    let started = false;
    let durable = false;
    const save = async () => {
      if (started) return;
      started = true;
      const result = await saveDoc(doc);
      durable = result === "saved";
      if (current) {
        setSaveResult(result);
        if (durable) setLastDurableDocument(doc);
      }
    };
    const timer = window.setTimeout(save, 200);
    const onVisibility = () => { if (document.visibilityState === "hidden") void save(); };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!durable) { void save(); event.preventDefault(); }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      current = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [doc, needsSave]);

  useEffect(() => {
    if (!fileMenuOpen) return;
    let current = true;
    void loadFileIndex().then(entries => { if (current) setFileIndex(entries); })
      .catch(() => setFileError("The browser library is unavailable."));
    return () => { current = false; };
  }, [fileMenuOpen, doc]);

  async function flushDocument(previous: Doc) {
    if (!needsSave) return true;
    const result = await saveDoc(previous);
    setSaveResult(result);
    return result === "saved" && getState().doc === previous;
  }

  const handleSetPointPosition = (pointId: string, x: number, y: number): void => {
    if (!isSolverReady()) return;
    const base = currentSketch();
    const outcome = solveDragTargets(base, [{ pointId, x, y }], {
      frozen: frozenSupportPoints(base, [pointId]),
    });
    if (!outcome) return;
    commitDoc(applySolution(base, outcome), outcome, `point:${pointId}`);
  };

  const handleDragPoint = (pointId: string, x: number, y: number): void => {
    if (!isSolverReady()) return;
    const base = currentSketch();
    const target: Vec2 =
      isDemoSketch(base) ? clampDemoDrag(base, pointId, [x, y]) : [x, y];
    const outcome = solveDragTargets(
      base,
      [{ pointId, x: target[0], y: target[1] }],
      { frozen: frozenSupportPoints(base, [pointId]) },
    );
    if (!outcome) return;
    commitDoc(applySolution(base, outcome), outcome, `drag:${pointId}`);
  };

  const handleDragLine = (lineId: string, targets: DragTarget[]): void => {
    if (!isSolverReady()) return;
    const base = currentSketch();
    // Dragging a line moves that line; its support geometry stays put. The
    // snapped endpoints slide along their point-on-line constraints instead of
    // dragging the box (or whatever they were drawn against) with them.
    const moving = targets.map((target) => target.pointId);
    const frozen = frozenSupportPoints(base, moving);
    const line = base.curves.find((curve) => curve.id === lineId);
    const outcome = solveDragTargets(base, targets, {
      frozen,
      ...(line?.type === "line"
        ? { preserveAngle: { a: line.a, b: line.b } }
        : {}),
    });
    if (!outcome) return;
    commitDoc(applySolution(base, outcome), outcome, `drag:${lineId}`);
  };

  const drawAndCommit = (base: Sketch, next: Sketch): boolean => {
    if (next === base) return false;
    const ok = solveAndCommit(next);
    if (ok) setFitToken((token) => token + 1);
    return ok;
  };

  const handlePolyline = (
    vertices: DraftVertex[],
    closed: boolean,
  ): boolean => {
    const base = currentSketch();
    const valid = vertices.map((vertex) => {
      const existing = vertex.existingPointId
        ? findSketchPoint(base, vertex.existingPointId)
        : undefined;
      return {
        point: vertex.point,
        ...(existing ? { existingPointId: existing.id } : {}),
        ...(vertex.referenceLineId
          ? { referenceLineId: vertex.referenceLineId }
          : {}),
        ...(vertex.referenceLineIds
          ? { referenceLineIds: vertex.referenceLineIds }
          : {}),
        ...(vertex.referenceCircleId
          ? { referenceCircleId: vertex.referenceCircleId }
          : {}),
      };
    });
    return drawAndCommit(base, addPolyline(base, valid, closed));
  };

  const handlePoint = (vertex: DraftVertex): void => {
    solveAndCommit(
      addPoint(
        currentSketch(),
        vertex.point,
        vertex.referenceLineId,
        vertex.referenceLineIds,
        vertex.referenceCircleId,
      ),
    );
    setSelection([]);
  };

  const handleRectangle = (spec: RectangleSpec): void => {
    const base = currentSketch();
    const next =
      spec.kind === "center"
        ? addCenterRectangle(base, spec.a, spec.b)
        : spec.kind === "3-point"
          ? addOrientedRectangle(base, spec.a, spec.b, spec.c)
          : addRectangle(base, spec.a, spec.b);
    drawAndCommit(base, next);
  };

  const handleCircle = (spec: CircleSpec): void => {
    const base = currentSketch();
    if (spec.kind === "2-point") {
      drawAndCommit(base, addCircleByDiameter(base, spec.a, spec.b));
      return;
    }
    if (spec.kind === "3-point") {
      drawAndCommit(base, addCircleThroughPoints(base, spec.a, spec.b, spec.c));
      return;
    }
    const valid = spec.center.existingPointId
      ? {
          ...spec.center,
          existingPointId: findSketchPoint(base, spec.center.existingPointId)
            ? spec.center.existingPointId
            : undefined,
        }
      : spec.center;
    drawAndCommit(base, addCircle(base, valid, spec.radius));
  };

  const handleArc = (spec: ArcSpec): void => {
    const base = currentSketch();
    const next =
      spec.kind === "center"
        ? addCenterArc(base, spec.center, spec.start, spec.end)
        : spec.kind === "tangent"
          ? addTangentArc(base, spec.start, spec.end, spec.lineId)
          : addArc(base, spec.start, spec.end, spec.through);
    drawAndCommit(base, next);
  };

  const commitSketchCorner = (): boolean => {
    if (!filletSelection) return false;
    const base = currentSketch();
    const next = cornerKind === "chamfer" ? addChamfer(base, filletSelection.a, filletSelection.b, filletRadius) : addFillet(
      base,
      filletSelection.a.id,
      filletSelection.b.id,
      filletRadius,
    );
    if (next === base || !solveAndCommit(next)) return false;
    setSelection([]);
    return true;
  };

  const openCorner = (kind: "fillet" | "chamfer"): void => {
    setCornerKind(kind);
    setFilletRadiusBefore(filletRadius);
    if (kind === "chamfer" && chamfer) setFilletRadius(Math.min(filletRadius, chamfer.limit / 2));
    setFilletOpen(true);
  };

  const cancelFillet = (): void => {
    setFilletOpen(false);
    if (filletRadiusBefore !== null) setFilletRadius(filletRadiusBefore);
    setFilletRadiusBefore(null);
  };

  const applyFillet = (): void => {
    if (!commitSketchCorner()) return;
    setFilletOpen(false);
    setFilletRadiusBefore(null);
  };

  const handleSplitCurve = (curveId: string, point: Vec2) => {
    const result = splitCurveAt(currentSketch(), curveId, point);
    if (!result) {
      setTrimNotice("Pick a point inside a sketch line or arc.");
      return;
    }
    if (!solveAndCommit(result.sketch)) return;
    setTool("select");
    setSelection([]);
    setTrimNotice(result.dropped.length ? "Split released: " + result.dropped.map(constraintLabel).join(", ") : null);
  };

  const handleTrimCurve = (curveId: string, point: Vec2): void => {
    const base = currentSketch();
    const result = trimCurveAt(base, curveId, point);
    if (!result.removed) {
      if (base.curves.some(c => c.id === curveId && c.type === "circle")) {
        setTrimNotice("A circle needs two distinct intersections to trim an arc.");
      }
      return;
    }
    setSelection([]);
    if (!solveAndCommit(result.sketch)) return;
    setDeleteNotice(null);
    setTrimNotice(
      result.droppedConstraints > 0
        ? `Trim removed ${result.droppedConstraints} constraint${
            result.droppedConstraints === 1 ? "" : "s"
          } that could not be kept`
        : null,
    );
  };

  const commitRegions = (next: readonly string[]): void => {
    if (revolveDraft) {
      updateRevolveDraft((draft) => ({ ...draft, regions: [...next] }));
      return;
    }
    if (extrudeDraft) {
      setExtrudeDraft((draft) =>
        draft ? { ...draft, regions: [...next] } : draft,
      );
      return;
    }
    const { current, extrude } = resolveCurrent();
    if (!extrude) return;
    const doc = updateExtrudeFeature(current.doc, extrude.id, (feature) => {
      if (
        next.length === feature.regions.length &&
        next.every((id, index) => id === feature.regions[index])
      ) {
        return feature;
      }
      return { ...feature, regions: [...next] };
    });
    if (doc === current.doc) return;
    commit({ doc, solved: current.solved, solvedFor: current.solvedFor });
  };

  const removeExtrudeProfile = (index: number): void => {
    const next = activeRegions
      .filter((_, at) => at !== index)
      .map((region) => region.id);
    if (extrudeDraft) {
      setExtrudeDraft((draft) =>
        draft ? { ...draft, regions: next } : draft,
      );
      return;
    }
    updateActiveExtrude((feature) => ({ ...feature, regions: next }));
  };

  const removeRevolveProfile = (index: number): void => {
    const next = revolveSelectedRegions
      .filter((_, at) => at !== index)
      .map((region) => region.id);
    updateRevolveDraft((draft) => ({ ...draft, regions: next }));
  };

  const selectRevolveProfiles = (): void => {
    if (revolveDraft) {
      setMode("model");
      toggleDraftProfilePick();
    }
  };

  const beginRevolveAxisPick = (): void => {
    setAxisSource(revolveDraft?.axis?.kind === "edge" ? "edge" : "sketch");
    setDraftProfilePicking(false);
    setDraftAxisHover(null);
    setRevolveAxisPicking(true);
    // The axis pick is a model mode: the candidates are drawn on the sketch
    // plane. The foot `pick in sketch` bridge still opens the sketch candidate
    // overlay for precise line picks.
    setMode("model");
    setModelTool("select");
    setTool("select");
    setSelection([]);
    setSelectedConstraintId(null);
    setProfileSelection([]);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
  };

  const profileEditing =
    activeExtrude !== null ||
    extrudeDraft !== null ||
    revolveDraft !== null;

  const handleSelectRegion = (regionId: string, additive: boolean): void => {
    // Profile mode (a draft or an existing extrude editor) edits the operation's
    // regions; ordinary select selects the profile family and never starts a
    // feature (SELECTION.md S1/S4).
    if (!profileEditing) {
      if (additive && (selection.length > 0 || selectedConstraintId)) return;
      setSelection([]);
      setSelectedConstraintId(null);
      setProfileSelection((current) =>
        additive
          ? current.includes(regionId)
            ? current.filter((id) => id !== regionId)
            : [...current, regionId]
          : [regionId],
      );
      return;
    }
    setSelectedConstraintId(null);
    setProfileSelection([]);
    setSelection([]);
    const current = storedRegionIds ?? [];
    if (!additive) {
      commitRegions([regionId]);
      return;
    }
    commitRegions(
      current.includes(regionId)
        ? current.filter((id) => id !== regionId)
        : [...current, regionId],
    );
  };

  const handleMarqueeSelectRegions = (
    regionIds: string[],
    additive: boolean,
  ): void => {
    // An empty marquee is a no-op. Committing an empty list would fall back to
    // auto/largest material, which reads as "selected the wrong profile".
    if (regionIds.length === 0) return;
    if (!profileEditing) {
      if (additive && (selection.length > 0 || selectedConstraintId)) return;
      setSelection([]);
      setSelectedConstraintId(null);
      setProfileSelection((current) => {
        if (!additive) return regionIds;
        const next = new Set(current);
        for (const id of regionIds) {
          if (next.has(id)) next.delete(id);
          else next.add(id);
        }
        return [...next];
      });
      return;
    }
    setSelection([]);
    if (!additive) {
      commitRegions(regionIds);
      return;
    }
    // An existing feature's empty stored list is the auto fallback; a Shift
    // marquee adds to what is visible, not to an implicit empty set.
    const next = new Set(
      storedRegionIds && storedRegionIds.length > 0
        ? storedRegionIds
        : activeRegionIds,
    );
    for (const id of regionIds) {
      if (next.has(id)) next.delete(id);
      else next.add(id);
    }
    commitRegions([...next]);
  };

  /**
   * A box/lasso in the model profile pick, projected to sketch coordinates by
   * the viewport. Box is window (fully inside), lasso is crossing; the same
   * replace / Shift-toggle rules as the sketch region marquee apply.
   */
  const handleDraftProfileMarquee = (
    points: ReadonlyArray<readonly [number, number]>,
    additive: boolean,
    tool: "box" | "lasso",
  ): void => {
    if (!draftProfilePicking || points.length < 3) return;
    const sourceRegions = revolveDraft
      ? rebuild?.sketchById.get(revolveDraft.sketchId)?.regions ?? regions
      : regions;
    const matched =
      tool === "box"
        ? regionsFullyInsidePolygon(sourceRegions, points)
        : regionsIntersectingPolygon(sourceRegions, points);
    handleMarqueeSelectRegions(
      matched.map((region) => region.id),
      additive,
    );
  };

  // The viewport is created once; keep this callback current too.
  useEffect(() => {
    handleProfileMarqueeRef.current = handleDraftProfileMarquee;
  });

  const handleMarqueeSelectEntities = (
    ids: string[],
    additive: boolean,
  ): void => {
    // Empty marquee: no-op. It must not clear the current selection.
    if (ids.length === 0) return;
    if (additive && (profileSelection.length > 0 || selectedConstraintId)) {
      return;
    }
    setSelectedConstraintId(null);
    setProfileSelection([]);
    setSelection((current) => {
      if (!additive) return ids;
      const next = new Set(current);
      for (const id of ids) {
        if (next.has(id)) next.delete(id);
        else next.add(id);
      }
      return [...next];
    });
  };

  useEffect(() => {
    if (!rebuild) return;
    const latest = getState();
    if (latest.doc !== doc || previewDoc !== buildDoc) return;
    let changed = false;
    const features = doc.features.map(feature => {
      if (feature.type !== "sketch" || !feature.curveLinks?.length) return feature;
      const solved = rebuild.sketchById.get(feature.id)?.sketch;
      if (!solved || JSON.stringify(solved) === JSON.stringify(feature.sketch)) return feature;
      changed = true;
      return { ...feature, sketch: solved };
    });
    if (changed) replace({ ...latest, doc: { ...doc, features }, solved: null, solvedFor: null });
  }, [doc, buildDoc, previewDoc, rebuild, getState, replace]);

  const selectedProfileRegions = useMemo(
    () =>
      profileSelection
        .map((id) => regions.find((region) => region.id === id))
        .filter((region): region is NonNullable<typeof region> => Boolean(region)),
    [profileSelection, regions],
  );

  const selectAllProfileRegions = (): void => {
    setProfileSelection(
      regions
        .filter((region) => region.kind === "material")
        .map((region) => region.id),
    );
  };

  const selectAllProfileVoids = (): void => {
    setProfileSelection(
      regions
        .filter((region) => region.kind === "void")
        .map((region) => region.id),
    );
  };

  const autoSelectProfileRegions = (): void => {
    setProfileSelection(selectExtrudeRegions(regions, []).ids);
  };

  const extrudeSelectedProfiles = (): void => {
    const ids = selectedProfileRegions.map((region) => region.id);
    if (ids.length === 0) return;
    beginExtrudeDraft(ids);
  };

  const selectAllRegions = (): void => {
    setSelection([]);
    commitRegions(
      regions
        .filter((region) => region.kind === "material")
        .map((region) => region.id),
    );
  };

  const selectAllVoids = (): void => {
    setSelection([]);
    commitRegions(
      regions
        .filter((region) => region.kind === "void")
        .map((region) => region.id),
    );
  };

  const autoSelectRegion = (): void => {
    setSelection([]);
    commitRegions([]);
  };

  const handleMoveDimension = (
    id: string,
    placement: DimensionPlacement,
  ): void => {
    const base = currentSketch();
    const next = setDimensionPlacement(base, id, placement);
    if (next === base) return;
    // Moving a label does not change geometry; keep the last solution and group
    // the whole pointer gesture into one undo entry.
    commitDoc(next, currentSolve(), `dim:${id}`);
  };

  const startDimension = (target: DimensionTarget): void => {
    dimensionRequestSeq.current += 1;
    setDimensionRequest({ target, seq: dimensionRequestSeq.current });
    setTool("dimension");
    setSelection([]);
  };

  const startTrim = (): void => {
    setTool("trim");
    setSelection([]);
  };

  const handleCreateDimension = (
    target: DimensionTarget,
    placement: DimensionPlacement,
  ): void => {
    const base = currentSketch();
    const next = addDimension(base, target, !referenceDimensions, placement);
    if (next === base) return;
    setDimensionRequest(null);
    setTool("select");
    setSelection([]);
    solveAndCommit(next);
  };

  const handleChangeDimension = (
    id: string,
    value: number,
    driving: boolean,
  ): void => {
    let next = currentSketch();
    // A measurement made only of fixed/projected geometry can be a reference
    // annotation but never a driving constraint.
    const canDrive = driving && dimensionCanDrive(next, id);
    if (canDrive) next = updateConstraintValue(next, id, value);
    next = setDimensionDriving(next, id, canDrive);
    if (next === currentSketch()) return;
    solveAndCommit(next);
  };

  const handleDeleteDimension = (id: string): void => {
    solveAndCommit(removeConstraint(currentSketch(), id));
  };

  const handleConstraintAction = (action: ConstraintAction): void => {
    if (action.applied) {
      // The conflict preview is UI-only: release it without touching the doc.
      if (action.id === PENDING_CONFLICT_ID) {
        setPendingConstraint(null);
        setSolveError(null);
        return;
      }
      if (action.id) {
        setPendingConstraint(null);
        const base = currentSketch();
        const next = removeConstraint(base, action.id);
        if (next === base) return;
        solveAndCommit(next);
        return;
      }
    }
    const base = currentSketch();
    const next = applyConstraint(base, action.type, selection);
    if (next === base) return;
    if (!isSolverReady()) return;
    const outcome = solveSketch(next);
    if (!outcome.ok) {
      // Keep the would-be constraint visible as an active chip so the user can
      // uncheck it. Rejected constraints are not written to the document.
      setPendingConstraint({
        type: action.type,
        label: action.label,
        applied: true,
        id: PENDING_CONFLICT_ID,
      });
      setSolveError(outcome);
      return;
    }
    setPendingConstraint(null);
    commitDoc(applySolution(next, outcome), outcome);
  };

  const handleConstruction = (): void => {
    const base = currentSketch();
    const next = toggleConstruction(base, selection);
    if (next === base) return;
    solveAndCommit(next);
  };

  const replaceActiveSketch = (
    nextSketch: Sketch,
    outcome: SolveOutcome | null,
  ): void => {
    const { current, sketchFeature: target, extrude } = resolveCurrent();
    if (!target) return;
    let nextDoc = updateSketchFeature(current.doc, target.id, nextSketch);
    if (extrude) {
      nextDoc = updateExtrudeFeature(nextDoc, extrude.id, (feature) =>
        feature.regions.length === 0 ? feature : { ...feature, regions: [] },
      );
    }
    commit({ doc: nextDoc, solved: outcome, solvedFor: target.id });
  };

  /** Sketch-scoped reset: empty this sketch, not the file. */
  const clearActiveSketch = (): void => {
    closeLayout();
    const empty = emptySketch();
    const outcome = isSolverReady() ? solveSketch(empty) : null;
    replaceActiveSketch(empty, outcome);
    setSolveError(null);
    setSelection([]);
    setTool("select");
    setZoomPreset("fit");
    setFitToken((token) => token + 1);
  };

  /** Development reset: keep the file identity, remove every history step. */
  const clearDocument = (): void => {
    closeLayout();
    setSectionOpen(false);
    closeFit();
    setIsolatedBody(null);
    setTimelineMenu(null);
    setCollapsedGroups(new Set());
    endMeasure();
    const current = getState();
    const next: Doc = { ...current.doc, features: [], groups: [] };
    rebuildCache.clear();
    faceBoundaryCache.current.clear();
    faceBoundaryPending.current.clear();
    edgeBoundaryCache.current.clear();
    edgeBoundaryPending.current.clear();
    setLostFaceRefs(new Set());
    setDatumDraft(null);
    setOpenedSavedDocument(true);
    reset({ doc: next, solved: null, solvedFor: null });
    resetSelectionFilters();
    setActiveFeatureId(null);
    dismissEditor();
    setSupportOpen(false);
    setTimelineMenu(null);
    setCreationAnchorId(null);
    setCreationAtStart(false);
    setMode("model");
    setTool("select");
    setSelection([]);
    setSolveError(null);
    setBodyPick(null);
    setEdgeSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    setZoomPreset("fit");
    setFitToken((token) => token + 1);
    scrollTimelineToEnd();
  };

  const openExport = (): void => {
    // The page is a document-level surface: close live editors
    // and drafts (their edits are already committed) and the
    // stage selection so they do not peek out behind it.
    endMeasure();
    cancelOpenOperationRef.current();
    setSupportOpen(false);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    viewportRef.current?.clearPick();
    viewportRef.current?.setFaceSelection([]);
    setFileMenuOpen(false);
    setExampleMenuOpen(false);
    setExportError(null);
    setExportBodyId("");
    setExportOpen(true);
  };

  const loadExample = async (id: string = DEFAULT_EXAMPLE_ID) => {
    const request = ++exampleRequest.current;
    setReadingExample(id === "wristle-fit");
    try {
      await openExample(id, request);
    } finally {
      if (request === exampleRequest.current) setReadingExample(false);
    }
  };

  const openExample = async (id: string, request: number) => {
    const previous = getState().doc;
    if (!await flushDocument(previous) || request !== exampleRequest.current) return;
    closeLayout();
    setSectionOpen(false);
    closeFit();
    setIsolatedBody(null);
    setTimelineMenu(null);
    setCollapsedGroups(new Set());
    endMeasure();
    setFileMenuOpen(false);
    // Loading an example is a full reset, not an edit of the current sketch:
    // created features and document names must not survive it.
    let fresh: Doc;
    try {
      if (id === "wristle-fit") {
        const [{ wristleEnclosure }, { default: source }] = await Promise.all([
          import("../core/doc/wristleEnclosure"), import("../../e2e/fixtures/wristle.step?raw"),
        ]);
        if (request !== exampleRequest.current) return;
        const client = clientRef.current;
        if (!client) throw new Error("The geometry reader is starting. Try opening the example again.");
        const parts = await client.inspectStep(source, true);
        fresh = wristleEnclosure(source, parts);
      } else fresh = createExampleDocumentById(id);
    } catch (error) {
      if (request !== exampleRequest.current || getState().doc !== previous) return;
      setExampleMenuOpen(false);
      setFileError(error instanceof Error ? error.message : "Could not load the example.");
      setFileMenuOpen(true);
      return;
    }

    if (request !== exampleRequest.current || getState().doc !== previous) return;
    rebuildCache.clear();
    faceBoundaryCache.current.clear();
    faceBoundaryPending.current.clear();
    edgeBoundaryCache.current.clear();
    edgeBoundaryPending.current.clear();
    setLostFaceRefs(new Set());
    setDatumDraft(null);
    resetSelectionFilters();
    const firstSketch = primarySketchFeature(fresh);
    const outcome =
      firstSketch && isSolverReady() ? solveSketch(firstSketch.sketch) : null;
    let nextDoc =
      firstSketch && outcome?.ok
        ? updateSketchFeature(
            fresh,
            firstSketch.id,
            applySolution(firstSketch.sketch, outcome),
          )
        : fresh;
    if (getState().doc !== previous) return;
    let result = await saveDoc(nextDoc);
    if (result === "conflict") {
      nextDoc = copyDocument(nextDoc, nextDoc.name);
      result = await saveDoc(nextDoc);
    }
    setSaveResult(result);
    if (result !== "saved" || request !== exampleRequest.current || getState().doc !== previous) return;
    setExampleMenuOpen(false);
    commit({
      doc: nextDoc,
      solved: outcome,
      solvedFor: firstSketch?.id ?? null,
    });
    setActiveFeatureId(null);
    dismissEditor();
    setSupportOpen(false);
    setCreationAnchorId(null);
    setCreationAtStart(false);
    setMode("model");
    setSolveError(null);
    setSelection([]);
    setDimensionRequest(null);
    setReferenceDimensions(false);
    setFilletOpen(false);
    setFilletRadiusBefore(null);
    setTool("select");
    setZoomPreset("fit");
    setFitToken((token) => token + 1);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    setExportOpen(false);
    setRenderedBodies([]);
    viewportRef.current?.clearPick();
    viewportRef.current?.clearMesh();
    viewportRef.current?.setFaceSelection([]);
    scrollTimelineToEnd();
  };

  const openDocument = async (next: Doc, replaceRevision?: string, recoveryCopy = false) => {
    ++exampleRequest.current;
    setReadingExample(false);
    // Switching documents cancels the pending debounced save.
    const previous = getState().doc;
    if (previous.id !== next.id && !recoveryCopy && !await flushDocument(previous)) return;
    const result = await saveDoc(next, replaceRevision);
    setSaveResult(result);
    if (result !== "saved" || getState().doc !== previous) return;
    closeLayout();
    setSectionOpen(false);
    closeFit();
    setIsolatedBody(null);
    setTimelineMenu(null);
    setCollapsedGroups(new Set());
    endMeasure();
    rebuildCache.clear();
    faceBoundaryCache.current.clear();
    faceBoundaryPending.current.clear();
    edgeBoundaryCache.current.clear();
    edgeBoundaryPending.current.clear();
    setLostFaceRefs(new Set());
    setDatumDraft(null);
    setOpenedSavedDocument(true);
    reset({ doc: next, solved: null, solvedFor: null });
    resetSelectionFilters();
    setActiveFeatureId(null);
    dismissEditor();
    setSupportOpen(false);
    setCreationAnchorId(null);
    setCreationAtStart(false);
    setMode("model");
    setSelection([]);
    setSolveError(null);
    setExportOpen(false);
    setRenderedBodies([]);
    setFaceSelection([]);
    viewportRef.current?.clearMesh();
    viewportRef.current?.setFaceSelection([]);
    scrollTimelineToEnd();
    setFileError(null);
    setFileMenuOpen(false);
    setBodyPick(null);
    setEdgeSelection([]);
    setFaceSelection([]);
    setSelectOther(null);
    setExportOpen(false);
    setRenderedBodies([]);
    viewportRef.current?.clearPick();
    viewportRef.current?.clearMesh();
    viewportRef.current?.setFaceSelection([]);

  };

  const toggleFileMenu = (): void => {
    if (!fileMenuOpen) {
      // A page-level header surface leaves the open operation the same way its
      // cancel would (MODES D5/F17), so a form never lingers behind the menu.
      cancelOpenOperationRef.current();
      setCancelToken((token) => token + 1);
      endMeasure();
      setExportOpen(false);

      setExampleMenuOpen(false);
    }
    setFileError(null);
    setFileMenuOpen((open) => !open);
  };

  const toggleExampleMenu = (): void => {
    if (!exampleMenuOpen) {
      // The example menu is a page-level header surface: it leaves an open
      // operation exactly as its cancel would, like the file menu.
      cancelOpenOperationRef.current();
      setCancelToken((token) => token + 1);
      endMeasure();
      setExportOpen(false);
      setFileMenuOpen(false);
    }
    setExampleMenuOpen((open) => !open);
  };

  const openLocalDocument = async (entry: LocalFileEntry) => {
    if (entry.id === getState().doc.id) {
      setFileMenuOpen(false);
      return;
    }
    const next = await loadLocalFile(entry.id);
    if (!next) {
      setFileError(`Could not open "${entry.name}".`);
      return;
    }
    openDocument(next);
  };

  const removeLocalFile = async (entry: LocalFileEntry) => {
    if (entry.id === getState().doc.id) return;
    try {
      const removed = await deleteLocalFile(entry);
      setFileIndex(await loadFileIndex());
      setFileError(removed ? null : "The saved file changed. Review it before removing it.");
    } catch { setFileError("The browser could not remove this file."); }
  };

  const makeDocumentCopy = (): void => {
    const current = getState();
    const copy = copyDocument(current.doc);
    void openDocument(copy, undefined, autosaveFailed);
  };

  const downloadDocument = (): void => {
    const current = getState();
    downloadBlob(
      new Blob([serializeDoc(current.doc)], { type: "application/json" }),
      `${current.doc.name || "part"}.cad`,
    );
    setFileMenuOpen(false);
  };

  const downloadView = async (): Promise<void> => {
    const viewport = viewportRef.current;
    if (!viewport || mode !== "model") {
      setFileError("The model view is unavailable.");
      return;
    }
    try {
      downloadBlob(await viewport.capturePng(), `${doc.name || "part"}.png`);
      setFileError(null);
      setFileMenuOpen(false);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Could not save the model view.");
    }
  };

  const exportBody = renderedBodies.find(body => body.id === exportBodyId);
  const exportName = exportBodyId
    ? bodyOwners.get(exportBodyId)?.bodyName || bodyOwners.get(exportBodyId)?.name || "Body"
    : doc.name || "part";

  /** Export the rendered prefix solid, derived from the worker's cache. */
  const exportModel = async (format: "stl" | "step"): Promise<void> => {
    const cacheKey = activeCacheKey;
    const client = clientRef.current;
    if (!cacheKey || !client || exporting) return;
    setExporting(format);
    setExportError(null);
    try {
      const data = await client.exportSolid(format, cacheKey, exportBodyId || undefined);
      downloadBlob(
        new Blob([data], {
          type: format === "stl" ? "model/stl" : "application/step",
        }),
        `${exportName}.${format}`,
      );
      setExportOpen(false);
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setExporting(null);
    }
  };

  const newDocument = async () => {
    const next = createBlankDocument();
    await openDocument(next);
    if (getState().doc.id !== next.id) return;
    setActiveFeatureId(primarySketchFeature(next)!.id);
    setReferenceDimensions(false);
    setMode("sketch");
    setTool("select");
    setFitToken((token) => token + 1);
  };

  const commitDocumentRename = (name: string): void => {
    const current = getState();
    const next = renameDocument(current.doc, name);
    if (next === current.doc) return;
    commit({ doc: next, solved: current.solved, solvedFor: current.solvedFor });
  };

  const goBack = (): void => {
    clearTransientSolve();
    setSelectedConstraintId(null);
    setProfileSelection([]);
    // Cancel without adding a history entry: the undo below must act on the
    // document change the user means, not on the cancellation itself (D9).
    cancelOpenOperationRef.current({ history: false });
    endMeasure();
    setExportOpen(false);
    undo();
    setFitToken((token) => token + 1);
  };

  const goForward = (): void => {
    clearTransientSolve();
    setSelectedConstraintId(null);
    setProfileSelection([]);
    cancelOpenOperationRef.current({ history: false });
    endMeasure();
    setExportOpen(false);
    redo();
    setFitToken((token) => token + 1);
  };

  // Opening a page-level surface (measure/export) or leaving an operation
  // (timeline, undo) cancels it exactly as its footer cancel would (MODES R9,
  // D5, D9). Assigned after every cancel callback exists; read through a ref by
  // the openers above so the ordering does not create a use-before-declare.
  useEffect(() => {
    cancelOpenOperationRef.current = (options) => {
      const history = options?.history !== false;
      if (layoutDraft) { closeLayout(); return; }
      if (filletOpen) {
        cancelFillet();
        return;
      }
      if (supportOpen) {
        setSupportOpen(false);
        setCreationAnchorId(null);
        setCreationAtStart(false);
        setSupportFaceFlipped(false);
        setSupportDatumId(null);
        return;
      }
      if (projectDraft) {
        cancelProjectDraft();
        return;
      }
      if (blendDraft) {
        cancelBlendEditor(history);
        return;
      }
      if (shellDraft) {
        cancelShellEditor(history);
        return;
      }
      if (offsetDraft) {
        cancelOffsetEditor(history);
        return;
      }
      if (revolveDraft) {
        cancelRevolveEditor(history);
        return;
      }
      if (extrudeDraft) {
        cancelExtrudeDraft();
        return;
      }
      if (editorOpen) {
        cancelFeatureEditor(history);
        return;
      }
      if (datumDraft) {
        cancelDatumDraft();
      }
    };
  });

  // The one keydown precedence table (MODES.md R1/R2/R7/R8, §3.3). Re-registered
  // each render so every branch sees the current operation/gesture; local
  // listeners only handle the line draft and the two inline editors.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      // MODES §7: an Enter that confirms an IME composition is the input
      // method's, not a form primary or a sketch commit.
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape" && document.querySelector(".timing-panel:popover-open")) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const textField = Boolean(
        target &&
          (tag === "INPUT" ||
            tag === "TEXTAREA" ||
            tag === "SELECT" ||
            target.isContentEditable),
      );
      if (event.key === "Enter" && !event.defaultPrevented && !exportOpen && !fileMenuOpen && !exampleMenuOpen &&
          !viewOptionsOpen && !target?.closest("button, a, select, textarea, [contenteditable=true]")) {
        const dialog = target?.closest('[role="dialog"]') ?? (!textField && document.querySelector(
          timelineMenu ? "[data-insert-menu]" : '.stage-popover:has([data-dialog-primary])',
        ));
        if (dialog) {
          const primary = dialog.querySelector<HTMLButtonElement>("[data-dialog-primary], form button[type=submit], form button:not([type])");
          if (primary) {
            event.preventDefault();
            if (event.repeat) return;
            if (draftProfilePicking) setDraftProfilePicking(false);
            else if (revolveAxisPicking) setRevolveAxisPicking(false);
            else if (supportPicking) setSupportPicking(false);
            else if (layoutPicking) setLayoutPicking(false);
            else if (pickingPlane) setPlanePick(null);
            else if (pickingHoleTarget && timelineMenu) setTimelineMenu({ ...timelineMenu, pickingHoleTarget: false });
            else primary.click();
            return;
          }
        }
      }
      if (layoutDraft && !event.defaultPrevented) {
        if (event.key === "Escape") {
          event.preventDefault();
          if (layoutPicking) setLayoutPicking(false);
          else closeLayout();
          return;
        }
        if (!textField && (event.key === "Delete" || event.key === "Backspace")) {
          event.preventDefault();
          return;
        }
      }
      if (event.key === "Escape") {
        if (pickingHoleTarget && timelineMenu) { setTimelineMenu({ ...timelineMenu, pickingHoleTarget: false }); event.preventDefault(); return; }
        if (pickingPlane) { setPlanePick(null); event.preventDefault(); return; }
        if (viewOptionsOpen && mode === "model") {
          setViewOptionsOpen(false);
          document.getElementById("view-options-trigger")?.focus();
          return;
        }
        if (!event.defaultPrevented && (timelineMenu?.kind === "seam" || timelineMenu?.kind === "hole" || timelineMenu?.kind === "body" || timelineMenu?.kind === "appearance" || timelineMenu?.kind === "combine" || timelineMenu?.kind === "pattern" || timelineMenu?.kind === "mirror" || timelineMenu?.kind === "split" || timelineMenu?.kind === "move")) {
          event.preventDefault();
          closeTimelineMenu();
          return;
        }
        if (fitOpen && mode === "model") { event.preventDefault(); closeFit(); return; }
        if (sectionOpen && mode === "model" && target?.closest(".section-controls")) {
          event.preventDefault(); setSectionOpen(false); return;
        }
        if (textField || event.defaultPrevented) return;
        // R1: one press pops one layer: menu, operation, gesture, tool, selection.
        if (cancelTimelineDrag.current()) return;
        if (timelineMenu) {
          closeTimelineMenu();
          return;
        }
        if (fileMenuOpen) {
          setFileMenuOpen(false);
          return;
        }
        if (exampleMenuOpen) {
          setExampleMenuOpen(false);
          return;
        }
        if (filletOpen) {
          cancelFillet();
          return;
        }
        if (supportOpen) {
          if (supportPicking) {
            setSupportPicking(false);
            return;
          }
          if (supportEditId) { clearActiveFeature(false); return; }
          setSupportOpen(false);
          setCreationAnchorId(null);
          setCreationAtStart(false);
          setSupportFaceFlipped(false);
          setSupportDatumId(null);
          return;
        }
        if (measureOpen) {
          endMeasure();
          return;
        }
        if (exportOpen) {
          setExportOpen(false);
          return;
        }
        if (projectDraft) {
          cancelProjectDraft();
          return;
        }
        if (blendDraft?.replaceEdgeKey) {
          setBlendDraft({ ...blendDraft, replaceEdgeKey: undefined });
          return;
        }
        if (blendDraft) {
          cancelBlendEditor();
          return;
        }
        if (shellDraft?.replaceFaceKey) {
          setShellDraft({ ...shellDraft, replaceFaceKey: undefined });
          return;
        }
        if (shellDraft) {
          cancelShellEditor();
          return;
        }
        if (offsetDraft?.replaceFaceKey) {
          setOffsetDraft({ ...offsetDraft, replaceFaceKey: undefined });
          return;
        }
        if (offsetDraft) {
          cancelOffsetEditor();
          return;
        }
        if (revolveDraft) {
          // M17: the first Escape exits an axis pick and keeps the form; the
          // next one cancels the draft (the footer cancel semantics).
          if (revolveAxisPicking) {
            setRevolveAxisPicking(false);
            return;
          }
          if (draftProfilePicking) {
            setDraftProfilePicking(false);
            return;
          }
          cancelRevolveEditor();
          return;
        }
        if (extrudeDraft) {
          if (draftProfilePicking) {
            setDraftProfilePicking(false);
            return;
          }
          cancelExtrudeDraft();
          return;
        }
        if (editorOpen) {
          cancelFeatureEditor();
          return;
        }
        if (datumDraft) {
          cancelDatumDraft();
          return;
        }
        if (mode === "sketch" && sketchGesture) {
          // Drop the draft/marquee/target, keep the armed tool (R1 step 4).
          setCancelToken((token) => token + 1);
          return;
        }
        if (mode === "sketch" && tool !== "select") {
          changeTool("select");
          return;
        }
        if (mode === "model" && modelTool !== "select") {
          setModelTool("select");
          return;
        }
        // R1 step 6: clear the selection/picks but stay in the stage.
        const hadSelection =
          selection.length > 0 ||
          selectedConstraintId !== null ||
          profileSelection.length > 0 ||
          bodyPick !== null ||
          edgeSelection.length > 0 ||
          faceSelection.length > 0 ||
          selectOther !== null ||
          pendingConstraint !== null ||
          solveError !== null ||
          dimensionRequest !== null;
        setPendingConstraint(null);
        setSolveError(null);
        setDimensionRequest(null);
        setFilletOpen(false);
        setFilletRadiusBefore(null);
        setSelection([]);
        setSelectedConstraintId(null);
        setProfileSelection([]);
        setBodyPick(null);
        setEdgeSelection([]);
        setFaceSelection([]);
        setSelectOther(null);
        viewportRef.current?.clearPick();
        viewportRef.current?.setFaceSelection([]);
        if (hadSelection) return;
        if (sectionOpen && mode === "model") { setSectionOpen(false); return; }
        // R1 step 7: at rest, Escape shows the finished model. No active step is a no-op.
        if (activeFeatureId) clearActiveFeature();
        return;
      }

      // R7: text fields own every key. A focused button or link still activates
      // natively on Enter (R2 step 1) but must not block the letter shortcuts.
      if (textField || event.defaultPrevented || (viewOptionsOpen && mode === "model")) return;
      if (event.key === "Enter" && (tag === "BUTTON" || tag === "A")) return;
      // Menus own their content; Enter activates a focused menu item natively.
      if (timelineMenu || fileMenuOpen || exampleMenuOpen) return;

      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setPendingConstraint(null);
        setSolveError(null);
        if (event.shiftKey) goForward();
        else goBack();
        return;
      }
      if (meta && event.key.toLowerCase() === "y") {
        event.preventDefault();
        setPendingConstraint(null);
        setSolveError(null);
        goForward();
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        // M11/M15: the export page and measure have no Enter primary.
        if (measureOpen || exportOpen) return;
        // A feature dialog handles its own visible primary above.
        if (mode === "sketch") {
          // A rect/circle/arc/marquee/target owns Enter as a visible no-op.
          if (sketchGesture) return;
          if (tool !== "select") {
            changeTool("select");
            return;
          }
          if (
            selection.length > 0 ||
            selectedConstraintId ||
            profileSelection.length > 0
          ) {
            return;
          }
          finishActiveMode();
        }
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        if (mode === "model" && draftProfilePicking) {
          // Clear the draft's profile set without closing the form (M17).
          event.preventDefault();
          if (extrudeDraft) {
            updateExtrudeDraft((draft) => ({ ...draft, regions: [] }));
          } else if (revolveDraft) {
            updateRevolveDraft((draft) => ({ ...draft, regions: [] }));
          } else if (editorOpen && activeExtrude) {
            // An existing feature's empty list is its auto/largest fallback.
            updateActiveExtrude((feature) => ({ ...feature, regions: [] }));
          }
          return;
        }
        if (
          mode === "sketch" &&
          (selectedConstraintId || profileSelection.length > 0) &&
          !sketchGesture
        ) {
          event.preventDefault();
          deleteKey();
          return;
        }
        if (
          mode !== "sketch" ||
          sketchGesture ||
          filletOpen ||
          supportOpen ||
          measureOpen ||
          exportOpen ||
          blendDraft ||
          shellDraft ||
          offsetDraft ||
          revolveDraft ||
          editorOpen ||
          datumDraft
        ) {
          return;
        }
        event.preventDefault();
        if (extrudeDraft) {
          // The selected things are extrusion profiles, not sketch geometry.
          // Backspace removes them from the draft (the same result as an empty
          // click, D7); geometry deletion lives in plain sketch selection.
          if (selection.length > 0) deleteKey();
          updateExtrudeDraft((draft) =>
            draft && draft.regions.length > 0
              ? { ...draft, regions: [] }
              : draft,
          );
          setSelection([]);
          return;
        }
        deleteKey();
        return;
      }

      if (meta || event.altKey) return;
      const key = event.key.toLowerCase();
      // While an extrude/revolve preview owns the canvas, measure is inert and
      // the selection shortcuts are inert until the profile pick is armed. The
      // pick's own click/box/lasso modes stay available (DRAFT_VIEW D10).
      if (mode === "model" && draftStageOpen && key === "m") {
        event.preventDefault();
        return;
      }
      if (
        mode === "model" &&
        draftStageOpen &&
        ((revolveAxisPicking && (key === "b" || key === "g")) ||
          (!draftProfilePicking &&
            !revolveAxisPicking &&
            (key === "v" || key === "b" || key === "g")))
      ) {
        event.preventDefault();
        return;
      }
      if (mode === "model" && key === "m") {
        event.preventDefault();
        toggleMeasure();
        return;
      }
      switch (key) {
        case "v":
        case "b":
        case "g": {
          const selectionTool =
            key === "v" ? "select" : key === "b" ? "box" : "lasso";
          if (mode === "sketch") {
            changeTool(selectionTool as SketchTool);
          } else {
            if (!draftProfilePicking && !revolveAxisPicking) {
              cancelOpenOperationRef.current();
            }
            setModelTool(selectionTool as ModelPickTool);
          }
          break;
        }
        case "l":
        case "p":
        case "r":
        case "c":
        case "a":
        case "d":
        case "t": {
          const nextTool: SketchTool =
            key === "l"
              ? "line"
              : key === "p"
                ? "point"
                : key === "r"
                  ? "rect"
                  : key === "c"
                    ? "circle"
                    : key === "a"
                      ? "arc"
                      : key === "d"
                        ? "dimension"
                        : "trim";
          // D6: cancel the open form, then arm the tool; do not change the
          // stage behind a form. The cancel restores its baseline mode, so the
          // sketch stage is entered after it.
          cancelOpenOperationRef.current();
          enterSketchMode();
          changeTool(nextTool, { cancelOperation: false });
          break;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const shownMesh = solidFeatures.length > 0 ? mesh : null;
  const shownRoundTrip = solidFeatures.length > 0 ? roundTripMs : null;

  // A draft opens as a camera move: frame the sketch plane and the preview
  // obliquely, once per draft or editor (DRAFT_VIEW §2.4). The key ignores the
  // value fields, so dragging the height/angle never re-frames the view.
  const draftFramedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!draftStageOpen || mode !== "model") {
      draftFramedKey.current = null;
      return;
    }
    const key = extrudeDraft
      ? `extrude:${extrudeDraft.sketchId}`
      : revolveDraft
        ? `revolve:${revolveDraft.sketchId}`
        : editorOpen && activeFeature
          ? `edit:${activeFeature.id}`
          : null;
    if (!key || draftFramedKey.current === key) return;
    draftFramedKey.current = key;
    const frame = modelSketchOverlay?.frame ?? null;
    // Let the overlay render in the same frame as the camera move.
    requestAnimationFrame(() => {
      if (draftFramedKey.current === key) {
        viewportRef.current?.frameDraft(frame);
      }
    });
  }, [
    mode,
    draftStageOpen,
    extrudeDraft,
    revolveDraft,
    editorOpen,
    activeFeature,
    modelSketchOverlay,
  ]);

  /** `look at sketch` is a view preset: stay on the model, look normal. */
  const lookAtDraftSketch = (): void => {
    viewportRef.current?.frameDraftNormal(modelSketchOverlay?.frame ?? null);
  };
  /** Fit stays plane-aware while a draft is open; otherwise it is world iso. */
  const fitStage = (): void => {
    if (draftStageOpen) {
      viewportRef.current?.frameDraft(modelSketchOverlay?.frame ?? null);
      return;
    }
    viewportRef.current?.frameAll();
  };
  const matchedSolve =
    editor.solved && editor.solvedFor === activeSketchFeature?.id
      ? editor.solved
      : null;
  const shown =
    solveError ??
    matchedSolve ??
    (activeSketchBuild
      ? {
          status: activeSketchBuild.solveStatus,
          dof: activeSketchBuild.dof,
          conflicting: activeSketchBuild.conflicting,
          ...(activeSketchBuild.message
            ? { message: activeSketchBuild.message }
            : {}),
        }
      : null);
  const tone: SketchTone =
    shown?.status === "inconsistent"
      ? "conflict"
      : shown?.dof === 0
        ? "full"
        : "under";

  const statusLabel =
    solverState === "loading"
      ? "Loading solver…"
      : solverState === "error"
        ? "Solver failed"
        : shown?.status === "inconsistent"
          ? "Conflicting constraints"
          : shown?.status === "did-not-converge"
            ? "Did not converge"
            : shown?.dof === 0
              ? "Fully constrained"
              : `${shown?.dof ?? "?"} DOF`;

  const hint =
    tool === "dimension"
        ? "Click two points, a line, or a circle, then click to place the dimension. Drag a placed label to move it; double-click a value to edit it."
        : tool === "split-edge"
          ? "Click where to split a sketch line or arc. Esc cancels."
        : tool === "slot"
          ? "Double-click the end diameter to edit the slot width. Esc cancels an unfinished slot."
        : tool === "line"
          ? "Click to add points · Enter or double-click finishes the line · Esc cancels."
          : tool === "select" && activeFeature?.type === "sketch"
            ? "Click a filled region to select its profile; the profile popover's extrude chip starts the feature. Shift adds. Box/lasso selects geometry and dimensions through the filter."
            : "Select to inspect, or drag a box/lasso around geometry and dimensions. L line · P point · B box · G lasso · R rectangle · C circle · A arc · D dimension · T trim · Delete removes.";

  const activeState = activeFeature
    ? featureStates.get(activeFeature.id)
    : undefined;
  const otherStepMessages = activeState?.messages.filter(message => message !== firstRebuildError?.diagnostic.message);
  const activeSupportLost =
    activeState?.result?.diagnostics.some(
      (diagnostic) => diagnostic.code === "support-lost",
    ) ?? false;
  const sourceSketches =
    activeFeatureIndex > 0
      ? doc.features
          .slice(0, activeFeatureIndex)
          .filter((feature) => isSketchFeature(feature))
      : [];
  const draftFeature: ExtrudeFeature | null = extrudeDraft
    ? {
        id: extrudeDraft.id,
        type: "extrude",
        name: "New extrude",
        sketchId: extrudeDraft.sketchId,
        regions: extrudeDraft.regions,
        height: extrudeDraft.height,
        startOffset: extrudeDraft.startOffset,
        reverseHeight: extrudeDraft.reverseHeight,
        operation: extrudeDraft.operation,
        targetBodyId: extrudeDraft.targetBodyId,
        symmetric: extrudeDraft.symmetric,
        end: extrudeDraft.end,
        limit: extrudeDraft.limit,
        startLimit: extrudeDraft.startLimit,
        endOffset: extrudeDraft.endOffset,
      }
    : null;
  const formExtrude = draftFeature ?? (editorOpen && activeFeature?.type === "extrude" ? activeFeature : null);
  const sketchAnchorId = layoutDraft?.id ?? selectedConstraintId ?? profileSelection[0] ?? selection[0];
  const previewKind = extrudeDraft ? "extrude" : "revolve";
  const previewIndex = revolveDraft?.mode === "new"
    ? featureInsertionIndex(doc, revolveDraft.anchorId, [revolveDraft.sketchId])
    : doc.features.length;
  const hasMultipleBodyCreators = [...createdBodies.values()].flat().length > 1;
  const targetRow =
    formSolid && formSolid.operation !== "new" && (targetBodies.length > 1 || targetLost) ? (
      <label className="feature-row">
        <span className="detail-key">target</span>
        <select
          className="detail-select"
          aria-label="Target body"
          value={targetId ?? ""}
          onChange={(event) => {
            const targetBodyId = event.target.value;
            if (extrudeDraft) updateExtrudeDraft((draft) => ({ ...draft, targetBodyId }));
            else if (revolveDraft) updateRevolveDraft((draft) => ({ ...draft, targetBodyId }));
            else updateActiveExtrude((feature) => ({ ...feature, targetBodyId }));
          }}
        >
          {!targetId && (
            <option value="" disabled>
              Choose a body
            </option>
          )}
          {targetLost && (
            <option value={targetId} disabled>
              Missing target body
            </option>
          )}
          {targetBodies.map((step) => (
            <option key={step.id} value={step.id}>
              {step.bodyName ?? step.name}
            </option>
          ))}
        </select>
      </label>
    ) : null;
  const supportFace =
    bodyPick?.kind === "face" ? (bodyPick.ref ?? null) : null;
  const supportFaceFrame = supportFace
    ? frameFromHint(supportFace.hint)
    : null;
  const supportFaceSupported = Boolean(supportFace && supportFaceFrame);
  const datumSupportOptions = useMemo<DatumSupportOption[]>(() => {
    const options: DatumSupportOption[] = [
      {
        key: "world:XY",
        label: "XY",
        ref: { kind: "world", plane: "XY" },
      },
      {
        key: "world:XZ",
        label: "XZ",
        ref: { kind: "world", plane: "XZ" },
      },
      {
        key: "world:YZ",
        label: "YZ",
        ref: { kind: "world", plane: "YZ" },
      },
    ];
    if (supportFace && supportFaceFrame) {
      options.push({
        key: `face:${supportFace.role}`,
        label: `Face · ${supportFace.role}`,
        ref: { kind: "face", ref: supportFace, frame: supportFaceFrame },
      });
    }
    for (const ref of [datumDraft?.base, datumDraft?.second]) {
      if (ref?.kind === "profile") {
        const source = buildDoc.features.find(f => f.id === ref.featureId && !f.suppressed);
        const regions = source?.type === "sketch" ? rebuild?.sketchById.get(source.id)?.regions ?? [] : [];
        regions.forEach((region, index) => {
          const key = `profile:${ref.featureId}:${region.id}`;
          if (!options.some(option => option.key === key)) options.push({ key,
            label: `${source!.name} · Profile ${index + 1}`, ref: { ...ref, regionId: region.id,
              frame: rebuild?.sketchById.get(ref.featureId)?.frame ?? worldPlaneFrame("XY") } });
        });
        if (!regions.some(r => r.id === ref.regionId)) options.push({
          key: `profile:${ref.featureId}:${ref.regionId}`, label: `${ref.label} · lost profile`, ref });
      }
      if (ref?.kind === "face" && !options.some(o => o.key === `face:${ref.ref.role}`))
        options.push({ key: `face:${ref.ref.role}`, label: `Face · ${ref.ref.role}`, ref });
    }
    for (const feature of datumPlaneFeatures(buildDoc)) {
      options.push({
        key: `datum:${feature.id}`,
        label: feature.name,
        ref: {
          kind: "datum",
          featureId: feature.id,
          label: feature.name,
          frame: resolvedDatumFrame(feature),
        },
      });
    }
    return options;
  }, [buildDoc, supportFace, supportFaceFrame, resolvedDatumFrame, datumDraft, rebuild]);
  const importPreviewKey = importDraft && solidFeatures.find(f => f.featureId === importDraft.id && f.kind === "stepImport" && f.partKey === importDraft.partKey && JSON.stringify(f.partKeys) === JSON.stringify(importDraft.parts?.map(p => p.key)))?.cacheKey;
  const importStatus = importPreviewKey ? workerStatuses.find(s => s.buildKey === importPreviewKey) : undefined;
  useEffect(() => {
    if (importStatus?.status !== "ok") return;
    const body = renderedBodies.find(b => bodyCreatorId(b.id) === importStatus.featureId);
    if (body) viewportRef.current?.revealBounds(body.mesh.stats.bounds);
  }, [importStatus, renderedBodies]);
  const pointPlane = useMemo(() => {
    if (datumDraft?.kind !== "threePoints") return null;
    return threePointPlane(datumDraft.pointIds.map(id => {
      const output = featureStates.get(id)?.result?.output;
      return output?.kind === "datumPoint" ? output.position : undefined;
    }));
  }, [datumDraft, featureStates]);
  const supportPreviewActive = supportOpen || datumDraft !== null;
  const supportPreviewFrame = useMemo<PlaneFrame | null>(() => {
    if (planeDraft) {
      const result = rebuild?.features.find(step => step.featureId === planeDraft.id)?.output;
      if (result?.kind === "split") return "frame" in result.plane ? result.plane.frame
        : workerStatuses.find(status => status.buildKey === bodyPreviewKey)?.splitFrame ?? null;
      return result?.kind === "mirror" ? result.frame : null;
    }
    if (!supportPreviewActive) return null;
    if (!supportOpen && datumDraft) {
      for (const ref of datumPlaneRefs(draftPlaneDefinition(datumDraft))) {
        if (ref.kind === "profile" && !rebuild?.sketchById.get(ref.featureId)?.regions.some(region => region.id === ref.regionId)) return null;
      }
      if (pointPlane) return pointPlane.frame;
      const axisKey = featureStates.get(datumDraft.axisId)?.result?.cacheKey;
      return datumDefinitionFrame(draftPlaneDefinition(datumDraft), axisKey ? axesByBuildKey.get(axisKey) : undefined);
    }
    if (supportFace) {
      if (!supportFaceFrame) return null;
      return supportFaceFlipped
        ? flipFrame(supportFaceFrame)
        : supportFaceFrame;
    }
    if (supportDatumId) {
      const feature = findFeature(doc, supportDatumId);
      if (feature?.type === "datum") return resolvedDatumFrame(feature);
    }
    return worldPlaneFrame(supportPlane);
  }, [
    planeDraft,
    rebuild,
    workerStatuses,
    bodyPreviewKey,
    supportPreviewActive, featureStates, axesByBuildKey, pointPlane,
    supportOpen,
    datumDraft,
    supportFace,
    supportFaceFrame,
    supportFaceFlipped,
    supportDatumId,
    doc,
    resolvedDatumFrame,
    supportPlane,
  ]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.setSupportPreview(supportPreviewFrame);
    // A profile pick ghosts the preview so the whole region wash is readable.
    viewport.setDimmed(supportPreviewActive || draftProfilePicking);
  }, [supportPreviewFrame, supportPreviewActive, draftProfilePicking]);

  useEffect(() => {
    const overlay = supportOpen && supportEditId
      ? (supportPreviewFrame && modelSketchOverlay ? { ...modelSketchOverlay, frame: supportPreviewFrame } : null)
      : modelSketchOverlay;
    viewportRef.current?.setSketchOverlay(overlay);
  }, [modelSketchOverlay, supportEditId, supportOpen, supportPreviewFrame]);

  const modelSelectionActive = mode === "model" && !supportOpen && !datumDraft && !draftStageOpen &&
    !blendDraft && !shellDraft && !offsetDraft && !projectDraft && !measureOpen && !exportOpen;
  const originSteps = useMemo(() => {
    if (mode !== "model") return new Set<string>();
    if (selectedBodyId) return geometryOrigins(doc.features, [], selectedBodyId);
    if (measureOpen) return geometryOrigins(doc.features, measureTargets);
    if (!modelSelectionActive || bodyOperation) return new Set<string>();
    const picks = bodyPick?.kind === "datum" ? [bodyPick] : selectionPicks;
    return geometryOrigins(doc.features, picks, profileSelection.length ? modelProfileSource : null);
  }, [mode, doc.features, selectedBodyId, measureOpen, measureTargets, modelSelectionActive,
    bodyOperation, bodyPick, selectionPicks, profileSelection.length, modelProfileSource]);
  const visibleSketches = useMemo(() => {
    if (mode !== "model" || !rebuild) return [];
    return buildDoc.features.flatMap(feature => {
      if (feature.type !== "sketch" || feature.hidden || feature.suppressed) return [];
      const result = rebuild.sketchById.get(feature.id);
      if (!result || (modelSketchOverlay && activeSketchFeature?.id === feature.id && !modelSelectionActive)) return [];
      const geometry = sketchGeometry(result.sketch);
      return [{
        sketchId: feature.id,
        frame: result.frame,
        curves: sketchDrawingCurves(result.sketch, geometry),
        points: result.sketch.points.filter(p => p.standalone).map(p => ({ position: geometry.points[p.id]! })),
        fills: result.regions.map(region => ({
          regionId: region.id, outer: loopSample(region.outer), holes: region.holes.map(loopSample),
          selected: modelSelectionActive && feature.id === modelProfileSource && profileSelection.includes(region.id),
        })),
      }];
    });
  }, [activeSketchFeature?.id, buildDoc, modelSelectionActive, mode, modelProfileSource, modelSketchOverlay, profileSelection, rebuild]);
  useEffect(() => {
    viewportRef.current?.setVisibleSketches(visibleSketches, modelSelectionActive);
  }, [visibleSketches, modelSelectionActive]);
  const modelSource = buildDoc.features.find(f => f.id === modelProfileSource);
  const modelHint = (() => {
    if (!modelSelectionActive || sketchGesture || editorOpen || timelineMenu || profileSelection.length ||
        kernelState !== "ready" || kernelError || !rebuild || solidFeatures.length) return null;
    if (!doc.features.length) return { title: "Empty document", body: "Start with a sketch using the + in the timeline." };
    if (rebuild.features.some(f => f.status === "error")) {
      return { title: "Feature needs attention", body: "Select the marked step in the timeline to see what went wrong." };
    }
    if (visibleSketches.some(sketch => sketch.fills.length)) {
      return { title: "Sketch profiles", body: "Select a profile to see its actions." };
    }
    if (visibleSketches.length) return { title: "Sketch", body: "Select the sketch in the timeline to edit it." };
    return { title: "No solid", body: "There are no solid bodies at this point in the timeline." };
  })();
  const selectedProfile = modelProfileSource ? rebuild?.sketchById.get(modelProfileSource) : undefined;
  const modelRegions = selectedProfile?.regions ?? [];
  const chosenModelRegions = modelRegions.filter(region => profileSelection.includes(region.id));
  const selectedDatum = bodyPick?.kind === "datum"
    ? datumPlaneOverlays.find(datum => datum.featureId === bodyPick.datumId)
    : undefined;
  const selectedPlane = selectedFaceRefs.length === 1 && selectedFaceRefs[0]?.hint.surfaceType === "PLANE"
    ? frameFromHint(selectedFaceRefs[0].hint) : null;
  const framePicks = selectedDatum && bodyPick ? [bodyPick] : faceSelection.length ? faceSelection : edgeSelection;
  const canFrameSelection = modelSelectionActive && (framePicks.length > 0 ||
    (modelSource?.type === "sketch" && !modelSource.hidden && chosenModelRegions.length > 0));

  const datumPrefixEnd = datumDraft?.id ? doc.features.findIndex(f => f.id === datumDraft.id)
    : creationAtStart ? 0 : creationAnchorId ? doc.features.findIndex(f => f.id === creationAnchorId) + 1 : doc.features.length;
  const datumPrefix = datumDraft ? doc.features.slice(0, datumPrefixEnd) : [];
  function setPlanePoint(index: number, id: string) {
    if (!datumDraft) return;
    const pointIds: [string, string, string] = [...datumDraft.pointIds];
    pointIds[index] = id;
    setDatumDraft({ ...datumDraft, pointIds });
  }
  const pickableDatums = datumDraft?.kind === "threePoints" ? datumPrefix.flatMap(f => {
    if (f.type !== "datumPoint" || f.hidden || f.suppressed) return [];
    const output = featureStates.get(f.id)?.result?.output;
    return output?.kind === "datumPoint" ? [{ id: f.id, position: output.position, label: f.name }] : [];
  }) : [];
  const datumDraftOptions = datumSupportOptions.filter(({ ref }) => ref.kind !== "datum" ||
    datumPrefix.some(feature => feature.id === ref.featureId && !feature.suppressed));

  return (
    <div className="app">
      <DocumentHeader
        doc={doc}
        fileMenu={{
          open: fileMenuOpen, toggle: toggleFileMenu, entries: fileIndex,
          error: fileError ?? storageMessage, canExport: Boolean(activeCacheKey),
          canExportView: mode === "model", downloadView,
          inspectStep(source) {
            if (!clientRef.current) return Promise.reject(new Error("The STEP reader is starting. Try again in a moment."));
            return clientRef.current.inspectStep(source);
          },
          previewStep(filename, source, parts) {
            modeBeforeImport.current ??= mode;
            setMode("model");
            if (!parts.length) { setStepImportPreview(null); return; }
            const first = parts[0]!;
            setStepImportPreview(previous => ({ id: previous?.id ?? newId("feat"), type: "stepImport",
              name: parts.length === 1 ? first.name : filename, filename, source,
              ...(parts.length === 1 ? { partKey: first.key } : { parts: parts.map(({ key, name }) => ({ key, name })) }) }));
          },
          cancelStepPreview() {
            setStepImportPreview(null);
            if (modeBeforeImport.current) setMode(modeBeforeImport.current);
            modeBeforeImport.current = null;
            clientRef.current?.releaseStepInspection();
          },
          stepPreviewReady: importStatus?.status === "ok",
          stepPreviewError: importStatus?.message,
          importStep(filename, source, part) {
            modeBeforeImport.current = null;
            const current = getState();
            const id = importDraft?.id ?? newId("feat");
            const name = part?.name || filename.replace(/\.(?:step|stp)$/i, "") || "Imported solid";
            commit({ ...current, doc: { ...current.doc, features: [...current.doc.features,
              importDraft ?? { id, type: "stepImport", name, filename, source, ...(part && { partKey: part.key }) }] } });
            setFileMenuOpen(false);
            scrollTimelineToEnd();
            setMode("model");
            setActiveFeatureId(null);
            setFitToken(token => token + 1);
          },
          openExport, openDocument, openLocal: openLocalDocument,
          deleteLocal: removeLocalFile, rename: commitDocumentRename,
          download: downloadDocument, copy: makeDocumentCopy, create: newDocument,
        }}
        examples={{ open: exampleMenuOpen, toggle: toggleExampleMenu, load: loadExample }}
        history={{ canUndo: history.canUndo, canRedo: history.canRedo, undo: goBack, redo: goForward }}
        clearDocument={clearDocument}
        themeSettings={themeSettings}
        setThemeSettings={setThemeSettings}
      />

      <main className="workspace">
        <section
          className="stage"
          // Capture phase: geometry hit targets stop propagation, but a canvas
          // click must still take keyboard focus away from a toolbar/timeline
          // control so the next Enter belongs to the stage (R2).
          onPointerDownCapture={(event) => {
            const target = event.target as Element | null;
            if (
              !target?.closest(".viewport-canvas") &&
              !target?.closest("svg.sketch-canvas")
            ) {
              return;
            }
            const active = document.activeElement as HTMLElement | null;
            if (
              active &&
              active !== document.body &&
              active.tagName !== "INPUT" &&
              active.tagName !== "TEXTAREA" &&
              !active.isContentEditable
            ) {
              active.blur();
            }
          }}
          onPointerDown={(event) => {
            // A background click dismisses an operation with the same restore
            // as its footer cancel (MODES R4/R9); it never also selects through
            // it. Popovers, tool rows, the chip and the view controls are exempt.
            const target = event.target as Element | null;
            if (!target) return;
            if (target.closest(".stage-popover")) return;
            if (target.closest(".tool-line")) return;
            if (target.closest(".tool-options")) return;
            if (target.closest(".model-tools, .model-navigation, .body-pick button, .hole-point")) return;
            if (target.closest(".select-other")) return;
            if (target.closest(".stage-foot")) return;
            const canvas = Boolean(target.closest(".viewport-canvas"));
            // Page-level surfaces exist over either stage and close first.
            if (exportOpen) {
              setExportOpen(false);
              if (canvas) viewportRef.current?.suppressNextClick();
              return;
            }
            if (measureOpen) {
              // The canvas is the measure pick surface; elsewhere closes it.
              if (!canvas) endMeasure();
              return;
            }
            if (mode === "sketch") {
              // The drawing surface owns background clicks (S3–S7); the only
              // sketch-stage operation that a background click dismisses is
              // the corner fillet (S12).
              if (filletOpen) cancelFillet();
              return;
            }
            if (mode !== "model") return;
            // Pick surfaces: clicks feed the operation, they never cancel it.
            if (
              canvas &&
              (blendDraft || shellDraft || offsetDraft || projectDraft || supportOpen)
            )
              return;
            // An extrude/revolve draft or editor makes the canvas a preview
            // surface: a background click is the orbit gesture, not a
            // dismissal. The footer cancel, Escape and timeline still exit.
            if (draftStageOpen) return;
            if (supportOpen) {
              cancelOpenOperationRef.current();
              return;
            }
            if (projectDraft) {
              cancelProjectDraft();
              return;
            }
            if (blendDraft) {
              cancelBlendEditor();
              return;
            }
            if (shellDraft) {
              cancelShellEditor();
              return;
            }
            if (offsetDraft) {
              cancelOffsetEditor();
              return;
            }
            if (revolveDraft) {
              cancelRevolveEditor();
              return;
            }
            if (extrudeDraft) {
              cancelExtrudeDraft();
              if (canvas) viewportRef.current?.suppressNextClick();
              return;
            }
            if (editorOpen) {
              cancelFeatureEditor();
              if (canvas) viewportRef.current?.suppressNextClick();
              return;
            }
            if (datumDraft) {
              cancelDatumDraft();
              if (canvas) viewportRef.current?.suppressNextClick();
            }
          }}
        >
          {(readingExample || assemblyProgress) && <div className="assembly-progress" role="status">
            <span className="spinner" aria-hidden="true" />
            {readingExample ? "Opening populated Wristle PCB…" : assemblyProgress}
          </div>}
          <div className={`model-layer${mode === "model" ? "" : " is-hidden"}`}>
            <canvas ref={canvasRef} className="viewport-canvas" tabIndex={0}
              aria-label="Model viewport. Arrow keys orbit, Home shows isometric, and Q or E rolls in Free orbit."
              onKeyDown={event=>{
                if (!event.altKey && !event.ctrlKey && !event.metaKey && viewportRef.current?.navigateKey(event.key)) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}
            />
            {navigationViewport && datumDraft?.kind === "threePoints" && <ModelPointPicks viewport={navigationViewport}
              points={pickableDatums} getKey={p => p.id} selected={p => datumDraft.pointIds.includes(p.id)}
              onPick={p => {
                const existing = datumDraft.pointIds.indexOf(p.id);
                const empty = datumDraft.pointIds.indexOf("");
                if (existing >= 0) setPlanePoint(existing, "");
                else if (empty >= 0) setPlanePoint(empty, p.id);
              }} />}
            {navigationViewport && pointMenu && <HolePointPicks viewport={navigationViewport} points={holePoints}
              centres={pointMenu.pointSource ? [pointMenu.pointSource] : []} linked={linkedHolePoint} onLink={setLinkedHolePoint}
              onToggle={p => setTimelineMenu({ ...pointMenu, pointSource: { sketchId: p.sketchId, pointId: p.pointId } })} />}
            {navigationViewport && holeDraft && timelineMenu && !pickingHoleTarget && <HolePointPicks
              viewport={navigationViewport} points={holePoints} centres={holeDraft.centres} linked={linkedHolePoint} onLink={setLinkedHolePoint}
              onToggle={point => {
                const remaining = holeDraft.centres.filter(c => !sameCentre(c, point));
                const centres = remaining.length === holeDraft.centres.length ? [...remaining, { sketchId: point.sketchId, pointId: point.pointId }] : remaining;
                setTimelineMenu({ ...timelineMenu, bodyOperation: { ...holeDraft, centres } });
              }} />}
            {navigationViewport && <ModelNavigation viewport={navigationViewport} optionsOpen={viewOptionsOpen}
              setOptionsOpen={setViewOptionsOpen} sectionOpen={sectionOpen}
              fitOpen={fitOpen} fitReady={canCheckFit} onFit={fitImports.length ? () => { setSectionOpen(false); setFitSection(""); setFitLocation(null); setFitOpen(open => !open); } : null}
              onSection={mesh ? () => { closeFit(); setSectionFace(null); setSectionOpen(open => !open); } : null}>
              {mode === "model" && fitOpen && canCheckFit && <FitCheck key={doc.id + "/" + activeCacheKey}
                saved={doc.sections ?? []} initialSection={fitSection} viewport={navigationViewport}
                imports={fitImports} located={locatedBody} clearLocation={clearFitLocation} onCheck={(target, source) => {
                  const client = clientRef.current;
                  if (!client || !activeCacheKey) throw new Error("The current model is unavailable.");
                  return client.checkFit(activeCacheKey, target, source, !!doc.sections?.length);
                }}
                bodies={renderedBodies.map(b => ({ id: b.id, name: bodyOwners.get(b.id)?.bodyName || bodyOwners.get(b.id)?.name || b.id }))}
                onLocate={id => {
                  setFitLocation(id ? { id, bodies: renderedBodies } : null);
                  const body = renderedBodies.find(b => b.id === id);
                  if (body) navigationViewport.revealBounds(body.mesh.stats.bounds);
                }} onClose={closeFit} />}
              {mode === "model" && sectionOpen && mesh && <SectionControls key={sectionFace ? faceRefKey(sectionFace) : "section"} viewport={navigationViewport} bounds={mesh.stats.bounds}
                datums={datumPlaneFeatures(buildDoc).filter(d => !d.suppressed && featureStates.get(d.id)?.status === "ok").map(d => ({
                  id: d.id, label: d.name, frame: resolvedDatumFrame(d),
                }))}
                saved={doc.sections ?? []}
                onSave={section => {
                  const current = getState();
                  const sections = [...(current.doc.sections ?? []).filter(s => s.name !== section.name), section];
                  commit({ ...current, doc: { ...current.doc, sections } });
                }}
                onRemove={name => {
                  const current = getState();
                  commit({ ...current, doc: { ...current.doc, sections: current.doc.sections?.filter(s => s.name !== name) } });
                }}
                onCheckFit={canCheckFit ? name => { setSectionOpen(false); setFitSection(name); setFitLocation(null); setFitOpen(true); } : undefined}
                selectedFace={sectionFace ?? faceSelection.at(-1)?.ref ?? bodyPick?.ref} onClose={() => setSectionOpen(false)} />}
            </ModelNavigation>}

            <div className="model-tools">
              {isolatedBody && <button className="grid-option" onClick={() => setIsolatedBody(null)}>End isolation</button>}
              <div className="tool-line" role="toolbar" aria-label="Model tools">
                <span className="tool-kicker">tools</span>
                <ToolButton
                  label="select"
                  shortcut="v"
                  active={modelTool === "select" && !measureOpen}
                  // Switching tools never touches the selection: a box can be
                  // refined by a Shift-click (even without switching), and the
                  // old clear-on-select lost the whole set.
                  onClick={() => {
                    if (!draftProfilePicking && !revolveAxisPicking) {
                      cancelOpenOperationRef.current();
                    }
                    endMeasure();
                    setModelTool("select");
                    setSelectOther(null);
                  }}
                  testId="model-tool-select"
                  disabled={
                    draftStageOpen &&
                    !draftProfilePicking &&
                    !revolveAxisPicking
                  }
                  title={
                    draftStageOpen &&
                    !draftProfilePicking &&
                    !revolveAxisPicking
                      ? "The draft preview owns the canvas; enter the profile/axis pick or cancel the form"
                      : undefined
                  }
                />
                <ToolButton
                  label="box"
                  shortcut="b"
                  active={modelTool === "box"}
                  onClick={() => {
                    if (!draftProfilePicking) cancelOpenOperationRef.current();
                    endMeasure();
                    setModelTool("box");
                  }}
                  testId="model-tool-box"
                  disabled={draftStageOpen && !draftProfilePicking}
                  title={
                    draftStageOpen && !draftProfilePicking
                      ? "The draft preview owns the canvas; enter the profile pick or cancel the form"
                      : undefined
                  }
                />
                <ToolButton
                  label="lasso"
                  shortcut="g"
                  active={modelTool === "lasso"}
                  onClick={() => {
                    if (!draftProfilePicking) cancelOpenOperationRef.current();
                    endMeasure();
                    setModelTool("lasso");
                  }}
                  testId="model-tool-lasso"
                  disabled={draftStageOpen && !draftProfilePicking}
                  title={
                    draftStageOpen && !draftProfilePicking
                      ? "The draft preview owns the canvas; enter the profile pick or cancel the form"
                      : undefined
                  }
                />
                <ToolButton
                  label="measure"
                  shortcut="m"
                  active={measureOpen}
                  onClick={toggleMeasure}
                  testId="model-tool-measure"
                  disabled={draftStageOpen}
                  title={
                    draftStageOpen
                      ? "The draft preview owns the canvas; cancel the form to measure"
                      : undefined
                  }
                />
                {draftStageOpen ? (
                  <span className="tool-note">
                    {revolveAxisPicking
                      ? "axis · pick a line"
                      : draftProfilePicking
                        ? "profiles · click a region"
                        : "preview · orbit to inspect"}
                  </span>
                ) : null}
                {draftProfilePicking || revolveAxisPicking ? (
                  <button
                    className="text-action"
                    type="button"
                    onClick={exitDraftPointPick}
                    data-testid="draft-profile-done"
                  >
                    done
                  </button>
                ) : null}
              </div>
              <ToolOptionsRow
                kicker="filter"
                options={modelSelectionActive && modelTool === "select" ? ["all", "edges", "faces", "profiles"] : ["all", "edges", "faces"]}
                value={supportOpen || (modelFilter === "profiles" && modelTool !== "select") ? "all" : modelFilter}
                onChange={(value) => {
                  setModelFilter(value as ModelPickFilter);
                  setSelectOther(null);
                }}
                note={supportOpen ? "sketch support" : selectionFilterNote(modelFilter)}
                testPrefix="model-filter"
                disabled={
                  supportOpen ||
                  draftStageOpen ||
                  blendDraft !== null ||
                  shellDraft !== null ||
                  offsetDraft !== null ||
                  projectDraft !== null
                }
              />
            </div>

            {selectOther &&
            selectOther.candidates.length > 1 &&
            !blendDraft &&
            !shellDraft &&
            !offsetDraft &&
            !projectDraft &&
            !measureOpen ? (
              <button
                type="button"
                className="select-other"
                style={{
                  left: selectOther.x + 14,
                  top: selectOther.y + 16,
                }}
                data-testid="select-other"
                aria-label={`Select other: ${selectOther.candidates[selectOther.index]?.kind ?? "pick"} ${selectOther.index + 1} of ${selectOther.candidates.length}`}
                onClick={() => viewportRef.current?.cyclePick()}
              >
                <span className="select-other-kind">
                  {selectOther.candidates[selectOther.index]?.kind ?? "pick"}
                </span>
                <span className="select-other-count">
                  {selectOther.index + 1} of {selectOther.candidates.length}
                </span>
                <span>click to cycle</span>
              </button>
            ) : null}

            {bodyPick ? (
              <div
                className="body-pick"
                data-testid="body-pick"
                data-kind={bodyPick.kind}
                data-id={bodyPick.id}
                data-ref-role={bodyPick.ref?.role}
                data-ref={
                  bodyPick.ref ? JSON.stringify(bodyPick.ref) : undefined
                }
                data-edge-ref={
                  bodyPick.edgeRef ? JSON.stringify(bodyPick.edgeRef) : undefined
                }
                data-datum-id={bodyPick.datumId}
                role="status"
              >
                <span className="body-pick-dot" />
                <span>
                  {bodyPick.kind === "face"
                    ? faceSelection.length > 1
                      ? `${faceSelection.length} faces selected`
                      : "Face selected"
                    : bodyPick.kind === "datum"
                      ? "Datum plane selected"
                      : edgeSelection.length > 1
                        ? `${edgeSelection.length} edges selected`
                        : "Edge selected"}
                  {bodyPick.ref ? ` · ${bodyPick.ref.role}` : ""}
                  {bodyPick.kind === "datum" && bodyPick.datumId
                    ? ` · ${findFeature(doc, bodyPick.datumId)?.name ?? "plane"}`
                    : ""}
                </span>
                {selectedDatum && modelSelectionActive && (
                  <button type="button" className="text-action"
                    onClick={() => viewportRef.current?.lookAtPlane(selectedDatum.frame)}>look at plane</button>
                )}
              </div>
            ) : null}

            {kernelState === "loading" ? (
              <div className="viewport-message">
                <span className="spinner" />
                Loading geometry kernel…
              </div>
            ) : null}

            {modelHint ? (
              <div
                className="viewport-message subtle"
                data-testid="no-solid-message"
              >
                <strong>{modelHint.title}</strong>
                <span>{modelHint.body}</span>
              </div>
            ) : null}

            {kernelError && workerDiagnostics.length === 0 ? (
              <div className="kernel-notice" role="alert">
                <strong>The geometry kernel could not build the model.</strong>
                <details>
                  <summary>Technical details</summary>
                  <p>{kernelError}</p>
                </details>
              </div>
            ) : null}

          </div>

          <div className={`sketch-layer${mode === "sketch" ? "" : " is-hidden"}`}>
            <div className="sketch-stage">
              <div className="tool-line" role="toolbar" aria-label="Sketch tools">
                <span className="tool-kicker">tools</span>
                <ToolButton
                  label="select"
                  shortcut="v"
                  active={tool === "select"}
                  onClick={() => changeTool("select")}
                  testId="tool-select"
                />
                <ToolButton
                  label="box"
                  shortcut="b"
                  active={tool === "box"}
                  onClick={() => changeTool("box")}
                  testId="tool-box"
                />
                <ToolButton
                  label="lasso"
                  shortcut="g"
                  active={tool === "lasso"}
                  onClick={() => changeTool("lasso")}
                  testId="tool-lasso"
                />
                <span className="tool-separator" />
                <ToolButton
                  label="line"
                  shortcut="l"
                  active={tool === "line"}
                  onClick={() => changeTool("line")}
                  testId="tool-line"
                />
                <ToolButton
                  label="point"
                  shortcut="p"
                  active={tool === "point"}
                  onClick={() => changeTool("point")}
                  testId="tool-point"
                />
                <ToolButton
                  label="rect"
                  shortcut="r"
                  active={tool === "rect"}
                  onClick={() => changeTool("rect")}
                  testId="tool-rect"
                />
                <ToolButton label="polygon" active={tool === "polygon"}
                  onClick={() => changeTool("polygon")} testId="tool-polygon" />
                <ToolButton label="slot" active={tool === "slot"}
                  onClick={() => changeTool("slot")} testId="tool-slot" />
                <ToolButton
                  label="circle"
                  shortcut="c"
                  active={tool === "circle"}
                  onClick={() => changeTool("circle")}
                  testId="tool-circle"
                />
                <ToolButton
                  label="arc"
                  shortcut="a"
                  active={tool === "arc"}
                  onClick={() => changeTool("arc")}
                  testId="tool-arc"
                />
                <span className="tool-separator" />
                <ToolButton
                  label="project"
                  active={projectDraft !== null}
                  onClick={beginProjectDraft}
                  testId="tool-project"
                />
                <span className="tool-separator" />
                <button
                  className="text-action is-quiet"
                  type="button"
                  onClick={clearActiveSketch}
                  title="Clear this sketch's geometry"
                  data-testid="clear-sketch"
                >
                  clear sketch
                </button>
                <span className="tool-separator" />
                <button
                  className="text-action is-primary"
                  type="button"
                  onClick={finishActiveMode}
                  title={
                    activeFeature?.type === "extrude"
                      ? "Done selecting this extrude's profiles"
                      : "Finish the sketch"
                  }
                  data-testid="finish-sketch"
                >
                  {activeFeature?.type === "extrude" ? "done" : "finish sketch"}{" "}
                  <span className="key">↵</span>
                </button>
              </div>

              {tool === "select" ? (
                <ToolOptionsRow
                  kicker="filter"
                  options={["all", "points", "curves", "dimensions"]}
                  value={sketchFilter}
                  onChange={(value) =>
                    setSketchFilter(value as SketchSelectionFilter)
                  }
                  note={selectionFilterNote(sketchFilter)}
                  testPrefix="sketch-filter"
                />
              ) : tool === "polygon" ? (
                <div className="tool-options"><label className="tool-kicker">Sides <select aria-label="Polygon sides"
                  value={polygonSides} onChange={event => setPolygonSides(Number(event.target.value))}>
                  {Array.from({ length: 30 }, (_, i) => <option key={i + 3}>{i + 3}</option>)}
                </select></label><span className="tool-note">Pick the centre, then a corner.</span></div>
              ) : tool === "slot" ? (
                <div className="tool-options"><span className="tool-kicker">centre-to-centre slot</span>
                  <span className="tool-note">Pick two centres, then a point on the side to set the width.</span></div>
              ) : tool === "rect" ? (
                <ToolOptionsRow
                  kicker="rectangle"
                  options={["corner", "center", "3-point"]}
                  value={rectVariant}
                  onChange={(value) =>
                    setRectVariant(value as RectangleVariant)
                  }
                  note="corner drags two opposite corners; center starts at the middle; 3-point sets a side then the height"
                  testPrefix="rect-variant"
                />
              ) : tool === "circle" ? (
                <ToolOptionsRow
                  kicker="circle"
                  options={["center", "2-point", "3-point"]}
                  value={circleVariant}
                  onChange={(value) =>
                    setCircleVariant(value as CircleVariant)
                  }
                  note="center then radius; two diameter ends; three points on the circle"
                  testPrefix="circle-variant"
                />
              ) : tool === "arc" ? (
                <ToolOptionsRow
                  kicker="arc"
                  options={["3-point", "center", "tangent"]}
                  value={arcVariant}
                  onChange={(value) => setArcVariant(value as ArcVariant)}
                  note="3-point: start, end, then the curve; center: centre, start, end; tangent: start on a line endpoint"
                  testPrefix="arc-variant"
                />
              ) : tool === "dimension" ? (
                <div
                  className="tool-options"
                  role="toolbar"
                  aria-label="New dimension"
                >
                  <span className="tool-kicker">new dimension</span>
                  <span
                    className="seg"
                    role="group"
                    aria-label="New dimension kind"
                  >
                    <button
                      type="button"
                      className={!referenceDimensions ? "is-selected" : ""}
                      aria-pressed={!referenceDimensions}
                      onClick={() => setReferenceDimensions(false)}
                      data-testid="dimension-kind-driving"
                    >
                      driving
                    </button>
                    <button
                      type="button"
                      className={referenceDimensions ? "is-selected" : ""}
                      aria-pressed={referenceDimensions}
                      onClick={() => setReferenceDimensions(true)}
                      data-testid="reference-toggle"
                    >
                      reference
                    </button>
                  </span>
                  <span className="tool-note">
                    {referenceDimensions
                      ? "measures only — no DOF spent"
                      : "constrains the geometry"}
                  </span>
                </div>
              ) : null}

              <div className="sketch-canvas-wrap">
                <SketchCanvas
                  layoutDraft={layoutDraft}
                  onEditLayout={activeFeature?.type === "sketch" && !extrudeDraft && !revolveDraft && !projectDraft ? editLayout : undefined}
                  onLayoutClick={pickLayoutEntity}
                  sketch={sketch}
                  points={geometry.points}
                  radii={geometry.radii}
                  tone={tone}
                  palette={palette}
                  regions={regions}
                  bodyReference={bodyReference?.edges}
                  sectionReference={bodyReference?.section}
                  selectedRegions={selectedRegions}
                  regionsSelectable={
                    !revolveAxisPicking && tool === "select"
                  }
                  onSelectRegion={handleSelectRegion}
                  onMarqueeSelectEntities={handleMarqueeSelectEntities}
                  tool={tool}
                  selectionFilter={layoutPicking ? (layoutDraft?.kind === "mirror" ? "curves" : "points") : sketchFilter}
                  dimensionMode="distance"
                  radiusDimensions={false}
                  cancelToken={cancelToken}
                  fitToken={fitToken}
                  gridStep={gridStep}
                  snapEnabled={snapEnabled}
                  onGridStepResolved={setResolvedGridStep}
                  onGridScaleResolved={setGridPixels}
                  onZoomChange={handleZoomChange}
                  zoomRequest={zoomRequest}
                  candidateCurveIds={
                    revolveAxisPicking
                      ? [
                          "axis-x",
                          "axis-y",
                          ...revolveAxisCandidates.map((curve) => curve.id),
                        ]
                      : undefined
                  }
                  selected={selectedSet}
                  onSelect={handleSelect}
                  onSetPointPosition={handleSetPointPosition}
                  dimensionRequest={dimensionRequest}
                  onDragPoint={handleDragPoint}
                  onDragLine={handleDragLine}
                  onDragEnd={endMerge}
                  onCreatePolyline={handlePolyline}
                  polygonSides={polygonSides}
                  onCreatePolygon={(center, corner) => {
                    const base = currentSketch();
                    return drawAndCommit(base, addRegularPolygon(base, center, corner, polygonSides));
                  }}
                  onCreateSlot={(a, b, width) => {
                    const base = currentSketch();
                    return drawAndCommit(base, addSlot(base, a, b, width));
                  }}
                  onCreateRectangle={handleRectangle}
                  onCreateCircle={handleCircle}
                  onCreateArc={handleArc}
                  selectedConstraintId={selectedConstraintId}
                  onSelectConstraint={selectConstraint}
                  editDimensionRequest={dimensionEditRequest}
                  rectVariant={rectVariant}
                  circleVariant={circleVariant}
                  arcVariant={arcVariant}
                  onCreatePoint={handlePoint}
                  onEditEdgeAt={tool === "split-edge" ? handleSplitCurve : handleTrimCurve}
                  onCreateDimension={handleCreateDimension}
                  onChangeDimension={handleChangeDimension}
                  onMoveDimension={handleMoveDimension}
                  onDeleteDimension={handleDeleteDimension}
                  stageActive={mode === "sketch"}
                  onGestureChange={setSketchGesture}
                />
              </div>
            </div>

            {trimNotice ? (
              <div className="sketch-notice" data-testid="trim-notice" role="status">
                {trimNotice}
              </div>
            ) : null}

            {deleteNotice ? (
              <div
                className="sketch-notice"
                data-testid="delete-notice"
                role="status"
              >
                {deleteNotice}
              </div>
            ) : null}

            <DialogAnchorContext.Provider value={sketchAnchorId ? { kind: "sketch", id: sketchAnchorId } : null}>
            {!revolveDraft &&
            mode === "sketch" &&
            selectedProfileRegions.length > 0 ? (
              <ProfilePopover
                regions={selectedProfileRegions}
                hasMaterial={regions.some((region) => region.kind === "material")}
                hasVoids={regions.some((region) => region.kind === "void")}
                onAll={selectAllProfileRegions}
                onVoids={selectAllProfileVoids}
                onAuto={autoSelectProfileRegions}
                onDatum={activeSketchFeature ? () => startProfilePlane(activeSketchFeature, selectedProfileRegions[0]!.id) : undefined}
                onExtrude={extrudeSelectedProfiles}
                onRevolve={() => beginRevolveDraft([...profileSelection])}
                onClear={() => setProfileSelection([])}
                position={popoverPosition}
                onMove={setPopoverPosition}
              />
            ) : null}

            {mode === "sketch" && layoutDraft && <SketchLayoutPopover draft={layoutDraft} sketch={sketch} error={layoutError}
              picking={layoutPicking} onPick={() => setLayoutPicking(!layoutPicking)} onChange={setLayoutDraft}
              onCancel={closeLayout} onApply={applyLayout} position={popoverPosition} onMove={setPopoverPosition}
              onRemove={sketch.layouts?.some(op=>op.id === layoutDraft.id) ? () => {
                const source = currentSketch();
                commitDoc({...source,layouts:source.layouts?.filter(op=>op.id !== layoutDraft.id)},currentSolve());
                closeLayout(); setSelection([]);
              } : undefined}/>}
            {popoverInfo.length > 0 && !revolveDraft && !layoutDraft ? (
              !constraintSelected && filletOpen && filletSelection ? (
                <FilletPopover
                  kind={cornerKind} chamferLimit={chamfer?.limit}
                  radius={filletRadius}
                  maxRadius={filletRadiusMax}
                  onRadius={setFilletRadius}
                  onApply={applyFillet}
                  onCancel={cancelFillet}
                  position={popoverPosition}
                  onMove={setPopoverPosition}
                />
              ) : (
                <SelectionPopover
                  onCreateDatumPoint={activeFeature?.type === "sketch" && selection.length === 1 &&
                    sketch.points.some(p => p.id === selection[0] && !p.reference)
                    ? () => saveDatumPoint({ sketchId: activeFeature.id, pointId: selection[0]! }, activeFeature.id) : undefined}
                  layoutActions={activeFeature?.type === "sketch" && !extrudeDraft && !projectDraft && !constraintSelected &&
                    selection.length > 0 && selection.every(id => sketch.curves.some(c=>c.id === id)) ?
                    (Object.keys(layoutNames) as SketchLayout["kind"][]).map(kind =>
                      <button className="sc-chip" key={kind} onClick={()=>startLayout(kind)}>{layoutNames[kind]}</button>) : undefined}
                  info={popoverInfo}
                  actions={constraintSelected ? [] : constraintActions}
                  construction={constraintSelected ? null : construction}
                  onConstraint={handleConstraintAction}
                  onConstruction={handleConstruction}
                  onDelete={deleteSelection}
                  onSourceFace={
                    projectedSourceFace ? pickProjectedSourceFace : undefined
                  }
                  deletable={
                    constraintSelected ||
                    selectedInfo.some((info) => info.kind !== "reference")
                  }
                  onOpenChamfer={!constraintSelected && chamfer ? () => openCorner("chamfer") : undefined}
                  onOpenFillet={
                    constraintSelected
                      ? undefined
                      : filletSelection
                        ? () => openCorner("fillet")
                        : undefined
                  }
                  dimension={
                    !constraintSelected && dimensionTarget
                      ? {
                          label:
                            dimensionTarget.kind === "angle"
                              ? "angle"
                              : dimensionTarget.kind === "diameter"
                                ? "diameter"
                                : "distance",
                          onSelect: () => startDimension(dimensionTarget),
                          ...(dimensionTarget.kind === "diameter" &&
                          radiusTarget
                            ? {
                                onRadius: () => startDimension(radiusTarget),
                              }
                            : {}),
                        }
                      : undefined
                  }
                  trim={
                    !constraintSelected && trimCurve
                      ? { onClick: startTrim, onSplit: trimCurve.construction || trimCurve.type === "circle" ? undefined : () => {
                        setTool("split-edge");
                        setSelection([]);
                      } }
                      : undefined
                  }
                  onEditDimension={
                    selectedDimensions.length === 1
                      ? () => {
                          dimensionEditSeq.current += 1;
                          setDimensionEditRequest({
                            id: selectedDimensions[0]!.id,
                            seq: dimensionEditSeq.current,
                          });
                        }
                      : undefined
                  }
                  position={popoverPosition}
                  onMove={setPopoverPosition}
                />
              )
            ) : null}

            </DialogAnchorContext.Provider>
            <div className="sketch-hint">{hint}</div>
          </div>

          <div className="stage-foot">
            <div className="stage-foot-left">
              <StatusBadge
                label="solver"
                state={solverState}
                title={solverError ?? undefined}
                testId="solver-status"
              />
              <StatusBadge
                label="kernel"
                state={kernelState}
                title={kernelError ?? undefined}
                testId="kernel-status"
              />
              <span className="stage-sep" aria-hidden="true" />
              {mode === "sketch" ? (
                <span className={`dof-row ${tone}`} data-testid="dof" data-tone={tone}>
                  <span className="dot" />
                  <span>{statusLabel}</span>
                  {shown && shown.conflicting.length > 0 ? (
                    <span className="mono conflict-list">
                      {shown.conflicting.join(", ")}
                    </span>
                  ) : null}
                </span>
              ) : null}
              {shownMesh ? (
                <span
                  className="mono stage-health"
                  data-testid="body-health"
                  data-bodies={shownMesh.stats.bodies}
                  data-shells={shownMesh.stats.shells}
                  data-valid={shownMesh.stats.valid}
                >
                  {shownMesh.stats.bodies} bod
                  {shownMesh.stats.bodies === 1 ? "y" : "ies"} ·{" "}
                  {shownMesh.stats.shells} shell
                  {shownMesh.stats.shells === 1 ? "" : "s"} ·{" "}
                  {shownMesh.stats.valid ? "valid B-rep" : "invalid B-rep"}
                </span>
              ) : null}
              {shownMesh ? (
                <span
                  className="mono stage-stats"
                  data-testid="mesh-stats"
                  data-built-through={workerStatuses.at(-1)?.featureId}
                  data-volume={shownMesh.stats.volume.toFixed(2)}
                  data-faces={shownMesh.stats.faces}
                  data-edges={shownMesh.stats.edges}
                  data-triangles={shownMesh.stats.triangles}
                  data-bbox={shownMesh.stats.bounds
                    .map((value) => Number(value.toFixed(3)))
                    .join(",")}
                >
                  {formatVolume(shownMesh.stats.volume)} mm³ · {shownMesh.stats.faces}{" "}
                  faces · {formatInt(shownMesh.stats.triangles)} tris
                </span>
              ) : (
                <span className="mono stage-stats dim">no body</span>
              )}
              {rebuild && mode === "model" ? (
                <RebuildTimings elapsed={shownRoundTrip} features={rebuild.features} workers={activeWorkerStatuses}
                  requests={solidFeatures} />
              ) : null}
            </div>
            <div className="stage-foot-right">
              {mode === "model" ? (
                <>
                  <span
                    className="stage-meta"
                    title="Model space is Z-up, in millimetres"
                    data-testid="stage-units"
                  >
                    Z-up · mm
                  </span>
                  {/* A hairline separates the readout group from the action:
                      the annotation is not a control and should not read like
                      the fit button next to it. */}
                  <span className="stage-divider" aria-hidden="true" />
                  {draftStageOpen ? (
                    <button
                      className="text-action"
                      type="button"
                      onClick={lookAtDraftSketch}
                      data-testid="draft-look-at-sketch"
                    >
                      look at sketch
                    </button>
                  ) : null}
                  {canFrameSelection && (
                    <button className="text-action" type="button"
                      onClick={() => viewportRef.current?.frameSelection(framePicks)}>
                      frame selection
                    </button>
                  )}
                  <button
                    className="text-action"
                    type="button"
                    onClick={fitStage}
                    aria-label="Fit view"
                  >
                    fit
                  </button>
                </>
              ) : (
                <>
                  {canSliceSketch && <button type="button" className={`text-action${sketchSliced ? " is-primary" : ""}`}
                    aria-label="Slice at sketch plane" aria-pressed={sketchSliced}
                    title="Clip visible bodies at this sketch plane"
                    onClick={() => setSlicedSketch(sketchSliced ? null : sketchContext)}>
                    Slice
                  </button>}
                  <label className="grid-control">
                    <span className="stage-meta">grid</span>
                    <input
                      className="grid-input"
                      type="number"
                      min="0.001"
                      step="any"
                      value={
                        gridStep === "auto"
                          ? formatGridStep(resolvedGridStep)
                          : String(gridStep)
                      }
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        if (Number.isFinite(value) && value > 0) {
                          setGridStep(value);
                        }
                      }}
                      aria-label="Grid step in millimetres"
                      data-testid="grid-step"
                    />
                    <span className="stage-meta">mm</span>
                  </label>
                  <span
                    className="scale-bar"
                    data-testid="grid-scale"
                    aria-hidden="true"
                  >
                    <i style={{ width: `${gridPixels}px` }} />
                  </span>
                  <button
                    className={`text-action${gridStep === "auto" ? " is-primary" : ""}`}
                    type="button"
                    onClick={() => setGridStep("auto")}
                    aria-pressed={gridStep === "auto"}
                    title="Adapt the grid step to the zoom level"
                    data-testid="grid-auto"
                  >
                    auto
                  </button>
                  <button
                    className="text-action"
                    type="button"
                    onClick={() => setSnapEnabled((enabled) => !enabled)}
                    data-testid="snap-toggle"
                  >
                    snap {snapEnabled ? "on" : "off"}
                  </button>
                  <label className="zoom-control">
                    <span className="stage-meta">zoom</span>
                    <select
                      className="zoom-select"
                      value={zoomPreset}
                      onChange={(event) => requestZoom(event.target.value)}
                      aria-label="Zoom"
                      data-testid="zoom-select"
                    >
                      {["fit", "50", "100", "200"].includes(zoomPreset) ? null : (
                        <option value={zoomPreset}>{zoomPreset}%</option>
                      )}
                      <option value="fit">fit</option>
                      <option value="50">50%</option>
                      <option value="100">100%</option>
                      <option value="200">200%</option>
                    </select>
                  </label>
                </>
              )}
            </div>
          </div>

          {modelSelectionActive && modelSource?.type === "sketch" && !modelSource.hidden && chosenModelRegions.length > 0 && (
            <ProfilePopover onLookAt={selectedProfile ? () => viewportRef.current?.lookAtProfile(selectedProfile.frame ?? worldPlaneFrame("XY")) : undefined}
              regions={chosenModelRegions} position={popoverPosition} onMove={setPopoverPosition}
              hasMaterial={modelRegions.some(r => r.kind === "material")} hasVoids={modelRegions.some(r => r.kind === "void")}
              onAll={() => setProfileSelection(modelRegions.filter(r => r.kind === "material").map(r => r.id))}
              onVoids={() => setProfileSelection(modelRegions.filter(r => r.kind === "void").map(r => r.id))}
              onAuto={() => setProfileSelection(selectExtrudeRegions(modelRegions, []).ids)}
              onClear={() => setProfileSelection([])}
              onDatum={() => startProfilePlane(modelSource, chosenModelRegions[0]!.id)}
              onExtrude={() => beginExtrudeDraft(chosenModelRegions.map(r => r.id), modelSource)}
              onRevolve={() => beginRevolveDraft(chosenModelRegions.map(r => r.id), modelSource)} />
          )}
          {supportOpen ? (
            <SupportPopover
              editing={Boolean(supportEditId)}
              position={popoverPosition}
              onMove={setPopoverPosition}
              onCancel={() => {
                if (supportEditId) { clearActiveFeature(false); return; }
                setSupportOpen(false);
                setCreationAnchorId(null);
              }}
              onApply={() => {
                if (handleNewSketch()) setSupportOpen(false);
              }}
              picking={supportPicking}
              onTogglePick={() => setSupportPicking((picking) => !picking)}
              faceLabel={supportFace?.role}
              faceDetail={
                supportFace
                  ? `${supportFace.hint.surfaceType === "PLANE" ? "planar" : "curved"}${
                      supportFace.hint.area !== undefined
                        ? ` · ${formatArea(supportFace.hint.area)} mm²`
                        : ""
                    }`
                  : undefined
              }
              faceSupported={supportFaceSupported}
              plane={supportPlane}
              onPlane={(plane) => {
                setSupportPlane(plane);
                chooseSupportPlane(null);
              }}
              datums={datumPlaneFeatures(buildDoc).filter(feature => !feature.suppressed).map((feature) => ({
                id: feature.id,
                name: feature.name,
                detail: datumDefinitionLabel(feature.definition),
              }))}
              datumId={supportDatumId}
              onDatum={chooseSupportPlane}
              faceFlipped={supportFaceFlipped}
              onFlipFace={() => setSupportFaceFlipped((flipped) => !flipped)}
            />
          ) : null}

          {datumDraft ? (
            <DatumPlanePopover
              draft={datumDraft}
              options={datumDraftOptions}
              valid={!!supportPreviewFrame}
              points={datumPrefix.filter(f => f.type === "datumPoint" && !f.suppressed)}
              pointHint={pointPlane?.error}
              onPoint={setPlanePoint}
              axes={datumPrefix.filter(f => f.type === "datumAxis" && !f.suppressed)}
              onAxis={axisId => setDatumDraft({ ...datumDraft, axisId })}
              onAngle={angle => setDatumDraft({ ...datumDraft, angle })}
              position={popoverPosition}
              onMove={setPopoverPosition}
              onCancel={cancelDatumDraft}
              onApply={commitDatumDraft}
              onKind={(kind) =>
                setDatumDraft((draft) => (draft ? { ...draft, kind } : draft))
              }
              onBase={(key) => {
                const option = datumDraftOptions.find(
                  (candidate) => candidate.key === key,
                );
                if (!option) return;
                setDatumDraft((draft) =>
                  draft ? { ...draft, base: option.ref } : draft,
                );
              }}
              onSecond={(key) => {
                const option = datumDraftOptions.find(
                  (candidate) => candidate.key === key,
                );
                if (!option) return;
                setDatumDraft((draft) =>
                  draft ? { ...draft, second: option.ref } : draft,
                );
              }}
              onDistance={(distance) =>
                setDatumDraft((draft) =>
                  draft ? { ...draft, distance } : draft,
                )
              }
            />
          ) : null}

          <DialogAnchorContext.Provider value={formId ? { kind: "feature", id: formId } : null}>
          {formExtrude && (
            <FeaturePopover
              feature={formExtrude}
              limitRow={side => <ExtrudeReferenceRow side={side} reference={side === "start" ? formExtrude.startLimit : formExtrude.limit}
                datums={doc.features.slice(0, extrudeDraft ? doc.features.length : activeFeatureIndex).filter(isDatumPlaneFeature).filter(f => !f.suppressed)}
                bodies={renderedBodies} name={id => bodyOwners.get(id)?.bodyName ?? bodyOwners.get(id)?.name ?? "Body"}
                picking={pickingPlane?.row === side} onPick={() => {
                  setDraftProfilePicking(false);
                  setPlanePick(pickingPlane?.row === side ? null : { id: formExtrude.id, row: side });
                }} onChange={ref => changeExtrudeLimit(side, ref)} />}
              onEndOffset={endOffset => {
                if (extrudeDraft) updateExtrudeDraft(draft => ({ ...draft, endOffset }));
                else updateActiveExtrude(feature => ({ ...feature, endOffset }), "extrude-end-offset");
              }}
              targetRow={targetRow}
              primaryDisabled={targetRequired || joinUnavailable || (usesExtrudeReference(formExtrude) && formStatus?.status !== "ok")}
              sketches={sourceSketches}
              profiles={activeRegions}
              position={popoverPosition}
              onMove={setPopoverPosition}
              onCancel={extrudeDraft ? cancelExtrudeDraft : cancelFeatureEditor}
              onApply={extrudeDraft ? commitExtrudeDraft : finishActiveMode}
              onHeight={applyExtrudeHandleHeight}
              onHeightEnd={endExtrudeHandle}
              onStartOffset={startOffset => {
                if (extrudeDraft) updateExtrudeDraft(draft => ({ ...draft, startOffset }));
                else updateActiveExtrude(feature => ({ ...feature, startOffset }), "extrude-start-offset");
              }}
              onSketchChange={handleExtrudeSketch}
              showSketchRow={!extrudeDraft}
              onDirection={setExtrudeDirection}
              onReverseHeight={height => applyExtrudeHandleHeight(height, true)}
              onOperation={extrudeDraft
                ? operation => updateExtrudeDraft(draft => ({
                    ...draft, operation, targetBodyId: operation === "new" ? undefined : draft.targetBodyId ?? onlyTarget, end: operation !== "cut" && draft.end === "throughAll" ? "blind" : draft.end,
                  }))
                : handleExtrudeOperation}
              onEnd={extrudeDraft
                ? end => updateExtrudeDraft(draft => ({
                    ...draft, end, reverseHeight: end === "blind" ? draft.reverseHeight : undefined, symmetric: end === "toPlane" ? false : draft.symmetric, targetBodyId: draft.targetBodyId ?? onlyTarget, operation: end === "throughAll" ? "cut" : draft.operation,
                  }))
                : handleExtrudeEnd}
              hasBase={targetBodies.length > 0}
              canJoin={!extrudeDraft || targetBodies.length > 0}
              onSelectProfiles={selectExtrudeProfiles}
              onRemoveProfile={removeExtrudeProfile}
              modelProfilePick
              profilePicking={draftProfilePicking}
              profileAssist={{
                regionCount: regions.length,
                hasVoids,
                onAll: selectAllRegions,
                onVoids: selectAllVoids,
                onAuto: extrudeDraft ? undefined : autoSelectRegion,
              }}
              {...(extrudeDraft && {
                kicker: "new feature",
                title: `Extrude ${activeSketchFeature?.name ?? ""}`.trim(),
                testId: "extrude-draft-popover",
                primaryLabel: "extrude",
                primaryTestId: "extrude-apply",
                cancelTestId: "extrude-cancel",
                hint: activeRegions.length ? "changes rebuild live" : "pick at least one filled region; Shift adds",
              })}
              previewReady={formStatus?.status === "ok"}
              previewError={previewError}
            />
          )}

            {revolveDraft ? (
              <RevolvePopover
                sketchName={
                  findFeature(doc, revolveDraft.sketchId)?.name ?? "Sketch"
                }
                targetRow={targetRow}
                targetRequired={targetRequired || joinUnavailable}
                profiles={revolveSelectedRegions}
                axis={revolveDraft.axis}
                axisCandidates={revolveAxisCandidates}
                axisPicking={revolveAxisPicking}
                datums={revolvePrefix.filter(f => f.type === "datumAxis" && !f.suppressed)}
                axisSource={axisSource} onAxisSource={setAxisSource}
                onDatum={featureId => {
                  updateRevolveDraft(draft => ({ ...draft, axis: { kind: "datum", featureId } }));
                  setRevolveAxisPicking(false);
                  setDraftAxisHover(null);
                }}
                angles={revolveDraft.angle}
                direction={revolveDraft.direction}
                operation={revolveDraft.operation}
                hasBase={targetBodies.length > 0}
                canJoin={
                  revolveDraft.mode !== "new" || targetBodies.length > 0
                }
                isDraft={revolveDraft.mode === "new"}
                previewReady={formStatus?.status === "ok"}
                error={revolveDraftError ?? previewError}
                position={popoverPosition}
                onMove={setPopoverPosition}
                onSelectProfiles={selectRevolveProfiles}
                onRemoveProfile={removeRevolveProfile}
                modelProfilePick
                profilePicking={draftProfilePicking}
                profileAssist={{
                  regionCount: regions.length,
                  hasVoids,
                  onAll: selectAllRegions,
                  onVoids: selectAllVoids,
                }}
                onPickAxis={beginRevolveAxisPick}
                onAngle={(angle) =>
                  updateRevolveDraft(
                    (draft) => ({
                      ...draft,
                      angle,
                      direction:
                        angle >= 360 ? "ccw" : draft.direction,
                    }),
                    "revolve-angle",
                  )
                }
                onAngleEnd={endMerge}
                onDirection={(direction) =>
                  updateRevolveDraft((draft) => ({ ...draft, direction }))
                }
                onOperation={(operation) =>
                  updateRevolveDraft((draft) => ({ ...draft, operation, targetBodyId: operation === "new" ? undefined : draft.targetBodyId ?? onlyTarget }))
                }
                onApply={commitRevolveDraft}
                onCancel={cancelRevolveEditor}
              />
            ) : null}

          </DialogAnchorContext.Provider>
          {projectDraft ? (
            <ProjectPopover
              vertex={Boolean(projectDraft.vertex)}
              lostVertices={projectTarget?.projections?.filter(p => p.kind === "vertex" && p.stale) ?? []}
              onVertex={(vertex, repairVertexId) => setProjectDraft({ ...projectDraft, vertex, repairVertexId })}
              curves={projectCurves}
              existingLinks={projectTarget?.curveLinks ?? []}
              pickedCurves={projectDraft.curves}
              onCurve={(source, replaceId) => setProjectDraft({ ...projectDraft, curves: [
                ...projectDraft.curves.filter(link => link.id !== replaceId), { ...source, id: replaceId ?? newProjectionId() }] })}
              onRemoveCurve={id => setProjectDraft({ ...projectDraft, curves: projectDraft.curves.filter(c => c.id !== id) })}
              faces={projectDraft.faces}
              edges={projectDraft.edges}
              busy={projectBusy}
              error={projectError}
              position={popoverPosition}
              onMove={setPopoverPosition}
              onRemoveFace={(index) => {
                const faces = projectDraft.faces.filter(
                  (_, at) => at !== index,
                );
                setProjectDraft({ ...projectDraft, faces });
                setProjectError(null);
                const picks = faces.map(faceBodyPick);
                setFaceSelection(picks);
                viewportRef.current?.setFaceSelection(picks);
              }}
              onRemoveEdge={(index) => {
                const edges = projectDraft.edges.filter(
                  (_, at) => at !== index,
                );
                setProjectDraft({ ...projectDraft, edges });
                setProjectError(null);
                const picks = edges.map(edgeBodyPick);
                setEdgeSelection(picks);
                viewportRef.current?.setEdgeSelection(picks);
              }}
              onApply={applyProjectDraft}
              onCancel={cancelProjectDraft}
            />
          ) : blendDraft ? (
            <SolidBlendPopover
              kind={blendDraft.kind}
              value={blendDraft.value}
              max={blendValueMax}
              edges={blendDraft.edges}
              missing={missingBlendEdges}
              replacing={blendDraft.replaceEdgeKey}
              onReselect={key => setBlendDraft({ ...blendDraft, replaceEdgeKey: blendDraft.replaceEdgeKey === key ? undefined : key })}
              isDraft={blendDraft.mode === "new"}
              error={blendError}
              position={popoverPosition}
              onMove={setPopoverPosition}
              onValue={updateBlendValue}
              onValueEnd={endMerge}
              onRemoveEdge={(index) =>
                updateBlendEdges(
                  blendDraft.edges.filter((_, at) => at !== index),
                )
              }
              onApply={applyBlendDraft}
              onCancel={cancelBlendEditor}
            />
          ) : edgeSelection.length > 0 && mode === "model" ? (
            <BodySelectionPopover
              edges={selectedEdgeRefs}
              measurement={measurement}
              position={bodyPopoverPosition}
              onMove={setBodyPopoverPosition}
              onClear={() => {
                setEdgeSelection([]);
                setBodyPick(null);
                setSelectOther(null);
                viewportRef.current?.clearPick();
              }}
              axisAction={measurement?.straightEdge && edgeSelection.length === 1 ? {
                label: replacingAxis ? "Replace axis edge" : "Create datum axis", run: () => { const pick = edgeSelection[0]; if (pick?.edgeRef) saveDatumAxis({ edge: pick.edgeRef }, pick.bodyId); },
              } : undefined}
              onChain={new Set(edgeSelection.map(p => p.bodyId)).size === 1 ? () => void expandBlendSelection("edge") : undefined}
              onFillet={() => beginBlendDraft("fillet")}
              onChamfer={() => beginBlendDraft("chamfer")}
            />
          ) : offsetDraft ? (
            <OffsetFacePopover
              distance={offsetDraft.distance}
              max={offsetDistanceMax}
              faces={offsetDraft.faces}
              isDraft={offsetDraft.mode === "new"}
              error={offsetPreviewError}
              missingFaces={missingOffsetFaces}
              replacing={offsetDraft.replaceFaceKey}
              onReselect={(key) => setOffsetDraft({
                ...offsetDraft, replaceFaceKey: offsetDraft.replaceFaceKey === key ? undefined : key,
              })}
              position={popoverPosition}
              onMove={setPopoverPosition}
              onValue={updateOffsetValue}
              onValueEnd={endMerge}
              onDirection={updateOffsetDirection}
              onRemoveFace={(index) =>
                updateOffsetFaces(
                  offsetDraft.faces.filter((_, at) => at !== index),
                )
              }
              onApply={applyOffsetDraft}
              onCancel={cancelOffsetEditor}
            />
          ) : shellDraft ? (
            <ShellPopover
              closedBody={shellDraft.targetBodyId && <select className="detail-input" aria-label="Shell body"
                value={shellDraft.targetBodyId} onChange={event => {
                  const targetBodyId = event.target.value;
                  setShellDraft({ ...shellDraft, targetBodyId });
                  if (shellDraft.mode === "edit" && shellDraft.featureId) {
                    const state = getState();
                    commit({ ...state, doc: updateShellFeature(state.doc, shellDraft.featureId, step => ({ ...step, targetBodyId })) });
                  }
                }}>
                {!(shellDraft.mode === "new" ? combineBodies : targetBodies).some(body => body.id === shellDraft.targetBodyId) &&
                  <option value={shellDraft.targetBodyId}>Missing body</option>}
                {(shellDraft.mode === "new" ? combineBodies : targetBodies).map(body =>
                  <option key={body.id} value={body.id}>{body.bodyName ?? body.name}</option>)}
              </select>}
              ready={closedShellReady}
              thickness={shellDraft.thickness}
              max={shellThicknessMax}
              faces={shellDraft.faces}
              isDraft={shellDraft.mode === "new"}
              missingFaces={missingShellFaces}
              replacing={shellDraft.replaceFaceKey}
              onReselect={(key) => {
                setShellDraft({ ...shellDraft, replaceFaceKey: shellDraft.replaceFaceKey === key ? undefined : key });
                setModelTool("select");
              }}
              position={popoverPosition}
              onMove={setPopoverPosition}
              onValue={updateShellValue}
              onValueEnd={endMerge}
              onRemoveFace={(index) =>
                updateShellFaces(
                  shellDraft.faces.filter((_, at) => at !== index),
                )
              }
              onApply={applyShellDraft}
              onCancel={cancelShellEditor}
            />
          ) : faceSelection.length > 0 &&
            mode === "model" &&
            !supportOpen &&
            !datumDraft ? (
            <FaceSelectionPopover
              onBoundary={new Set(faceSelection.map(p => p.bodyId)).size === 1 ? () => void expandBlendSelection("face") : undefined}
              faces={selectedFaceRefs}
              axisAction={selectedFaceRefs.length === 1 && selectedFaceRefs[0]?.hint.surfaceType === "CYLINDRE" ? {
                label: replacingAxis ? "Replace axis face" : "Create datum axis",
                run: () => saveDatumAxis({ face: selectedFaceRefs[0]! }, faceSelection[0]?.bodyId),
              } : undefined}
              measurement={measurement}
              onSection={selectedPlane ? () => {
                setSectionFace(selectedFaceRefs[0]!);
                setFaceSelection([]); setBodyPick(null); setSelectOther(null);
                viewportRef.current?.clearPick();
                closeFit(); setSectionOpen(true); setViewOptionsOpen(false);
              } : undefined}
              onDatum={selectedPlane ? () => {
                const ref = selectedFaceRefs[0]!;
                setBodyPick(faceSelection[0]!);
                setFaceSelection([]);
                openDatumDraft(activeFeatureId, false, { kind: "face", ref, frame: selectedPlane });
              } : undefined}
              onLookAt={selectedPlane ? () => viewportRef.current?.lookAtPlane(selectedPlane) : undefined}
              position={bodyPopoverPosition}
              onMove={setBodyPopoverPosition}
              canNewSketch={
                selectedFaceRefs.length === 1 &&
                selectedFaceRefs[0]?.hint.surfaceType === "PLANE"
              }
              onNewSketch={() => {
                const face = faceSelection[faceSelection.length - 1];
                if (!face) return;
                setBodyPick(face);
                openInsertSketch(activeFeatureId, false);
              }}
              onClear={() => {
                setFaceSelection([]);
                setBodyPick(null);
                setSelectOther(null);
                viewportRef.current?.clearPick();
              }}
              onSeam={faceSelection.length === 1 && selectedFaceRefs[0]?.hint.surfaceType === "PLANE" && faceSelection[0]?.bodyId && renderedBodies.length > 1
                ? () => beginSeam({ bodyId: faceSelection[0]!.bodyId!, ref: selectedFaceRefs[0]! }) : undefined}
              onHole={faceSelection.length === 1 && faceSelection[0]?.bodyId ? () => beginHole(faceSelection[0]!.bodyId!) : undefined}
              onShell={() => beginShellDraft()}
              onOffset={beginOffsetDraft}
            />
          ) : null}

          {exportOpen && shownMesh && activeCacheKey ? (
            <ExportPopover
              stats={exportBodyId ? exportBody?.mesh.stats : shownMesh.stats}
              bodies={renderedBodies.map(body => ({ id: body.id, name: bodyOwners.get(body.id)?.bodyName || bodyOwners.get(body.id)?.name || "Body" }))}
              bodyId={exportBodyId}
              onBodyChange={id => { setExportError(null); setExportBodyId(id); }}
              fileName={`${exportName}.stl`}
              busy={exporting}
              error={exportError}
              position={exportPosition}
              onMove={setExportPosition}
              onExport={(format) => void exportModel(format)}
              onClose={() => setExportOpen(false)}
            />
          ) : null}

          {measureOpen ? (
            <MeasurePopover
              targets={measureTargets}
              result={measurement}
              busy={measureBusy}
              error={measureError}
              position={measurePosition}
              onMove={setMeasurePosition}
              onClear={() => setMeasureTargets([])}
              onClose={endMeasure}
            />
          ) : null}
        </section>

        <footer
          className="timeline"
          data-testid="timeline"
          data-active-feature={activeFeature?.id ?? ""}
          data-active-sketch={activeSketchFeature?.id ?? ""}
          data-active-extrude={activeExtrude?.id ?? ""}
          data-lost-supports={activeLostFaceRefs.size}
          onPointerDown={(event) => {
            const target = event.target as Element;
            const control = target.closest(
              "button, input, [role=button], [role=dialog], .detail-actions",
            );
            paperPress.current =
              event.button === 0 && !control
                ? {
                    x: event.clientX,
                    y: event.clientY,
                    scroll: timelineTrackRef.current?.scrollLeft ?? 0,
                  }
                : null;
          }}
          onPointerCancel={() => {
            paperPress.current = null;
          }}
          onClick={(event) => {
            const press = paperPress.current;
            paperPress.current = null;
            if (
              press &&
              !(event.target as Element).closest(
                "button, input, [role=button], [role=dialog], .detail-actions",
              ) &&
              press.scroll === timelineTrackRef.current?.scrollLeft &&
              Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6
            ) {
              clearActiveFeature(false);
              timelineTrackRef.current?.focus({ preventScroll: true });
            }
          }}
        >
          <div className="timeline-track" ref={timelineTrackRef} tabIndex={-1}>
            <TimelineContents doc={doc} originSteps={originSteps} gap={gapButton} collapsed={collapsedGroups}
              preview={transientId ? { id: transientId, index: previewIndex, node:
                <div className="timeline-item is-preview" data-preview-id={transientId} aria-label={`Preview ${previewKind}`}>
                  <FeatureDrawing feature={{ type: previewKind }} />
                  <span className="step-head">{String(previewIndex + 1).padStart(2, "0")} · {previewKind}</span>
                  <span className="step-name">{nextFeatureName(doc, previewKind)}</span>
                  <span className="tree-meta">{extrudeDraft ? (extrudeDraft.end === "throughAll" ? "through all" : formatLength(extrudeDraft.height) + " mm") : revolveDraft?.angle + "°"} · preview</span>
                </div> } : undefined}
              onEdit={(group, trigger) => setTimelineMenu({ kind: "group", anchorId: group.id, atStart: false, trigger })}
              onFold={group => {
                setTimelineMenu(null);
                const next = new Set(collapsedGroups);
                if (next.has(group.id)) next.delete(group.id);
                else {
                  next.add(group.id);
                  const draftOwner = transientId && doc.features[previewIndex - 1];
                  if ((activeFeatureId && group.members.includes(activeFeatureId)) || (draftOwner && group.members.includes(draftOwner.id))) clearActiveFeature(false);
                }
                setCollapsedGroups(next);
              }}>
            {(feature, index) => {
              const state = featureStates.get(feature.id);
              const paused = activeFeatureIndex >= 0 && index > activeFeatureIndex;
              const status = paused ? "paused" : (state?.status ?? "pending");
              const kind = feature.type === "datumPoint" ? "point" : feature.type === "datumAxis" ? "axis" : feature.type === "stepImport" ? "STEP" : feature.type === "datum" ? "plane" : feature.type === "move" && feature.copy ? "copy" : feature.type;
              const plane = feature.type === "split" || feature.type === "mirror" ? feature.plane : undefined;
              const planeName = plane?.kind === "datum" ? findFeature(doc, plane.featureId)?.name ?? "missing plane" : plane?.kind === "face" ? "Model face" : plane?.plane;
              const meta = feature.type === "seam" ? `flank clearance · ${formatLength(feature.clearance)} mm` : feature.type === "datumPoint" ? findFeature(doc, feature.sketchId)?.name ?? "Missing sketch" : feature.type === "datumAxis" ? (feature.face ? "Cylindrical model face" : "Straight model edge") : feature.type === "hole" ? `Ø ${formatLength(holeDiameter(feature.size))} mm · ${feature.end === "blind" ? formatLength(feature.depth) + " mm deep" : "through all"} · ${feature.centres.length}×` : feature.type === "stepImport" ? feature.filename : feature.type === "mirror" ? `${planeName} · ${feature.cutFeatureId ? "cut" : "keep original"}` : feature.type === "move" && feature.alignment ? `align · ${formatLength(feature.alignment.clearance)} mm` : feature.type === "move" && feature.rotation ? `${formatLength(feature.rotation.angle)}° · ${feature.rotation.axis}` : feature.type === "pattern" && feature.secondDirection ? `${feature.count} × ${feature.secondDirection.count} · ${feature.axis}/${feature.secondDirection.axis}` : feature.type === "pattern" ? `${feature.count} × ${feature.circular ? formatLength(feature.circular.sweep) + "°" : formatLength(feature.pitch) + " mm"} · ${feature.circular?.datumAxisId ? findFeature(doc, feature.circular.datumAxisId)?.name ?? "Missing axis" : feature.axis}` : feature.type === "split" ? `${planeName} · keep both` : feature.type === "combine" ? `${feature.operation} · ${feature.keepTool ? "keep tool" : "consume"}` : feature.type === "move" ? `Δ ${feature.delta.map(formatLength).join(", ")} mm` : isSketchFeature(feature)
                ? `${supportLabel(feature.support)} · ${sketchGeometryLabel(feature.sketch)}`
                : isDatumPlaneFeature(feature)
                  ? datumDefinitionLabel(feature.definition)
                  : isFilletFeature(feature)
                    ? `R ${feature.radius} mm · ${feature.edges.length} edge${feature.edges.length === 1 ? "" : "s"}`
                    : isChamferFeature(feature)
                      ? `${feature.distance} mm · ${feature.edges.length} edge${feature.edges.length === 1 ? "" : "s"}`
                      : isShellFeature(feature)
                        ? `${feature.thickness} mm · ${feature.targetBodyId ? "closed cavity" : `${feature.faces.length} open face${feature.faces.length === 1 ? "" : "s"}`}`
                        : isOffsetFaceFeature(feature)
                          ? `${Math.abs(feature.distance)} mm · ${feature.distance < 0 ? "in" : "out"} · ${feature.faces.length} face${feature.faces.length === 1 ? "" : "s"}`
                          : isRevolveFeature(feature)
                            ? `${feature.regions.length} profile${feature.regions.length === 1 ? "" : "s"} · ${feature.angle}° · ${feature.operation === "new" ? "new body" : feature.operation}`
                            : `${
                                feature.end === "toPlane" ? "up to plane" : feature.end === "throughAll" ? "through all" : `${formatLength(feature.height)} mm`
                              } · ${feature.operation} · ${feature.reverseHeight !== undefined ? `reverse ${formatLength(feature.reverseHeight)} mm` : feature.symmetric ? "symmetric" : "one side"}`;
              // State (paused, suppressed, hidden, skipped) is conveyed by
              // dimming/underline only. Extra meta text would appear and
              // disappear as the cursor and visibility change, making the
              // steps jiggle; the block must keep a stable width.
              const statusClass =
                status === "paused"
                  ? " is-paused"
                  : status === "error"
                    ? " is-error"
                    : status === "skipped"
                      ? " is-skipped"
                      : feature.suppressed
                        ? " is-suppressed"
                        : "";
              const hiddenClass = (isDatumPlaneFeature(feature) || feature.type === "datumPoint" || feature.type === "datumAxis" || isSketchFeature(feature)) && feature.hidden ? " is-hidden" : "";
              const testId =
                feature.id === primarySketchId
                  ? "timeline-sketch"
                  : feature.id === primaryExtrudeId
                    ? "timeline-extrude"
                    : `feature-${feature.id}`;
              const output = featureTimelineOutput(feature);
              const missingId = !paused && state?.worker?.missingBodyId;
              const missingCreator = missingId ? findFeature(doc, bodyCreatorId(missingId)) : undefined;
              const missingName = missingId && (bodyOwners.get(missingId)?.bodyName ??
                (missingCreator && "outputProperties" in missingCreator ? missingCreator.outputProperties?.[missingId]?.bodyName : undefined) ??
                bodyOwners.get(missingId)?.name ?? (missingCreator ? `Output of ${missingCreator.name}` : "Missing body"));
              const repairChip = missingId && <button key="repair" type="button" className="body-chip body-count lost-body"
                aria-label={`Repair missing body: ${missingName}`} aria-haspopup="dialog"
                onClick={event => {
                  event.stopPropagation();
                  if (timelineMenu?.trigger === event.currentTarget) { closeTimelineMenu(); return; }
                  setTimelineMenu({ kind: "repairBody", bodyId: missingId, anchorId: feature.id, trigger: event.currentTarget, atStart: false });
                }}>! {missingName}</button>;
              const chips = timelineOutputs(feature, index);
              const renderOutput = (bodyOwner: ReturnType<typeof bodyOwners.get>, consumed = false) => {
                const eyeOwner = feature.type === "sketch" || feature.type === "datum" || feature.type === "datumAxis" || feature.type === "datumPoint" ? feature : bodyOwner;
                const outputHidden = eyeOwner?.type === "sketch" || eyeOwner?.type === "datum" || eyeOwner?.type === "datumAxis" || eyeOwner?.type === "datumPoint"
                  ? eyeOwner.hidden : bodyOwner?.bodyHidden;
                const bodyLabel = bodyOwner?.bodyName ?? (bodyOwner && hasMultipleBodyCreators ? bodyOwner.name : output.name);
                const op = consumed ? "−" : output.op;
                const mark = outputMarks[op];
                const chipContents = <><svg className="body-op" width="10" height="8" viewBox="0 0 10 8"
                  role="img" aria-label={mark.label}>
                  <path d={mark.path} />
                </svg>
                  <span className={`body-dot is-${output.kind}`} aria-hidden="true" />
                  <span className="body-name">{consumed ? <s>{bodyLabel}</s> : bodyLabel}</span></>;
                const eyeLabel = `${outputHidden ? "Show" : "Hide"} ${output.kind}`;
                return (
                  <span
                    key={bodyOwner?.id ?? feature.id}
                    className={`body-chip is-${output.kind}`}
                    data-body-id={bodyOwner?.id}
                    data-output-op={op}
                    data-output-kind={output.kind}
                    title={consumed ? `${bodyLabel} consumed by ${feature.name}` : bodyOwner ? bodyLabel : "Double-click to rename"}
                    onDoubleClick={
                      output.kind === "body"
                        ? undefined
                        : (event) => {
                            event.stopPropagation();
                            beginRename(feature);
                          }
                    }
                  >
                    {bodyOwner && !consumed ? <button type="button" className="chip-label body-trigger"
                      aria-label={`Body controls for ${bodyLabel}`} aria-haspopup="dialog"
                      aria-pressed={selectedBodyId === bodyOwner.id}
                      aria-expanded={timelineMenu?.trigger.dataset.bodyTrigger === bodyOwner.id && timelineMenu.anchorId === feature.id}
                      data-body-trigger={bodyOwner.id}
                      onClick={event => {
                        event.stopPropagation();
                        const trigger = event.currentTarget;
                        if (event.detail > 1) return;
                        if (timelineMenu?.trigger === trigger) { closeTimelineMenu(); return; }
                        cancelOpenOperationRef.current();
                        endMeasure();
                        setBodyPick(null);
                        setEdgeSelection([]);
                        setFaceSelection([]);
                        viewportRef.current?.clearPick();
                        setMode("model");
                        setTimelineMenu({kind:"body", bodyId:bodyOwner.id, anchorId:feature.id, trigger, atStart:false});
                      }}
                      onDoubleClick={event => {
                        event.stopPropagation();
                        setTimelineMenu({ kind: "body", bodyId: bodyOwner.id, anchorId: feature.id, trigger: event.currentTarget, atStart: false });
                        requestAnimationFrame(() => {
                          const input = document.querySelector<HTMLInputElement>('[aria-label="Body name"]');
                          input?.focus();
                          input?.select();
                        });
                      }}>{chipContents}</button> :
                      <span className="chip-label" title={output.name}>{chipContents}</span>}
                    {eyeOwner && !consumed ? (
                      <button
                        className={`chip-eye${outputHidden ? " is-hidden" : ""}`}
                        type="button"
                        title={eyeLabel}
                        aria-label={eyeLabel}
                        aria-pressed={Boolean(outputHidden)}
                        data-testid={`toggle-${output.kind === "plane" ? "datum" : output.kind}-visibility`}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (eyeOwner.type === "sketch") toggleSketchVisibility(eyeOwner);
                          else if (eyeOwner.type === "datum" || eyeOwner.type === "datumAxis" || eyeOwner.type === "datumPoint") handleToggleDatumVisibility(eyeOwner);
                          else toggleBodyVisibility(eyeOwner);
                        }}
                        onDoubleClick={(event) => event.stopPropagation()}
                      >
                        <span className="chip-eye-shape" aria-hidden="true" />
                      </button>
                    ) : null}
                  </span>
                );
              };
              const activeActions = feature.id === activeFeatureId && !extrudeDraft && !revolveDraft;
              return (
                  <div
                    className={`timeline-item${feature.id === activeFeature?.id ? " is-active" : ""}${statusClass}${hiddenClass}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={feature.id === activeFeature?.id}
                    onClick={() => activateFeature(feature)}
                    onDoubleClick={() => beginRename(feature)}
                    onMouseDown={(event) => {
                      // A pointer selection should not leave keyboard focus on
                      // the step or on a control from the previous stage: Enter
                      // then belongs to the stage it opened. Keyboard users
                      // still Tab here and activate with Enter; the menu and
                      // the eye keep their own pointer behaviour.
                      const target = event.target as Element;
                      if (target.closest("button, input, select, textarea, a")) {
                        return;
                      }
                      const active = document.activeElement as HTMLElement | null;
                      if (active && active !== document.body) active.blur();
                      event.preventDefault();
                    }}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        // A focused step owns the key; never let the same Enter
                        // reach the global sketch-finish handler (F3).
                        event.stopPropagation();
                        activateFeature(feature);
                      }
                    }}
                    data-testid={testId}
                    data-feature-id={feature.id}
                    data-geometry-origin={originSteps.has(feature.id) || undefined}
                    data-feature-type={feature.type}
                    data-status={status}
                    data-hidden={(isDatumPlaneFeature(feature) || feature.type === "datumPoint" || feature.type === "datumAxis" || isSketchFeature(feature)) && feature.hidden ? "true" : undefined}
                    title={
                      paused
                        ? "Paused: select this step to build through it"
                        : state?.messages.length
                          ? state.messages.join("\n")
                          : "Double-click to rename"
                    }
                  >
                    <FeatureDrawing feature={feature} outline={status === "error" ? undefined : stepDrawings.get(drawingKeys[index]!)} />
                    {originSteps.has(feature.id) && <span className="geometry-origin-mark" title="Origin of selected geometry">Origin</span>}
                    <button
                      type="button"
                      className="step-menu-trigger"
                      aria-label={`Actions for ${feature.name}`}
                      title={`Actions for ${feature.name}`}
                      aria-haspopup="dialog"
                      aria-expanded={
                        timelineMenu?.anchorId === feature.id && (timelineMenu.kind === "actions" || timelineMenu.kind === "delete")
                      }
                      data-testid="step-menu-trigger"
                      onClick={(event) => {
                        event.stopPropagation();
                        openStepMenu(feature, event.currentTarget);
                      }}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      ···
                    </button>
                    <span className="step-head">
                      <span className="timeline-index">{String(index + 1 + Number(!!transientId && index >= previewIndex)).padStart(2, "0")}</span>
                      <span className="step-sep" aria-hidden="true">
                        ·
                      </span>
                      <span className="step-type">{kind}</span>
                    </span>
                    {renaming?.id === feature.id ? (
                      <input
                        {...objectNameInput}
                        aria-label="Step name"
                        className="timeline-rename"
                        value={renaming.value}
                        autoFocus
                        data-testid="feature-rename"
                        onChange={(event) =>
                          setRenaming({
                            id: feature.id,
                            value: event.target.value,
                          })
                        }
                        onBlur={commitRename}
                        onClick={(event) => event.stopPropagation()}
                        onDoubleClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => {
                          event.stopPropagation();
                          if (event.nativeEvent.isComposing) return;
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitRename();
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            setRenaming(null);
                          }
                        }}
                      />
                    ) : (
                      <span className="step-name" title={feature.name}>
                        {status === "error" ? (
                          <span className="step-bang" aria-hidden="true">
                            !
                          </span>
                        ) : null}
                        {feature.name}
                      </span>
                    )}
                    <span className="step-summary">
                      <span className="tree-meta" title={meta}>{meta}</span>
                      {activeActions && isSketchFeature(feature) && (
                        <>
                          <button className="step-output-action" type="button" aria-label="Extrude" title="Extrude"
                            data-testid="new-extrude" onClick={event => { event.stopPropagation(); handleNewExtrude(); }}
                            onDoubleClick={event => event.stopPropagation()}>
                            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m2 8 6-3 6 3-6 3z M2 8v3l6 3 6-3V8 M8 7V1m-2 2 2-2 2 2" /></svg>
                          </button>
                          <button className="step-output-action" type="button" aria-label="Revolve" title="Revolve"
                            data-testid="new-revolve" onClick={event => { event.stopPropagation(); beginRevolveDraft([]); }}
                            onDoubleClick={event => event.stopPropagation()}>
                            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1v14 M5 5C0 6 0 10 8 11c7 0 9-4 3-6m1 3-2-3 3-1" /></svg>
                          </button>
                        </>
                      )}
                      {activeActions && (isExtrudeFeature(feature) || isRevolveFeature(feature)) && (
                        <button className="step-output-action" type="button" aria-label="Open sketch" title="Open sketch"
                          onClick={event => { event.stopPropagation(); if (activeSketchFeature) activateFeature(activeSketchFeature); }}
                          onDoubleClick={event => event.stopPropagation()}>
                          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13h12 M3 10l1-3 6-6 2 2-6 6z" /></svg>
                        </button>
                      )}
                    </span>
                    <span className="step-bodies">
                      {chips.length > 2 ? (
                        <button type="button" className="body-chip body-count" aria-haspopup="dialog"
                          aria-label={`Outputs of ${feature.name}`}
                          aria-expanded={timelineMenu?.anchorId === feature.id && timelineMenu.listScroll !== undefined}
                          onClick={event => {
                            event.stopPropagation();
                            if (timelineMenu?.trigger === event.currentTarget) { closeTimelineMenu(); return; }
                            cancelOpenOperationRef.current();
                            setTimelineMenu({ kind: "outputs", trigger: event.currentTarget, atStart: false, anchorId: feature.id, listScroll: 0 });
                          }}>
                          {chips.some(chip => chip.consumed) ? "" : "+ "}{chips.length} bodies ▾
                        </button>
                      ) : chips.map(chip => chip.repair ? repairChip : renderOutput(chip.owner, chip.consumed))}
                    </span>
                  </div>
              );
            }}
            </TimelineContents>
          </div>

          {timelineMenu && (
            <TimelinePanel
              anchor={timelineMenu.trigger}
              focusKey={timelineMenu.kind}
              dragTitle={seamDraft ? "Lip and groove" : pointMenu ? "Datum point" : holeDraft ? "Hole" : timelineMenu.kind === "body" ? "Body controls" : timelineMenu.kind === "appearance" ? "Appearance" : patternDraft ? patternTitle(patternDraft) : planeDraft?.type === "mirror" ? (planeDraft.cutFeatureId ? "Mirror cut" : "Mirror body") : planeDraft ? "Split body" : combineDraft ? "Combine" : moveDraft ? `${moveDraft.copy ? "Copy" : "Move"} ${bodyOwners.get(moveDraft.targetBodyId)?.bodyName ?? bodyOwners.get(moveDraft.targetBodyId)?.name ?? "body"}` : undefined}
              label={
                timelineMenu.kind === "insert"
                  ? "Insert step"
                  : timelineMenu.kind === "repairBody" ? "Repair missing body" : timelineMenu.kind === "outputs" ? "Output bodies" : timelineMenu.kind === "appearance" ? "Body appearance"
                  : seamDraft ? "Lip and groove" : pointMenu ? "Datum point" : timelineMenu.kind === "hole" ? "Hole" : timelineMenu.kind === "pattern" ? patternTitle(patternDraft) : timelineMenu.kind === "mirror" ? (planeDraft?.type === "mirror" && planeDraft.cutFeatureId ? "Mirror cut" : "Mirror body") : timelineMenu.kind === "split" ? "Split body" : timelineMenu.kind === "combine" ? "Combine bodies"
                  : timelineMenu.kind === "move" ? (moveDraft?.copy ? "Copy body" : "Move body")
                  : timelineMenu.kind === "body" ? `Body controls for ${menuBody?.bodyName ?? menuBody?.name ?? "body"}`
                  : timelineMenu.kind === "group" ? "Edit group" : `Actions for ${menuFeature?.name ?? "step"}`
              }
            >
              {timelineMenu.listScroll !== undefined && timelineMenu.kind !== "outputs" && (
                <button type="button" className="text-action" onClick={() => setTimelineMenu({
                  ...timelineMenu, kind: "outputs", appearance: undefined, bodyOperation: undefined,
                })}>Back to bodies</button>
              )}
              {timelineMenu.kind === "repairBody" && menuFeature ? (
                <div className="body-controls">
                  <div className="combine-feedback">{featureStates.get(menuFeature.id)?.worker?.message}</div>
                  <button type="button" className="grid-option" data-initial-focus
                    onClick={() => activateFeature(menuFeature)}>Choose replacement…</button>
                  {repairCreator && <button type="button" className="grid-option"
                    onClick={() => activateFeature(repairSketch || repairCreator)}>
                    {repairSketch ? `Open sketch · ${repairSketch.name}` : `Open step · ${repairCreator.name}`}
                  </button>}
                </div>
              ) : timelineMenu.kind === "outputs" ? (
                <div className="output-body-list" ref={el => {
                  if (el && timelineMenu.listScroll) el.scrollTop = timelineMenu.listScroll;
                }}>
                  {menuFeature && timelineOutputs(menuFeature).map(({ owner: body, consumed }) => {
                    if (!body) return null;
                    const name = body.bodyName ?? body.name;
                    if (consumed) return <div key={body.id} className="body-chip" data-body-id={body.id} data-output-op="−">
                      <span className="chip-label" title={`${name} consumed by ${menuFeature.name}`}>− <s>{name}</s></span>
                    </div>;
                    return <div key={body.id} className="body-chip" data-body-id={body.id} data-output-op="+">
                      <button type="button" className="chip-label body-trigger"
                        data-initial-focus={timelineMenu.bodyId === body.id || undefined}
                        onClick={event => setTimelineMenu({ ...timelineMenu, kind: "body", bodyId: body.id,
                          listScroll: event.currentTarget.closest(".output-body-list")!.scrollTop })}>{name}</button>
                      <button type="button" aria-label={`${body.bodyHidden ? "Show" : "Hide"} ${name}`}
                        className={`chip-eye${body.bodyHidden ? " is-hidden" : ""}`}
                        aria-pressed={Boolean(body.bodyHidden)} onClick={() => toggleBodyVisibility(body)}>
                        <span className="chip-eye-shape" aria-hidden="true" />
                      </button>
                    </div>;
                  })}
                </div>
              ) : timelineMenu.kind === "body" && menuBody ? (
                <BodyControls
                  owner={menuBody}
                  creatorChip={menuFeature?.id === bodyCreatorId(menuBody.id)}
                  isolated={isolatedBody === menuBody.id}
                  canMove={!menuBody.suppressed && renderedBodies.some(body => body.id === menuBody.id)
                    && buildDoc.features.some(feature => feature.id === bodyCreatorId(menuBody.id))}
                  onShell={combineBodies.some(body => body.id === menuBody.id) ? () => beginShellDraft(menuBody.id) : undefined}
                  onHole={combineBodies.some(body => body.id === menuBody.id) ? () => beginHole(menuBody.id) : undefined}
                  onPattern={combineBodies.some(body => body.id === menuBody.id) ? circular => beginPattern(menuBody.id, circular) : undefined}
                  onMirror={combineBodies.some(body => body.id === menuBody.id) ? () => beginPlaneOperation(menuBody.id, "mirror") : undefined}
                  onSplit={combineBodies.some(body => body.id === menuBody.id) ? () => beginPlaneOperation(menuBody.id, "split") : undefined}
                  onCombine={combineBodies.length > 1 && combineBodies.some(body => body.id === menuBody.id) ? () => beginCombine(menuBody.id) : undefined}
                  onAppearance={() => setTimelineMenu({
                    ...timelineMenu, kind: "appearance", appearance: menuBody.appearance,
                  })}
                  onRename={bodyName => {
                    const current = getState();
                    commit({ ...current, doc: updateBodyProperties(current.doc, menuBody.id, { bodyName }) });
                  }}
                  onIsolate={() => {
                    setIsolatedBody(isolatedBody === menuBody.id ? null : menuBody.id);
                    closeTimelineMenu();
                  }}
                  onMove={() => setTimelineMenu({
                    ...timelineMenu,
                    kind: "move",
                    bodyOperation: {
                      id: newId("feat"), type: "move", name: `Move ${menuBody.bodyName ?? menuBody.name}`,
                      targetBodyId: menuBody.id, delta: [0, 0, 0],
                    },
                  })}
                />
              ) : timelineMenu.kind === "appearance" && menuBody ? (
                <AppearanceControls
                  name={menuBody.bodyName ?? menuBody.name}
                  value={previewAppearance}
                  onPreview={appearance => setTimelineMenu({ ...timelineMenu, appearance })}
                  onCancel={closeTimelineMenu}
                  onApply={() => {
                    const current = getState();
                    const doc = updateBodyProperties(current.doc, menuBody.id, { appearance: timelineMenu.appearance });
                    commit({ ...current, doc });
                    closeTimelineMenu();
                  }}
                />
              ) : holeDraft ? (
                <HoleControls key={holeDraft.id} feature={holeDraft} bodyName={bodyOwners.get(holeDraft.targetBodyId)?.bodyName ?? bodyOwners.get(holeDraft.targetBodyId)?.name ?? "Missing body"}
                  thickness={workerStatuses.find(status => status.buildKey === bodyPreviewKey)?.holeStockThickness}
                  points={holePoints} picking={pickingHoleTarget} linked={linkedHolePoint} onLink={setLinkedHolePoint}
                  onTargetHover={linked => setLinkedHoleTarget(linked ? holeDraft.id : undefined)}
                  onPick={() => setTimelineMenu({ ...timelineMenu, pickingHoleTarget: !pickingHoleTarget })}
                  onChange={bodyOperation => setTimelineMenu({ ...timelineMenu, bodyOperation })}
                  error={rebuild?.features.find(f => f.featureId === holeDraft.id)?.diagnostics[0]?.message ?? workerStatuses.find(status => status.buildKey === bodyPreviewKey)?.message}
                  ready={bodyPreviewReady} onCancel={closeTimelineMenu} onApply={applyBodyOperation} />
              ) : patternDraft ? (
                <BodyPatternControls axes={bodyOperationPrefix.filter(f => f.type === "datumAxis" && !f.suppressed)} sourceName={patternSource?.name} originalName={originalCut?.name} feature={patternDraft} bodies={combineBodies} ready={bodyPreviewReady}
                  error={workerStatuses.find(status => status.buildKey === bodyPreviewKey)?.message}
                  onChange={bodyOperation => setTimelineMenu({ ...timelineMenu, bodyOperation })}
                  onCancel={closeTimelineMenu} onApply={applyBodyOperation} />
              ) : planeDraft ? (
                <PlaneBodyControls sourceName={planeDraft.type === "mirror" ? doc.features.find(f => f.id === planeDraft.cutFeatureId)?.name : undefined} feature={planeDraft} datums={splitDatums}
                  facePicker={planeDraft.type === "split" && <>
                    <button className="text-action" type="button" onClick={() =>
                      setPlanePick(pickingPlane?.row === "split" ? null : { id: planeDraft.id, row: "split" })}>
                      {pickingPlane?.row === "split" ? "Done picking" : planeDraft.plane.kind === "face" ? "Reselect face" : "Pick model face"}
                    </button>
                    {pickingPlane?.row === "split" && <PlanarFaceChoices label="Splitting face" bodies={renderedBodies}
                      name={id => bodyOwners.get(id)?.bodyName ?? bodyOwners.get(id)?.name ?? "Body"}
                      onPick={pickSplitFace} />}
                  </>}
                  bodies={combineBodies.map(body => ({ id: body.id, name: body.bodyName ?? body.name }))}
                  ready={bodyPreviewReady}
                  error={rebuild?.features.find(f => f.featureId === planeDraft.id)?.diagnostics.find(d => d.severity === "error")?.message ??
                    workerStatuses.find(status => status.buildKey === bodyPreviewKey)?.message}
                  onChange={bodyOperation => setTimelineMenu({ ...timelineMenu, bodyOperation })}
                  onCancel={closeTimelineMenu} onApply={applyBodyOperation} />
              ) : seamDraft ? (
                <SeamControls feature={seamDraft} viewport={navigationViewport}
                  picking={pickingPlane?.row === "rim" || pickingPlane?.row === "mate" ? pickingPlane.row : undefined}
                  bodies={renderedBodies} name={id => bodyOwners.get(id)?.bodyName ?? bodyOwners.get(id)?.name ?? "Body"}
                  onPick={pickSeamFace} startPick={row => setPlanePick({ id: seamDraft.id, row })}
                  ready={bodyPreviewReady} error={workerStatuses.find(s => s.buildKey === bodyPreviewKey)?.message}
                  onChange={bodyOperation => setTimelineMenu({ ...timelineMenu, bodyOperation })}
                  onCancel={closeTimelineMenu} onApply={applyBodyOperation} />
              ) : combineDraft ? (
                <CombineControls feature={combineDraft}
                  bodies={combineBodies.map(body => ({ id: body.id, name: body.bodyName ?? body.name }))}
                  affected={affectedByCombine} ready={bodyPreviewReady}
                  error={workerStatuses.find(status => status.buildKey === bodyPreviewKey)?.message}
                  onChange={bodyOperation => setTimelineMenu({ ...timelineMenu, bodyOperation })}
                  onCancel={closeTimelineMenu} onApply={applyBodyOperation}
                />
              ) : moveDraft ? (
                <MoveBodyControls
                  key={moveDraft.id}
                  move={moveDraft}
                  alignmentRows={moveDraft.alignment && (["source", "destination"] as const).map(row => {
                    const chosen = moveDraft.alignment?.[row];
                    const label = row === "source" ? "Moving face" : "Stationary face";
                    return <div key={row}><div className="feature-row"><span className="detail-key">{label}</span>
                      <span>{chosen ? planeLabel(chosen) : "Choose face"}</span>
                      <button type="button" className="text-action" aria-label={`Pick ${label.toLowerCase()}`}
                        onClick={() => setPlanePick(pickingPlane?.row === row ? null : { id: moveDraft.id, row })}>{pickingPlane?.row === row ? "Done" : "Pick"}</button>
                    </div>{pickingPlane?.row === row && <PlanarFaceChoices label={label}
                      bodies={renderedBodies.filter(b => (b.id === moveDraft.targetBodyId) === (row === "source"))}
                      name={id => bodyOwners.get(id)?.bodyName ?? bodyOwners.get(id)?.name ?? "Body"}
                      onPick={face => pickAlignmentFace(row, face)} />}</div>;
                  })}
                  onCopyChange={copy => {
                    const source = bodyOwners.get(moveDraft.targetBodyId);
                    const name = source?.bodyName ?? source?.name ?? "body";
                    const previousName = `${moveDraft.copy ? "Copy" : "Move"} ${name}`;
                    setTimelineMenu({ ...timelineMenu, bodyOperation: { ...moveDraft, copy,
                      name: moveDraft.name === previousName ? `${copy ? "Copy" : "Move"} ${name}` : moveDraft.name } });
                  }}
                  bodies={combineBodies}
                  ready={bodyPreviewReady}
                  error={workerStatuses.find(status => status.featureId === moveDraft.id)?.message}
                  onChange={bodyOperation => setTimelineMenu({ ...timelineMenu, bodyOperation })}
                  onCancel={closeTimelineMenu}
                  onApply={applyBodyOperation}
                />
              ) : pointMenu ? (
                <form className="body-controls body-feature-form" onSubmit={event => {
                  event.preventDefault();
                  const source = holePoints.find(p => pointMenu.pointSource && sameCentre(p, pointMenu.pointSource));
                  if (source) saveDatumPoint(source, pointMenu.anchorId, pointMenu.editPointId);
                }}>
                  <label className="feature-row"><span className="detail-key">Sketch point</span>
                    <select className="detail-select" aria-label="Source sketch point"
                      value={holePoints.findIndex(p => pointMenu.pointSource && sameCentre(p, pointMenu.pointSource))}
                      onChange={event => {
                        const p = holePoints[Number(event.target.value)];
                        if (p) setTimelineMenu({ ...pointMenu, pointSource: { sketchId: p.sketchId, pointId: p.pointId } });
                      }}>
                      <option value={-1}>{pointMenu.pointSource ? "Lost point · choose replacement…" : "Choose point…"}</option>
                      {holePoints.map((p, index) => <option key={index} value={index}>{p.label}</option>)}
                    </select>
                  </label>
                  <div className="body-actions">
                    <button type="button" className="text-action" onClick={closeTimelineMenu}>Cancel</button>
                    <button className="text-action is-primary" disabled={!holePoints.some(p => pointMenu.pointSource && sameCentre(p, pointMenu.pointSource))}>Apply</button>
                  </div>
                </form>
              ) : timelineMenu.kind === "group" ? (
                <form key={timelineMenu.anchorId} onSubmit={event => {
                  event.preventDefault();
                  const name = new FormData(event.currentTarget).get("groupLabel");
                  if (typeof name !== "string" || !name.trim()) return;
                  editGroups(part => renameGroup(part, timelineMenu.anchorId!, name));
                  closeTimelineMenu();
                }}>
                  <label>Group name <input {...objectNameInput} name="groupLabel" required aria-label="Group name"
                    defaultValue={doc.groups?.find(g => g.id === timelineMenu.anchorId)?.name} /></label>
                  <button type="submit" className="grid-option">Rename</button>
                  <button type="button" className="grid-option" onClick={() => {
                    editGroups(part => disbandGroup(part, timelineMenu.anchorId!));
                    setTimelineMenu(null);
                    setHistoryNotice("Group disbanded. Undo restores it.");
                  }}>Disband group</button>
                </form>
              ) : timelineMenu.kind === "insert" ? (
                <>
                  <div className="insert-menu-head" data-testid="insert-menu-head">
                    {timelineMenu.atStart
                      ? "insert at the start"
                      : `insert after ${menuFeature?.name ?? "step"}`}
                  </div>
                  <button
                    className="grid-option"
                    type="button"
                    data-testid="insert-sketch"
                    onClick={() => openInsertSketch(timelineMenu.anchorId, timelineMenu.atStart)}
                  >
                    <span>sketch</span>
                    <span className="grid-option-note">on a support</span>
                  </button>
                  <button
                    className="grid-option"
                    type="button"
                    data-testid="insert-plane"
                    onClick={() => openInsertPlane(timelineMenu.anchorId, timelineMenu.atStart)}
                  >
                    <span>plane</span>
                    <span className="grid-option-note">datum plane</span>
                  </button>
                  {!timelineMenu.atStart && doc.features.slice(0, menuFeature ? doc.features.indexOf(menuFeature) + 1 : doc.features.length).some(f =>
                    f.type === "sketch" && !f.suppressed && f.sketch.points.some(p => !p.reference)) &&
                    <button type="button" className="grid-option" onClick={() => {
                      if (menuFeature) activateFeature(menuFeature, false);
                      setMode("model");
                      setTimelineMenu({ ...timelineMenu, kind: "datumPoint" });
                    }}>Datum point…</button>}
                  {!timelineMenu.atStart && combineBodies.length > 0 &&
                    <button type="button" className="grid-option" onClick={() => beginPattern(combineBodies[0]!.id)}>Linear pattern…</button>}
                  {!timelineMenu.atStart && combineBodies.length > 0 &&
                    <button type="button" className="grid-option" onClick={() => beginPattern(combineBodies[0]!.id, true)}>Circular pattern…</button>}
                  {!timelineMenu.atStart && combineBodies.length > 0 &&
                    <button type="button" className="grid-option" onClick={() => beginPlaneOperation(combineBodies[0]!.id, "split")}>Split body…</button>}
                  {!timelineMenu.atStart && combineBodies.length > 0 &&
                    <button type="button" className="grid-option" onClick={() => beginPlaneOperation(combineBodies[0]!.id, "mirror")}>Mirror body…</button>}
                  {!timelineMenu.atStart && combineBodies.length >= 2 &&
                    <button type="button" className="grid-option" onClick={() => beginCombine()}>
                      Combine…
                    </button>}
                </>
              ) : (
                menuFeature &&
                (timelineMenu.kind === "actions" ? (
                  <>
                    <div className="insert-menu-head">{menuFeature.name}</div>
                    {menuFeature.type === "datumAxis" && !menuFeature.suppressed && (
                      <button type="button" className="grid-option" onClick={() => {
                        activateFeature(menuFeature);
                        setModelTool("select");
                        setModelFilter(menuFeature.face ? "faces" : "edges");
                        setHistoryNotice(menuFeature.face ? "Pick a cylindrical face, then choose Replace axis face." : "Pick a straight model edge, then choose Replace axis edge.");
                      }}>{menuFeature.face ? "Reselect face…" : "Reselect edge…"}</button>
                    )}
                    {menuFeature.type === "extrude" && menuFeature.operation === "cut" && !menuFeature.suppressed && bodyOwners.has(menuFeature.id) && (
                      <><button type="button" className="grid-option" onClick={() =>
                        beginPattern(bodyOwners.get(menuFeature.id)!.id, true, menuFeature.id)}>Pattern this cut…</button>
                      <button type="button" className="grid-option" onClick={() =>
                        beginPlaneOperation(bodyOwners.get(menuFeature.id)!.id, "mirror", menuFeature.id)}>Mirror this cut…</button></>
                    )}
                    {menuFeature.type === "mirror" && menuFeature.cutFeatureId && !menuFeature.suppressed &&
                      findFeature(doc, menuFeature.cutFeatureId)?.type === "extrude" && (
                      <button type="button" className="grid-option" onClick={() =>
                        beginPattern(menuFeature.targetBodyId, true, menuFeature.id)}>Pattern this cut…</button>
                    )}
                    {menuFeature.type === "pattern" && menuFeature.cutFeatureId && !menuFeature.suppressed && (
                      <button type="button" className="grid-option" onClick={() =>
                        beginPlaneOperation(menuFeature.targetBodyId, "mirror", menuFeature.id)}>Mirror this cut pattern…</button>
                    )}
                    {menuFeature.type === "sketch" && !menuFeature.suppressed && (
                      <button type="button" className="grid-option" data-testid="change-sketch-support"
                        onClick={() => editSketchSupport(menuFeature)}>change support…</button>
                    )}
                    <button
                      type="button"
                      className="grid-option"
                      data-testid="feature-suppress"
                      onClick={() => {
                        handleToggleSuppress(menuFeature);
                        closeTimelineMenu();
                      }}
                    >
                      {menuFeature.suppressed ? "unsuppress" : "suppress"}
                    </button>
                    <button
                      type="button"
                      className="grid-option"
                      data-testid="feature-delete"
                      onClick={() => setTimelineMenu({ ...timelineMenu, kind: "delete" })}
                    >
                      delete…
                    </button>
                  </>
                ) : (
                  <>
                    <div className="insert-menu-head">Delete {menuFeature.name}?</div>
                    {removedSteps.length > 1 ? (
                      <>
                        <p>Also removes</p>
                        <ul>
                          {removedSteps
                            .filter((f) => f.id !== menuFeature.id)
                            .map((f) => (
                              <li key={f.id}>{f.name}</li>
                            ))}
                        </ul>
                      </>
                    ) : (
                      <p>Only this step will be removed.</p>
                    )}
                    <button
                      type="button"
                      className="grid-option"
                      data-testid="cancel-step-delete"
                      onClick={closeTimelineMenu}
                    >
                      cancel
                    </button>
                    <button
                      type="button"
                      className="grid-option"
                      data-testid="confirm-step-delete"
                      onClick={() => {
                        handleDeleteFeature(menuFeature);
                        setTimelineMenu(null);
                        timelineTrackRef.current?.focus({ preventScroll: true });
                      }}
                    >
                      Delete {removedSteps.length} {removedSteps.length === 1 ? "step" : "steps"}
                    </button>
                  </>
                ))
              )}
            </TimelinePanel>
          )}

          <div className="timeline-detail" data-testid="timeline-detail">
            {activeFeature && activeSupportLost && (
              <>
                <span className="detail-item">
                  <span className="detail-key">support</span>
                  <span className="detail-value">lost · cached frame</span>
                </span>
                <span className="detail-actions">
                  <button
                    className="text-action"
                    type="button"
                    onClick={reselectActiveSupport}
                    data-testid="reselect-support"
                  >
                    reselect
                  </button>
                  <button
                    className="text-action"
                    type="button"
                    onClick={goBack}
                    data-testid="revert-support"
                  >
                    revert
                  </button>
                </span>
              </>
            )}
            {otherStepMessages?.length ? (
              <span className="timeline-note is-error">{otherStepMessages.join(" · ")}</span>
            ) : null}
            {storageMessage && <span className="timeline-note is-error" title={storageMessage} role="alert">{storageMessage}</span>}
            {historyNotice ? <span className="timeline-note is-error">{historyNotice}</span> : null}
            <span
              className={`timeline-note${firstRebuildError ? " is-error" : ""}`}
              data-testid="rebuild-status"
              data-status={rebuildStatus}
              title={
                allDiagnostics.length > 0
                  ? allDiagnostics
                      .map(({ feature, diagnostic }) => `${feature}: ${diagnostic.message}`)
                      .join("\n")
                  : undefined
              }
            >
              {firstRebuildError?.diagnostic.code === "kernel-error"
                ? "Model rebuild failed"
                : firstRebuildError?.diagnostic.message ?? (autosaveFailed ? "" : needsSave && lastDurableDocument !== doc ? "Saving locally…" : "Autosaved locally")}
            </span>
          </div>
        </footer>
      </main>
    </div>
  );
}

interface SelectedEntity {
  id: string;
  kind: "line" | "circle" | "arc" | "point" | "reference" | "dimension";
  label: string;
  detail: string;
}

function describeSelection(
  sketch: Sketch,
  geometry: { points: Record<string, Vec2>; radii: Record<string, number> },
  ids: readonly string[],
): SelectedEntity[] {
  const result: SelectedEntity[] = [];
  for (const id of ids) {
    const dimension = sketch.constraints.find(
      (constraint) =>
        constraint.id === id &&
        (constraint.type === "distance" ||
          constraint.type === "pointLineDistance" ||
          constraint.type === "diameter" ||
          constraint.type === "angle"),
    );
    if (dimension) {
      result.push({
        id,
        kind: "dimension",
        label: constraintLabel(dimension.type),
        detail:
          "driving" in dimension && dimension.driving === false
            ? "reference dimension"
            : "driving dimension",
      });
      continue;
    }
    const referenceLine = sketch.references?.lines.find((line) => line.id === id);
    if (referenceLine) {
      result.push({
        id,
        kind: "reference",
        label:
          referenceLine.referenceLabel ??
          (referenceLine.id === "axis-x" ? "X axis" : "Y axis"),
        detail: referenceLine.projectionId
          ? "Projected reference · fixed"
          : "Fixed reference axis",
      });
      continue;
    }
    const referencePoint = sketch.references?.points.find((point) => point.id === id);
    if (referencePoint) {
      result.push({
        id,
        kind: "reference",
        label:
          referencePoint.referenceLabel ??
          (referencePoint.id === "origin" ? "Origin" : "Reference point"),
        detail: `${formatLength(referencePoint.x)}, ${formatLength(referencePoint.y)} mm · fixed${
          referencePoint.projectionId ? " · projected" : ""
        }`,
      });
      continue;
    }
    const referenceCircle = sketch.references?.circles?.find(
      (circle) => circle.id === id,
    );
    if (referenceCircle) {
      result.push({
        id,
        kind: "circle",
        label: referenceCircle.referenceLabel ?? "Projected circle",
        detail: `⌀ ${formatLength(referenceCircle.radius * 2)} mm · fixed · projected${
          referenceCircle.construction ? " · construction" : ""
        }`,
      });
      continue;
    }
    const curve = sketch.curves.find((candidate) => candidate.id === id);
    if (curve) {
      if (curve.type === "line") {
        const a = geometry.points[curve.a];
        const b = geometry.points[curve.b];
        result.push({
          id,
          kind: "line",
          label: "Line",
          detail: `${
            a && b ? `${formatLength(distance(a, b))} mm` : "—"
          }${curve.construction ? " · construction" : ""}`,
        });
      } else {
        const radius = curveRadius(curve, geometry.points, geometry.radii);
        result.push({
          id,
          kind: curve.type === "arc" ? "arc" : "circle",
          label: curve.type === "arc" ? "Arc" : "Circle",
          detail:
            radius === null
              ? "—"
              : curve.type === "arc"
                ? `R ${formatLength(radius)} mm`
                : `⌀ ${formatLength(radius * 2)} mm`,
        });
      }
      continue;
    }

    const point = sketch.points.find((candidate) => candidate.id === id);
    // Fixed/construction points are reference geometry and are not selectable.
    if (!point || point.fixed || point.construction) continue;
    const position = geometry.points[id] ?? [point.x, point.y];
    result.push({
      id,
      kind: "point",
      label: "Point",
      detail: `${formatLength(position[0])}, ${formatLength(position[1])} mm`,
    });
  }
  // PICKS.md P11: selected geometry rows use `Kind N`; reference identities
  // (Origin, X axis, projected labels) and dimensions keep their names.
  const ordinals = new Map<string, number>();
  for (const item of result) {
    if (
      item.kind === "reference" || item.kind === "dimension"
    ) {
      continue;
    }
    const next = (ordinals.get(item.kind) ?? 0) + 1;
    ordinals.set(item.kind, next);
    item.label = `${item.label} ${next}`;
  }
  return result;
}

function selectionFilterNote(value: string): string {
  return value === "all"
    ? "Everything can be picked"
    : `Only ${value} can be picked`;
}

/**
 * The contextual row under the tool line. One option is on at a time; the row
 * only exists for tools that have options (select filters today, create
 * variants later). It is shared by sketch and model mode.
 */
function ToolOptionsRow({
  kicker,
  options,
  value,
  onChange,
  note,
  testPrefix,
  disabled = false,
}: {
  kicker: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  note: string;
  testPrefix: string;
  disabled?: boolean;
}) {
  return (
    <div className="tool-options" role="toolbar" aria-label="Tool options">
      {/* The current filter's consequence is a tooltip, not inline prose: it is
          self-evident from the enabled options and the hit feedback. */}
      <span className="tool-kicker" title={note}>
        {kicker}
      </span>
      {options.map((option) => (
        <button
          key={option}
          className={`tool-option${option === value ? " is-on" : ""}`}
          type="button"
          aria-pressed={option === value}
          disabled={disabled}
          title={
            disabled
              ? "The filter is fixed while this form is open"
              : undefined
          }
          onClick={() => onChange(option)}
          data-testid={`${testPrefix}-${option}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function ToolButton({
  label,
  shortcut,
  active,
  onClick,
  testId,
  disabled = false,
  title,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  onClick: () => void;
  testId: string;
  disabled?: boolean;
  title?: string;
}) {
  const labelText = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      className={`tool-button${active ? " is-active" : ""}`}
      type="button"
      title={title ?? labelText}
      aria-label={labelText}
      aria-pressed={active}
      disabled={disabled}
      // Pointer clicks should not leave focus on the toolbar (or on a timeline
      // step clicked earlier), so Enter keeps meaning "end the armed tool".
      onMouseDown={(event) => {
        event.preventDefault();
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body) active.blur();
      }}
      onClick={onClick}
      data-testid={testId}
    >
      <span className="tool-label">{label}</span>
      {shortcut ? <kbd className="tool-key">{shortcut}</kbd> : null}
    </button>
  );
}

function StatusBadge({
  label,
  state,
  title,
  testId,
}: {
  label: string;
  state: LoadState;
  title?: string;
  testId: string;
}) {
  return (
    <span className={`status-badge ${state}`} title={title} data-testid={testId}>
      <span className="dot" />
      <span className="status-label">{label}</span>
      <span className="status-state">
        {state === "loading" ? "loading" : state === "ready" ? "ready" : "error"}
      </span>
    </span>
  );
}

/** Trigger a browser download without leaving a blob URL behind. */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatInt(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function formatVolume(value: number): string {
  return value.toFixed(1);
}
