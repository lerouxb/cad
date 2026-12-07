import { projectLinkedCurve } from "../sketch/linkedCurve";
import { resolveHole } from "../features/hole";
import { patternParameterError } from "../doc/bodies";
import { expandLayouts } from "../sketch/layout";
import { bodyCreatorId, profileBodyId, supportBodySources } from "../doc/bodies";
import {
  datumAxisDependencies, isChamferFeature,
  isDatumPlaneFeature,
  isExtrudeFeature,
  isFilletFeature,
  isOffsetFaceFeature,
  isRevolveFeature,
  isShellFeature,
  isSketchFeature,
  type ChamferFeature,
  type DatumPlaneFeature,
  type Doc,
  type ExtrudeFeature,
  type EdgeBlendFeature,
  type Feature,
  type FilletFeature,
  type OffsetFaceFeature,
  type PlaneRef,
  axisDependencies,
  type RevolveAxis,
  type RevolveFeature,
  type ShellFeature,
  type SketchFeature,
} from "../doc/types";
import {
  angledPlaneFrame, threePointPlane,
  sketchToWorld,
  isDefaultSupport,
  midplaneFrame,
  offsetFrame,
  supportFrame,
} from "../doc/support";
import { faceRefKey } from "../doc/datum";
import type { PlaneFrame } from "../types";
import type { Sketch } from "../sketch/types";
import type { KernelFeature } from "../kernel/protocol";
import { extrudeOutputGroups, extrudeParams, selectExtrudeRegions } from "../features/extrude";
import { revolveParams, revolveProfileError } from "../features/revolve";
import { applySolution } from "../sketch/geometry";
import { regionsFromSketch } from "../sketch/loops";
import { solveSketch } from "../sketch/solver";
import { canonicalJson, stableHash } from "./hash";
import {
  RebuildCache,
  type ChamferRebuildOutput,
  type ExtrudeRebuildOutput,
  type FeatureResult,
  type FilletRebuildOutput,
  type OffsetFaceRebuildOutput,
  type RevolveRebuildOutput,
  type RebuildDeps,
  type RebuildDiagnostic,
  type RebuildInputs,
  type RebuildResult,
  type ShellRebuildOutput,
  type SketchRebuildOutput,
} from "./types";

export const defaultRebuildDeps: RebuildDeps = {
  solveSketch,
  regionsFromSketch,
  extrudeParams,
};

/**
 * Ordered, cached feature evaluation.
 *
 * This is the main-thread half of the M3 rebuild: sketches are solved and
 * profiled here, while the kernel still builds the final extrude in the
 * worker. Feature results carry status and diagnostics so a broken sketch or
 * stale region selection is visible in the history instead of disappearing.
 */
export function rebuildDocument(
  doc: Doc,
  inputs: RebuildInputs = {},
  deps: RebuildDeps = defaultRebuildDeps,
): RebuildResult {
  const cache = inputs.cache ?? new RebuildCache();
  const results: RebuildResult["features"] = [];
  const byId = new Map<string, FeatureResult>();
  const sketchById = new Map<string, SketchRebuildOutput>();
  // Support-loss changes are derived input, not document content. Fold them into
  // the root key so a cached successful result cannot mask a newly lost face.
  let upstreamKey = rootCacheKey(inputs.lostFaceRefs);
  let params: RebuildResult["params"] = null;
  let sketch: SketchRebuildOutput | null = null;

  let consumed: ReadonlySet<string> = new Set();
  for (const feature of doc.features) {
    const started = performance.now();
    // Only a successful worker boolean consumes geometry. Earlier sketches on
    // the same face remain valid when a later one loses its support.
    const lostBody = consumed.size > 0 && supportBodySources(feature).some(source => consumed.has(source));
    const hinge = feature.type === "datum" && feature.definition.kind === "angled" ? byId.get(feature.definition.axisId) : undefined;
    const pendingAxis = hinge?.output?.kind === "datumAxis" && !inputs.axesByBuildKey?.has(hinge.cacheKey);
    const cacheKey = featureCacheKey(feature, upstreamKey) + (lostBody ? "|consumed" : "") + (pendingAxis ? "|missing-axis" : "");
    const cached = cache.get(cacheKey);

    let result: FeatureResult;
    if (cached) {
      result = { ...cached, cached: true };
    } else if (feature.suppressed) {
      result = {
        featureId: feature.id,
        type: feature.type,
        name: feature.name,
        cacheKey,
        upstreamKey,
        cached: false,
        status: "skipped",
        output: null,
        diagnostics: [
          {
            severity: "info",
            code: "suppressed",
            message: "Suppressed in the history.",
          },
        ],
      };
      cache.set(cacheKey, result);
    } else {
      result = evaluateFeature(
        feature,
        { cacheKey, upstreamKey },
        byId,
        inputs,
        deps,
      );
      if (lostBody) result = { ...result, status: "error", diagnostics: [...result.diagnostics,
        { severity: "error", code: "support-lost", message: "The referenced body was consumed by an earlier operation. Restore the body or reselect the support." }] };
      cache.set(cacheKey, result);
    }
    const consumedHere = inputs.consumedAt?.get(cacheKey);
    if (consumedHere) consumed = consumedHere;

    results.push({ ...result, elapsedMs: performance.now() - started });
    byId.set(feature.id, result);
    upstreamKey = cacheKey;

    if (result.status === "ok" && result.output?.kind === "extrude") {
      params = result.output.params;
    }
    if (result.output?.kind === "sketch") {
      sketchById.set(feature.id, result.output);
      if (!sketch) sketch = result.output;
    }
  }

  return {
    generation: inputs.generation ?? 0,
    // A suppressed/skipped step is an intentional state, not a rebuild error;
    // the step that actually failed (if any) still makes this "error".
    status: results.every((result) => result.status !== "error") ? "ok" : "error",
    features: results,
    params,
    sketch,
    sketchById,
  };
}

interface Keys {
  cacheKey: string;
  upstreamKey: string;
}

export function rootCacheKey(lost?: ReadonlySet<string>): string {
  return lost?.size ? stableHash(`lost:${[...lost].sort().join(",")}`) : "root";
}

export function featureCacheKey(feature: Feature, upstreamKey: string): string {
  return stableHash(`${stableHash(canonicalJson(cacheContent(feature)))}|${upstreamKey}`);
}

/** Presentation-only fields must not invalidate the geometry cache. */
function cacheContent(feature: Feature): unknown {
  if (feature.type === "split" || feature.type === "pattern") {
    const { outputProperties: _properties, ...geometry } = feature;
    return geometry;
  }
  if (feature.type === "extrude" || feature.type === "revolve" || feature.type === "mirror" || feature.type === "stepImport" || feature.type === "move") {
    const { bodyHidden: _hidden, bodyName: _name, appearance: _appearance, ...geometry } = feature;
    if ("outputProperties" in geometry) {
      const { outputProperties: _outputs, ...shape } = geometry;
      return shape;
    }
    return geometry;
  }
  if ((feature.type !== "sketch" && feature.type !== "datumAxis" && feature.type !== "datumPoint" && !isDatumPlaneFeature(feature)) || feature.hidden === undefined) return feature;
  const { hidden: _hidden, ...rest } = feature;
  return rest;
}

function evaluateFeature(
  feature: Feature,
  keys: Keys,
  byId: Map<string, FeatureResult>,
  inputs: RebuildInputs,
  deps: RebuildDeps,
): FeatureResult {
  const base = {
    featureId: feature.id,
    type: feature.type,
    name: feature.name,
    ...keys,
    cached: false,
  } as const;

  try {
    if (isSketchFeature(feature)) {
      return evaluateSketch(feature, base, byId, inputs, deps);
    }
    if (isDatumPlaneFeature(feature)) {
      return evaluateDatumPlane(feature, base, byId, inputs);
    }
    if (feature.type === "datumPoint") {
      const source = byId.get(feature.sketchId);
      const sketch = source?.status === "ok" && source.output?.kind === "sketch" ? source.output : null;
      const point = sketch?.sketch.points.find(p => p.id === feature.pointId);
      if (!sketch || !point) return { ...base, status: "error", output: null, diagnostics: [{
        severity: "error", code: "missing-datum-point", message: sketch
          ? "The sketch point was removed. Select a replacement point."
          : "Restore the source sketch and its support, or select a replacement point.",
      }] };
      return { ...base, status: "ok", diagnostics: [], output: { kind: "datumPoint", position: sketchToWorld(sketch.frame, [point.x, point.y]) } };
    }
    if (feature.type === "datumAxis") {
      const { targetBodyId } = feature;
      const sources = datumAxisDependencies(feature);
      if (sources.some(id => byId.get(bodyCreatorId(id))?.status !== "ok"))
        return { ...base, status: "error", output: null, diagnostics: [{
          severity: "error", code: "missing-axis-source", message: "The axis source is unavailable. Restore it or choose a replacement axis source.",
        }] };
      return { ...base, status: "ok", diagnostics: [], output: { kind: "datumAxis", targetBodyId, ...(feature.face ? { face: feature.face } : { edge: feature.edge }) } };
    }
    if (feature.type === "hole") return { ...base, status: "ok", diagnostics: [], output: resolveHole(feature, byId) };
    if (feature.type === "stepImport") return { ...base, status: "ok", diagnostics: [], output: { kind: "stepImport", source: feature.source, partKey: feature.partKey, partKeys: feature.parts?.map(p => p.key) } };
    if (feature.type === "split" || feature.type === "mirror") {
      const plane = feature.plane;
      if (plane.kind === "face") return { ...base, status: "ok", diagnostics: [],
        output: { kind: "split", plane: { bodyId: plane.bodyId, ref: plane.ref }, targetBodyId: feature.targetBodyId } };
      const datum = plane.kind === "datum" ? byId.get(plane.featureId) : undefined;
      const frame = plane.kind === "world" ? supportFrame(plane)
        : datum?.status === "ok" && datum.output?.kind === "datum" ? datum.output.frame : undefined;
      if (!frame) return { ...base, status: "error", output: null, diagnostics: [{
        severity: "error", code: `lost-${feature.type}-plane`, message: `The ${feature.type === "split" ? "splitting" : "mirror"} plane is unavailable. Restore it or choose another plane.`,
      }] };
      return { ...base, status: "ok", diagnostics: [], output: feature.type === "split"
        ? { kind: "split", plane: { frame }, targetBodyId: feature.targetBodyId }
        : { kind: "mirror", frame, targetBodyId: feature.targetBodyId, cutFeatureId: feature.cutFeatureId } };
    }
    if (feature.type === "pattern") {
      const { targetBodyId, axis, pitch, count } = feature;
      const message = patternParameterError(feature);
      if (message) return { ...base, status: "error", output: null, diagnostics: [{
        severity: "error", code: "invalid-body-pattern", message,
      }] };
      return { ...base, status: "ok", diagnostics: [], output: { kind: "pattern", targetBodyId, axis, pitch, count, cutFeatureId: feature.cutFeatureId, includeOriginalCut: feature.includeOriginalCut, skippedInstances: feature.skippedInstances, circular: feature.circular, secondDirection: feature.secondDirection } };
    }
    if (feature.type === "seam") {
      const { targetBodyId, rim, mate, clearance } = feature;
      if (!mate) return { ...base, output: null, status: "error", diagnostics: [{ severity: "error", code: "missing-mate", message: "Pick the opposing rim on the mating body." }] };
      return { ...base, status: "ok", diagnostics: [], output: { kind: "seam", targetBodyId, rim, mate, clearance } };
    }
    if (feature.type === "combine") {
      const { targetBodyId, toolBodyId, operation, keepTool } = feature;
      return { ...base, status: "ok", diagnostics: [],
        output: { kind: "combine", targetBodyId, toolBodyId, operation, keepTool } };
    }
    if (feature.type === "move") {
      return {...base, status:"ok", diagnostics:[], output:{kind:"move", targetBodyId:feature.targetBodyId, delta:feature.delta, ...(feature.alignment && { alignment: feature.alignment }), ...(feature.rotation && { rotation: feature.rotation }), ...(feature.copy && { copy: true })}};
    }
    if (isExtrudeFeature(feature)) {
      return evaluateExtrude(feature, base, byId, deps);
    }
    if (isRevolveFeature(feature)) {
      return evaluateRevolve(feature, base, byId);
    }
    if (isFilletFeature(feature)) {
      return evaluateFillet(feature, base, byId);
    }
    if (isChamferFeature(feature)) {
      return evaluateChamfer(feature, base, byId);
    }
    if (isShellFeature(feature)) {
      return evaluateShell(feature, base, byId);
    }
    if (isOffsetFaceFeature(feature)) {
      return evaluateOffsetFace(feature, base, byId);
    }
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "unknown-feature",
          message: `Unknown feature type "${(feature as Feature).type}".`,
        },
      ],
    };
  } catch (error) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "feature-exception",
          message: error instanceof Error ? error.message : String(error),
        },
      ],
    };
  }
}

function evaluateSketch(
  feature: SketchFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
  inputs: RebuildInputs,
  deps: RebuildDeps,
): FeatureResult {
  const lostVertex = feature.projections?.find(projection => projection.kind === "vertex" && projection.stale);
  if (lostVertex) return { ...base, status: "error", output: null, diagnostics: [{
    severity: "error", code: "lost-projected-vertex", message: "Projected vertex lost. Open Project to reselect its two edges.",
  }] };
  let input = feature.sketch;
  for (const link of feature.curveLinks ?? []) {
    const source = byId.get(link.sketchId);
    const projected = source?.status === "ok" && source.output?.kind === "sketch" &&
      projectLinkedCurve(input, resolveSupportFrame(feature.support, byId), source.output.sketch,
        source.output.frame ?? supportFrame({ kind: "world", plane: "XY" }), link);
    if (!projected) return { ...base, status: "error", output: null, diagnostics: [{
      severity: "error", code: "lost-sketch-projection",
      message: `Cannot project ${link.label}. Open Project to reselect a curve on a parallel sketch.`,
    }] };
    input = projected;
  }
  const outcome = input === feature.sketch
    ? inputs.sketchOutcomes?.get(feature.id) ?? deps.solveSketch(input) : deps.solveSketch(input);

  if (!outcome.ok) {
    const diagnostics: RebuildDiagnostic[] = [
      {
        severity: "error",
        code: `solve-${outcome.status}`,
        message: outcome.message ?? `Sketch failed to solve (${outcome.status}).`,
      },
    ];
    if (outcome.conflicting.length > 0) {
      diagnostics.push({
        severity: "warning",
        code: "solve-conflicting",
        message: `Unsatisfied constraints: ${outcome.conflicting.join(", ")}.`,
      });
    }
    return { ...base, status: "error", output: null, diagnostics };
  }

  const source = applySolution(input, outcome);
  const expanded = expandLayouts(source);
  const {error} = expanded;
  if (error) return { ...base, status: "error", output: null, diagnostics: [{severity:"error", code:"sketch-layout", message:error}] };
  const regions = deps.regionsFromSketch(source, expanded);
  const diagnostics: RebuildDiagnostic[] = [];

  if (outcome.status === "redundant") {
    diagnostics.push({
      severity: "warning",
      code: "solve-redundant",
      message: "The sketch has redundant constraints.",
    });
  }
  if (outcome.conflicting.length > 0) {
    diagnostics.push({
      severity: "warning",
      code: "solve-conflicting",
      message: `Unsatisfied constraints: ${outcome.conflicting.join(", ")}.`,
    });
  }
  if (regions.length === 0) {
    diagnostics.push({
      severity: "warning",
      code: "empty-profile",
      message: "The sketch has no closed profile.",
    });
  }

  let supportLost =
    feature.support.kind === "face" &&
    (inputs.lostFaceRefs?.has(faceRefKey(feature.support.ref)) ?? false);
  const frame = isDefaultSupport(feature.support)
    ? undefined
    : resolveSupportFrame(feature.support, byId, () => {
        supportLost = true;
      });
  const output: SketchRebuildOutput = {
    kind: "sketch",
    sketch: source,
    regions,
    ...(frame ? { frame } : {}),
    dof: outcome.dof,
    solveStatus: outcome.status,
    conflicting: outcome.conflicting,
    ...(outcome.message ? { message: outcome.message } : {}),
  };
  if (supportLost) {
    diagnostics.push({
      severity: "error",
      code: "support-lost",
      message: "Support lost; using the cached frame. Reselect the support, open the sketch, or revert.",
    });
    return { ...base, status: "error", output, diagnostics };
  }
  return { ...base, status: "ok", output, diagnostics };
}

/** Resolve a support frame through earlier feature results. */
function resolveSupportFrame(
  ref: PlaneRef,
  byId: Map<string, FeatureResult>,
  onLost?: () => void,
): PlaneFrame {
  if (ref.kind === "profile") {
    const source = byId.get(ref.featureId);
    if (source?.status === "ok" && source.output?.kind === "sketch" &&
        source.output.regions.some(region => region.id === ref.regionId)) {
      return source.output.frame ?? supportFrame({ kind: "world", plane: "XY" });
    }
    onLost?.();
    return ref.frame;
  }
  if (ref.kind !== "datum") return supportFrame(ref);
  const result = byId.get(ref.featureId);
  if (result?.status === "ok" && result.output?.kind === "datum") {
    return result.output.frame;
  }
  onLost?.();
  return ref.frame;
}

function evaluateDatumPlane(
  feature: DatumPlaneFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
  inputs: RebuildInputs,
): FeatureResult {
  const definition = feature.definition;
  let lost = false;
  const resolve = (ref: PlaneRef): PlaneFrame => {
    if (
      ref.kind === "face" &&
      inputs.lostFaceRefs?.has(faceRefKey(ref.ref))
    ) {
      lost = true;
    }
    return resolveSupportFrame(ref, byId, () => {
      lost = true;
    });
  };

  if (definition.kind === "offset") {
    if (!Number.isFinite(definition.distance)) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "invalid-offset",
            message: "Datum plane offset must be a finite number.",
          },
        ],
      };
    }
    const frame = offsetFrame(resolve(definition.base), definition.distance);
    if (lost) {
      return {
        ...base,
        status: "error",
        output: { kind: "datum", frame: feature.frame },
        diagnostics: [
          {
            severity: "error",
            code: "support-lost",
            message: "The datum plane base could not be resolved; using its cached frame.",
          },
        ],
      };
    }
    return {
      ...base,
      status: "ok",
      output: { kind: "datum", frame },
      diagnostics: [],
    };
  }

  if (definition.kind === "threePoints") {
    const points = definition.pointIds.map(id => {
      const point = byId.get(id)?.output;
      return point?.kind === "datumPoint" ? point.position : undefined;
    });
    const { frame, error } = threePointPlane(points);
    if (!frame) return { ...base, status: "error", output: { kind: "datum", frame: feature.frame },
      diagnostics: [{ severity: "error", code: "invalid-datum-points", message: error }] };
    return { ...base, status: "ok", output: { kind: "datum", frame }, diagnostics: [] };
  }
  if (definition.kind === "angled") {
    const axis = byId.get(definition.axisId);
    const endpoints = axis?.output?.kind === "datumAxis" && inputs.axesByBuildKey?.get(axis.cacheKey);
    const frame = endpoints && angledPlaneFrame(resolve(definition.base), endpoints, definition.angle);
    if (!frame || lost) return { ...base, status: "error", output: { kind: "datum", frame: feature.frame }, diagnostics: [{
      severity: "error", code: "support-lost", message: !endpoints ? "Restore the hinge axis or choose another." :
        lost ? "The starting plane is unavailable." : "Choose a hinge parallel to the starting plane.",
    }] };
    return { ...base, status: "ok", output: { kind: "datum", frame }, diagnostics: [] };
  }
  const a = resolve(definition.a);
  const b = resolve(definition.b);
  if (lost) {
    return {
      ...base,
      status: "error",
      output: { kind: "datum", frame: feature.frame },
      diagnostics: [
        {
          severity: "error",
          code: "support-lost",
          message: "A datum plane base could not be resolved; using its cached frame.",
        },
      ],
    };
  }
  const frame = midplaneFrame(a, b);
  if (!frame) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "midplane-not-parallel",
          message: "A midplane needs two parallel supports.",
        },
      ],
    };
  }
  return {
    ...base,
    status: "ok",
    output: { kind: "datum", frame },
    diagnostics: [],
  };
}

function evaluateExtrude(
  feature: ExtrudeFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
  deps: RebuildDeps,
): FeatureResult {
  const source = byId.get(feature.sketchId);
  if (!source) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "missing-sketch",
          message: `Sketch "${feature.sketchId}" does not exist earlier in the history.`,
        },
      ],
    };
  }
  if (source.status !== "ok" || source.output?.kind !== "sketch") {
    return {
      ...base,
      status: "skipped",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "upstream-error",
          message: `Skipped because ${source.name} could not be evaluated.`,
        },
      ],
    };
  }
  if (feature.end === "throughAll" && feature.operation !== "cut") {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "through-all-needs-cut",
          message: "Through-all is only available for a cut extrude.",
        },
      ],
    };
  }
  if (
    feature.end !== "throughAll" &&
    (!Number.isFinite(feature.height) || feature.height <= 0)
  ) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "invalid-height",
          message: "Extrude height must be greater than zero.",
        },
      ],
    };
  }

  if (feature.reverseHeight !== undefined && (!Number.isFinite(feature.reverseHeight) || feature.reverseHeight <= 0)) {
    return { ...base, status: "error", output: null, diagnostics: [{
      severity: "error", code: "invalid-reverse-height", message: "Side 2 distance must be greater than zero.",
    }] };
  }
  const selection = selectExtrudeRegions(source.output.regions, feature.regions);
  if (selection.regions.length === 0 || (feature.primaryRegion && selection.auto && selection.stale)) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "no-region",
          message: "No closed profile region is available to extrude.",
        },
      ],
    };
  }

  const diagnostics: RebuildDiagnostic[] = [];
  if (selection.stale) {
    diagnostics.push({
      severity: "warning",
      code: "stale-regions",
      message: selection.auto
        ? "The stored region selection no longer exists; using the largest material region."
        : "Some stored region ids no longer exist and were ignored.",
    });
  }

  const resolveLimit = (ref: ExtrudeFeature["limit"]): ExtrudeRebuildOutput["limit"] => {
    if (!ref || ref.kind === "face") return ref;
    const datum = byId.get(ref.featureId);
    if (datum?.status === "ok" && datum.output?.kind === "datum") return { frame: datum.output.frame };
  };
  const startLimit = feature.end !== "throughAll" ? resolveLimit(feature.startLimit) : undefined;
  const limit = feature.end === "toPlane" ? resolveLimit(feature.limit) : undefined;
  const missingStart = feature.end !== "throughAll" && feature.startLimit && !startLimit;
  if (missingStart || (feature.end === "toPlane" && !limit)) {
    const row = missingStart ? "start" : "end";
    return { ...base, status: "error", output: null, diagnostics: [{
      severity: "error", code: `missing-extrude-${row}`, message: `Choose an earlier datum or pick a parallel planar face for the extrude ${row}.`,
    }] };
  }
  const output: ExtrudeRebuildOutput = {
    kind: "extrude",
    ...(feature.operation === "new" && feature.primaryRegion && {
      outputs: extrudeOutputGroups(selection.regions).map(regions => ({
        id: profileBodyId(feature.id, feature.primaryRegion!, regions.map(i => selection.ids[i]!)),
        regions,
      })),
    }),
    ...(startLimit && { startLimit }),
    ...(limit && { limit, endOffset: feature.endOffset }),
    params: deps.extrudeParams(selection.regions, feature.height, {
      startOffset: feature.startOffset,
      reverseHeight: feature.reverseHeight,
      symmetric: feature.symmetric,
      end: feature.end === "toPlane" ? "blind" : feature.end,
      frame: source.output.frame,
    }),
    sketchId: feature.sketchId,
    regionIds: selection.ids,
    auto: selection.auto,
    operation: feature.operation,
    ...(feature.targetBodyId ? {targetBodyId: feature.targetBodyId} : {}),
    symmetric: feature.symmetric,
    end: feature.end,
  };
  return { ...base, status: "ok", output, diagnostics };
}

function evaluateRevolve(
  feature: RevolveFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
): FeatureResult {
  const source = byId.get(feature.sketchId);
  if (!source) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "missing-sketch",
          message: `Sketch "${feature.sketchId}" does not exist earlier in the history.`,
        },
      ],
    };
  }
  if (source.status !== "ok" || source.output?.kind !== "sketch") {
    return {
      ...base,
      status: "skipped",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "upstream-error",
          message: `Skipped because ${source.name} could not be evaluated.`,
        },
      ],
    };
  }
  if (
    !Number.isFinite(feature.angle) ||
    feature.angle < 1 ||
    feature.angle > 360
  ) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "invalid-angle",
          message: "Revolve angle must be between 1° and 360°.",
        },
      ],
    };
  }
  if (feature.operation === "cut") {
    const hasBody = [...byId.values()].some(
      (result) =>
        result.status === "ok" &&
        result.output &&
        result.output.kind !== "sketch" &&
        result.output.kind !== "datumPoint" && result.output.kind !== "datum" && result.output.kind !== "datumAxis",
    );
    if (!hasBody && !feature.targetBodyId) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "nothing-to-cut",
            message: "Nothing exists to cut.",
          },
        ],
      };
    }
  }

  if (axisDependencies(feature.axis).some(id => byId.get(bodyCreatorId(id))?.status !== "ok")) {
    return { ...base, status: "error", output: null, diagnostics: [{
      severity: "error", code: "missing-axis", message: "The revolve axis source is unavailable. Restore it or re-pick the axis.",
    }] };
  }
  const axis = feature.axis.kind === "edge" || feature.axis.kind === "datum" ? feature.axis
    : resolveRevolveAxis(expandLayouts(source.output.sketch).sketch, feature.axis);
  if (!axis) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "missing-axis",
          message:
            feature.axis.kind === "line"
              ? "The revolve axis line no longer exists in the sketch."
              : "The revolve axis is not available.",
        },
      ],
    };
  }
  if ("lengthSq" in axis && axis.lengthSq < 1e-12) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "degenerate-axis",
          message: "The revolve axis has no length.",
        },
      ],
    };
  }

  const selection = selectExtrudeRegions(source.output.regions, feature.regions);
  if (selection.regions.length === 0) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "no-region",
          message: "No closed profile region is available to revolve.",
        },
      ],
    };
  }
  const profileError = "at" in axis && revolveProfileError(selection.regions, axis);
  if (profileError) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "profile-crosses-axis",
          message: profileError,
        },
      ],
    };
  }

  const diagnostics: RebuildDiagnostic[] = [];
  if (selection.stale) {
    diagnostics.push({
      severity: "warning",
      code: "stale-regions",
      message: selection.auto
        ? "The stored region selection no longer exists; using the largest material region."
        : "Some stored region ids no longer exist and were ignored.",
    });
  }
  const output: RevolveRebuildOutput = {
    kind: "revolve",
    params: revolveParams(
      selection.regions,
      "at" in axis ? { at: axis.at, direction: axis.direction } : axis,
      feature.angle,
      feature.direction,
      source.output.frame,
    ),
    sketchId: feature.sketchId,
    regionIds: selection.ids,
    auto: selection.auto,
    operation: feature.operation,
    ...(feature.targetBodyId ? {targetBodyId: feature.targetBodyId} : {}),
    angle: feature.angle,
    direction: feature.direction,
    axis: feature.axis,
  };
  return { ...base, status: "ok", output, diagnostics };
}

interface ResolvedRevolveAxis {
  at: [number, number];
  direction: [number, number];
  lengthSq: number;
}

function resolveRevolveAxis(
  sketch: Sketch,
  axis: Exclude<RevolveAxis, { kind: "edge" | "datum" }>,
): ResolvedRevolveAxis | null {
  if (axis.kind === "reference") {
    return {
      at: [0, 0],
      direction: axis.axis === "x" ? [1, 0] : [0, 1],
      lengthSq: 1,
    };
  }
  const curve = sketch.curves.find(
    (candidate) =>
      candidate.id === axis.curveId &&
      candidate.type === "line",
  );
  if (!curve || curve.type !== "line") return null;
  const a = sketch.points.find((point) => point.id === curve.a);
  const b = sketch.points.find((point) => point.id === curve.b);
  if (!a || !b) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    at: [a.x, a.y],
    direction: [dx, dy],
    lengthSq: dx * dx + dy * dy,
  };
}

function evaluateFillet(
  feature: FilletFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
): FeatureResult {
  return evaluateEdgeBlend(feature, "fillet", feature.radius, base, byId);
}

function evaluateChamfer(
  feature: ChamferFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
): FeatureResult {
  return evaluateEdgeBlend(feature, "chamfer", feature.distance, base, byId);
}

const solidKinds = new Set(["hole", "extrude", "revolve", "fillet", "chamfer", "shell", "offsetFace", "move", "seam", "combine", "split", "pattern", "mirror", "stepImport"]);

function evaluateEdgeBlend(
  feature: EdgeBlendFeature,
  kind: "fillet" | "chamfer",
  size: number,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
): FeatureResult {
  const label = kind === "fillet" ? "Fillet radius" : "Chamfer distance";
  if (!Number.isFinite(size) || size <= 0) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: kind === "fillet" ? "invalid-radius" : "invalid-distance",
          message: `${label} must be greater than zero.`,
        },
      ],
    };
  }
  if (feature.edges.length === 0) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "no-edges",
          message: `Select at least one edge to ${kind}.`,
        },
      ],
    };
  }

  // An edge blend consumes the current body. There is no separate document
  // dependency for the body, so check the evaluated prefix instead.
  const hasBody = [...byId.values()].some(
    result => result.status === "ok" && result.output && solidKinds.has(result.output.kind),
  );
  if (!hasBody) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: `nothing-to-${kind}`,
          message: `Nothing exists to ${kind}.`,
        },
      ],
    };
  }

  const sources = new Set<string>();
  for (const edge of feature.edges) {
    for (const face of edge.faces) sources.add(face.source);
  }
  for (const sourceId of sources) {
    const source = byId.get(bodyCreatorId(sourceId));
    if (!source) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "missing-edge-source",
            message: `The edge's source "${sourceId}" does not exist earlier in the history.`,
          },
        ],
      };
    }
    if (source.status !== "ok") {
      return {
        ...base,
        status: "skipped",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "upstream-error",
            message: `Skipped because ${source.name} could not be evaluated.`,
          },
        ],
      };
    }
    if (!source.output || !solidKinds.has(source.output.kind)) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "invalid-edge-source",
            message: `The edge's source "${source.name}" is not a solid feature.`,
          },
        ],
      };
    }
  }

  const output: FilletRebuildOutput | ChamferRebuildOutput =
    kind === "fillet"
      ? { kind: "fillet", edges: feature.edges, radius: size }
      : { kind: "chamfer", edges: feature.edges, distance: size };
  return { ...base, status: "ok", output, diagnostics: [] };
}

function evaluateOffsetFace(
  feature: OffsetFaceFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
): FeatureResult {
  if (!Number.isFinite(feature.distance) || feature.distance === 0) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "invalid-distance",
          message: "Offset distance must be greater than zero.",
        },
      ],
    };
  }
  if (feature.faces.length === 0) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "no-faces",
          message: "Select at least one face to offset.",
        },
      ],
    };
  }

  const hasBody = [...byId.values()].some(
    (result) => result.status === "ok" && result.output && solidKinds.has(result.output.kind),
  );
  if (!hasBody) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "nothing-to-offset",
          message: "Nothing exists to offset.",
        },
      ],
    };
  }

  for (const face of feature.faces) {
    const source = byId.get(bodyCreatorId(face.source));
    if (!source) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "missing-face-source",
            message: `The face's source "${face.source}" does not exist earlier in the history.`,
          },
        ],
      };
    }
    if (source.status !== "ok") {
      return {
        ...base,
        status: "skipped",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "upstream-error",
            message: `Skipped because ${source.name} could not be evaluated.`,
          },
        ],
      };
    }
    if (!source.output || !solidKinds.has(source.output.kind)) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "invalid-face-source",
            message: `The face's source "${source.name}" is not a solid feature.`,
          },
        ],
      };
    }
  }

  const output: OffsetFaceRebuildOutput = {
    kind: "offsetFace",
    faces: feature.faces,
    distance: feature.distance,
  };
  return { ...base, status: "ok", output, diagnostics: [] };
}

function evaluateShell(
  feature: ShellFeature,
  base: Omit<FeatureResult, "status" | "output" | "diagnostics">,
  byId: Map<string, FeatureResult>,
): FeatureResult {
  if (!Number.isFinite(feature.thickness) || feature.thickness <= 0) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "invalid-thickness",
          message: "Shell thickness must be greater than zero.",
        },
      ],
    };
  }
  if (!feature.targetBodyId && feature.faces.length === 0) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "no-open-faces",
          message: "Select at least one face to open.",
        },
      ],
    };
  }

  const hasBody = [...byId.values()].some(result =>
    result.status === "ok" && result.output && solidKinds.has(result.output.kind));
  if (!hasBody) {
    return {
      ...base,
      status: "error",
      output: null,
      diagnostics: [
        {
          severity: "error",
          code: "nothing-to-shell",
          message: "Nothing exists to shell.",
        },
      ],
    };
  }

  for (const face of feature.faces) {
    const source = byId.get(bodyCreatorId(face.source));
    if (!source) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "missing-face-source",
            message: `The face's source "${face.source}" does not exist earlier in the history.`,
          },
        ],
      };
    }
    if (source.status !== "ok") {
      return {
        ...base,
        status: "skipped",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "upstream-error",
            message: `Skipped because ${source.name} could not be evaluated.`,
          },
        ],
      };
    }
    if (!source.output || !solidKinds.has(source.output.kind)) {
      return {
        ...base,
        status: "error",
        output: null,
        diagnostics: [
          {
            severity: "error",
            code: "invalid-face-source",
            message: `The face's source "${source.name}" is not a solid feature.`,
          },
        ],
      };
    }
  }

  const output: ShellRebuildOutput = {
    kind: "shell",
    ...(feature.targetBodyId && { targetBodyId: feature.targetBodyId }),
    faces: feature.faces,
    thickness: feature.thickness,
  };
  return { ...base, status: "ok", output, diagnostics: [] };
}

/**
 * The successful solid features, in history order, in the shape the kernel
 * worker consumes. Main-thread failures are kept out of this list; their
 * statuses/diagnostics stay in the RebuildResult for the history UI.
 */
export function extractKernelFeatures(result: RebuildResult): KernelFeature[] {
  return result.features.flatMap((feature): KernelFeature[] => {
    if (feature.status !== "ok" || !feature.output) return [];
    if (feature.output.kind === "datumAxis" || feature.output.kind === "hole" || feature.output.kind === "stepImport" || feature.output.kind === "mirror" || feature.output.kind === "pattern" || feature.output.kind === "move" || feature.output.kind === "seam" || feature.output.kind === "combine" || feature.output.kind === "split") {
      return [{...feature.output, featureId:feature.featureId, cacheKey:feature.cacheKey}];
    }
    if (feature.output.kind === "extrude") {
      return [
        {
          kind: "extrude",
          ...(feature.output.startLimit && { startLimit: feature.output.startLimit }),
          ...(feature.output.limit && { limit: feature.output.limit, endOffset: feature.output.endOffset }),
          ...(feature.output.outputs && { outputs: feature.output.outputs }),
          featureId: feature.featureId,
          cacheKey: feature.cacheKey,
          params: feature.output.params,
          operation: feature.output.operation,
          ...(feature.output.targetBodyId ? {targetBodyId: feature.output.targetBodyId} : {}),
        },
      ];
    }
    if (feature.output.kind === "revolve") {
      return [
        {
          kind: "revolve",
          featureId: feature.featureId,
          cacheKey: feature.cacheKey,
          params: feature.output.params,
          operation: feature.output.operation,
          ...(feature.output.targetBodyId ? {targetBodyId: feature.output.targetBodyId} : {}),
        },
      ];
    }
    if (feature.output.kind === "fillet") {
      return [
        {
          kind: "fillet",
          featureId: feature.featureId,
          cacheKey: feature.cacheKey,
          edges: feature.output.edges,
          radius: feature.output.radius,
        },
      ];
    }
    if (feature.output.kind === "chamfer") {
      return [
        {
          kind: "chamfer",
          featureId: feature.featureId,
          cacheKey: feature.cacheKey,
          edges: feature.output.edges,
          distance: feature.output.distance,
        },
      ];
    }
    if (feature.output.kind === "shell") {
      return [
        {
          kind: "shell",
          ...(feature.output.targetBodyId && { targetBodyId: feature.output.targetBodyId }),
          featureId: feature.featureId,
          cacheKey: feature.cacheKey,
          faces: feature.output.faces,
          thickness: feature.output.thickness,
        },
      ];
    }
    if (feature.output.kind === "offsetFace") {
      return [
        {
          kind: "offsetFace",
          featureId: feature.featureId,
          cacheKey: feature.cacheKey,
          faces: feature.output.faces,
          distance: feature.output.distance,
        },
      ];
    }
    return [];
  });
}
