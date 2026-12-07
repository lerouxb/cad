import { useEffect } from "react";
import { frameFromHint } from "../core/doc/support";
import type { BodyFaceTarget, SeamFeature } from "../core/doc/types";
import type { RenderedBody } from "../core/kernel/protocol";
import type { Viewport } from "../viewer/Viewport";
import { PlanarFaceChoices, planeLabel } from "./PlanarFaceChoices";

function rimFootprint(target: BodyFaceTarget, bodies: readonly RenderedBody[], axes: readonly (readonly number[])[]) {
  const mesh = bodies.find(body => body.id === target.bodyId)?.mesh;
  const group = mesh?.faceGroups.find(g => g.ref === target.ref) ?? mesh?.faceGroups.find(g =>
    g.ref?.source === target.ref.source && g.ref.role === target.ref.role &&
    JSON.stringify(g.ref.hint.centroid) === JSON.stringify(target.ref.hint.centroid));
  if (!mesh || !group) return null;
  return axes.flatMap(axis => {
    let min = Infinity, max = -Infinity;
    for (let i = group.start; i < group.start + group.count; i++) {
      const start = mesh.indices[i]! * 3;
      const value = axis.reduce((n, d, j) => n + d * mesh.positions[start + j]!, 0);
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    return [min, max];
  });
}
export function opposingRim(feature: SeamFeature, face: BodyFaceTarget, bodies: readonly RenderedBody[]) {
  const lip = feature.rim.hint.normal;
  const mate = face.ref.hint.normal;
  if (feature.targetBodyId === face.bodyId || face.ref.hint.surfaceType !== "PLANE" ||
    !lip || !mate || lip.reduce((sum, n, i) => sum + n * mate[i]!, 0) > -0.99999) return false;
  const frame = frameFromHint(feature.rim.hint);
  if (!frame) return false;
  const axes = [frame.xAxis, frame.yAxis];
  const a = rimFootprint({ bodyId: feature.targetBodyId, ref: feature.rim }, bodies, axes);
  const b = rimFootprint(face, bodies, axes);
  // A coarse filter for the picker. The worker tests the exact outer wires.
  return a !== null && b !== null && a.every((value, i) => Math.abs(value - b[i]!) < 0.1);
}

type Row = "rim" | "mate";
interface Props {
  feature: SeamFeature;
  viewport: Viewport | null;
  bodies: readonly RenderedBody[];
  name: (id: string) => string;
  ready: boolean;
  error?: string;
  picking?: Row;
  startPick: (row: Row) => void;
  onPick: (row: Row, face: BodyFaceTarget) => void;
  onChange: (feature: SeamFeature) => void;
  onCancel: () => void;
  onApply: () => void;
}

export function SeamControls({ feature, viewport, bodies, name, ready, error, picking, startPick, onPick, onChange, onCancel, onApply }: Props) {
  const rim = { bodyId: feature.targetBodyId, ref: feature.rim };
  const mate = feature.mate;
  useEffect(() => {
    if (!viewport || picking || !mate) return;
    const frame = frameFromHint(feature.rim.hint);
    if (!frame) return;
    viewport.setSection(frame.origin, frame.xAxis, 0, false);
    return () => viewport.setSection(null);
  }, [viewport, feature.rim, picking, mate]);
  return <form className="body-controls body-feature-form" onSubmit={event => {
    event.preventDefault();
    if (ready) onApply();
  }}>
    {(["rim", "mate"] as const).map(row => {
      const target = row === "rim" ? rim : mate;
      const label = row === "rim" ? "Lip on" : "Groove in";
      return <div key={row}>
        <div className="feature-row"><span className="detail-key">{label}</span>
          <span>{target ? name(target.bodyId) + " · " + planeLabel(target) : "Choose opposing rim"}</span>
          <button type="button" className="text-action" onClick={() => startPick(row)}>Pick</button>
        </div>
        {picking === row && <PlanarFaceChoices bodies={bodies} label={label + " face"} name={name}
          accept={row === "mate" ? face => opposingRim(feature, face, bodies) : undefined}
          onPick={face => onPick(row, face)} />}
      </div>;
    })}
    <button className="grid-option" type="button" disabled={!mate || !!picking}
      onClick={() => mate && onChange({ ...feature, targetBodyId: mate.bodyId, rim: mate.ref, mate: rim })}>Swap lip and groove</button>
    <label className="feature-row"><span className="detail-key">Flank clearance</span>
      <input aria-label="Flank clearance" type="number" min="0.05" max="0.6" step="0.01" required value={Number.isFinite(feature.clearance) ? feature.clearance : ""}
        onChange={event => onChange({ ...feature, clearance: event.currentTarget.valueAsNumber })} /> mm
    </label>
    {error && <div role="status" className="combine-feedback">{error}</div>}
    <div className="body-actions"><button type="button" className="grid-option" onClick={onCancel}>Cancel</button>
      <button className="grid-option" disabled={!ready || !!picking}>Apply</button></div>
  </form>;
}
