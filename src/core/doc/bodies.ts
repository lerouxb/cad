import { datumPlaneRefs } from "./types";
import type { BodyPatternFeature, BodyProperties, Doc, ExtrudeFeature, Feature, MirrorBodyFeature, StepImportFeature, MoveBodyFeature, RevolveFeature } from "./types";

/** Presentation resolved for one live or historical output in the timeline. */
export interface BodyOwner extends BodyProperties {
  inheritedAppearance?: BodyProperties["appearance"];
  id: string;
  type: "body";
  name: string;
  suppressed?: boolean;
}

export function createsBody(
  feature: Feature,
): feature is (MirrorBodyFeature & { cutFeatureId?: undefined }) | StepImportFeature | ((ExtrudeFeature | RevolveFeature) & { operation: "new" }) | (MoveBodyFeature & { copy: true }) {
  if (feature.type === "stepImport" || (feature.type === "mirror" && !feature.cutFeatureId)) return true;
  if (feature.type === "move") return feature.copy === true;
  return (feature.type === "extrude" || feature.type === "revolve") && feature.operation === "new";
}

/** Each body is identified by its creating feature's immutable ID. Bind the
 * implicit base of a single-body document before any later history edits. */
export function bindSingleBodyTargets(doc: Doc): Doc {
  const creators: string[] = [];
  return {
    ...doc,
    features: doc.features.map((feature) => {
      if (feature.type !== "extrude" && feature.type !== "revolve") return feature;
      if (feature.operation === "new") {
        if (!feature.suppressed) creators.push(feature.id);
      } else if (!feature.targetBodyId && creators.length === 1) {
        return { ...feature, targetBodyId: creators[0]! };
      }
      return feature;
    }),
  };
}

/** Body geometry referenced directly by a sketch support, projection, or datum. */
export function supportBodySources(feature: Feature): string[] {
  if (feature.type === "sketch") {
    return [
      ...(feature.support.kind === "face" ? [feature.support.ref.source] : []),
      ...(feature.projections ?? []).flatMap(p => [p.source.source, ...(p.edge?.faces.map(f => f.source) ?? []), ...(p.secondEdge?.faces.map(f => f.source) ?? [])]),
    ];
  }
  if (feature.type === "datum") {
    const d = feature.definition;
    return datumPlaneRefs(d).flatMap(ref =>
      ref.kind === "face" ? [ref.ref.source] : []);
  }
  return [];
}

/** Additional outputs include the creator and sorted profile IDs. The creator
 * itself remains the body ID for the primary profile and older documents. */
export function profileBodyId(creator: string, primary: string, regions: readonly string[]): string {
  return regions.includes(primary) ? creator
    : `output:${encodeURIComponent(creator)}/${regions.map(encodeURIComponent).sort().join("/")}`;
}

export function bodyCreatorId(id: string): string {
  const match = /^output:([^/]+)\//.exec(id);
  if (!match) return id;
  try { return decodeURIComponent(match[1]!); } catch { return id; }
}

export function updateBodyProperties(doc: Doc, id: string, changes: BodyProperties): Doc {
  const creatorId = bodyCreatorId(id);
  return { ...doc, features: doc.features.map(feature => {
    if (feature.id !== creatorId || (!createsBody(feature) && feature.type !== "split" && feature.type !== "pattern")) return feature;
    if (id === creatorId || (feature.type === "move" && id === copyOutputId(creatorId))) return { ...feature, ...changes };
    if (feature.type !== "extrude" && feature.type !== "stepImport" && feature.type !== "split" && feature.type !== "pattern") return feature;
    return { ...feature, outputProperties: { ...feature.outputProperties,
      [id]: { ...feature.outputProperties?.[id], ...changes } } };
  }) };
}

/** Distinct from the Move step's face origin when the translation changes mode. */
export function copyOutputId(step: string): string {
  return `output:${encodeURIComponent(step)}/copy`;
}

/** Row zero preserves the original one-direction IDs. Other rows use both coordinates. */
export function patternInstances(step: Pick<BodyPatternFeature, "id" | "count" | "secondDirection" | "skippedInstances">) {
  const rows = step.secondDirection?.count ?? 1;
  const copies: { id: string; column: number; row: number }[] = [];
  if (!Number.isInteger(step.count) || step.count < 2 || !Number.isInteger(rows) || rows < 1 || step.count * rows > 256) return copies;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < step.count; column++) {
      if ((row === 0 && column === 0) || step.skippedInstances?.includes(column + 1)) continue;
      const slot = row === 0 ? `instance-${column + 1}` : `row-${row + 1}/instance-${column + 1}`;
      copies.push({ id: `output:${encodeURIComponent(step.id)}/${slot}`, row, column });
    }
  }
  return copies;
}

export function patternParameterError({ axis, count, pitch, circular, secondDirection, cutFeatureId }: Pick<BodyPatternFeature, "axis" | "count" | "pitch" | "circular" | "secondDirection" | "cutFeatureId">) {
  if (secondDirection) {
    if (cutFeatureId) return "A cut pattern uses one direction.";
    if (circular) return "A circular pattern uses one rotation axis.";
    if (secondDirection.axis === axis) return "Choose two different directions.";
    if (!Number.isInteger(secondDirection.count) || secondDirection.count < 2) return "Enter at least two rows.";
    if (!Number.isFinite(secondDirection.pitch) || secondDirection.pitch === 0) return "Enter a nonzero second pitch in millimetres.";
    if (count * secondDirection.count > 256) return "Use at most 256 instances, including the original body.";
  }
  if (!Number.isInteger(count) || count < 2 || count > 256)
    return "Enter 2–256 instances, including the original body.";
  if (circular) {
    if (!Number.isFinite(circular.sweep) || circular.sweep === 0 || Math.abs(circular.sweep) > 360) return "Enter a nonzero sweep of up to 360°.";
    if (!circular.pivot.every(Number.isFinite)) return "Enter a finite pivot in millimetres.";
    return null;
  }
  if (!Number.isFinite(pitch) || pitch === 0) return "Enter a nonzero pitch in millimetres.";
  return null;
}

export function splitOutputId(step: string, side: "positive" | "negative"): string {
  return `output:${encodeURIComponent(step)}/${side}`;
}


export function importedBodyId(step: string, key: string): string {
  return `output:${encodeURIComponent(step)}/step/${encodeURIComponent(key)}`;
}
