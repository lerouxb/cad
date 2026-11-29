import { formatArea, formatLength } from "../core/format";
import type { TopoRef } from "../core/kernel/protocol";
import { faceRefKey } from "../core/doc/datum";
import { MeasureField } from "./MeasureField";
import { countLabel, InputRow, PickList } from "./PickRows";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface ShellPopoverProps {
  thickness: number;
  missingFaces: ReadonlySet<string>;
  replacing?: string;
  onReselect: (key: string) => void;
  /** Adaptive quick-adjust ceiling from the body's shortest dimension. */
  max: number;
  /** The faces removed by the shell (the openings). */
  faces: readonly TopoRef[];
  isDraft: boolean;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onValue: (value: number) => void;
  onValueEnd: () => void;
  onRemoveFace: (index: number) => void;
  onApply: () => void;
  onCancel: () => void;
}

function faceDetail(face: TopoRef): string {
  const surface = face.hint.surfaceType
    ? face.hint.surfaceType.toLowerCase()
    : "face";
  return face.hint.area === undefined
    ? surface
    : `${surface} · ${formatArea(face.hint.area)} mm²`;
}

/**
 * The 3D shell form. Same chrome as the other feature popovers: one footer
 * summary, quiet cancel and a primary apply. Thickness edits rebuild live.
 */
export function ShellPopover({
  thickness,
  missingFaces,
  replacing,
  onReselect,
  max,
  faces,
  isDraft,
  position,
  onMove,
  onValue,
  onValueEnd,
  onRemoveFace,
  onApply,
  onCancel,
}: ShellPopoverProps) {
  const count = faces.length;
  const faceSummary = `${count} open face${count === 1 ? "" : "s"}`;
  return (
    <StagePopover
      kicker={isDraft ? "new feature" : "shell feature"}
      title="Shell"
      testId="shell-feature-popover"
      position={position}
      onMove={onMove}
      hint={replacing ? "click a replacement face in the model" : "click faces in the model to open or close them"}
      summary={`${formatLength(thickness)} mm · ${faceSummary}`}
      cancel={{
        label: "cancel",
        onClick: onCancel,
        testId: "shell-feature-cancel",
      }}
      primary={{
        label: isDraft ? "shell" : "apply",
        onClick: onApply,
        testId: "shell-feature-apply",
        disabled: count === 0 || !(thickness > 0) || missingFaces.size > 0 || Boolean(replacing),
      }}
    >
      <InputRow
        label="open faces"
        value={countLabel(count)}
        valueTestId="shell-feature-faces"
      />
      <PickList
        rows={faces.map((face, index) => {
          const key = faceRefKey(face);
          const lost = missingFaces.has(key);
          return {
            id: key,
            label: `Face ${index + 1}`,
            detail: lost ? "lost · opening face" : faceDetail(face),
            action: lost ? {
              label: replacing === key ? "cancel pick" : "reselect",
              active: replacing === key,
              onClick: () => onReselect(key),
              testId: `shell-reselect-face-${index}`,
            } : undefined,
          };
        })}
        onRemove={onRemoveFace}
        removeTestId="shell-remove-face"
        testId="shell-feature-face-list"
      />

      <MeasureField
        label="thickness"
        value={thickness}
        min={0.1}
        max={max}
        onChange={onValue}
        onEnd={onValueEnd}
        testId="shell-feature-thickness"
        sliderTestId="shell-feature-thickness-slider"
        ariaLabel="Shell thickness in millimetres"
      />
    </StagePopover>
  );
}
