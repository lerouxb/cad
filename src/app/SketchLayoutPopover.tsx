import { allCurves, allPoints, type Sketch } from "../core/sketch/types";
import { layoutNames, type SketchLayout } from "../core/sketch/layout";
import { StagePopover, type PopoverPosition } from "./StagePopover";

export function SavedSketchLayouts({
  layouts: allLayouts,
  onEdit,
}: {
  layouts: SketchLayout[];
  onEdit: (layout: SketchLayout) => void;
}) {
  const layouts = allLayouts.filter(op => op.kind !== "mirror");
  if (!layouts.length) return null;
  if (layouts.length === 1) {
    const op = layouts[0]!;
    return (
      <button
        type="button"
        className="text-action"
        onClick={() => onEdit(op)}
        aria-label={`Edit ${layoutNames[op.kind]} 1`}
      >
        {layoutNames[op.kind]}
      </button>
    );
  }
  return (
    <select
      className="text-action"
      aria-label="Edit sketch layout"
      value=""
      onChange={(event) => {
        const op = layouts.find((op) => op.id === event.target.value);
        if (op) onEdit(op);
      }}
    >
      <option value="" disabled>
        Layouts ({layouts.length})
      </option>
      {layouts.map((op, i) => (
        <option key={op.id} value={op.id}>
          {layoutNames[op.kind]} {i + 1}
        </option>
      ))}
    </select>
  );
}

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
      {draft.kind !== "rectangular" && (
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
          {numberField("Sweep (°)", draft.angle, (angle) => onChange({ ...draft, angle }))}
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
      {draft.kind === "mirror" && (
        <label>
          <input
            type="checkbox"
            checked={draft.keepOriginals}
            onChange={(e) => onChange({ ...draft, keepOriginals: e.target.checked })}
          />{" "}
          Keep originals
        </label>
      )}
    </StagePopover>
  );
}
