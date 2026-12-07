import { isSketchLayout } from "../sketch/layout";
import { bindSingleBodyTargets, bodyCreatorId, patternParameterError } from "./bodies";
import type { Sketch, SketchConstraint, SketchCurve, SketchPoint } from "../sketch/types";
import type { PlaneFrame } from "../types";
import type { EdgeRef, EdgeHint, TopoRef } from "../kernel/protocol";
import { createDocument } from "./create";
import {
  type BodyPatternFeature,
  CURRENT_SCHEMA_VERSION, datumAxisDependencies,
  isDatumPlaneFeature,
  isExtrudeFeature,
  isRevolveFeature,
  isSketchFeature,
  datumPlaneRefs,
  type DatumPlaneDefinition,
  type BodyAppearance,
  type BodyProperties,
  type BodyRotation,
  type Doc,
  type ExtrudeOperation,
  type FaceProjection,
  type Feature,
  type PlaneRef,
  axisDependencies,
  type RevolveAxis,
  type WorldPlane,
} from "./types";

import { canonicalRegionIds, regionsFromSketch, type SketchRegion } from "../sketch/loops";

type UnknownRecord = Record<string, unknown>;

/**
 * Parse a persisted document. Returns null for anything we cannot safely open:
 * unknown future schemas, malformed features, or non-JSON shapes. Callers fall
 * back to a new document instead of crashing in the middle of a rebuild.
 */
export function migrateDoc(raw: unknown): Doc | null {
  if (!isRecord(raw)) return null;
  const doc = readDocument(raw);
  return doc && (typeof raw.schemaVersion !== "number" || raw.schemaVersion <= 20) ? bindSingleBodyTargets(doc) : doc;
}

function readDocument(raw: UnknownRecord): Doc | null {
  const version = raw.schemaVersion;

  // v18 adds optional timeline groups. Older files open with every step ungrouped.
  // v19 adds sketch visibility. An absent hidden flag means visible.
  // v20 stores visibility on the creating solid feature. Older bodies are visible.
  // v22 adds optional creator-owned names, appearances and translation steps.
  // v23 adds Combine. Existing body IDs and target references are unchanged.
  // Older extrudes without a primary region keep their original compound body.
  // v25 adds a plane-based Split Body feature. v24 identity and presentation carry over.
  // v26 gives a translation an optional copy mode. Earlier translations still move their input.
  // v27 adds sketch layouts. An absent list means zero operations.
  // v28 keeps both sides of every sketch mirror, including saved replacement mirrors.
  if (version === 27) {
    const doc = validateDoc(raw);
    if (!doc) return null;
    for (const feature of doc.features) {
      if (feature.type !== "sketch" || !feature.sketch.layouts) continue;
      const layouts = feature.sketch.layouts.map(op =>
        op.kind === "mirror" ? { id: op.id, kind: op.kind, source: op.source, axis: op.axis } : op);
      feature.sketch = { ...feature.sketch, layouts };
    }
    return doc;
  }
  if (version === 26 || version === 25 || version === 24 || version === 23 || version === 22 || version === 21 || version === 20 || version === 19 || version === 18) return validateDoc(raw);
  if (version === 17) return validateDoc({ ...raw, groups: undefined });
  // v29 adds a closed-loop offset layout. Earlier layouts retain their parameters.
  // v30 adds an optional Move / Copy layout. Existing sketches need no new fields.
  // v31 blind extrudes start on the sketch plane when startOffset is absent.
  // v32 adds linear body patterns, leaving earlier histories unchanged.
  // v33 adds STEP sources, mirrored bodies and optional rotational moves.
  // v34 lets a STEP feature select one occurrence from its embedded source.
  // v35–38 add optional multi-solid STEP selections, planar extrude limits,
  // planar alignment and circular body patterns. Earlier features keep their defaults.
  // v39 adds planar face references to Split Body. World and datum splits carry over.
  // v40 adds an optional second linear pattern direction. Existing rows retain their IDs.
  // v41 adds the optional source cut. Earlier patterns still produce independent bodies.
  // v42 adds Hole as a new feature kind. Older documents need no new fields.
  // v43 adds an optional head seat. Absent on earlier holes means a plain bore.
  // v44 also allows horizontal/vertical constraints between two points. Existing line constraints keep their shape.
  // v45 accepts a single linear direction for a through-all cut pattern. Older patterns retain their layout.
  // v46 adds an optional source cut to Mirror. Earlier mirrors still create a body.
  // v59 allows the existing station omissions on single-row body patterns. Earlier IDs are unchanged.
  // v57 adds cylindrical face sources. Existing straight-edge axes keep their references.
  // v56 accepts three-point plane definitions. Older plane types carry over.
  // v55 adds sketch-linked datum points. Earlier documents need no new fields.
  // v54 adds hinged planes. Existing offset and midplane records carry over.
  // v53 adds model edges and datum axes as revolve inputs. Sketch-local axes carry over.
  // v52 allows circular patterns to reference an earlier axis; existing patterns keep their world pivot.
  // v51 adds a straight-edge datum axis. Earlier documents need no new fields.
  // v50 stores optional named section views. Older documents have none.
  // v49 lets a pattern of a mirrored cut repeat its original too. Older patterns use only their saved source.
  // v48 adds a reverse distance to blind extrudes. Its absence preserves the previous direction.
  // v47 records explicit split-edge ancestry. Earlier sketches have no subdivided edges.
  // v60 adds optional extrude start references and signed end offsets. Older
  // records use the sketch plane and zero end offset.
  // v61 also accepts existing station numbers on circular cut patterns.
  // v65 adds the paired enclosure seam. Older histories need no new fields.
  // v64 adds linked sketch curves, projected vertices and profile-based datum planes.
  // v63 permits a full circle as the curved participant in a tangent constraint.
  // The stored IDs and all older arc constraints retain their original meaning.
  // v62 adds a body target for sealed shells. Older shell steps keep their face openings.
  if (typeof version === "number" && Number.isInteger(version) && version >= 28 && version < CURRENT_SCHEMA_VERSION) return validateDoc(raw);
  if (version === CURRENT_SCHEMA_VERSION) return validateDoc(raw);
  // Shape-compatible upgrades:
  // v1 → v2 adds the optional `standalone` point flag;
  // v2 → v3 adds extrude `end` (defaults to blind) and `suppressed` (defaults off);
  // v3 → v4 adds optional dimension label placement (`along`/`distance`);
  // v4 → v5 adds face sketch supports (TopoRef + cached frame);
  // v5 → v6 adds cached face-boundary projections on sketch features;
  // v6 → v7 adds datum-plane features and datum sketch supports;
  // v7 → v8 adds the datum-plane `hidden` presentation flag;
  // v8 → v9 adds fillet features;
  // v9 → v10 adds chamfer features (older documents simply have none);
  // v10 → v11 adds shell features (older documents simply have none);
  // v11 → v12 adds offset-face features (older documents simply have none);
  // v12 → v13 adds optional radius/radialSign to face hints;
  // v13 → v14 adds revolve features (older documents simply have none);
  // v14 → v15 adds projected reference circles (older documents simply have
  // none; `references.circles` is optional);
  // v15 → v16 adds projected edge paths (`edge`/`closed` on a projection).
  if (
    version === 1 ||
    version === 2 ||
    version === 3 ||
    version === 4 ||
    version === 5 ||
    version === 6 ||
    version === 7 ||
    version === 8 ||
    version === 9 ||
    version === 10 ||
    version === 11 ||
    version === 12 ||
    version === 13 ||
    version === 14 ||
    version === 15 ||
    version === 16
  ) {
    const doc = validateDoc(raw);
    if (!doc) return null;
    // v17 gives a whole curve its source ID even at a rounded intersection.
    // Recover old hashes while the saved, pre-solve sketch is still available.
    const regionsBySketch = new Map<string, SketchRegion[]>();
    const sketches = new Map(doc.features.filter(isSketchFeature).map(feature => [feature.id, feature.sketch]));
    for (const feature of doc.features) {
      if (!(isExtrudeFeature(feature) || isRevolveFeature(feature)) || !feature.regions.length) continue;
      let regions = regionsBySketch.get(feature.sketchId);
      if (!regions) {
        regions = regionsFromSketch(sketches.get(feature.sketchId)!);
        regionsBySketch.set(feature.sketchId, regions);
      }
      feature.regions = canonicalRegionIds(regions, feature.regions);
    }
    return doc;
  }
  if (version === 0 || (version === undefined && "sketch" in raw)) {
    return migrateLegacy(raw);
  }
  // A newer document must not be silently downgraded.
  return null;
}

function migrateLegacy(raw: UnknownRecord): Doc | null {
  const sketch = isSketch(raw.sketch) ? raw.sketch : null;
  if (!sketch) return null;
  const height =
    typeof raw.height === "number" && Number.isFinite(raw.height)
      ? raw.height
      : undefined;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name : "Untitled";
  return createDocument(sketch, { name, height });
}

export function validateDoc(raw: unknown): Doc | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === "string" ? raw.id : null;
  const name = typeof raw.name === "string" ? raw.name : null;
  if (!id || !name || !Array.isArray(raw.features)) return null;

  const features: Feature[] = [];
  const ids = new Set<string>();
  for (const candidate of raw.features) {
    const feature = validateFeature(candidate);
    if (!feature || ids.has(feature.id)) return null;
    ids.add(feature.id);
    features.push(feature);
  }

  // References must point at features in this document, in history order.
  const indexById = new Map(
    features.map((feature, index) => [feature.id, index]),
  );
  const before = (dependencyId: string, featureId: string): boolean => {
    const dependencyIndex = indexById.get(bodyCreatorId(dependencyId));
    return (
      dependencyIndex !== undefined &&
      dependencyIndex < (indexById.get(featureId) ?? -1)
    );
  };
  for (const feature of features) {
    if (feature.type === "seam" && [feature.targetBodyId, feature.rim.source, feature.mate?.bodyId, feature.mate?.ref.source].some(
      id => id && ids.has(bodyCreatorId(id)) && !before(id, feature.id))) return null;
    if (feature.type === "combine" && [feature.targetBodyId, feature.toolBodyId].some(
      id => ids.has(bodyCreatorId(id)) && !before(id, feature.id),
    )) return null;
    if (feature.type === "split" && feature.plane.kind === "face" && [feature.plane.bodyId, feature.plane.ref.source].some(
      id => ids.has(bodyCreatorId(id)) && !before(id, feature.id),
    )) return null;
    if ((feature.type === "split" || feature.type === "mirror") && feature.plane.kind === "datum" && ids.has(feature.plane.featureId) && !before(feature.plane.featureId, feature.id)) return null;
    if (feature.type === "datumPoint" && (!before(feature.sketchId, feature.id) || features[indexById.get(feature.sketchId)!]?.type !== "sketch")) return null;
    if (feature.type === "hole" && feature.centres.some(p => !before(p.sketchId, feature.id) || features[indexById.get(p.sketchId)!]?.type !== "sketch")) return null;
    if ((feature.type === "pattern" || feature.type === "mirror") && feature.cutFeatureId && ids.has(feature.cutFeatureId) && !before(feature.cutFeatureId, feature.id)) return null;
    if ((feature.type === "hole" || feature.type === "move" || feature.type === "mirror" || feature.type === "split" || feature.type === "pattern") && ids.has(bodyCreatorId(feature.targetBodyId)) && !before(feature.targetBodyId, feature.id)) return null;
    if (isExtrudeFeature(feature) || isRevolveFeature(feature)) {
      const source = features.find(
        (candidate) => candidate.id === feature.sketchId,
      );
      if (!source || !isSketchFeature(source) || !before(source.id, feature.id)) {
        return null;
      }
    }
    if (feature.type === "revolve" && axisDependencies(feature.axis).some(id => ids.has(bodyCreatorId(id)) && !before(id, feature.id))) return null;
    if (feature.type === "pattern" && feature.circular?.datumAxisId && ids.has(feature.circular.datumAxisId) && !before(feature.circular.datumAxisId, feature.id)) return null;
    if (feature.type === "datumAxis" && datumAxisDependencies(feature)
        .some(id => ids.has(bodyCreatorId(id)) && !before(id, feature.id))) return null;
    if (isDatumPlaneFeature(feature)) {
      const def = feature.definition;
      if (def.kind === "threePoints" && def.pointIds.some(id => !before(id, feature.id) || features[indexById.get(id)!]?.type !== "datumPoint")) return null;
      if (def.kind === "angled" && (!before(def.axisId, feature.id) || features[indexById.get(def.axisId)!]?.type !== "datumAxis")) return null;
      for (const base of datumPlaneRefs(feature.definition)) {
        if (base.kind === "profile") {
          const index = indexById.get(base.featureId);
          if (index === undefined || features[index]?.type !== "sketch" || !before(base.featureId, feature.id)) return null;
          continue;
        }
        if (base.kind !== "datum") continue;
        const source = features.find(
          (candidate) => candidate.id === base.featureId,
        );
        if (
          !source ||
          !isDatumPlaneFeature(source) ||
          !before(source.id, feature.id)
        ) {
          return null;
        }
      }
    }
    if (isSketchFeature(feature) && feature.curveLinks?.some(link =>
      ids.has(link.sketchId) && (!before(link.sketchId, feature.id) || features[indexById.get(link.sketchId)!]?.type !== "sketch"))) return null;
    if (isSketchFeature(feature) && feature.support.kind === "datum") {
      const support = feature.support;
      const source = features.find(
        (candidate) => candidate.id === support.featureId,
      );
      if (
        !source ||
        !isDatumPlaneFeature(source) ||
        !before(source.id, feature.id)
      ) {
        return null;
      }
    }
    if (feature.type === "fillet" || feature.type === "chamfer") {
      // An edge's face roles come from earlier features. A missing source is
      // a lost reference the worker reports; an out-of-order source is a
      // malformed history and must not open.
      for (const edge of feature.edges) {
        for (const face of edge.faces) {
          if (ids.has(bodyCreatorId(face.source)) && !before(face.source, feature.id)) {
            return null;
          }
        }
      }
    }
    if (feature.type === "shell" && feature.targetBodyId && ids.has(bodyCreatorId(feature.targetBodyId)) && !before(feature.targetBodyId, feature.id)) return null;
    if (feature.type === "shell" || feature.type === "offset") {
      // Shell open faces and offset faces come from earlier solid features
      // for the same reason.
      for (const face of feature.faces) {
        if (ids.has(bodyCreatorId(face.source)) && !before(face.source, feature.id)) {
          return null;
        }
      }
    }
  }

  const groups: NonNullable<Doc["groups"]> = [];
  if (raw.groups !== undefined && typeof raw.schemaVersion === "number" && raw.schemaVersion >= 18) {
    if (!Array.isArray(raw.groups)) return null;
    const groupIds = new Set<string>(), assigned = new Set<string>();
    for (const group of raw.groups) {
      if (!isRecord(group) || typeof group.id !== "string" || !group.id || groupIds.has(group.id) ||
          typeof group.name !== "string" || !group.name.trim() ||
          !Array.isArray(group.members) || group.members.length < 2) return null;
      let previous: number | undefined;
      const members: string[] = [];
      for (const member of group.members) {
        if (typeof member !== "string" || assigned.has(member)) return null;
        const index = indexById.get(member);
        if (index === undefined || (previous !== undefined && index !== previous + 1)) return null;
        members.push(member);
        assigned.add(member);
        previous = index;
      }
      groupIds.add(group.id);
      groups.push({ id: group.id, name: group.name, members });
    }
  }
  const sections: NonNullable<Doc["sections"]> = [];
  if (raw.sections !== undefined) {
    if (!Array.isArray(raw.sections)) return null;
    for (const section of raw.sections) {
      if (!isRecord(section) || typeof section.name !== "string" || !section.name.trim() ||
          sections.some(other => other.name === section.name) || typeof section.planeLabel !== "string" ||
          typeof section.offset !== "number" || !Number.isFinite(section.offset) || typeof section.flip !== "boolean") return null;
      const frame = validateFrame(section.frame);
      if (!frame || Math.abs(Math.hypot(...frame.normal) - 1) > 1e-6) return null;
      sections.push({ name: section.name, planeLabel: section.planeLabel, frame, offset: section.offset, flip: section.flip });
    }
  }
  return {
    ...(groups.length ? { groups } : {}),
    ...(sections.length ? { sections } : {}),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    name,
    features,
  };
}

function readBodyProperties(raw: UnknownRecord): BodyProperties | null {
  let appearance: BodyAppearance | undefined;
  if (raw.appearance !== undefined) {
    const value = raw.appearance;
    if (!isRecord(value) || typeof value.color !== "string" || !/^#[a-f0-9]{6}$/i.test(value.color) ||
      (value.material !== "plastic" && value.material !== "metal" && value.material !== "wood") ||
      (value.finish !== "matte" && value.finish !== "satin" && value.finish !== "gloss")) return null;
    appearance = {color: value.color, material: value.material, finish: value.finish};
  }
  if (raw.bodyHidden !== undefined && typeof raw.bodyHidden !== "boolean") return null;
  if (raw.bodyName !== undefined && (typeof raw.bodyName !== "string" || !raw.bodyName.trim())) return null;
  return { ...(raw.bodyHidden === true && { bodyHidden: true }),
    ...(typeof raw.bodyName === "string" && { bodyName: raw.bodyName }), ...(appearance && { appearance }) };
}

function validateFeature(raw: unknown): Feature | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === "string" ? raw.id : null;
  const name = typeof raw.name === "string" ? raw.name : null;
  if (!id || !name) return null;

  if (raw.targetBodyId !== undefined && (typeof raw.targetBodyId !== "string" || !raw.targetBodyId)) return null;

  const properties = readBodyProperties(raw);
  if (!properties) return null;
  const { appearance } = properties;
  if (raw.type === "datumPoint") {
    if (typeof raw.sketchId !== "string" || !raw.sketchId || typeof raw.pointId !== "string" || !raw.pointId) return null;
    return { type: "datumPoint", id, name, sketchId: raw.sketchId, pointId: raw.pointId,
      ...(raw.hidden === true && { hidden: true }), ...(raw.suppressed === true && { suppressed: true }) };
  }
  if (raw.type === "datumAxis") {
    if (typeof raw.targetBodyId !== "string" || !raw.targetBodyId || (raw.face !== undefined && raw.edge !== undefined)) return null;
    const source = raw.face === undefined ? validateEdgeRef(raw.edge) : validateTopoRef(raw.face);
    if (!source || (source.kind === "face" && source.hint.surfaceType !== "CYLINDRE")) return null;
    return { type: "datumAxis", id, name, ...(source.kind === "face" ? { face: source } : { edge: source }), targetBodyId: raw.targetBodyId,
      ...(raw.hidden === true && { hidden: true }), ...(raw.suppressed === true && { suppressed: true }) };
  }
  if (raw.type === "sketch") {
    const sketch = isSketch(raw.sketch) ? raw.sketch : null;
    if (!sketch) return null;
    const support = validateSupport(raw.support);
    if (support?.kind === "profile") return null;
    if (!support) return null;
    const projections = validateProjections(raw.projections);
    if (projections === null) return null;
    const links = raw.curveLinks;
    if (links !== undefined && (!Array.isArray(links) || !links.every(link => isRecord(link) &&
      typeof link.id === "string" && typeof link.sketchId === "string" && typeof link.curveId === "string" &&
      typeof link.label === "string" && ["line", "circle", "arc"].includes(String(link.curveType))) ||
      new Set(links.map(link => link.id)).size !== links.length)) return null;
    return {
      id,
      type: "sketch",
      ...(raw.hidden === true ? { hidden: true } : {}),
      name,
      support,
      sketch,
      ...(projections.length > 0 ? { projections } : {}),
      ...(Array.isArray(links) && links.length ? { curveLinks: links } : {}),
      ...(raw.suppressed === true ? { suppressed: true } : {}),
    };
  }

  const outputProperties: Record<string, BodyProperties> = {};
  if (raw.outputProperties !== undefined) {
    if (!isRecord(raw.outputProperties)) return null;
    for (const [key, value] of Object.entries(raw.outputProperties)) {
      const props = isRecord(value) && readBodyProperties(value);
      if (!props || key === id || bodyCreatorId(key) !== id) return null;
      outputProperties[key] = props;
    }
  }
  if (raw.type === "hole") {
    const { targetBodyId, size, depth, end } = raw;
    if (typeof targetBodyId !== "string" || !targetBodyId ||
        (size !== "m3-clearance" && size !== "m3-tap" && !(typeof size === "number" && Number.isFinite(size) && size > 0)) ||
        typeof depth !== "number" || !Number.isFinite(depth) || depth <= 0 ||
        (end !== "blind" && end !== "throughAll") || !Array.isArray(raw.centres) || !raw.centres.length) return null;
    const centres = [];
    for (const point of raw.centres) {
      if (!isRecord(point) || typeof point.sketchId !== "string" || typeof point.pointId !== "string") return null;
      centres.push({ sketchId: point.sketchId, pointId: point.pointId });
    }
    let seat;
    if (raw.seat !== undefined) {
      const v = raw.seat;
      if (!isRecord(v) || typeof v.diameter !== "number" || !Number.isFinite(v.diameter) || v.diameter <= 0) return null;
      if (v.kind === "counterbore" && typeof v.depth === "number" && Number.isFinite(v.depth) && v.depth > 0) {
        seat = { kind: v.kind, diameter: v.diameter, depth: v.depth } as const;
      } else if (v.kind === "countersink" && typeof v.angle === "number" && v.angle > 0 && v.angle < 180) {
        seat = { kind: v.kind, diameter: v.diameter, angle: v.angle } as const;
      } else return null;
    }
    return { type: "hole", id, name, targetBodyId, centres, size, depth, end, ...(seat && { seat }), ...(raw.suppressed === true && { suppressed: true }) };
  }
  if (raw.type === "pattern") {
    const { axis, pitch, count, targetBodyId } = raw;
    let circular;
    if (raw.circular !== undefined) {
      if (!isRecord(raw.circular) || !isVec3(raw.circular.pivot) || typeof raw.circular.sweep !== "number") return null;
      const { pivot, sweep, datumAxisId } = raw.circular;
      if (datumAxisId !== undefined && (typeof datumAxisId !== "string" || !datumAxisId)) return null;
      circular = { pivot, sweep, ...(datumAxisId && { datumAxisId }) };
    }
    let secondDirection: BodyPatternFeature["secondDirection"];
    if (raw.secondDirection !== undefined) {
      const dir = raw.secondDirection;
      if (!isRecord(dir) || (dir.axis !== "X" && dir.axis !== "Y" && dir.axis !== "Z") ||
        typeof dir.pitch !== "number" || typeof dir.count !== "number") return null;
      secondDirection = { axis: dir.axis, pitch: dir.pitch, count: dir.count };
    }
    if (typeof targetBodyId !== "string" || !targetBodyId ||
      (axis !== "X" && axis !== "Y" && axis !== "Z") ||
      typeof pitch !== "number" || typeof count !== "number" || patternParameterError({ axis, pitch, count, circular, secondDirection })) return null;
    const cutFeatureId = raw.cutFeatureId;
    if (cutFeatureId !== undefined && (typeof cutFeatureId !== "string" || !cutFeatureId || secondDirection || Object.keys(outputProperties).length)) return null;
    // Before v58 every station was populated. Keep out-of-count omissions for a later count edit.
    const skipped = raw.skippedInstances;
    if (skipped !== undefined && (secondDirection || (circular && !cutFeatureId) || !Array.isArray(skipped) ||
      !skipped.every(i => Number.isInteger(i) && i >= 2 && i <= 256))) return null;
    const skippedInstances = skipped && [...new Set<number>(skipped)].sort((a, b) => a - b);
    if (raw.includeOriginalCut !== undefined && (typeof raw.includeOriginalCut !== "boolean" || !cutFeatureId)) return null;
    return { type: "pattern", id, name, targetBodyId, axis, pitch, count, ...(skippedInstances?.length && { skippedInstances }), ...(raw.includeOriginalCut === true && { includeOriginalCut: true }), ...(cutFeatureId && { cutFeatureId }), ...(circular && { circular }), ...(secondDirection && { secondDirection }),
      ...(raw.suppressed === true && { suppressed: true }),
      ...(Object.keys(outputProperties).length && { outputProperties }) };
  }
  if (raw.type === "stepImport") {
    if (typeof raw.filename !== "string" || !raw.filename || typeof raw.source !== "string" || !raw.source.trim()) return null;
    if (raw.partKey !== undefined && (typeof raw.partKey !== "string" || !raw.partKey)) return null;
    const parts = raw.parts;
    if (parts !== undefined && (!Array.isArray(parts) || parts.length < 2 || raw.partKey !== undefined ||
      parts.some(p => !isRecord(p) || typeof p.key !== "string" || !p.key || typeof p.name !== "string" || !p.name) ||
      new Set(parts.map(p => p.key)).size !== parts.length)) return null;
    return { type: "stepImport", id, name, ...(parts && { parts }), ...(Object.keys(outputProperties).length > 0 && { outputProperties }), ...(raw.partKey && { partKey: raw.partKey }), filename: raw.filename, source: raw.source, ...properties,
      ...(raw.suppressed === true && { suppressed: true }) };
  }
  if (raw.type === "split" || raw.type === "mirror") {
    const plane = raw.plane;
    if (typeof raw.targetBodyId !== "string" || !raw.targetBodyId || !isRecord(plane)) return null;
    const support = plane.kind === "world" && isWorldPlane(plane.plane)
      ? { kind: "world" as const, plane: plane.plane }
      : plane.kind === "datum" && typeof plane.featureId === "string" && plane.featureId
        ? { kind: "datum" as const, featureId: plane.featureId } : null;
    const cutFeatureId = raw.cutFeatureId;
    if (cutFeatureId !== undefined && (raw.type !== "mirror" || typeof cutFeatureId !== "string" || !cutFeatureId)) return null;
    if (raw.type === "mirror" && support) return { type: "mirror", id, name, ...(cutFeatureId && { cutFeatureId }), targetBodyId: raw.targetBodyId, plane: support, ...properties,
      ...(raw.suppressed === true && { suppressed: true }) };
    const face = plane.kind === "face" ? validateBodyFace(plane) : null;
    const splitPlane = support ?? (face && { kind: "face" as const, ...face });
    if (raw.type !== "split" || !splitPlane) return null;
    return { type: "split", id, name, targetBodyId: raw.targetBodyId, plane: splitPlane,
      ...(raw.suppressed === true && { suppressed: true }), ...(Object.keys(outputProperties).length > 0 && { outputProperties }) };
  }
  if (raw.type === "extrude") {
    if (raw.reverseHeight !== undefined && (typeof raw.reverseHeight !== "number" || !Number.isFinite(raw.reverseHeight) ||
        raw.end !== "blind" || raw.symmetric === true)) return null;
    if (raw.startOffset !== undefined && (typeof raw.startOffset !== "number" || !Number.isFinite(raw.startOffset))) return null;
    if (raw.primaryRegion !== undefined && (typeof raw.primaryRegion !== "string" || !raw.primaryRegion)) return null;
    if (typeof raw.sketchId !== "string") return null;
    if (typeof raw.height !== "number" || !Number.isFinite(raw.height)) {
      return null;
    }
    const limit = validateExtrudeLimit(raw.limit);
    const startLimit = validateExtrudeLimit(raw.startLimit);
    if ((raw.limit !== undefined && !limit) || (raw.startLimit !== undefined && !startLimit)) return null;
    if (raw.endOffset !== undefined && (typeof raw.endOffset !== "number" || !Number.isFinite(raw.endOffset))) return null;
    return {
      id,
      type: "extrude",
      ...(typeof raw.primaryRegion === "string" && { primaryRegion: raw.primaryRegion }),
      ...(Object.keys(outputProperties).length > 0 && { outputProperties }),
      ...(typeof raw.targetBodyId === "string" ? {targetBodyId: raw.targetBodyId} : {}),
      ...(raw.bodyHidden === true ? { bodyHidden: true } : {}),
      ...(typeof raw.bodyName === "string" ? {bodyName: raw.bodyName} : {}),
      ...(appearance ? {appearance} : {}),
      name,
      sketchId: raw.sketchId,
      regions: Array.isArray(raw.regions)
        ? raw.regions.filter((region): region is string => typeof region === "string")
        : [],
      height: raw.height,
      ...(typeof raw.reverseHeight === "number" && { reverseHeight: raw.reverseHeight }),
      ...(typeof raw.startOffset === "number" && { startOffset: raw.startOffset }),
      operation: isOperation(raw.operation) ? raw.operation : "new",
      symmetric: raw.symmetric === true,
      ...(limit && { limit }),
      ...(startLimit && { startLimit }),
      ...(typeof raw.endOffset === "number" && { endOffset: raw.endOffset }),
      end: isEnd(raw.end) ? raw.end : "blind",
      ...(raw.suppressed === true ? { suppressed: true } : {}),
    };
  }

  if (raw.type === "datum") {
    const definition = validateDatumDefinition(raw.definition);
    const frame = validateFrame(raw.frame);
    if (!definition || !frame) return null;
    return {
      id,
      type: "datum",
      name,
      definition,
      frame,
      ...(raw.hidden === true ? { hidden: true } : {}),
      ...(raw.suppressed === true ? { suppressed: true } : {}),
    };
  }

  if (raw.type === "revolve") {
    if (typeof raw.sketchId !== "string") return null;
    if (!Array.isArray(raw.regions) || !raw.regions.every((id) => typeof id === "string")) {
      return null;
    }
    const axis = validateRevolveAxis(raw.axis);
    if (!axis) return null;
    if (
      typeof raw.angle !== "number" ||
      !Number.isFinite(raw.angle) ||
      raw.angle < 1 ||
      raw.angle > 360
    ) {
      return null;
    }
    if (raw.direction !== "ccw" && raw.direction !== "cw") return null;
    if (isOperation(raw.operation) === false) {
      return null;
    }
    return {
      id,
      type: "revolve",
      ...(typeof raw.targetBodyId === "string" ? {targetBodyId: raw.targetBodyId} : {}),
      ...(raw.bodyHidden === true ? { bodyHidden: true } : {}),
      ...(typeof raw.bodyName === "string" ? {bodyName: raw.bodyName} : {}),
      ...(appearance ? {appearance} : {}),
      name,
      sketchId: raw.sketchId,
      regions: [...raw.regions],
      axis,
      angle: raw.angle,
      direction: raw.direction,
      operation: raw.operation,
      ...(raw.suppressed === true ? { suppressed: true } : {}),
    };
  }

  if (raw.type === "seam") {
    const rim = validateTopoRef(raw.rim);
    const mate = validateBodyFace(raw.mate);
    if (!rim || !mate || typeof raw.targetBodyId !== "string" || !raw.targetBodyId ||
      mate.bodyId === raw.targetBodyId || typeof raw.clearance !== "number" ||
      !Number.isFinite(raw.clearance) || raw.clearance < 0.05 || raw.clearance > 0.6) return null;
    return { type: "seam", id, name, rim, mate, clearance: raw.clearance, targetBodyId: raw.targetBodyId,
      ...(raw.suppressed === true && { suppressed: true }) };
  }
  if (raw.type === "combine") {
    const { targetBodyId, toolBodyId, operation, keepTool } = raw;
    if (typeof targetBodyId !== "string" || !targetBodyId || typeof toolBodyId !== "string" ||
        !toolBodyId || toolBodyId === targetBodyId || typeof keepTool !== "boolean" ||
        !isOperation(operation) || operation === "new") return null;
    return { id, name, type: "combine", targetBodyId, toolBodyId, operation, keepTool,
      ...(raw.suppressed === true ? { suppressed: true } : {}) };
  }

  if (raw.type === "move") {
    if (typeof raw.targetBodyId !== "string" || !isVec3(raw.delta) || (raw.copy !== undefined && typeof raw.copy !== "boolean")) return null;
    let rotation: BodyRotation | undefined;
    if (raw.rotation !== undefined) {
      if (!isRecord(raw.rotation)) return null;
      const { axis, pivot, angle } = raw.rotation;
      if ((axis !== "X" && axis !== "Y" && axis !== "Z") || !isVec3(pivot) ||
          typeof angle !== "number" || !Number.isFinite(angle)) return null;
      rotation = { axis, pivot, angle };
    }
    let alignment;
    if (raw.alignment !== undefined) {
      const a = raw.alignment;
      if (rotation || !isRecord(a) || typeof a.clearance !== "number" || !Number.isFinite(a.clearance)) return null;
      const source = validateBodyFace(a.source);
      const destination = validateBodyFace(a.destination);
      if ((a.source && !source) || (a.destination && !destination)) return null;
      alignment = { clearance: a.clearance, ...(source && { source }), ...(destination && { destination }) };
    }
    return { id, type: "move", name, targetBodyId: raw.targetBodyId, delta: raw.delta,
      ...(alignment && { alignment }), ...(rotation && { rotation }), ...(raw.copy === true && { copy: true }), ...properties,
      ...(raw.suppressed === true ? {suppressed:true} : {})};
  }

  if (raw.type === "shell") {
    const target = raw.targetBodyId;
    if (target !== undefined && (typeof target !== "string" || !target)) return null;
    const thickness = raw.thickness;
    if (typeof thickness !== "number" || !Number.isFinite(thickness)) {
      return null;
    }
    const faces = validateTopoRefs(raw.faces);
    if (!faces || (target ? faces.length !== 0 : faces.length === 0)) return null;
    return {
      id,
      type: "shell",
      ...(target && { targetBodyId: target }),
      name,
      faces,
      thickness,
      ...(raw.suppressed === true ? { suppressed: true } : {}),
    };
  }

  if (raw.type === "offset") {
    const distance = raw.distance;
    if (
      typeof distance !== "number" ||
      !Number.isFinite(distance) ||
      distance === 0
    ) {
      return null;
    }
    const faces = validateTopoRefs(raw.faces);
    if (!faces || faces.length === 0) return null;
    return {
      id,
      type: "offset",
      name,
      faces,
      distance,
      ...(raw.suppressed === true ? { suppressed: true } : {}),
    };
  }

  if (raw.type === "fillet" || raw.type === "chamfer") {
    const sizeKey = raw.type === "fillet" ? "radius" : "distance";
    const size = raw[sizeKey];
    if (typeof size !== "number" || !Number.isFinite(size)) return null;
    const edges = validateEdgeRefs(raw.edges);
    if (!edges) return null;
    const suppressed = raw.suppressed === true ? { suppressed: true } : {};
    if (raw.type === "fillet") {
      return { id, type: "fillet", name, edges, radius: size, ...suppressed };
    }
    return {
      id,
      type: "chamfer",
      name,
      edges,
      distance: size,
      ...suppressed,
    };
  }

  return null;
}

function validateRevolveAxis(raw: unknown): RevolveAxis | null {
  if (!isRecord(raw)) return null;
  if (raw.kind === "datum" && typeof raw.featureId === "string" && raw.featureId) return { kind: "datum", featureId: raw.featureId };
  if (raw.kind === "edge" && typeof raw.bodyId === "string" && raw.bodyId) {
    const edge = validateEdgeRef(raw.edge);
    return edge ? { kind: "edge", bodyId: raw.bodyId, edge } : null;
  }
  if (raw.kind === "reference") {
    return raw.axis === "x" || raw.axis === "y"
      ? { kind: "reference", axis: raw.axis }
      : null;
  }
  if (raw.kind === "line" && typeof raw.curveId === "string") {
    return { kind: "line", curveId: raw.curveId };
  }
  return null;
}

function validateDatumDefinition(
  raw: unknown,
): DatumPlaneDefinition | null {
  if (!isRecord(raw)) return null;
  if (raw.kind === "offset") {
    const base = validateSupport(raw.base);
    if (!base) return null;
    if (typeof raw.distance !== "number" || !Number.isFinite(raw.distance)) {
      return null;
    }
    return { kind: "offset", base, distance: raw.distance };
  }
  if (raw.kind === "threePoints") {
    const ids = raw.pointIds;
    if (!Array.isArray(ids) || ids.length !== 3 || !ids.every(id => typeof id === "string" && id)) return null;
    return { kind: "threePoints", pointIds: [ids[0], ids[1], ids[2]] };
  }
  if (raw.kind === "angled") {
    const base = validateSupport(raw.base);
    if (!base || typeof raw.axisId !== "string" || !raw.axisId || typeof raw.angle !== "number" || !Number.isFinite(raw.angle)) return null;
    return { kind: "angled", base, axisId: raw.axisId, angle: raw.angle };
  }
  if (raw.kind === "midplane") {
    const a = validateSupport(raw.a);
    const b = validateSupport(raw.b);
    if (!a || !b) return null;
    return { kind: "midplane", a, b };
  }
  return null;
}

function validateProjections(raw: unknown): FaceProjection[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return null;
  const projections: FaceProjection[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string") return null;
    if (item.kind !== "faceBoundary" && item.kind !== "edgeBoundary" && item.kind !== "vertex") return null;
    const edge = validateEdgeRef(item.edge), secondEdge = validateEdgeRef(item.secondEdge);
    if ((item.kind !== "faceBoundary" && !edge) || (item.kind === "vertex" && !secondEdge)) return null;
    const source = validateTopoRef(item.source);
    if (!source) return null;
    if (typeof item.label !== "string") return null;
    if (
      !Array.isArray(item.loops) ||
      !item.loops.every(
        (loop) => Array.isArray(loop) && loop.every(isVec2),
      )
    ) {
      return null;
    }
    projections.push({
      id: item.id,
      kind: item.kind,
      ...(edge && { edge }), ...(secondEdge && { secondEdge }),
      ...(typeof item.closed === "boolean" && { closed: item.closed }),
      source,
      label: item.label,
      loops: item.loops as [number, number][][],
      ...(item.stale === true ? { stale: true } : {}),
    });
  }
  return projections;
}

function isVec2(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((part) => typeof part === "number" && Number.isFinite(part))
  );
}

function validateSupport(raw: unknown): PlaneRef | null {
  if (raw === undefined) {
    // Legacy/hand-written v1 documents without a support default to XY.
    return { kind: "world", plane: "XY" };
  }
  if (isRecord(raw) && raw.kind === "world" && isWorldPlane(raw.plane)) {
    return { kind: "world", plane: raw.plane };
  }
  if (isRecord(raw) && raw.kind === "profile" && typeof raw.featureId === "string" &&
      typeof raw.regionId === "string" && raw.regionId && typeof raw.label === "string") {
    const frame = validateFrame(raw.frame);
    if (frame) return { kind: "profile", featureId: raw.featureId, regionId: raw.regionId, label: raw.label, frame };
  }
  if (isRecord(raw) && raw.kind === "face") {
    const ref = validateTopoRef(raw.ref);
    const frame = validateFrame(raw.frame);
    if (ref && frame) return { kind: "face", ref, frame };
  }
  if (
    isRecord(raw) &&
    raw.kind === "datum" &&
    typeof raw.featureId === "string" &&
    typeof raw.label === "string"
  ) {
    const frame = validateFrame(raw.frame);
    if (frame) {
      return {
        kind: "datum",
        featureId: raw.featureId,
        label: raw.label,
        frame,
      };
    }
  }
  return null;
}

function validateFrame(raw: unknown): PlaneFrame | null {
  if (!isRecord(raw)) return null;
  if (
    !isVec3(raw.origin) ||
    !isVec3(raw.normal) ||
    !isVec3(raw.xAxis) ||
    !isVec3(raw.yAxis)
  ) {
    return null;
  }
  return {
    origin: raw.origin,
    normal: raw.normal,
    xAxis: raw.xAxis,
    yAxis: raw.yAxis,
  };
}

function validateExtrudeLimit(raw: unknown) {
  if (!isRecord(raw)) return null;
  if (raw.kind === "datum" && typeof raw.featureId === "string" && raw.featureId) return { kind: "datum" as const, featureId: raw.featureId };
  const face = raw.kind === "face" && validateBodyFace(raw);
  return face ? { kind: "face" as const, ...face } : null;
}

function validateBodyFace(raw: unknown) {
  if (!isRecord(raw) || typeof raw.bodyId !== "string" || !raw.bodyId) return null;
  const ref = validateTopoRef(raw.ref);
  return ref ? { bodyId: raw.bodyId, ref } : null;
}

function validateTopoRef(raw: unknown): TopoRef | null {
  if (
    !isRecord(raw) ||
    typeof raw.source !== "string" ||
    raw.kind !== "face" ||
    typeof raw.role !== "string" ||
    !isRecord(raw.hint)
  ) {
    return null;
  }
  const hint = raw.hint;
  return {
    source: raw.source,
    kind: "face",
    role: raw.role,
    hint: {
      entityType: "face",
      ...(typeof hint.surfaceType === "string"
        ? { surfaceType: hint.surfaceType }
        : {}),
      ...(isVec3(hint.normal) ? { normal: hint.normal } : {}),
      ...(isVec3(hint.centroid) ? { centroid: hint.centroid } : {}),
      ...(typeof hint.area === "number" && Number.isFinite(hint.area)
        ? { area: hint.area }
        : {}),
      ...(typeof hint.radius === "number" &&
      Number.isFinite(hint.radius) &&
      hint.radius > 0
        ? { radius: hint.radius }
        : {}),
      ...(hint.radialSign === 1 || hint.radialSign === -1
        ? { radialSign: hint.radialSign }
        : {}),
    },
  };
}

function validateTopoRefs(raw: unknown): TopoRef[] | null {
  if (!Array.isArray(raw)) return null;
  const refs: TopoRef[] = [];
  for (const candidate of raw) {
    const ref = validateTopoRef(candidate);
    if (!ref) return null;
    refs.push(ref);
  }
  return refs;
}

function validateEdgeRefs(raw: unknown): EdgeRef[] | null {
  if (!Array.isArray(raw)) return null;
  const edges: EdgeRef[] = [];
  for (const candidate of raw) {
    const edge = validateEdgeRef(candidate);
    if (!edge) return null;
    edges.push(edge);
  }
  return edges;
}

function validateEdgeRef(raw: unknown): EdgeRef | null {
  if (
    !isRecord(raw) ||
    raw.kind !== "edge" ||
    !Array.isArray(raw.faces) ||
    raw.faces.length !== 2
  ) {
    return null;
  }
  const a = validateTopoRef(raw.faces[0]);
  const b = validateTopoRef(raw.faces[1]);
  if (!a || !b) return null;
  const hint = isRecord(raw.hint) ? raw.hint : {};
  const edgeHint: EdgeHint = {
    entityType: "edge",
    ...(typeof hint.length === "number" && Number.isFinite(hint.length)
      ? { length: hint.length }
      : {}),
    ...(isVec3(hint.midpoint) ? { midpoint: hint.midpoint } : {}),
  };
  return { kind: "edge", faces: [a, b], hint: edgeHint };
}

function isVec3(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((part) => typeof part === "number" && Number.isFinite(part))
  );
}

function isWorldPlane(value: unknown): value is WorldPlane {
  return value === "XY" || value === "XZ" || value === "YZ";
}

function isOperation(value: unknown): value is ExtrudeOperation {
  return (
    value === "new" ||
    value === "join" ||
    value === "cut" ||
    value === "intersect"
  );
}

function isEnd(value: unknown): value is "blind" | "throughAll" | "toPlane" {
  return value === "blind" || value === "throughAll" || value === "toPlane";
}

function isSketch(raw: unknown): raw is Sketch {
  if (!isRecord(raw)) return false;
  if (!Array.isArray(raw.points)) return false;
  if (!Array.isArray(raw.curves)) return false;
  if (!Array.isArray(raw.constraints)) return false;
  return (
    (raw.splitEdges === undefined || (Array.isArray(raw.splitEdges) && raw.splitEdges.every(group =>
      isRecord(group) && typeof group.source === "string" && Array.isArray(group.pieces) &&
      group.pieces.includes(group.source) && group.pieces.every(id => typeof id === "string") &&
      new Set(group.pieces).size === group.pieces.length))) &&
    (raw.layouts === undefined || (Array.isArray(raw.layouts) && raw.layouts.every(isSketchLayout) &&
      new Set(raw.layouts.map(op => op.id)).size === raw.layouts.length)) &&
    raw.points.every(isSketchPoint) &&
    raw.curves.every(isSketchCurve) &&
    raw.constraints.every(isConstraintLike) &&
    (raw.references === undefined || isRecord(raw.references))
  );
}

function isSketchPoint(raw: unknown): raw is SketchPoint {
  return (
    isRecord(raw) &&
    typeof raw.id === "string" &&
    typeof raw.x === "number" &&
    Number.isFinite(raw.x) &&
    typeof raw.y === "number" &&
    Number.isFinite(raw.y)
  );
}

function isSketchCurve(raw: unknown): raw is SketchCurve {
  if (!isRecord(raw) || typeof raw.id !== "string") return false;
  if (raw.type === "line") {
    return typeof raw.a === "string" && typeof raw.b === "string";
  }
  if (raw.type === "circle") {
    return (
      typeof raw.center === "string" &&
      typeof raw.radius === "number" &&
      Number.isFinite(raw.radius)
    );
  }
  if (raw.type === "arc") {
    return (
      typeof raw.center === "string" &&
      typeof raw.start === "string" &&
      typeof raw.end === "string"
    );
  }
  return false;
}

function isConstraintLike(raw: unknown): raw is SketchConstraint {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.type !== "string") return false;
  if (raw.type === "horizontal" || raw.type === "vertical") {
    return "line" in raw ? typeof raw.line === "string" : typeof raw.a === "string" && typeof raw.b === "string" && raw.a !== raw.b;
  }
  return true;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}
