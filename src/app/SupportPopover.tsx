import type { WorldPlane } from "../core/doc/types";
import { InputRow } from "./PickRows";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface SupportPopoverProps {
  editing?: boolean;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onCancel: () => void;
  onApply: () => void;
  picking: boolean;
  onTogglePick: () => void;
  /** A current body-face pick, used as the sketch support when planar. */
  faceLabel?: string;
  /** Surface type + area for the selected face row. */
  faceDetail?: string;
  faceSupported?: boolean;
  /** Sketch on the opposite side of the picked face. */
  faceFlipped?: boolean;
  onFlipFace?: () => void;
  /** World plane used when no face is picked. */
  plane: WorldPlane;
  onPlane: (plane: WorldPlane) => void;
  /** Existing datum planes, selectable as a support. */
  datums?: ReadonlyArray<{ id: string; name: string; detail?: string }>;
  datumId?: string | null;
  onDatum: (id: string) => void;
}

/**
 * New sketches are created from an explicit support choice, not a header action
 * that silently uses XY. Existing datum planes are listed alongside world planes.
 */
export function SupportPopover({
  editing = false,
  position,
  onMove,
  onCancel,
  onApply,
  picking,
  onTogglePick,
  faceLabel,
  faceDetail,
  faceSupported = false,
  faceFlipped = false,
  onFlipFace,
  plane,
  onPlane,
  datums = [],
  datumId = null,
  onDatum,
}: SupportPopoverProps) {
  const face = Boolean(faceLabel);
  const datum = datums.find((candidate) => candidate.id === datumId) ?? null;
  let value: string = plane;
  let summary = `world plane · ${plane}`;
  if (faceLabel) {
    value = [faceLabel, faceDetail].filter(Boolean).join(" · ");
    summary = faceSupported
      ? `planar face · ${faceFlipped ? "flipped" : "outward"}`
      : "curved face";
  } else if (datum) {
    value = [datum.name, datum.detail].filter(Boolean).join(" · ");
    summary = `datum plane · ${datum.name}`;
  }
  const hint = face && !faceSupported
    ? "A sketch needs a flat surface. Pick a planar face or a plane."
    : picking ? "Click a planar face on the model or choose a plane here." : undefined;
  return (
    <StagePopover
      kicker={editing ? "sketch support" : "new feature"}
      title={editing ? "Change support" : "Sketch"}
      testId="support-popover"
      position={position}
      onMove={onMove}
      hint={hint}
      summary={summary}
      cancel={{ label: "cancel", onClick: onCancel, testId: "support-cancel" }}
      primary={{
        label: editing ? "apply" : "sketch",
        onClick: onApply,
        testId: "new-sketch",
        disabled: face && !faceSupported,
      }}
    >
      <InputRow
        label="support"
        value={value}
        valueTestId="support-value"
        action={{
          label: picking ? "done" : "pick",
          onClick: onTogglePick,
          active: picking,
          testId: "support-pick",
        }}
      />
      {faceSupported && onFlipFace && (
        <InputRow
          label="side"
          value={faceFlipped ? "flipped" : "outward"}
          action={{ label: "flip side", onClick: onFlipFace, testId: "flip-face" }}
        />
      )}
      {picking && (
        <div className="feature-row">
          <span className="detail-key">world plane</span>
          <span className="seg" role="group" aria-label="World planes">
            {(["XY", "XZ", "YZ"] as const).map((candidate) => (
              <button
                key={candidate}
                className={!face && !datum && candidate === plane ? "is-selected" : undefined}
                type="button"
                onClick={() => onPlane(candidate)}
                aria-pressed={!face && !datum && candidate === plane}
                data-testid={`support-${candidate.toLowerCase()}`}
              >
                {candidate}
              </button>
            ))}
          </span>
        </div>
      )}
      {picking && datums.length > 0 && (
        <label className="feature-row">
          <span className="detail-key">datum</span>
          <select
            className="detail-select"
            value={datumId ?? ""}
            onChange={(event) => onDatum(event.target.value)}
            aria-label="Datum plane support"
            data-testid="support-datum"
          >
            <option value="" disabled>choose a datum</option>
            {datums.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
                {candidate.detail ? ` · ${candidate.detail}` : ""}
              </option>
            ))}
          </select>
        </label>
      )}
    </StagePopover>
  );
}
