import { useId, useLayoutEffect, useRef, useState } from "react";
import type { HoleCentre, HoleFeature, HoleSeat } from "../core/doc/types";
import { holePresets, holeDiameter, seatDepth } from "../core/features/hole";
import type { Vec3 } from "../core/types";
import { MeasureField } from "./MeasureField";
import type { Viewport } from "../viewer/Viewport";

export interface HolePointOption extends HoleCentre {
  label: string;
  position: Vec3;
  visible: boolean;
}

export function sameCentre(a: HoleCentre, b: HoleCentre) {
  return a.sketchId === b.sketchId && a.pointId === b.pointId;
}

export function HolePointPicks({ viewport, points, centres, onToggle, linked, onLink }: {
  viewport: Viewport; points: HolePointOption[]; centres: HoleCentre[];
  onToggle: (point: HoleCentre) => void; linked?: HoleCentre; onLink: (point?: HoleCentre) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const candidates = points.filter(point => point.visible);
  useLayoutEffect(() => {
    const root = layer.current!;
    viewport.listenToProjection(() => {
      const rect = root.getBoundingClientRect();
      candidates.forEach((point, index) => {
        const button = root.children[index] as HTMLButtonElement;
        const screen = viewport.projectToCanvas(point.position, rect);
        button.hidden = !screen;
        if (screen) button.style.transform = `translate(${screen.x}px,${screen.y}px) translate(-50%,-50%)`;
      });
    });
    return () => viewport.listenToProjection();
  }, [viewport, candidates]);
  return <div className="hole-points" ref={layer}>{candidates.map(p =>
    <button className="hole-point" key={JSON.stringify([p.sketchId,p.pointId])}
      type="button" aria-label={p.label} title={p.label} data-linked={linked && sameCentre(linked,p)}
      onPointerEnter={() => onLink(p)} onPointerLeave={() => onLink()} onFocus={() => onLink(p)} onBlur={() => onLink()}
      aria-pressed={centres.some(c => sameCentre(c,p))} onClick={() => onToggle(p)} />
  )}</div>;
}

const presetText = (key: keyof typeof holePresets) => `${holePresets[key].label} · Ø ${holePresets[key].diameter} mm`;

const presetKeys = Object.keys(holePresets) as (keyof typeof holePresets)[];

function HoleSizeField({ size, onChange, section }: { section?: boolean; size: HoleFeature["size"]; onChange: (size: HoleFeature["size"]) => void }) {
  const [text, setText] = useState(() => typeof size === "number" ? String(size) : presetText(size));
  const [active, setActive] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  function choose(key: keyof typeof holePresets) {
    setText(presetText(key));
    setActive(null);
    onChange(key);
    input.current?.focus();
    input.current?.select();
  }
  return <div className="feature-row"><label htmlFor="hole-size" className="detail-key">{section ? "Shank Ø (mm)" : "Size (mm)"}</label>
    <div className="hole-size" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setActive(null); }}>
      <input id="hole-size" ref={input} aria-label="Hole size" className="detail-input" role="combobox"
        aria-controls="fastener-sizes" aria-expanded={active !== null} aria-autocomplete="none" autoComplete="off"
        aria-activedescendant={active !== null ? presetKeys[active] : undefined}
        value={text} onFocus={e => e.currentTarget.select()} onChange={e => {
          const value = e.currentTarget.value;
          setText(value);
          setActive(null);
          const match = /^\s*(?:Ø\s*)?(\d+(?:\.\d*)?|\.\d+)\s*(?:mm)?\s*$/i.exec(value);
          onChange(match ? Number(match[1]) : NaN);
        }} onKeyDown={e => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive(active === null ? (e.key === "ArrowDown" ? 0 : presetKeys.length - 1) :
              (active + (e.key === "ArrowDown" ? 1 : -1) + presetKeys.length) % presetKeys.length);
          } else if (active !== null && (e.key === "Enter" || e.key === "Escape")) {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === "Enter") choose(presetKeys[active]!);
            else setActive(null);
          }
        }} />
      <button type="button" className="text-action" aria-label="Show common hole sizes"
        onClick={() => { input.current?.focus(); setActive(active === null ? 0 : null); }}>▾</button>
      <div id="fastener-sizes" role="listbox" aria-label="Common hole sizes" hidden={active === null}>
        {presetKeys.map((key,i) => <button type="button" role="option" id={key} key={key} tabIndex={-1}
          aria-selected={size === key} data-active={active === i} className="grid-option"
          onMouseDown={e => e.preventDefault()} onClick={() => choose(key)}>{presetText(key)}</button>)}
      </div>
    </div>
  </div>;
}

/** Diagram coordinates scale together, while the three HTML inputs keep their screen size. */
function SeatSection({ seat, feature, thickness, onChange }: {
  seat: HoleSeat; feature: HoleFeature; thickness?: number; onChange: (seat: HoleSeat) => void;
}) {
  const hatch = useId();
  const shank = holeDiameter(feature.size);
  const valid = shank > 0 && seat.diameter > shank && seatDepth(seat, shank) > 0;
  const depth = valid ? seatDepth(seat, shank) : 0;
  const stock = thickness ?? Math.max(3, depth * 1.5);
  const scale = Math.min(115 / (seat.diameter || 6), 47 / stock);
  const half = valid ? shank * scale / 2 : 15;
  const head = valid ? seat.diameter * scale / 2 : 30;
  const y = 31, bottom = y + stock * scale;
  const shoulder = y + Math.min(depth, stock) * scale;
  const boreBottom = feature.end === "blind" ? Math.min(bottom, y + feature.depth * scale) : bottom;
  const atShoulder = seat.kind === "counterbore" || !depth ? head : head + (half - head) * Math.min(stock / depth, 1);
  // One material outline also covers a blind bore with a floor.
  const sides = [1,-1].map(sign => {
    const x = (r: number) => 140 + sign*r;
    return `M${x(113)} ${y}H${x(head)}L${x(atShoulder)} ${shoulder}H${x(half)}V${Math.max(shoulder,boreBottom)}` +
      (boreBottom < bottom ? `H140V${bottom}` : "") + `H${x(113)}Z`;
  }).join(" ");
  const field = (label: string, value: number, set: (n: number) => void) =>
    <label><span className="detail-key">{label}</span><input type="number" step="any" min="0" className="detail-input"
      value={Number.isFinite(value) ? value : ""} onChange={e => set(e.currentTarget.valueAsNumber)} /></label>;
  return <div className="hole-section">
    <div className="hole-section-fields">
      {field("Head Ø (mm)", seat.diameter, diameter => onChange({ ...seat, diameter }))}
      {seat.kind === "counterbore" ? field("Seat depth (mm)", seat.depth, depth => onChange({ ...seat, depth })) :
        field("Included angle (°)", seat.angle, angle => onChange({ ...seat, angle }))}
    </div>
    <svg viewBox={`0 0 280 ${bottom+24}`} aria-label={`${seat.kind} section`} role="img">
      <defs><pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M-1 1l2 -2M0 6l6 -6M5 7l2 -2" stroke="var(--rule)" fill="none"/></pattern></defs>
      <path d={sides} fill={`url(#${hatch})`} stroke="currentColor" />
      <path fill="none" stroke="var(--muted)" d={`M70 1V18H${140+head}m0 -3v6M${140-head} 15v6 M210 1V15L${140+(seat.kind==="counterbore"?head:(atShoulder+head)/2)} ${seat.kind==="counterbore"?shoulder:(y+shoulder)/2} M${140-half} ${bottom+8}v6m0 -3h${half*2}m0 -3v6M140 ${bottom+11}v13`}/>
    </svg>
  </div>;
}

export function HoleControls({ feature, bodyName, points, picking, onPick, onLink, linked, onTargetHover, onChange, error, ready, thickness, onApply, onCancel }: {
  feature: HoleFeature; bodyName: string; thickness?: number; points: HolePointOption[]; picking: boolean; onPick: () => void;
  onTargetHover: (active: boolean) => void;
  linked?: HoleCentre; onLink: (centre?: HoleCentre) => void; onChange: (value: HoleFeature) => void; error?: string; ready: boolean;
  onApply: () => void; onCancel: () => void;
}) {
  const hasVisiblePoints = points.some(p => p.visible);
  const sizeValid = typeof feature.size !== "number" || (Number.isFinite(feature.size) && feature.size > 0);
  let hint = error ?? "Click sketch points to add or remove centres.";
  if (!feature.centres.length && !hasVisiblePoints) hint = "Show a sketch with the eye in the timeline to pick its points.";
  if (picking) hint = "Pick a face on the target body. Escape keeps the current target.";
  const seat = feature.seat;
  if (seat && thickness !== undefined && !error && !picking) {
    hint = `${Number((thickness - seatDepth(seat, holeDiameter(feature.size))).toFixed(3))} mm of material below the seat at the thinnest centre.`;
  }
  const sizeField = <HoleSizeField section={!!seat} size={feature.size} onChange={size => onChange({ ...feature, size })} />;
  return <form className="body-controls body-feature-form hole-controls" onSubmit={event => {
    event.preventDefault();
    if (ready && !picking && sizeValid) onApply();
  }}>
    <div className="feature-row" onPointerEnter={() => onTargetHover(true)} onPointerLeave={() => onTargetHover(false)}
      onFocus={() => onTargetHover(true)} onBlur={() => onTargetHover(false)}><span className="detail-key">Target body</span><div className="hole-target">
      <span>{bodyName}</span><button type="button" className="text-action" aria-label={picking ? "Cancel target pick" : "Pick target body"} onClick={onPick}>{picking ? "Cancel pick" : "Pick"}</button>
    </div></div>
    <div className="feature-row"><span className="detail-key">Hole centres</span><span>{feature.centres.length} selected</span></div>
    {!!feature.centres.length && <ul className="hole-centres">{feature.centres.map((centre, i) => {
      const label = points.find(p => sameCentre(p, centre))?.label ?? `Missing centre ${i + 1}`;
      return <li key={JSON.stringify([centre.sketchId,centre.pointId])} data-linked={linked && sameCentre(linked,centre)} onPointerEnter={() => onLink(centre)} onPointerLeave={() => onLink()} onFocus={() => onLink(centre)} onBlur={() => onLink()}>
        <span>{label}</span><button type="button" className="text-action" disabled={picking} aria-label={`Remove ${label}`}
          onClick={() => { onLink(); onChange({ ...feature, centres: feature.centres.filter((_, n) => n !== i) }); }}>Remove</button>
      </li>;
    })}</ul>}
    {!seat && sizeField}
    <label className="feature-row"><span className="detail-key">Extent</span><select className="detail-select" value={feature.end} onChange={e => onChange({ ...feature, end: e.target.value === "blind" ? "blind" : "throughAll" })}>
      <option value="throughAll">Through all</option><option value="blind">Depth</option></select></label>
    {feature.end === "blind" && <MeasureField label="Depth" value={feature.depth} min={0.1} max={Math.max(20, feature.depth)} numberStep="any"
      testId="hole-depth" ariaLabel="Depth (mm)" sliderAriaLabel="Adjust hole depth" onEnd={() => {}} onChange={depth => onChange({ ...feature, depth })} />}
    <span className="detail-key">Head seat</span>
    <div className="seg" role="group" aria-label="Head seat">
      {(["none","counterbore","countersink"] as const).map(kind => {
        const active = kind === (seat?.kind ?? "none");
        const diameter = seat?.diameter ?? Math.max(6.4, holeDiameter(feature.size) + 2);
        return <button type="button" className={`seg-option${active ? " is-active" : ""}`} key={kind} aria-pressed={active}
          onClick={() => { if (!active) onChange({ ...feature, seat: kind === "none" ? undefined :
            kind === "counterbore" ? { kind, diameter, depth: 2 } : { kind, diameter, angle: 90 } }); }}>{kind}</button>;
      })}
    </div>
    {seat && <><SeatSection seat={seat} feature={feature} thickness={thickness} onChange={seat => onChange({ ...feature, seat })} />{sizeField}</>}
    <div className="combine-feedback" role="status">{hint}</div>
    <div className="body-actions"><button type="button" className="grid-option" onClick={onCancel}>Cancel</button>
      <button className="text-action is-primary" disabled={!ready || picking || !sizeValid}>Apply</button></div>
  </form>;
}
