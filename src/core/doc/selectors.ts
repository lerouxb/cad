import type { SeamFeature, HoleFeature, BodyPatternFeature, MirrorBodyFeature, SplitBodyFeature } from "./types";
import { bodyCreatorId } from "./bodies";
import { insertIntoGroup, moveGroupedStep } from "./groups";
import type { PlaneFrame } from "../types";
import type { EdgeRef, TopoRef } from "../kernel/protocol";
import { emptySketch } from "../sketch/create";
import type { Sketch } from "../sketch/types";
import {
  createChamferFeature,
  createDatumPlaneFeature,
  createExtrudeFeature,
  createFilletFeature,
  createOffsetFaceFeature,
  createRevolveFeature,
  createShellFeature,
  createSketchFeature,
} from "./create";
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
  type ChamferFeature,
  datumPlaneRefs, mapDatumPlaneRefs,
  datumAxisDependencies, type DatumPlaneDefinition,
  type DatumPlaneFeature,
  type Doc,
  type EdgeBlendFeature,
  type ExtrudeFeature,
  type ExtrudeOperation,
  type FaceProjection,
  type Feature,
  type FilletFeature,
  type MoveBodyFeature,
  type CombineFeature,
  type OffsetFaceFeature,
  type PlaneRef,
  axisDependencies,
  type RevolveAxis,
  type RevolveFeature,
  type ShellFeature,
  type SketchFeature,
} from "./types";

// Shared so a document without a sketch does not hand React a new object on
// every render. Sketches are treated as immutable throughout the app.
const EMPTY_SKETCH = emptySketch();

export function sketchFeatures(doc: Doc): SketchFeature[] {
  return doc.features.filter(isSketchFeature);
}

export function extrudeFeatures(doc: Doc): ExtrudeFeature[] {
  return doc.features.filter(isExtrudeFeature);
}

export function datumPlaneFeatures(doc: Doc): DatumPlaneFeature[] {
  return doc.features.filter(isDatumPlaneFeature);
}

export function filletFeatures(doc: Doc): FilletFeature[] {
  return doc.features.filter(isFilletFeature);
}

export function chamferFeatures(doc: Doc): ChamferFeature[] {
  return doc.features.filter(isChamferFeature);
}

export function edgeBlendFeatures(doc: Doc): EdgeBlendFeature[] {
  return doc.features.filter(isEdgeBlendFeature);
}

export function primarySketchFeature(doc: Doc): SketchFeature | null {
  return doc.features.find(isSketchFeature) ?? null;
}

export function primaryExtrudeFeature(doc: Doc): ExtrudeFeature | null {
  return doc.features.find(isExtrudeFeature) ?? null;
}

export function primarySketch(doc: Doc): Sketch {
  return primarySketchFeature(doc)?.sketch ?? EMPTY_SKETCH;
}

export function findFeature(doc: Doc, featureId: string): Feature | null {
  return doc.features.find((feature) => feature.id === featureId) ?? null;
}

export function sketchFeatureById(
  doc: Doc,
  featureId: string,
): SketchFeature | null {
  const feature = findFeature(doc, featureId);
  return feature && isSketchFeature(feature) ? feature : null;
}

export function extrudeFeatureById(
  doc: Doc,
  featureId: string,
): ExtrudeFeature | null {
  const feature = findFeature(doc, featureId);
  return feature && isExtrudeFeature(feature) ? feature : null;
}

/** The first extrude that consumes this sketch, in history order. */
export function extrudesForSketch(
  doc: Doc,
  sketchId: string,
): ExtrudeFeature[] {
  return doc.features.filter(
    (feature): feature is ExtrudeFeature =>
      isExtrudeFeature(feature) && feature.sketchId === sketchId,
  );
}

export function extrudeForSketch(
  doc: Doc,
  sketchId: string,
): ExtrudeFeature | null {
  return extrudesForSketch(doc, sketchId)[0] ?? null;
}

export function updateSketchFeature(
  doc: Doc,
  featureId: string,
  sketch: Sketch,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isSketchFeature(feature) && feature.sketch !== sketch
      ? { ...feature, sketch }
      : feature,
  );
}

/** Update one extrude by id; the updater must return the same object for a no-op. */
export function updateDatumPlaneFeature(
  doc: Doc,
  featureId: string,
  update: (feature: DatumPlaneFeature) => DatumPlaneFeature,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isDatumPlaneFeature(feature) ? update(feature) : feature,
  );
}

export function updateExtrudeFeature(
  doc: Doc,
  featureId: string,
  update: (feature: ExtrudeFeature) => ExtrudeFeature,
): Doc {
  return updateFeature(doc, featureId, feature => {
    if (!isExtrudeFeature(feature)) return feature;
    const next = update(feature);
    if (!next.primaryRegion && next.operation === "new" && next.regions.length > 1 &&
        (!next.regions.every(id => feature.regions.includes(id)) || next.regions.length !== feature.regions.length || feature.operation !== "new")) {
      return { ...next, primaryRegion: feature.regions[0] ?? next.regions[0]! };
    }
    return next;
  });
}

export function updateFilletFeature(
  doc: Doc,
  featureId: string,
  update: (feature: FilletFeature) => FilletFeature,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isFilletFeature(feature) ? update(feature) : feature,
  );
}

export function updateShellFeature(
  doc: Doc,
  featureId: string,
  update: (feature: ShellFeature) => ShellFeature,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isShellFeature(feature) ? update(feature) : feature,
  );
}

export function updateRevolveFeature(
  doc: Doc,
  featureId: string,
  update: (feature: RevolveFeature) => RevolveFeature,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isRevolveFeature(feature) ? update(feature) : feature,
  );
}

export function updateOffsetFaceFeature(
  doc: Doc,
  featureId: string,
  update: (feature: OffsetFaceFeature) => OffsetFaceFeature,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isOffsetFaceFeature(feature) ? update(feature) : feature,
  );
}

export function updateChamferFeature(
  doc: Doc,
  featureId: string,
  update: (feature: ChamferFeature) => ChamferFeature,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isChamferFeature(feature) ? update(feature) : feature,
  );
}

/** Update either edge blend, preserving its concrete type. */
export function updateEdgeBlendFeature(
  doc: Doc,
  featureId: string,
  update: (feature: EdgeBlendFeature) => EdgeBlendFeature,
): Doc {
  return updateFeature(doc, featureId, (feature) =>
    isEdgeBlendFeature(feature) ? update(feature) : feature,
  );
}

export function updatePrimarySketch(doc: Doc, sketch: Sketch): Doc {
  const id = primarySketchFeature(doc)?.id;
  if (!id) {
    return {
      ...doc,
      features: [...doc.features, createSketchFeature(sketch)],
    };
  }
  return updateSketchFeature(doc, id, sketch);
}

export function updateExtrudeHeight(doc: Doc, height: number): Doc {
  const id = primaryExtrudeFeature(doc)?.id;
  if (!id) return doc;
  return updateExtrudeFeature(doc, id, (feature) =>
    feature.height !== height ? { ...feature, height } : feature,
  );
}

export function updateExtrudeRegions(doc: Doc, regions: readonly string[]): Doc {
  const id = primaryExtrudeFeature(doc)?.id;
  if (!id) return doc;
  return updateExtrudeFeature(doc, id, (feature) => {
    const next = [...regions];
    if (
      next.length === feature.regions.length &&
      next.every((id, index) => id === feature.regions[index])
    ) {
      return feature;
    }
    return { ...feature, regions: next };
  });
}

/** `Sketch 2`, `Extrude 3`, `Plane 2`, `Fillet 2`, ... */
export function nextFeatureName(doc: Doc, type: Feature["type"]): string {
  const prefix =
    type === "datumPoint" ? "Point" : type === "datumAxis" ? "Axis" : type === "sketch"
      ? "Sketch"
      : type === "datum"
        ? "Plane"
        : type === "fillet"
          ? "Fillet"
          : type === "chamfer"
            ? "Chamfer"
            : type === "shell"
              ? "Shell"
              : type === "offset"
                ? "Offset"
                : type === "revolve"
                  ? "Revolve"
                  : "Extrude";
  const count = doc.features.filter((feature) => feature.type === type).length;
  return `${prefix} ${count + 1}`;
}

/**
 * Insert a feature after the selected history step, but never before any
 * feature it references. Returns the new feature so the caller can activate it.
 */
export function insertFeature(
  doc: Doc,
  feature: Feature,
  afterFeatureId: string | null | undefined,
  dependencyIds: readonly string[],
  atStart = false,
): Doc {
  const index = featureInsertionIndex(doc, afterFeatureId, dependencyIds, atStart);
  const features = [...doc.features];
  features.splice(index, 0, feature);
  return insertIntoGroup(doc, features, index);
}

export function featureInsertionIndex(
  doc: Doc,
  afterFeatureId: string | null | undefined,
  dependencyIds: readonly string[],
  atStart = false,
): number {
  const features = doc.features;
  const anchor = afterFeatureId
    ? features.findIndex((candidate) => candidate.id === afterFeatureId)
    : -1;
  let index = atStart ? 0 : anchor >= 0 ? anchor + 1 : features.length;
  for (const dependencyId of dependencyIds) {
    const dependency = features.findIndex(
      (candidate) => candidate.id === bodyCreatorId(dependencyId),
    );
    if (dependency >= 0) index = Math.max(index, dependency + 1);
  }
  return index;
}

export function placeBodyOperation(doc: Doc, feature: SeamFeature | HoleFeature | MoveBodyFeature | CombineFeature | MirrorBodyFeature | SplitBodyFeature | BodyPatternFeature, afterId: string | null): Doc {
  if (doc.features.some(step => step.id === feature.id)) return updateFeature(doc, feature.id, () => feature);
  const inputs = feature.type === "combine" ? [feature.targetBodyId, feature.toolBodyId] : [feature.targetBodyId];
  if (feature.type === "pattern" && feature.circular?.datumAxisId) inputs.push(feature.circular.datumAxisId);
  if (feature.type === "seam") inputs.push(feature.rim.source, ...(feature.mate ? [feature.mate.bodyId, feature.mate.ref.source] : []));
  if (feature.type === "hole") inputs.push(...feature.centres.map(point => point.sketchId));
  if ((feature.type === "pattern" || feature.type === "mirror") && feature.cutFeatureId) inputs.push(feature.cutFeatureId);
  if ((feature.type === "split" || feature.type === "mirror") && feature.plane.kind === "datum") inputs.push(feature.plane.featureId);
  if (feature.type === "split" && feature.plane.kind === "face") inputs.push(feature.plane.bodyId, feature.plane.ref.source);
  if (feature.type === "move" && feature.alignment) {
    for (const face of [feature.alignment.source, feature.alignment.destination]) if (face) inputs.push(face.bodyId, face.ref.source);
  }
  return insertFeature(doc, feature, afterId, inputs.map(bodyCreatorId));
}

function planeRefDependencies(ref: PlaneRef): string[] {
  if (ref.kind === "face") return [ref.ref.source];
  if (ref.kind === "datum" || ref.kind === "profile") return [ref.featureId];
  return [];
}

/**
 * Insert a new sketch after the selected step (or append if none).
 * Returns the new feature so the caller can activate it.
 */
export function addSketchFeature(
  doc: Doc,
  options: {
    name?: string;
    id?: string;
    sketch?: Sketch;
    support?: PlaneRef;
    projections?: FaceProjection[];
    afterFeatureId?: string | null;
    /** Insert immediately after the current first step (start gap). */
    atStart?: boolean;
  } = {},
): { doc: Doc; feature: SketchFeature } {
  const feature = createSketchFeature(options.sketch ?? emptySketch(), {
    name: options.name ?? nextFeatureName(doc, "sketch"),
    ...(options.id ? { id: options.id } : {}),
    ...(options.support ? { support: options.support } : {}),
    ...(options.projections ? { projections: options.projections } : {}),
  });
  return {
    doc: insertFeature(
      doc,
      feature,
      options.afterFeatureId,
      options.support ? planeRefDependencies(options.support) : [],
      options.atStart,
    ),
    feature,
  };
}

export function addDatumPlaneFeature(
  doc: Doc,
  definition: DatumPlaneDefinition,
  frame: PlaneFrame,
  options: {
    name?: string;
    id?: string;
    afterFeatureId?: string | null;
    /** Insert immediately after the current first step (start gap). */
    atStart?: boolean;
  } = {},
): { doc: Doc; feature: DatumPlaneFeature } {
  const feature = createDatumPlaneFeature(definition, frame, {
    name: options.name ?? nextFeatureName(doc, "datum"),
    ...(options.id ? { id: options.id } : {}),
  });
  const dependencies = datumDependencies(definition);
  return {
    doc: insertFeature(
      doc,
      feature,
      options.afterFeatureId,
      dependencies,
      options.atStart,
    ),
    feature,
  };
}

/**
 * Append an extrude for an existing sketch. The default operation is `new` for
 * the first extrude and `join` once a body exists; the UI can override it.
 */
export function addExtrudeFeature(
  doc: Doc,
  sketchId: string,
  options: {
    name?: string;
    id?: string;
    height?: number;
    targetBodyId?: string;
    operation?: ExtrudeOperation;
    regions?: string[];
    symmetric?: boolean;
    reverseHeight?: number;
    startOffset?: number;
    end?: ExtrudeFeature["end"];
    limit?: ExtrudeFeature["limit"];
    startLimit?: ExtrudeFeature["limit"];
    endOffset?: number;
  } = {},
): { doc: Doc; feature: ExtrudeFeature } | null {
  if (!sketchFeatureById(doc, sketchId)) return null;
  const base = createExtrudeFeature(sketchId, {
    name: options.name ?? nextFeatureName(doc, "extrude"),
    ...(options.id ? { id: options.id } : {}),
    ...(options.height !== undefined ? { height: options.height } : {}),
  });
  const operation =
    options.operation ??
    (doc.features.some(
      (feature) => isExtrudeFeature(feature) || isRevolveFeature(feature),
    )
      ? "join"
      : "new");
  const feature = {
    ...base,
    ...(options.targetBodyId && operation !== "new" ? {targetBodyId: options.targetBodyId} : {}),
    operation,
    ...(operation === "new" && options.regions && options.regions.length > 1 && { primaryRegion: options.regions[0]! }),
    regions: [...(options.regions ?? base.regions)],
    symmetric: options.symmetric ?? base.symmetric,
    ...(options.reverseHeight !== undefined && { reverseHeight: options.reverseHeight }),
    ...(options.startOffset !== undefined && { startOffset: options.startOffset }),
    end: options.end ?? base.end,
    ...(options.limit && { limit: options.limit }),
    ...(options.startLimit && { startLimit: options.startLimit }),
    ...(options.endOffset !== undefined && { endOffset: options.endOffset }),
  };
  return {
    doc: insertFeature(doc, feature, null, [sketchId]),
    feature,
  };
}

function edgeSourceIds(edges: readonly EdgeRef[]): string[] {
  const sources = new Set<string>();
  for (const edge of edges) {
    for (const face of edge.faces) {
      if (face.source) sources.add(face.source);
    }
  }
  return [...sources];
}

/**
 * Insert a constant-radius fillet after the selected step. The edge refs name
 * the faces they came from, so the feature can never be ordered before them.
 */
export function addFilletFeature(
  doc: Doc,
  edges: readonly EdgeRef[],
  radius: number,
  options: {
    name?: string;
    id?: string;
    afterFeatureId?: string | null;
    atStart?: boolean;
  } = {},
): { doc: Doc; feature: FilletFeature } {
  const feature = createFilletFeature(edges, radius, {
    name: options.name ?? nextFeatureName(doc, "fillet"),
    ...(options.id ? { id: options.id } : {}),
  });
  return {
    doc: insertFeature(
      doc,
      feature,
      options.afterFeatureId,
      edgeSourceIds(edges),
      options.atStart,
    ),
    feature,
  };
}

/** The solid features a set of face refs came from. */
function faceSourceIds(faces: readonly TopoRef[]): string[] {
  const sources = new Set<string>();
  for (const face of faces) sources.add(face.source);
  return [...sources];
}

/** Insert a revolve after the selected step. */
export function addRevolveFeature(
  doc: Doc,
  sketchId: string,
  regions: readonly string[],
  axis: RevolveAxis,
  angle: number,
  operation: ExtrudeOperation,
  direction: "ccw" | "cw",
  options: {
    name?: string;
    id?: string;
    targetBodyId?: string;
    afterFeatureId?: string | null;
    atStart?: boolean;
  } = {},
): { doc: Doc; feature: RevolveFeature } {
  const feature: RevolveFeature = {
    ...createRevolveFeature(sketchId, {
      name: options.name ?? nextFeatureName(doc, "revolve"),
      axis,
      angle,
      direction,
      ...(options.id ? { id: options.id } : {}),
    }),
    ...(options.targetBodyId && operation !== "new" ? {targetBodyId: options.targetBodyId} : {}),
    regions: [...regions],
    operation,
  };
  return {
    doc: insertFeature(
      doc,
      feature,
      options.afterFeatureId,
      [sketchId, ...axisDependencies(axis)],
      options.atStart,
    ),
    feature,
  };
}

/** Insert a shell after the selected step, with the listed faces open. */
export function addShellFeature(
  doc: Doc,
  faces: readonly TopoRef[],
  thickness: number,
  options: {
    targetBodyId?: string;
    name?: string;
    id?: string;
    afterFeatureId?: string | null;
    atStart?: boolean;
  } = {},
): { doc: Doc; feature: ShellFeature } {
  const feature = createShellFeature(faces, thickness, {
    targetBodyId: options.targetBodyId,
    name: options.name ?? nextFeatureName(doc, "shell"),
    ...(options.id ? { id: options.id } : {}),
  });
  return {
    doc: insertFeature(
      doc,
      feature,
      options.afterFeatureId,
      options.targetBodyId ? [bodyCreatorId(options.targetBodyId)] : faceSourceIds(faces),
      options.atStart,
    ),
    feature,
  };
}

/** Insert an offset of planar faces after the selected step. */
export function addOffsetFaceFeature(
  doc: Doc,
  faces: readonly TopoRef[],
  distance: number,
  options: {
    name?: string;
    id?: string;
    afterFeatureId?: string | null;
    atStart?: boolean;
  } = {},
): { doc: Doc; feature: OffsetFaceFeature } {
  const feature = createOffsetFaceFeature(faces, distance, {
    name: options.name ?? nextFeatureName(doc, "offset"),
    ...(options.id ? { id: options.id } : {}),
  });
  return {
    doc: insertFeature(
      doc,
      feature,
      options.afterFeatureId,
      faceSourceIds(faces),
      options.atStart,
    ),
    feature,
  };
}

/** Insert a constant-distance chamfer after the selected step. */
export function addChamferFeature(
  doc: Doc,
  edges: readonly EdgeRef[],
  distance: number,
  options: {
    name?: string;
    id?: string;
    afterFeatureId?: string | null;
    atStart?: boolean;
  } = {},
): { doc: Doc; feature: ChamferFeature } {
  const feature = createChamferFeature(edges, distance, {
    name: options.name ?? nextFeatureName(doc, "chamfer"),
    ...(options.id ? { id: options.id } : {}),
  });
  return {
    doc: insertFeature(
      doc,
      feature,
      options.afterFeatureId,
      edgeSourceIds(edges),
      options.atStart,
    ),
    feature,
  };
}

/** Suppress or unsuppress a feature; downstream dependants will skip visibly. */
export function setDatumPlaneHidden(
  doc: Doc,
  featureId: string,
  hidden: boolean,
): Doc {
  return updateFeature(doc, featureId, (feature) => {
    if (!isDatumPlaneFeature(feature) && feature.type !== "datumAxis" && feature.type !== "datumPoint") return feature;
    const current = feature.hidden === true;
    if (current === hidden) return feature;
    return hidden
      ? { ...feature, hidden: true }
      : { ...feature, hidden: undefined };
  });
}

export function setFeatureSuppressed(
  doc: Doc,
  featureId: string,
  suppressed: boolean,
): Doc {
  return updateFeature(doc, featureId, (feature) => {
    const current = feature.suppressed === true;
    if (current === suppressed) return feature;
    return suppressed
      ? { ...feature, suppressed: true }
      : { ...feature, suppressed: undefined };
  });
}

/**
 * Move a feature in history. The order is rejected if it would put an extrude
 * before the sketch it consumes.
 */
export function moveFeature(
  doc: Doc,
  featureId: string,
  toIndex: number,
): { doc: Doc } | { error: string } {
  const from = doc.features.findIndex((feature) => feature.id === featureId);
  if (from < 0) return { error: "Feature not found." };
  const features = [...doc.features];
  const [feature] = features.splice(from, 1);
  if (!feature) return { error: "Feature not found." };
  const target = Math.max(0, Math.min(features.length, Math.round(toIndex)));
  features.splice(target, 0, feature);
  const error = orderError(features, doc.features);
  if (error) return { error };
  if (target === from) return { doc };
  return moveGroupedStep(doc, features, featureId, target);
}

/**
 * Delete a feature. Deleting a sketch also removes the extrudes that consume
 * it, so the saved document stays valid. Extrudes are independent of one
 * another; a downstream join/cut may still error visibly if its base is gone.
 */
export function deleteFeature(
  doc: Doc,
  featureId: string,
): { doc: Doc; removedIds: string[] } {
  const target = doc.features.find((feature) => feature.id === featureId);
  if (!target) return { doc, removedIds: [] };
  const removed = new Set<string>([featureId]);

  // Removing a sketch or a datum plane invalidates everything that directly
  // depends on it. Repeat until the cascade closes (datum planes can chain).
  let changed = true;
  while (changed) {
    changed = false;
    for (const feature of doc.features) {
      if (removed.has(feature.id)) continue;
      const dependsOnRemoved =
        (feature.type === "revolve" && axisDependencies(feature.axis).some(id => removed.has(bodyCreatorId(id)))) ||
        (feature.type === "pattern" && feature.circular?.datumAxisId && removed.has(feature.circular.datumAxisId)) ||
        (feature.type === "datumPoint" && removed.has(feature.sketchId)) ||
        (feature.type === "datumAxis" && datumAxisDependencies(feature).some(id => removed.has(bodyCreatorId(id)))) ||
        (feature.type === "hole" && feature.centres.some(point => removed.has(point.sketchId))) ||
        ((feature.type === "pattern" || feature.type === "mirror") && feature.cutFeatureId && removed.has(feature.cutFeatureId)) ||
        ((isExtrudeFeature(feature) || isRevolveFeature(feature)) &&
          removed.has(feature.sketchId)) ||
        (isSketchFeature(feature) && feature.curveLinks?.some(link => removed.has(link.sketchId))) ||
        (isSketchFeature(feature) &&
          feature.support.kind === "datum" &&
          removed.has(feature.support.featureId)) ||
        (isDatumPlaneFeature(feature) &&
          datumBaseFeatureIds(feature.definition).some((id) => removed.has(id))) ||
        (isEdgeBlendFeature(feature) &&
          feature.edges.some((edge) =>
            edge.faces.some((face) => removed.has(bodyCreatorId(face.source))),
          )) ||
        ((isShellFeature(feature) || isOffsetFaceFeature(feature)) &&
          feature.faces.some((face) => removed.has(bodyCreatorId(face.source))));
      if (dependsOnRemoved) {
        removed.add(feature.id);
        changed = true;
      }
    }
  }

  return {
    doc: {
      ...doc,
      features: doc.features.filter((feature) => !removed.has(feature.id)),
      ...(doc.groups && { groups: doc.groups.map(group => ({
        ...group, members: group.members.filter(id => !removed.has(id)),
      })).filter(group => group.members.length > 1) }),
    },
    removedIds: [...removed],
  };
}

/** Datum feature ids directly referenced by a datum definition. */
export function datumBaseFeatureIds(
  definition: DatumPlaneDefinition,
): string[] {
  const ids = datumPlaneRefs(definition).flatMap(ref => ref.kind === "datum" || ref.kind === "profile" ? [ref.featureId] : []);
  if (definition.kind === "angled") ids.push(definition.axisId);
  if (definition.kind === "threePoints") ids.push(...definition.pointIds);
  return ids;
}

function datumDependencies(definition: DatumPlaneDefinition): string[] {
  const ids = datumPlaneRefs(definition).flatMap(planeRefDependencies);
  if (definition.kind === "angled") ids.push(definition.axisId);
  if (definition.kind === "threePoints") ids.push(...definition.pointIds);
  return ids;
}

function orderError(features: readonly Feature[], original: readonly Feature[]): string | null {
  const byId = new Map(features.map((feature) => [feature.id, feature]));
  const firstBody = original.find(
    (f) => (f.type === "stepImport" || ((isExtrudeFeature(f) || isRevolveFeature(f)) && f.operation === "new")) && !f.suppressed,
  );
  const originallyAfterBase = new Set(
    firstBody ? original.slice(original.indexOf(firstBody) + 1).map((f) => f.id) : [],
  );
  let hasBase = false;
  const seen = new Set<string>();
  for (const feature of features) {
    let sources: string[];
    switch (feature.type) {
      case "sketch":
        sources = [
          ...planeRefDependencies(feature.support),
          ...(feature.curveLinks ?? []).map(link => link.sketchId),
          ...(feature.projections ?? []).flatMap((p) => [
            p.source.source,
            ...edgeSourceIds([...(p.edge ? [p.edge] : []), ...(p.secondEdge ? [p.secondEdge] : [])]),
          ]),
        ];
        break;
      case "stepImport":
        sources = [];
        break;
      case "mirror":
      case "split":
        sources = [feature.targetBodyId, ...(feature.plane.kind === "datum" ? [feature.plane.featureId] : [])];
        if (feature.type === "mirror" && feature.cutFeatureId) sources.push(feature.cutFeatureId);
        if (feature.plane.kind === "face") sources.push(feature.plane.bodyId, feature.plane.ref.source);
        break;
      case "hole":
        sources = [feature.targetBodyId, ...feature.centres.map(point => point.sketchId)];
        break;
      case "seam":
        sources = [feature.targetBodyId, feature.rim.source, ...(feature.mate ? [feature.mate.bodyId, feature.mate.ref.source] : [])];
        break;
      case "combine":
        sources = [feature.targetBodyId, feature.toolBodyId];
        break;
      case "pattern":
      case "move":
        sources = [feature.targetBodyId];
        if (feature.type === "pattern" && feature.circular?.datumAxisId) sources.push(feature.circular.datumAxisId);
        if (feature.type === "pattern" && feature.cutFeatureId) sources.push(feature.cutFeatureId);
        if (feature.type === "move" && feature.alignment) {
          for (const face of [feature.alignment.source, feature.alignment.destination]) if (face) sources.push(face.bodyId, face.ref.source);
        }
        break;
      case "extrude":
      case "revolve":
        sources = feature.operation !== "new" && feature.targetBodyId ? [feature.sketchId, feature.targetBodyId] : [feature.sketchId];
        if (feature.type === "revolve") sources.push(...axisDependencies(feature.axis));
        if (feature.type === "extrude" && feature.end !== "throughAll") {
          for (const ref of [feature.startLimit, feature.end === "toPlane" && feature.limit]) {
            if (ref) sources.push(...(ref.kind === "datum" ? [ref.featureId] : [ref.bodyId, ref.ref.source]));
          }
        }
        break;
      case "datum": {
        sources = datumDependencies(feature.definition);
        break;
      }
      case "datumPoint":
        sources = [feature.sketchId];
        break;
      case "datumAxis":
        sources = datumAxisDependencies(feature);
        break;
      case "chamfer":
      case "fillet":
        sources = edgeSourceIds(feature.edges);
        break;
      case "shell":
        sources = feature.targetBodyId ? [feature.targetBodyId] : faceSourceIds(feature.faces);
        break;
      case "offset":
        sources = faceSourceIds(feature.faces);
        break;
    }
    const required =
      isExtrudeFeature(feature) || isRevolveFeature(feature)
        ? [feature.sketchId]
        : isSketchFeature(feature) && feature.support.kind === "datum"
          ? [feature.support.featureId]
          : isDatumPlaneFeature(feature)
            ? datumBaseFeatureIds(feature.definition)
            : [];
    if (required.some((id) => !byId.has(id))) return `${feature.name} has a missing input step.`;
    for (const id of sources) {
      // A geometric reference already lost in a saved part stays recoverable.
      const source = byId.get(bodyCreatorId(id));
      if (source && !seen.has(source.id)) return `${feature.name} needs ${source.name} first.`;
    }
    const solid = isExtrudeFeature(feature) || isRevolveFeature(feature);
    if ((feature.type === "stepImport" || (solid && feature.operation === "new")) && !feature.suppressed) hasBase = true;
    else if (
      firstBody &&
      originallyAfterBase.has(feature.id) &&
      !hasBase &&
      !feature.suppressed &&
      !isSketchFeature(feature) &&
      feature.type !== "datumPoint" && !isDatumPlaneFeature(feature)
    ) {
      return `${feature.name} needs a body first (${firstBody.name}).`;
    }
    seen.add(feature.id);
  }
  return null;
}

export function renameFeature(doc: Doc, featureId: string, name: string): Doc {
  const trimmed = name.trim();
  if (!trimmed) return doc;
  const target = findFeature(doc, featureId);
  const renamed = updateFeature(doc, featureId, (feature) =>
    feature.name === trimmed ? feature : { ...feature, name: trimmed },
  );
  if (!target || (!isDatumPlaneFeature(target) && !isSketchFeature(target))) return renamed;

  // Datum supports cache a display label. Keep it in sync with the feature name
  // without making the sketch depend on the datum's mutable name at render time.
  const relabel = (ref: PlaneRef): PlaneRef =>
    (ref.kind === "datum" || ref.kind === "profile") && ref.featureId === featureId
      ? { ...ref, label: trimmed }
      : ref;
  return {
    ...renamed,
    features: renamed.features.map((feature) => {
      if (isSketchFeature(feature) && feature.support.kind === "datum") {
        const support = relabel(feature.support);
        return support === feature.support ? feature : { ...feature, support };
      }
      if (isDatumPlaneFeature(feature)) {
        const definition = feature.definition;
        const nextDefinition = mapDatumPlaneRefs(definition, relabel);
        return nextDefinition === definition ? feature : { ...feature, definition: nextDefinition };
      }
      return feature;
    }),
  };
}

export function renameDocument(doc: Doc, name: string): Doc {
  const trimmed = name.trim();
  return trimmed && trimmed !== doc.name ? { ...doc, name: trimmed } : doc;
}

export function updateFeature(
  doc: Doc,
  featureId: string,
  update: (feature: Feature) => Feature,
): Doc {
  let changed = false;
  const features = doc.features.map((feature) => {
    if (feature.id !== featureId) return feature;
    const next = update(feature);
    if (next !== feature) changed = true;
    return next;
  });
  return changed ? { ...doc, features } : doc;
}
