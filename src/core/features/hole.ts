import { sketchToWorld, worldPlaneFrame } from "../doc/support";
import type { HoleFeature, HoleSeat } from "../doc/types";
import type { FeatureResult } from "../rebuild/types";
import type { PlaneFrame } from "../types";

export const holePresets = {
  "m3-clearance": { label: "M3 clearance", diameter: 3.4 },
  "m3-tap": { label: "M3 tap drill", diameter: 2.5 },
};

export function holeDiameter(size: HoleFeature["size"]) {
  return typeof size === "number" ? size : holePresets[size].diameter;
}

export function seatDepth(seat: HoleSeat, shank: number) {
  return seat.kind === "counterbore" ? seat.depth : (seat.diameter - shank) / (2 * Math.tan(seat.angle * Math.PI / 360));
}

export function resolveHole(feature: HoleFeature, history: ReadonlyMap<string, FeatureResult>) {
  const diameter = holeDiameter(feature.size);
  if (!Number.isFinite(diameter) || diameter <= 0) throw new Error("Enter a positive hole diameter.");
  if (!Number.isFinite(feature.depth) || feature.depth <= 0) throw new Error("Enter a positive drilling depth.");
  if (!feature.centres.length) throw new Error("Pick one or more points from a visible sketch.");
  if (feature.seat) {
    const seat = feature.seat;
    if (!Number.isFinite(seat.diameter) || seat.diameter <= diameter) throw new Error("Head diameter must exceed shank diameter.");
    if (seat.kind === "countersink" && !(seat.angle > 0 && seat.angle < 180)) throw new Error("Enter an included angle between 0° and 180°.");
    const depth = seatDepth(seat, diameter);
    if (!Number.isFinite(depth) || depth <= 0) throw new Error("Enter a positive seat depth.");
    if (feature.end === "blind" && depth >= feature.depth) throw new Error("Hole depth must exceed seat depth.");
  }
  let plane: PlaneFrame | undefined;
  const centres = feature.centres.map(({ sketchId, pointId }, i) => {
    const source = history.get(sketchId);
    if (source && source.status !== "ok") {
      throw new Error(`Centre ${i + 1} needs ${source.name}. Restore the sketch and its support or remove the centre.`);
    }
    const sketch = source?.output;
    const point = sketch?.kind === "sketch" && sketch.sketch.points.find(p => p.id === pointId);
    if (sketch?.kind !== "sketch" || !point) throw new Error(`Centre ${i + 1} is missing from ${source?.name ?? "its sketch"}. Remove it or restore its source.`);
    const frame = sketch.frame ?? worldPlaneFrame("XY");
    const reference = plane ??= frame;
    const origin = sketchToWorld(frame, [point.x, point.y]);
    const alignment = frame.normal.reduce((sum, n, j) => sum + n * reference.normal[j]!, 0);
    const separation = origin.reduce((sum, v, j) => sum + (v - reference.origin[j]!) * reference.normal[j]!, 0);
    if (Math.abs(alignment) < 1 - 1e-8 || Math.abs(separation) > 1e-6) throw new Error("Choose hole centres on the same sketch plane.");
    return { key: JSON.stringify([sketchId, pointId]), frame: { ...reference, origin } };
  });
  return { kind: "hole" as const, targetBodyId: feature.targetBodyId, centres, diameter, seat: feature.seat, end: feature.end, depth: feature.depth };
}
