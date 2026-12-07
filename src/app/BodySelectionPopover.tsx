import { SelectionMeasurements } from "./SelectionMeasurements";
import { formatLength } from "../core/format";
import { edgeRefKey, type MeasureResult, type EdgeRef } from "../core/kernel/protocol";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface BodySelectionPopoverProps {
  onChain?: () => void;
  measurement: MeasureResult | null;
  edges: readonly EdgeRef[];
  axisAction?: { label: string; run: () => void };
  onFillet: () => void;
  onChamfer: () => void;
  onClear: () => void;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
}

function edgeLabel(index: number): string {
  return `Edge ${index + 1}`;
}

function edgeDetail(edge: EdgeRef, length = edge.hint.length): string {
  if (length === undefined) return "—";
  return `${formatLength(length)} mm`;
}

/**
 * Model-mode selection palette. Edges are the first multi-selectable body
 * thing; the action lives in the footer, never in a status line.
 */
export function BodySelectionPopover({
  measurement,
  edges,
  onChain,
  axisAction, onFillet,
  onChamfer,
  onClear,
  position,
  onMove,
}: BodySelectionPopoverProps) {
  const count = edges.length;
  return (
    <StagePopover
      kicker="selection"
      title={`${count} edge${count === 1 ? "" : "s"}`}
      testId="body-selection-popover"
      dataCount={count}
      // The selected refs are the authoritative multi-edge state; tests read
      // this instead of inferring selection from hover or pick badges.
      dataAttributes={{ "data-edge-refs": JSON.stringify(edges) }}
      position={position}
      onMove={onMove}
      hint="Shift adds or removes an edge"
      summary={`${count} edge${count === 1 ? "" : "s"}`}
      cancel={{ label: "clear", onClick: onClear, testId: "clear-body-selection" }}
    >
      <div className="selection-list">
        {edges.map((edge, index) => (
          <div
            className="selection-item"
            key={edgeRefKey(edge)}
            data-edge-role={edge.faces[0].role}
          >
            <span>{edgeLabel(index)}</span>
            <span className="mono">{edgeDetail(edge, count === 1 ? measurement?.length : undefined)}</span>
          </div>
        ))}
      </div>
      <SelectionMeasurements result={measurement} />
      {onChain && <div className="sc-chip-row"><span className="tool-kicker">select</span>
        <button type="button" className="sc-chip" onClick={onChain}>Tangent chain</button></div>}
      <div className="sc-chip-row">
        <span className="tool-kicker">feature</span>
        {axisAction && <button className="sc-chip" type="button" onClick={axisAction.run}>{axisAction.label}</button>}
        <button
          className="sc-chip"
          type="button"
          onClick={onFillet}
          data-testid="start-fillet"
        >
          fillet…
        </button>
        <button
          className="sc-chip"
          type="button"
          onClick={onChamfer}
          data-testid="start-chamfer"
        >
          chamfer…
        </button>
      </div>
    </StagePopover>
  );
}
