import type { BodyRotation } from "../core/doc/types";
import type { Vec3 } from "../core/types";

export function WorldAxisField({ axis, onChange }: { axis: BodyRotation["axis"]; onChange: (axis: BodyRotation["axis"]) => void }) {
  return <label className="feature-row"><span className="detail-key">World axis</span>
    <select className="detail-select" aria-label="World axis" value={axis}
      onChange={event => onChange(event.target.value as BodyRotation["axis"])}>
      {["X", "Y", "Z"].map(name => <option key={name}>{name}</option>)}
    </select>
  </label>;
}

export function CoordinatesField({ value, pivot = false, onChange }: { value: Vec3; pivot?: boolean; onChange: (value: Vec3) => void }) {
  return (["X", "Y", "Z"] as const).map((axis, i) => <label className="feature-row" key={axis}>
    <span className="detail-key">{pivot ? `Pivot ${axis}` : axis}</span>
    <input type="number" step="any" data-initial-focus={i === 0 || undefined}
      aria-label={`${pivot ? "Pivot" : "Move"} ${axis}`} required className="detail-input" defaultValue={value[i]}
      onChange={event => {
        if (!Number.isFinite(event.currentTarget.valueAsNumber)) return;
        const next: [number, number, number] = [...value];
        next[i] = event.currentTarget.valueAsNumber;
        onChange(next);
      }} />
    <span>mm</span>
  </label>);
}
