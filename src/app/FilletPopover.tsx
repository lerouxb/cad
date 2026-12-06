import { MeasureField } from "./MeasureField";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface FilletPopoverProps {
  kind: "fillet" | "chamfer";
  chamferLimit?: number;
  radius: number;
  /** Adaptive quick-adjust ceiling from the two selected lines. */
  maxRadius: number;
  onRadius: (radius: number) => void;
  onApply: () => void;
  onCancel: () => void;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
}

/** A two-line corner fillet is an operation: one value and a commit pair. */
export function FilletPopover({
  radius,
  maxRadius,
  kind, chamferLimit,
  onRadius,
  onApply,
  onCancel,
  position,
  onMove,
}: FilletPopoverProps) {
  const chamfer = kind === "chamfer";
  const invalid = chamfer && !(radius > 0 && radius < (chamferLimit ?? 0));
  return (
    <StagePopover
      kicker="sketch tool"
      title={`corner ${kind}`}
      testId="fillet-popover"
      position={position}
      onMove={onMove}
      hint={invalid ? "Setback must be greater than zero and shorter than both edges." : chamfer ? "Equal setback along both edges" : "trims the two lines and adds a tangent arc"}
      summary={`${chamfer ? "Setback" : "R"} ${radius} mm · 2 lines`}
      cancel={{ label: "cancel", onClick: onCancel, testId: "fillet-cancel" }}
      primary={{
        label: kind, disabled: invalid,
        onClick: onApply,
        testId: "constraint-fillet",
      }}
    >
      <MeasureField
        label={chamfer ? "setback" : "radius"}
        value={radius}
        min={0.1}
        max={maxRadius}
        onChange={onRadius}
        testId="fillet-radius"
        sliderTestId="fillet-radius-slider"
        ariaLabel={chamfer ? "Chamfer setback" : "Fillet radius"}
      />
    </StagePopover>
  );
}
