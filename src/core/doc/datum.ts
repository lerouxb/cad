import { faceRefKey, type TopoRef } from "../kernel/protocol";
import type { PlaneFrame } from "../types";
import { datumDefinitionFrame, framesClose, stabilizeFrame, supportFrame } from "./support";
import {
  isDatumPlaneFeature,
  isSketchFeature,
  datumPlaneRefs, mapDatumPlaneRefs,
  type Doc,
  type PlaneRef,
} from "./types";

/** Key used to cache a resolved face frame by its stable source/role pair. */
export { faceRefKey };

/** Every face reference used to derive a datum plane. */
export function collectDatumFaceRefs(doc: Doc): TopoRef[] {
  const refs: TopoRef[] = [];
  const add = (ref: PlaneRef): void => {
    if (ref.kind === "face") refs.push(ref.ref);
  };
  for (const feature of doc.features) {
    if (!isDatumPlaneFeature(feature)) continue;
    const definition = feature.definition;
    datumPlaneRefs(definition).forEach(add);
  }
  return refs;
}

/**
 * Refresh datum planes and their dependent sketch supports from the latest
 * resolved face frames. Pure: callers decide whether the returned document
 * should be committed (this is derived state, never an undo step).
 */
export function refreshDatumFrames(
  doc: Doc,
  faceFrames: ReadonlyMap<string, PlaneFrame>,
  resolvedPlanes: ReadonlyMap<string, PlaneFrame> = new Map(),
): Doc {
  const frames = new Map<string, PlaneFrame>();
  let changed = false;

  const updateRef = (ref: PlaneRef): PlaneRef => {
    if (ref.kind === "world") return ref;
    const raw =
      ref.kind === "face"
        ? faceFrames.get(faceRefKey(ref.ref))
        : frames.get(ref.featureId);
    const frame = raw ? stabilizeFrame(raw, ref.frame) : undefined;
    return frame && !framesClose(frame, ref.frame) ? { ...ref, frame } : ref;
  };

  const features = doc.features.map((feature) => {
    if (isDatumPlaneFeature(feature)) {
      const definition = feature.definition;
      const nextDefinition = mapDatumPlaneRefs(definition, updateRef);
      const frame = datumDefinitionFrame(nextDefinition) ?? resolvedPlanes.get(feature.id) ?? feature.frame;
      frames.set(feature.id, frame);
      if (nextDefinition === definition && framesClose(frame, feature.frame)) {
        return feature;
      }
      changed = true;
      return { ...feature, definition: nextDefinition, frame };
    }

    if (isSketchFeature(feature)) frames.set(feature.id, supportFrame(updateRef(feature.support)));
    if (isSketchFeature(feature) && feature.support.kind === "datum") {
      const support = feature.support;
      const frame = frames.get(support.featureId);
      if (!frame || framesClose(frame, support.frame)) return feature;
      changed = true;
      return { ...feature, support: { ...support, frame } };
    }

    return feature;
  });

  return changed ? { ...doc, features } : doc;
}
