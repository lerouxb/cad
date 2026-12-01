import { allCurves, allPoints, type Sketch } from "../core/sketch/types";
import { layoutNames, type SketchLayout } from "../core/sketch/layout";
import { MeasureField } from "./MeasureField";
import { AngleField } from "./AngleField";
import { StagePopover, type PopoverPosition } from "./StagePopover";

export function SketchLayoutPopover({
  draft,
  sketch,
  error,
  picking,
  onPick,
  onChange,
  onApply,
  onCancel,
  onRemove,
  position,
  onMove,
}: {
  draft: SketchLayout;
  sketch: Sketch;
  error: string | null;
  picking: boolean;
  onPick: () => void;
  onChange: (draft: SketchLayout) => void;
  onApply: () => void;
  onCancel: () => void;
  onRemove?: () => void;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
}) {
  function numberField(label: string, value: number, change: (n: number) => void, whole = false) {
    return (
      <label className="feature-row">
        <span className="detail-key">{label}</span>
        <input
          className="detail-input"
          type="number"
          step={whole ? 1 : "any"}
          aria-label={label}
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => change(e.currentTarget.valueAsNumber)}
        />
      </label>
    );
  }
  return (
    <StagePopover
      kicker="Sketch layout"
      title={layoutNames[draft.kind]}
      testId="sketch-layout-editor"
      position={position}
      onMove={onMove}
      summary={
        draft.source.length + (draft.source.length === 1 ? " source curve" : " source curves")
      }
      hint={
        picking
          ? draft.kind === "mirror"
            ? "Pick a sketch line or axis"
            : "Pick a sketch point"
          : (error ?? undefined)
      }
      destructive={onRemove ? { label: "Remove", onClick: onRemove } : undefined}
      cancel={{ label: "Cancel", onClick: onCancel }}
      primary={{ label: "Apply", onClick: onApply, disabled: !!error }}
    >
      {draft.kind === "translate" && (
        <>
          <label className="feature-row">
            <span className="detail-key">Operation</span>
            <select className="detail-select" aria-label="Operation" value={draft.mode}
              onChange={e => onChange({ ...draft, mode: e.target.value === "copy" ? "copy" : "move" })}>
              <option value="move">Move</option><option value="copy">Copy</option>
            </select>
          </label>
          {numberField("X offset (mm)", draft.dx, dx => onChange({ ...draft, dx }))}
          {numberField("Y offset (mm)", draft.dy, dy => onChange({ ...draft, dy }))}
        </>
      )}
      {draft.kind === "rectangular" && (
        <>
          <label className="feature-row">
            <span className="detail-key">Direction</span>
            <select
              aria-label="Direction"
              className="detail-select"
              value={draft.direction}
              onChange={(e) =>
                onChange({ ...draft, direction: e.target.value === "x" ? "x" : "y" })
              }
            >
              <option value="x">Sketch X</option>
              <option value="y">Sketch Y</option>
            </select>
          </label>
          {numberField("Count", draft.count, (count) => onChange({ ...draft, count }), true)}
          {numberField("Spacing (mm)", draft.spacing, (spacing) => onChange({ ...draft, spacing }))}
          {numberField("Rows", draft.rows, (rows) => onChange({ ...draft, rows }), true)}
          {draft.rows > 1 &&
            numberField("Row spacing (mm)", draft.rowSpacing, (rowSpacing) =>
              onChange({ ...draft, rowSpacing }),
            )}
        </>
      )}
      {draft.kind === "offset" && (
        <>
          <MeasureField
            label="Distance"
            ariaLabel="Distance (mm)"
            sliderAriaLabel="Adjust offset distance"
            testId="sketch-offset-distance"
            value={draft.distance}
            min={0.1}
            max={Math.max(10, draft.distance)}
            numberMin={0}
            numberStep="any"
            onChange={distance => onChange({ ...draft, distance })}
          />
          <label className="feature-row">
            <span className="detail-key">Side</span>
            <select className="detail-select" value={draft.side} onChange={e => onChange({ ...draft, side: e.target.value === "in" ? "in" : "out" })}>
              <option value="out">Outward</option><option value="in">Inward</option>
            </select>
          </label>
          <label className="feature-row">
            <span className="detail-key">Corners</span>
            <select className="detail-select" value={draft.corner} onChange={e => onChange({ ...draft, corner: e.target.value === "round" ? "round" : "miter" })}>
              <option value="miter">Miter</option><option value="round">Round</option>
            </select>
          </label>
        </>
      )}
      {(draft.kind === "circular" || draft.kind === "mirror") && (
        <div className="feature-row">
          <span className="detail-key">{draft.kind === "mirror" ? "Axis" : "Centre"}</span>
          {draft.kind === "mirror" ? (
            <select
              aria-label="Mirror axis"
              className="detail-select"
              value={draft.axis}
              onChange={(e) => onChange({ ...draft, axis: e.target.value })}
            >
              {allCurves(sketch)
                .filter((c) => c.type === "line" && !draft.source.includes(c.id))
                .map((c, i) => (
                  <option key={c.id} value={c.id}>
                    {c.id === "axis-x"
                      ? "Sketch X"
                      : c.id === "axis-y"
                        ? "Sketch Y"
                        : "Line " + (i + 1)}
                  </option>
                ))}
            </select>
          ) : (
            <select
              aria-label="Pattern centre"
              className="detail-select"
              value={draft.center}
              onChange={(e) => onChange({ ...draft, center: e.target.value })}
            >
              {allPoints(sketch)
                .filter(
                  (p) => !p.reference || p.id === sketch.references?.origin.id || p.projectionId,
                )
                .map((p, i) => (
                  <option key={p.id} value={p.id}>
                    {p.id === sketch.references?.origin.id
                      ? "Origin"
                      : "Point " +
                        (i + 1) +
                        " · " +
                        Number(p.x.toFixed(2)) +
                        ", " +
                        Number(p.y.toFixed(2))}
                  </option>
                ))}
            </select>
          )}
          <button className="text-action" type="button" onClick={onPick}>
            {picking ? "Done" : "Pick"}
          </button>
        </div>
      )}
      {draft.kind === "circular" && (
        <>
          {numberField("Count", draft.count, (count) => onChange({ ...draft, count }), true)}
          <AngleField
            label="sweep"
            value={draft.angle}
            signed
            onChange={(angle) => onChange({ ...draft, angle })}
            testId="sketch-pattern-sweep"
            ariaLabel="Sweep (°)"
          />
          <label>
            <input
              type="checkbox"
              checked={draft.rotate}
              onChange={(e) => onChange({ ...draft, rotate: e.target.checked })}
            />{" "}
            Rotate copies
          </label>
        </>
      )}
    </StagePopover>
  );
}
