import type { DatumPlaneFeature, ExtrudeLimit } from "../core/doc/types";
import { PlanarFaceChoices, planeLabel } from "./PlanarFaceChoices";
import type { ComponentProps } from "react";

interface Props {
  side: "start" | "end";
  reference?: ExtrudeLimit;
  datums: DatumPlaneFeature[];
  bodies: ComponentProps<typeof PlanarFaceChoices>["bodies"];
  name: (id: string) => string;
  picking: boolean;
  onPick: () => void;
  onChange: (ref?: ExtrudeLimit) => void;
}

export function ExtrudeReferenceRow({ side, reference, datums, bodies, name, picking, onPick, onChange }: Props) {
  const title = side === "start" ? "Start" : "End";
  const current = reference?.kind === "face" ? "face" : reference?.featureId ?? "";
  return <>
    <div className="feature-row">
      <label className="detail-key" htmlFor={`extrude-${side}-target`}>{title} target</label>
      <select className="detail-select" id={`extrude-${side}-target`} aria-label={`Extrude ${side} target`} value={current}
        onChange={event => onChange(event.target.value ? { kind: "datum", featureId: event.target.value } : undefined)}>
        <option value="">{side === "start" ? "Sketch plane" : "Choose datum or pick face"}</option>
        {reference?.kind === "face" && <option value="face">{planeLabel(reference)}</option>}
        {reference?.kind === "datum" && !datums.some(datum => datum.id === reference.featureId) &&
          <option value={reference.featureId}>Missing datum · pick replacement</option>}
        {datums.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <button className="text-action" type="button" onClick={onPick}>{picking ? "Done" : side === "start" ? "Pick start face" : "Pick face"}</button>
    </div>
    {picking && <PlanarFaceChoices bodies={bodies} label={`${title} face`} name={name}
      onPick={face => onChange({ kind: "face", ...face })} />}
  </>;
}
