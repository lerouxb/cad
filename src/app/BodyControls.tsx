import { CoordinatesField, WorldAxisField } from "./BodyTransformFields";
import type { ReactNode } from "react";
import { AngleField } from "./AngleField";
import { objectNameInput } from "../ui/objectNameInput";
import type {
  BodyAppearance,
  MoveBodyFeature,
} from "../core/doc/types";

import type { BodyOwner } from "../core/doc/bodies";

export function BodyControls({
  owner,
  creatorChip,
  isolated,
  canMove,
  onRename,
  onAppearance,
  onIsolate,
  onMove,
  onCombine,
  onSplit,
  onShell,
  onMirror,
  onPattern,
  onHole,
}: {
  owner: BodyOwner;
  creatorChip: boolean;
  isolated: boolean;
  canMove: boolean;
  onRename: (name: string) => void;
  onAppearance: () => void;
  onIsolate: () => void;
  onMove: () => void;
  onCombine?: () => void;
  onMirror?: () => void;
  onShell?: () => void;
  onSplit?: () => void;
  onHole?: () => void;
  onPattern?: (circular: boolean) => void;
}) {
  const name = owner.bodyName ?? owner.name;
  return (
    <div className="body-controls">
      <form
        key={name}
        className="body-rename-form"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("bodyLabel");
          if (typeof value === "string" && value.trim() && value.trim() !== name)
            onRename(value.trim());
        }}
      >
        <label className="feature-row body-name-row">
          <span className="detail-key">Body</span>
          <input
            data-initial-focus
            aria-label="Body name"
            {...objectNameInput}
            name="bodyLabel"
            className="detail-input"
            defaultValue={name}
            required
          />
        </label>
        <button className="text-action is-primary" type="submit">
          Rename
        </button>
      </form>
      {creatorChip && (
        <button className="grid-option" onClick={onAppearance}>
          Appearance…
        </button>
      )}
      {onHole && <button type="button" className="grid-option" onClick={onHole}>Hole…</button>}
      {onPattern && <button type="button" className="grid-option" onClick={() => onPattern(false)}>Linear pattern…</button>}
      {onPattern && <button type="button" className="grid-option" onClick={() => onPattern(true)}>Circular pattern…</button>}
      {onMirror && <button type="button" className="grid-option" onClick={onMirror}>Mirror body…</button>}
      {onShell && <button type="button" className="grid-option" onClick={onShell}>Shell body…</button>}
      {onSplit && <button type="button" className="grid-option" onClick={onSplit}>Split body…</button>}
      {onCombine && <button type="button" className="grid-option" onClick={onCombine}>Combine…</button>}
      <button className="grid-option" disabled={!canMove} onClick={onIsolate}>
        {isolated ? "End isolation" : "Isolate"}
      </button>
      <button className="grid-option" disabled={!canMove} onClick={onMove}>
        Move…
      </button>
    </div>
  );
}

const bodyColours = [
  ["Porcelain", "#f5f2e8"], ["Pewter", "#a9afb2"], ["Graphite", "#535b63"], ["Indigo", "#667ea1"],
  ["Patina", "#689687"], ["Ochre", "#c29c66"], ["Walnut", "#a8795b"], ["Oxide", "#b5695e"],
] as const;

export function AppearanceControls({
  name,
  value,
  onPreview,
  onCancel,
  onApply,
}: {
  name: string;
  value?: BodyAppearance;
  onPreview: (value?: BodyAppearance) => void;
  onCancel: () => void;
  onApply: () => void;
}) {
  const appearance: BodyAppearance = value ?? {
    color: "#f5f2e8",
    material: "plastic",
    finish: "matte",
  };
  const selectedColour = bodyColours.find(([, colour]) => colour === appearance.color.toLowerCase());
  return (
    <form
      className="body-controls appearance-controls-form"
      onSubmit={(event) => {
        event.preventDefault();
        onApply();
      }}
    >
      <div className="appearance-name">{name}</div>
      <label className="feature-row">
        <span className="detail-key">Material</span>
        <select
          data-initial-focus
          aria-label="Body material"
          className="detail-select"
          value={appearance.material}
          onChange={(event) => {
            const material = event.target.value as BodyAppearance["material"];
            const colors = { metal: "#bbbcc0", wood: "#ae8058", plastic: "#f5f2e8" };
            onPreview({ ...appearance, material, color: colors[material] });
          }}
        >
          <option value="plastic">Plastic</option>
          <option value="metal">Metal</option>
          <option value="wood">Wood</option>
        </select>
      </label>
      <fieldset className="body-colours">
        <legend className="detail-key">Colour</legend>
        <div className="body-colour-card">
          {bodyColours.map(([label, colour]) => (
            <button type="button" key={colour} aria-pressed={selectedColour?.[1] === colour}
              onClick={() => onPreview({ ...appearance, color: colour })}>
              <span className="paint-sample" style={{ backgroundColor: colour }} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div className="body-colour-detail">
          <output>{selectedColour?.[0] ?? appearance.color.toUpperCase()}</output>
          <label className="custom-body-colour">Custom colour…
            <input aria-label="Custom colour" type="color" value={appearance.color}
              onChange={event => onPreview({ ...appearance, color: event.target.value })} />
          </label>
        </div>
      </fieldset>
      <label className="feature-row">
        <span className="detail-key">Finish</span>
        <select
          aria-label="Body finish"
          className="detail-select"
          value={appearance.finish}
          onChange={(event) =>
            onPreview({ ...appearance, finish: event.target.value as BodyAppearance["finish"] })
          }
        >
          <option value="matte">Matte</option>
          <option value="satin">Satin</option>
          <option value="gloss">Gloss</option>
        </select>
      </label>
      <div className="body-actions">
        <button type="button" className="grid-option" onClick={() => onPreview(undefined)}>
          Default
        </button>
        <button type="button" className="grid-option" onClick={onCancel}>
          Cancel
        </button>
        <button className="text-action is-primary" type="submit">Apply</button>
      </div>
    </form>
  );
}
export function MoveBodyControls({
  move,
  alignmentRows,
  onCopyChange,
  bodies,
  ready,
  error,
  onChange,
  onApply,
  onCancel,
}: {
  move: MoveBodyFeature;
  alignmentRows: ReactNode;
  onCopyChange: (copy: boolean) => void;
  bodies: BodyOwner[];
  ready: boolean;
  error?: string;
  onChange: (move: MoveBodyFeature) => void;
  onApply: () => void;
  onCancel: () => void;
}) {
  const rotation = move.rotation;
  const valid = ready && (move.alignment ? Boolean(move.alignment.source && move.alignment.destination) : rotation ? rotation.angle % 360 !== 0 : move.delta.some(value => value !== 0));
  return (
    <form
      className="body-controls body-feature-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onApply();
      }}
    >
      <div className="seg" role="group" aria-label={rotation ? "Rotation operation" : "Translation operation"}>
        {(["Move", "Copy"] as const).map(label => (
          <button type="button" className={Boolean(move.copy) === (label === "Copy") ? "seg-option is-active" : "seg-option"}
            key={label} aria-pressed={Boolean(move.copy) === (label === "Copy")}
            onClick={() => onCopyChange(label === "Copy")}>{label}</button>
        ))}
      </div>
      {!bodies.some(body => body.id === move.targetBodyId) && (
        <label className="feature-row"><span className="detail-key">Body</span>
          <select className="detail-select" aria-label="Replace missing body" value={move.targetBodyId}
            onChange={event => onChange({ ...move, targetBodyId: event.target.value })}>
            <option value={move.targetBodyId}>Missing body</option>
            {bodies.map(body => <option key={body.id} value={body.id}>{body.bodyName ?? body.name}</option>)}
          </select>
        </label>
      )}
      <label className="feature-row"><span className="detail-key">Transform</span>
        <select className="detail-select" aria-label="Transform" value={move.alignment ? "align" : rotation ? "rotate" : "translate"}
          onChange={event => onChange({ ...move, delta: [0,0,0], alignment: event.target.value === "align" ? { clearance: 0 } : undefined, rotation: event.target.value === "rotate"
            ? { axis: "Z", pivot: [0,0,0], angle: 90 } : undefined })}>
          <option value="translate">Translate</option><option value="rotate">Rotate</option><option value="align">Align faces</option>
        </select>
      </label>
      {move.alignment && <>{alignmentRows}<label className="feature-row"><span className="detail-key">Clearance</span>
        <input aria-label="Signed clearance" className="detail-input" type="number" step="any" value={move.alignment.clearance} onChange={event => {
          if (Number.isFinite(event.target.valueAsNumber)) onChange({ ...move, alignment: { ...move.alignment!, clearance: event.target.valueAsNumber } });
        }} /><span>mm</span></label></>}
      {rotation && <>
        <WorldAxisField axis={rotation.axis} onChange={axis => onChange({ ...move, rotation: { ...rotation, axis } })} />
        <AngleField signed label="Angle" ariaLabel="Rotation angle" testId="body-rotation-angle" value={rotation.angle}
          onChange={angle => onChange({ ...move, rotation: { ...rotation, angle } })} />
      </>}
      {!move.alignment && <CoordinatesField key={rotation ? "pivot" : "delta"} pivot={Boolean(rotation)} value={rotation?.pivot ?? move.delta}
        onChange={value => onChange(rotation ? { ...move, rotation: { ...rotation, pivot: value } } : { ...move, delta: value })} />}
      {error && <div role="status">{error}</div>}
      <div className="body-actions">
        <button type="button" className="grid-option" onClick={onCancel}>
          Cancel
        </button>
        <button className="grid-option" disabled={!valid}>
          Apply
        </button>
      </div>
    </form>
  );
}
