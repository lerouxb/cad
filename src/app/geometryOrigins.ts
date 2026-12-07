import { bodyCreatorId } from "../core/doc/bodies";
import type { Feature } from "../core/doc/types";
import type { BodyPick } from "../viewer/picking";

/** A rim exists once both of its incident faces exist. Rank their surviving
 * source features in document order, independently of pick or face order. */
export function geometryOrigins(features: readonly Feature[], picks: readonly BodyPick[], selectedSource?: string | null) {
  const origins = new Set<string>();
  if (selectedSource) origins.add(bodyCreatorId(selectedSource));
  if (!picks.length) return origins;

  const order = new Map(features.map((step, index) => [step.id, index]));
  for (const pick of picks) {
    const sources = pick.geometrySources ?? pickSources(pick);
    let latest = -1;
    for (const source of sources) {
      latest = Math.max(latest, order.get(bodyCreatorId(source)) ?? -1);
    }
    if (latest >= 0) origins.add(features[latest]!.id);
  }
  return origins;
}

function pickSources(pick: BodyPick): string[] {
  if (pick.edgeRef) return pick.edgeRef.faces.map(face => face.source);
  if (pick.ref) return [pick.ref.source];
  return pick.datumId ? [pick.datumId] : [];
}
