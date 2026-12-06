import { CoordinatesField } from "./BodyTransformFields";
import { AngleField } from "./AngleField";
import type { BodyPatternFeature } from "../core/doc/types";
import { patternParameterError, type BodyOwner } from "../core/doc/bodies";

export function patternTitle(feature?: BodyPatternFeature | null) {
  return `${feature?.circular ? "Circular" : "Linear"} ${feature?.cutFeatureId ? "cut" : "body"} pattern`;
}

export function BodyPatternControls({ feature, sourceName, originalName, bodies, axes, ready, error, onChange, onApply, onCancel }: {
  feature: BodyPatternFeature;
  sourceName?: string;
  originalName?: string;
  bodies: BodyOwner[];
  axes: { id: string; name: string }[];
  ready: boolean;
  error?: string;
  onChange: (feature: BodyPatternFeature) => void;
  onApply: () => void;
  onCancel: () => void;
}) {
  const circular = feature.circular;
  const second = feature.secondDirection;
  const total = feature.count * (second?.count ?? 1);
  const skipped = feature.skippedInstances ?? [];
  const activeSkipped = skipped.filter(i => i <= feature.count).length;
  const copies = total - activeSkipped - 1;
  const message = patternParameterError(feature) ?? error;
  const valid = ready && !message;
  return <form className="body-controls body-feature-form" onSubmit={event => {
    event.preventDefault();
    if (valid) onApply();
  }}>
    {feature.cutFeatureId && <div className="feature-row"><span className="detail-key">Source cut</span><span>{sourceName ?? "Missing cut"}</span></div>}
    {originalName && <label className="feature-row"><span className="detail-key">Also repeat</span>
      <span><input type="checkbox" checked={!!feature.includeOriginalCut} onChange={event =>
        onChange({ ...feature, includeOriginalCut: event.currentTarget.checked || undefined })} /> {originalName}</span>
    </label>}
    <label className="feature-row"><span className="detail-key">Body</span>
      <select className="detail-select" aria-label="Pattern body" disabled={!!feature.cutFeatureId} data-initial-focus value={feature.targetBodyId}
        onChange={event => onChange({ ...feature, targetBodyId: event.target.value })}>
        {!bodies.some(body => body.id === feature.targetBodyId) && <option value={feature.targetBodyId}>Missing body</option>}
        {bodies.map(body => <option key={body.id} value={body.id}>{body.bodyName ?? body.name}</option>)}
      </select>
    </label>
    {feature.cutFeatureId && <>
      <span className="detail-key">Layout</span>
      <div className="seg" role="group" aria-label="Cut pattern layout">
        {(["Linear", "Circular"] as const).map(layout => {
          const useCircle = layout === "Circular";
          const active = useCircle === !!circular;
          return <button key={layout} type="button" className={`seg-option${active ? " is-active" : ""}`}
            aria-pressed={active} onClick={() => {
              if (active) return;
              const next: BodyPatternFeature = { ...feature, skippedInstances: undefined, axis: useCircle ? "Z" : "X",
                circular: useCircle ? { pivot: [0, 0, 0], sweep: 360 } : undefined };
              if (next.name === patternTitle(feature)) next.name = patternTitle(next);
              onChange(next);
            }}>{layout}</button>;
        })}
      </div>
    </>}
    {circular ? <label className="feature-row"><span className="detail-key">Rotation axis</span>
      <select className="detail-select" aria-label="Rotation axis" value={circular.datumAxisId ? "datum/" + circular.datumAxisId : feature.axis}
        onChange={event => {
          const value = event.currentTarget.value;
          const datumAxisId = value.startsWith("datum/") ? value.slice(6) : undefined;
          onChange({ ...feature, axis: datumAxisId ? feature.axis : value as BodyPatternFeature["axis"], circular: { ...circular, datumAxisId } });
        }}>
        {["X", "Y", "Z"].map(axis => <option key={axis} value={axis}>World {axis}</option>)}
        {circular.datumAxisId && !axes.some(a => a.id === circular.datumAxisId) && <option value={"datum/" + circular.datumAxisId}>Missing datum axis</option>}
        {axes.map(axis => <option key={axis.id} value={"datum/" + axis.id}>{axis.name}</option>)}
      </select>
    </label> : <label className="feature-row"><span className="detail-key">Direction</span>
      <select className="detail-select" aria-label="Pattern direction" value={feature.axis}
        onChange={event => onChange({ ...feature, axis: event.target.value as BodyPatternFeature["axis"] })}>
        {(["X", "Y", "Z"] as const).map(axis => <option key={axis} value={axis} disabled={axis === second?.axis}>World {axis}</option>)}
      </select>
    </label>}
    <label className="feature-row"><span className="detail-key">Count</span>
      <input className="detail-input" type="number" aria-label="Instance count including original" min="2" max="256"
        value={Number.isFinite(feature.count) ? feature.count : ""} onChange={event => onChange({ ...feature, count: event.currentTarget.valueAsNumber })} />
    </label>
    {circular ? <>
      <AngleField signed label="Sweep" ariaLabel="Pattern sweep" testId="body-pattern-sweep" value={circular.sweep}
        onChange={sweep => onChange({ ...feature, circular: { ...circular, sweep } })} />
      {!circular.datumAxisId && <CoordinatesField pivot value={circular.pivot} onChange={pivot => onChange({ ...feature, circular: { ...circular, pivot } })} />}
    </> : <label className="feature-row"><span className="detail-key">Pitch (mm)</span>
      <input className="detail-input" type="number" aria-label="Pattern pitch in millimetres" step="any"
        value={Number.isFinite(feature.pitch) ? feature.pitch : ""} onChange={event => onChange({ ...feature, pitch: event.currentTarget.valueAsNumber })} />
    </label>}
    {!circular && !feature.cutFeatureId && <label className="feature-row"><span className="detail-key">Second direction</span>
      <select className="detail-select" aria-label="Second world axis" value={second?.axis ?? ""} onChange={event => {
        const axis = event.currentTarget.value as BodyPatternFeature["axis"] | "";
        onChange({ ...feature, skippedInstances: undefined, secondDirection: axis ? { count: second?.count ?? 2, pitch: second?.pitch ?? feature.pitch, axis } : undefined });
      }}>
        <option value="">None</option>
        {(["X", "Y", "Z"] as const).map(axis => <option key={axis} value={axis} disabled={axis === feature.axis}>World {axis}</option>)}
      </select>
    </label>}
    {!second && (!circular || feature.cutFeatureId) && <details className="pattern-omissions">
      <summary>Skip instances{activeSkipped > 0 && ` · ${activeSkipped} skipped`}</summary>
      <div role="group" aria-label={feature.cutFeatureId ? "Skip repeated cuts" : "Skip repeated bodies"}>
        {Array.from({ length: Math.min(256, Math.floor(feature.count)) - 1 }, (_, index) => {
          const station = index + 2;
          const omitted = skipped.includes(station);
          return <button key={station} type="button" className="small-chip" aria-label={`Skip instance ${station}`}
            aria-pressed={omitted} onClick={() => {
              const next = omitted ? skipped.filter(i => i !== station) : [...skipped, station].sort((a, b) => a - b);
              onChange({ ...feature, skippedInstances: next.length ? next : undefined });
            }}>{station}</button>;
        })}
      </div>
    </details>}
    {second && <>
      <label className="feature-row"><span className="detail-key">Rows</span>
        <input type="number" className="detail-input" aria-label="Second direction count" min="2" max="256"
          value={Number.isFinite(second.count) ? second.count : ""} onChange={event =>
            onChange({ ...feature, secondDirection: { ...second, count: event.currentTarget.valueAsNumber } })} />
      </label>
      <label className="feature-row"><span className="detail-key">Row pitch (mm)</span>
        <input type="number" className="detail-input" aria-label="Second direction pitch" step="any"
          value={Number.isFinite(second.pitch) ? second.pitch : ""} onChange={event =>
            onChange({ ...feature, secondDirection: { ...second, pitch: event.currentTarget.valueAsNumber } })} />
      </label>
    </>}
    <div role="status" className="combine-feedback">{message ?? (ready && feature.cutFeatureId ? `${(total - activeSkipped) * (feature.includeOriginalCut ? 2 : 1)} cuts on one body` : ready ? `1 original + ${copies} ${copies === 1 ? "copy" : "copies"}` : "Checking pattern…")}</div>
    <div className="body-actions">
      <button type="button" className="grid-option" onClick={onCancel}>Cancel</button>
      <button className="text-action is-primary" disabled={!valid}>Apply</button>
    </div>
  </form>;
}
