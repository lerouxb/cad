import type { ReactNode } from "react";
import { formatLength } from "../core/format";
import type { TopoRef } from "../core/kernel/protocol";
import { MeasureField } from "./MeasureField";
import { countLabel, facePickRows, InputRow, PickList } from "./PickRows";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface ShellPopoverProps {
  closedBody?: ReactNode;
  ready: boolean;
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

/**
 * The 3D shell form. Same chrome as the other feature popovers: one footer
 * summary, quiet cancel and a primary apply. Thickness edits rebuild live.
 */
export function ShellPopover({
  closedBody,
  ready,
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
  const faceSummary = closedBody ? "closed cavity" : `${count} open face${count === 1 ? "" : "s"}`;
  return (
    <StagePopover
      kicker={isDraft ? "new feature" : "shell feature"}
      title="Shell"
      testId="shell-feature-popover"
      position={position}
      onMove={onMove}
      hint={closedBody ? "the wall extends inward on every face" : replacing ? "click a replacement face in the model" : "click faces in the model to open or close them"}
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
        disabled: (!closedBody && count === 0) || !ready || !(thickness > 0) || missingFaces.size > 0 || Boolean(replacing),
      }}
    >
      {closedBody ? <InputRow label="body" value={closedBody} /> : <>
      <InputRow
        label="open faces"
        value={countLabel(count)}
        valueTestId="shell-feature-faces"
      />
      <PickList
        rows={facePickRows(faces, missingFaces, replacing, onReselect, "shell")}
        onRemove={onRemoveFace}
        removeTestId="shell-remove-face"
        testId="shell-feature-face-list"
      />
      </>}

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
