import type { BodyProperties, Doc, ExtrudeFeature, Feature, RevolveFeature } from "./types";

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
): feature is (ExtrudeFeature | RevolveFeature) & { operation: "new" } {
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
      ...(feature.projections ?? []).flatMap(p => [p.source.source, ...(p.edge?.faces.map(f => f.source) ?? [])]),
    ];
  }
  if (feature.type === "datum") {
    const d = feature.definition;
    return (d.kind === "offset" ? [d.base] : [d.a, d.b]).flatMap(ref =>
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
    if (feature.id !== creatorId || (!createsBody(feature) && feature.type !== "split")) return feature;
    if (id === creatorId) return { ...feature, ...changes };
    if (feature.type !== "extrude" && feature.type !== "split") return feature;
    return { ...feature, outputProperties: { ...feature.outputProperties,
      [id]: { ...feature.outputProperties?.[id], ...changes } } };
  }) };
}

export function splitOutputId(step: string, side: "positive" | "negative"): string {
  return `output:${encodeURIComponent(step)}/${side}`;
}
