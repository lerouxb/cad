import type { BodyFaceTarget } from "../core/doc/types";
import { faceRefKey, type RenderedBody } from "../core/kernel/protocol";
import { formatLength } from "../core/format";

export function planeLabel({ ref }: BodyFaceTarget) {
  const centre = ref.hint.centroid;
  const axis = ref.hint.normal?.findIndex(n => Math.abs(n) > 0.999999);
  if (centre && axis !== undefined && axis >= 0) return `${["X","Y","Z"][axis]} = ${formatLength(centre[axis]!)} mm`;
  return `Face at ${centre?.map(formatLength).join(", ")} mm`;
}

/** A keyboard alternative to clicking the input geometry in the model. */
export function PlanarFaceChoices({ bodies, label, name, accept, onPick }: {
  bodies: readonly RenderedBody[];
  label: string;
  accept?: (face: BodyFaceTarget) => boolean;
  name: (id: string) => string;
  onPick: (face: BodyFaceTarget) => void;
}) {
  const options = new Map<string, BodyFaceTarget>();
  for (const body of bodies) {
    for (const { ref } of body.mesh.faceGroups) {
      if (ref?.hint.surfaceType !== "PLANE" || !ref.hint.normal) continue;
      if (accept && !accept({ bodyId: body.id, ref })) continue;
      options.set(JSON.stringify([body.id, faceRefKey(ref), ...(accept ? [ref.hint.centroid, ref.hint.area] : [])]), { bodyId: body.id, ref });
    }
  }
  return <label className="feature-row"><span className="detail-key">{label}</span>
    <select className="detail-select" aria-label={label} value="" onChange={event => {
      const face = options.get(event.target.value);
      if (face) onPick(face);
    }}>
      <option value="">Click a face or choose here</option>
      {[...options].map(([key, face]) => <option key={key} value={key}>
        {name(face.bodyId)} · {planeLabel(face)}
      </option>)}
    </select>
  </label>;
}
