import type { DatumPlaneFeature, SplitBodyFeature, WorldPlane } from "../core/doc/types";

export function SplitBodyControls({ feature, bodies, datums, error, ready, onChange, onApply, onCancel }: {
  feature: SplitBodyFeature;
  bodies: { id: string; name: string }[];
  datums: DatumPlaneFeature[];
  error?: string;
  ready: boolean;
  onChange: (feature: SplitBodyFeature) => void;
  onApply: () => void;
  onCancel: () => void;
}) {
  const support = feature.plane;
  const planeValue = support.kind === "world" ? support.plane : `datum/${support.featureId}`;
  return <form className="body-controls combine-controls" onSubmit={event => {
    event.preventDefault();
    if (ready) onApply();
  }}>
    <label className="feature-row"><span className="detail-key">Body</span>
      <select className="detail-select" aria-label="Body to split" data-initial-focus value={feature.targetBodyId}
        onChange={event => onChange({ ...feature, targetBodyId: event.target.value })}>
        {!bodies.some(body => body.id === feature.targetBodyId) && <option value={feature.targetBodyId}>Missing body</option>}
        {bodies.map(body => <option key={body.id} value={body.id}>{body.name}</option>)}
      </select>
    </label>
    <label className="feature-row"><span className="detail-key">Plane</span>
      <select className="detail-select" aria-label="Splitting plane" value={planeValue} onChange={event => {
        const value = event.target.value;
        onChange({ ...feature, plane: value.startsWith("datum/") ? { kind: "datum", featureId: value.slice(6) }
          : { kind: "world", plane: value as WorldPlane } });
      }}>
        {(["XY", "XZ", "YZ"] as const).map(plane => <option key={plane}>{plane}</option>)}
        {support.kind === "datum" && !datums.some(d => d.id === support.featureId) && <option value={planeValue}>Missing plane</option>}
        {datums.map(d => <option key={d.id} value={`datum/${d.id}`}>{d.name}</option>)}
      </select>
    </label>
    <div role="status" className="combine-feedback">{error ?? (ready ? "Two bodies, one on each side of the plane." : "Checking split…")}</div>
    <div className="body-actions">
      <button type="button" className="grid-option" onClick={onCancel}>Cancel</button>
      <button className="grid-option" disabled={!ready}>Apply</button>
    </div>
  </form>;
}
