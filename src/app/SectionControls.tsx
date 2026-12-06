import { useEffect, useState } from "react";
import { frameFromHint, worldPlaneFrame } from "../core/doc/support";
import { faceRefKey, type BodyStats, type TopoRef } from "../core/kernel/protocol";
import type { PlaneFrame } from "../core/types";
import type { Viewport } from "../viewer/Viewport";

import type { SavedSection } from "../core/doc/types";
import { objectNameInput } from "../ui/objectNameInput";

type Source = { id: string; label: string; frame: PlaneFrame };

function limits(frame: PlaneFrame, bounds: BodyStats["bounds"]) {
  const values = [];
  for (const x of [bounds[0], bounds[3]]) for (const y of [bounds[1], bounds[4]]) for (const z of [bounds[2], bounds[5]]) {
    values.push((x - frame.origin[0]) * frame.normal[0] + (y - frame.origin[1]) * frame.normal[1] + (z - frame.origin[2]) * frame.normal[2]);
  }
  return [Math.floor(Math.min(...values, 0)), Math.ceil(Math.max(...values, 0))] as const;
}

export function SectionControls({ viewport, bounds, datums, selectedFace, saved, onSave, onRemove, onCheckFit, onClose }: {
  onCheckFit?: (name: string) => void;
  saved: readonly SavedSection[]; onSave: (section: SavedSection) => void; onRemove: (name: string) => void;
  viewport: Viewport; bounds: BodyStats["bounds"]; datums: Source[]; selectedFace?: TopoRef; onClose: () => void;
}) {
  const faceFrame = selectedFace?.hint.surfaceType === "PLANE" && frameFromHint(selectedFace.hint);
  const face = selectedFace && faceFrame ? { id: "face:" + faceRefKey(selectedFace), label: "Selected planar face", frame: faceFrame } : null;
  const worlds = (["XY", "XZ", "YZ"] as const).map(id => ({ id, label: id, frame: worldPlaneFrame(id) }));
  // A picked face becomes a view plane. Looking at a different face or hiding
  // its source body must not move that plane while inspecting the section.
  const [picked, setPicked] = useState<Source | null>(face);
  const [sourceId, setSourceId] = useState(face?.id ?? "XY");
  const [snapshot, setSnapshot] = useState<Source | null>(null);
  const [name, setName] = useState("");
  const key = name.trim();
  const existing = saved.some(section => section.name === key);
  const sources = [...worlds, ...(snapshot ? [snapshot] : []), ...datums, ...(picked ? [{ ...picked, label: face && face.id !== picked.id ? "Previous planar face" : picked.label }] : []), ...(face && face.id !== picked?.id ? [face] : [])];
  const source = sources.find(s => s.id === sourceId);
  const [offset, setOffset] = useState(() => face ? 0 : Number(((bounds[2] + bounds[5]) / 2).toFixed(2)));
  const [flip, setFlip] = useState(false);
  const frame = source?.frame;
  const [min, max] = frame ? limits(frame, bounds) : [0, 0];
  const normal = frame?.normal, origin = frame?.origin;
  // World and datum frames can be reconstructed by the caller each render.
  const nx = normal?.[0], ny = normal?.[1], nz = normal?.[2];
  const x = origin?.[0], y = origin?.[1], z = origin?.[2];
  useEffect(() => {
    if (x !== undefined && y !== undefined && z !== undefined && nx !== undefined && ny !== undefined && nz !== undefined)
      viewport.setSection([x, y, z], [nx, ny, nz], offset, flip);
    else viewport.setSection(null);
  }, [viewport, x, y, z, nx, ny, nz, offset, flip]);
  useEffect(() => () => viewport.setSection(null), [viewport]);
  const savedHere = saved.find(s => source && s.name === key && s.offset === offset && s.flip === flip &&
    JSON.stringify(s.frame) === JSON.stringify(source.frame));
  return <section className="section-controls navigation-panel" aria-label="Section view">
    <strong>Section view</strong>
    <label>Plane <select aria-label="Section plane" value={sourceId} onChange={event => {
      const next = sources.find(s => s.id === event.target.value)!;
      if (next === face) setPicked(face);
      setSourceId(next.id);
      if (worlds.some(world => world.id === next.id)) {
        const centre = next.frame.normal.reduce((sum, component, axis) => sum + component * (bounds[axis]! + bounds[axis + 3]!) / 2, 0);
        setOffset(Number(centre.toFixed(2)));
      } else setOffset(0);
    }}>
      {!source && <option value={sourceId}>Plane unavailable</option>}
      {sources.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
    </select></label>
    <label>Offset <input aria-label="Section offset in millimetres" type="number" step="any" value={offset}
      onChange={e => { if (Number.isFinite(e.target.valueAsNumber)) setOffset(e.target.valueAsNumber); }} /> mm</label>
    <input type="range" aria-label="Slide section plane" min={Math.min(min, offset)} max={Math.max(max, offset)}
      step="0.01" value={offset} onChange={e => setOffset(e.target.valueAsNumber)} />
    {saved.length > 0 && <label>Recall <select aria-label="Recall saved section" value="" onChange={event => {
      const section = saved.find(s => s.name === event.target.value);
      if (!section) return;
      const world = worlds.find(w => w.id === section.planeLabel && JSON.stringify(w.frame) === JSON.stringify(section.frame));
      if (world) setSourceId(world.id);
      else {
        setSnapshot({ id: "snapshot", label: section.planeLabel, frame: section.frame });
        setSourceId("snapshot");
      }
      setOffset(section.offset);
      setFlip(section.flip);
      setName(section.name);
    }}>
      <option value="">Saved sections…</option>
      {saved.map(s => <option key={s.name}>{s.name}</option>)}
    </select></label>}
    <form onSubmit={event => {
      event.preventDefault();
      if (key && source) onSave({ name: key, planeLabel: source.label, frame: source.frame, offset, flip });
    }}>
      <label>Name <input {...objectNameInput} aria-label="Section name" value={name} onChange={e => setName(e.target.value)} /></label>
      <button type="submit" disabled={!source || !key}>{existing ? "Update section" : "Save section"}</button>
      {existing && <button type="button" onClick={() => { onRemove(key); setName(""); }}>Remove saved section</button>}
    </form>
    {savedHere && onCheckFit && <button onClick={() => onCheckFit(savedHere.name)}>Check fit on this section</button>}
    <div><button aria-pressed={flip} onClick={() => setFlip(!flip)}>Flip side</button>
      <button onClick={onClose}>Close section</button></div>
  </section>;
}
