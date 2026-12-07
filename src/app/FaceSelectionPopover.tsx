import { SelectionMeasurements } from "./SelectionMeasurements";
import { formatArea } from "../core/format";
import type { MeasureResult, TopoRef } from "../core/kernel/protocol";
import { faceRefKey } from "../core/doc/datum";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface FaceSelectionPopoverProps {
  onSeam?: () => void;
  onBoundary?: () => void;
  measurement: MeasureResult | null;
  faces: readonly TopoRef[];
  onHole?: () => void;
  onShell: () => void;
  onOffset: () => void;
  /** One planar face can start a sketch; a face is a support, not a profile. */
  onNewSketch?: () => void;
  canNewSketch?: boolean;
  axisAction?: { label: string; run: () => void };
  onDatum?: () => void;
  onSection?: () => void;
  onLookAt?: () => void;
  onClear: () => void;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
}

function faceDetail(face: TopoRef, area = face.hint.area): string {
  const surface = face.hint.surfaceType
    ? face.hint.surfaceType.toLowerCase()
    : "face";
  return area === undefined
    ? surface
    : `${surface} · ${formatArea(area)} mm²`;
}

/**
 * Model-mode face selection palette. Faces are the input to the shell (and
 * later offset), so the action lives in the footer like the edge palette.
 */
export function FaceSelectionPopover({
  measurement,
  faces,
  onHole,
  onShell,
  onOffset,
  onNewSketch,
  canNewSketch = false,
  onSeam, onBoundary,
  axisAction, onLookAt, onDatum, onSection,
  onClear,
  position,
  onMove,
}: FaceSelectionPopoverProps) {
  const count = faces.length;
  return (
    <StagePopover
      kicker="selection"
      title={`${count} face${count === 1 ? "" : "s"}`}
      testId="face-selection-popover"
      dataCount={count}
      // The selected refs are the authoritative multi-face state.
      dataAttributes={{ "data-face-refs": JSON.stringify(faces) }}
      position={position}
      onMove={onMove}
      hint="Shift adds or removes a face"
      summary={`${count} face${count === 1 ? "" : "s"}`}
      cancel={{
        label: "clear",
        onClick: onClear,
        testId: "clear-face-selection",
      }}
    >
      <div className="selection-list">
        {faces.map((face, index) => (
          <div
            className="selection-item"
            key={faceRefKey(face)}
            data-face-role={face.role}
          >
            <span>Face {index + 1}</span>
            <span className="mono">{faceDetail(face, count === 1 ? measurement?.area : undefined)}</span>
          </div>
        ))}
      </div>
      <SelectionMeasurements result={measurement} />
      {onLookAt && (
        <div className="sc-chip-row">
          <span className="tool-kicker">view</span>
          <button className="sc-chip" type="button" onClick={onLookAt}>look at face</button>
          {onSection && <button className="sc-chip" type="button" onClick={onSection}>Section here</button>}
        </div>
      )}
      {onBoundary && <div className="sc-chip-row"><span className="tool-kicker">select</span>
        <button type="button" className="sc-chip" onClick={onBoundary}>Boundary edges</button></div>}
      <div className="sc-chip-row">
        <span className="tool-kicker">feature</span>
        {axisAction && <button className="sc-chip" type="button" onClick={axisAction.run}>{axisAction.label}</button>}
        {onDatum && <button className="sc-chip" type="button" onClick={onDatum}>Datum plane…</button>}
        {onSeam && <button className="sc-chip" type="button" onClick={onSeam}>Lip and groove…</button>}
        {onHole && <button className="sc-chip" type="button" onClick={onHole}>Hole…</button>}
        {onNewSketch && canNewSketch ? (
          <button
            className="sc-chip"
            type="button"
            onClick={onNewSketch}
            data-testid="face-new-sketch"
          >
            new sketch
          </button>
        ) : null}
        <button
          className="sc-chip"
          type="button"
          onClick={onOffset}
          data-testid="start-offset-face"
        >
          offset face
        </button>
        <button
          className="sc-chip"
          type="button"
          onClick={onShell}
          data-testid="start-shell"
        >
          shell…
        </button>
      </div>
    </StagePopover>
  );
}
