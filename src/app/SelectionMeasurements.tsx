import type { MeasureResult } from "../core/kernel/protocol";
import { formatLength } from "../core/format";

export function BoltCircleReadout({ circle }: { circle: NonNullable<MeasureResult["boltCircle"]> }) {
  return <>
    <div className="selection-item" data-measurement="Pitch-circle diameter"><span>Pitch-circle diameter</span>
      <span className="mono">{formatLength(circle.diameter)} mm</span></div>
    <div className="selection-item" data-measurement="Angular gaps"><span>Angular gaps</span>
      <span className="mono">{circle.gaps.map(gap => Number(gap.toFixed(1)) + "°").join(" · ")}</span></div>
  </>;
}

export function SelectionMeasurements({ result }: { result: MeasureResult | null }) {
  if (!result) return null;
  if (result.boltCircle) return <BoltCircleReadout circle={result.boltCircle} />;
  const rows = [
    ["Perimeter", result.perimeter, " mm"],
    ["Radius", result.radius, " mm"],
    ["Diameter", result.radius === undefined ? undefined : result.radius * 2, " mm"],
    [result.centerDistance === undefined ? "Minimum distance" : "Rim clearance", result.distance, " mm"],
    ["Centre distance", result.centerDistance, " mm"],
    ["Angle", result.angle, "°"],
  ] as const;
  return rows.map(([label, value, unit]) => value === undefined ? null : (
    <div key={label} className="selection-item" data-measurement={label}>
      <span>{label}</span><span className="mono">{formatLength(value)}{unit}</span>
    </div>
  ));
}
