import type { ReactNode } from "react";
import type { DatumPlaneFeature, MirrorBodyFeature, SplitBodyFeature, WorldPlane } from "../core/doc/types";

export function PlaneBodyControls({ feature, sourceName, bodies, datums, facePicker, error, ready, onChange, onApply, onCancel }: {
  feature: SplitBodyFeature | MirrorBodyFeature;
  bodies: { id: string; name: string }[];
  datums: DatumPlaneFeature[];
  sourceName?: string;
  facePicker?: ReactNode;
  error?: string;
  ready: boolean;
  onChange: (feature: SplitBodyFeature | MirrorBodyFeature) => void;
  onApply: () => void;
  onCancel: () => void;
}) {
  const support = feature.plane;
  const planeValue = support.kind === "world" ? support.plane : support.kind === "face" ? "face" : `datum/${support.featureId}`;
  const result = feature.type === "mirror"
    ? (feature.cutFeatureId ? "The reflected cut removes material from the same body." : "The original and its reflected copy are separate bodies.")
    : "Two bodies, one on each side of the plane.";
  return <form className="body-controls body-feature-form" onSubmit={event => {
    event.preventDefault();
    if (ready) onApply();
  }}>
    {feature.type === "mirror" && feature.cutFeatureId && <div className="feature-row"><span className="detail-key">Source cut</span><span>{sourceName ?? "Missing cut"}</span></div>}
    <label className="feature-row"><span className="detail-key">Body</span>
      <select className="detail-select" disabled={feature.type === "mirror" && !!feature.cutFeatureId} aria-label={`Body to ${feature.type}`} data-initial-focus value={feature.targetBodyId}
        onChange={event => onChange({ ...feature, targetBodyId: event.target.value })}>
        {!bodies.some(body => body.id === feature.targetBodyId) && <option value={feature.targetBodyId}>Missing body</option>}
        {bodies.map(body => <option key={body.id} value={body.id}>{body.name}</option>)}
      </select>
    </label>
    <label className="feature-row"><span className="detail-key">Plane</span>
      <select className="detail-select" aria-label={feature.type === "split" ? "Splitting plane" : "Mirror plane"} value={planeValue} onChange={event => {
        const value = event.target.value;
        onChange({ ...feature, plane: value.startsWith("datum/") ? { kind: "datum", featureId: value.slice(6) }
          : { kind: "world", plane: value as WorldPlane } });
      }}>
        {(["XY", "XZ", "YZ"] as const).map(plane => <option key={plane}>{plane}</option>)}
        {support.kind === "face" && <option value="face">{bodies.find(body => body.id === support.bodyId)?.name ?? "Missing body"} · planar face</option>}
        {support.kind === "datum" && !datums.some(d => d.id === support.featureId) && <option value={planeValue}>Missing plane</option>}
        {datums.map(d => <option key={d.id} value={`datum/${d.id}`}>{d.name}</option>)}
      </select>
    </label>
    {facePicker}
    <div role="status" className="combine-feedback">{error ?? (ready ? result : `Checking ${feature.type}…`)}</div>
    <div className="body-actions">
      <button type="button" className="grid-option" onClick={onCancel}>Cancel</button>
      <button className="grid-option" disabled={!ready}>Apply</button>
    </div>
  </form>;
}
