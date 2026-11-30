import type { Doc, ExtrudeFeature, Feature, RevolveFeature } from "./types";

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
