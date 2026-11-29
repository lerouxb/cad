import { formatLength } from "../core/format";
import { edgeRefKey, type EdgeRef } from "../core/kernel/protocol";
import { MeasureField } from "./MeasureField";
import { countLabel, InputRow, PickList } from "./PickRows";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface SolidBlendPopoverProps {
  kind: "fillet" | "chamfer";
  value: number;
  /** Adaptive quick-adjust ceiling from the selected edges and body. */
  max: number;
  edges: readonly EdgeRef[];
  missing: ReadonlySet<string>;
  replacing?: string;
  onReselect: (key: string) => void;
  isDraft: boolean;
  error?: string;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onValue: (value: number) => void;
  onValueEnd: () => void;
  onRemoveEdge: (index: number) => void;
  onApply: () => void;
  onCancel: () => void;
}

/**
 * The 3D fillet/chamfer form. Same chrome as every other feature popover: drag
 * the header, one footer summary, quiet cancel and a primary apply. Value
 * edits rebuild live; applying commits.
 */
export function SolidBlendPopover({
  kind,
  value,
  max,
  edges,
  missing,
  replacing,
  onReselect,
  isDraft,
  error,
  position,
  onMove,
  onValue,
  onValueEnd,
  onRemoveEdge,
  onApply,
  onCancel,
}: SolidBlendPopoverProps) {
  const edgeCount = edges.length;
  const edgeSummary = `${edgeCount} edge${edgeCount === 1 ? "" : "s"}`;
  const isFillet = kind === "fillet";
  const prefix = isFillet ? "fillet-feature" : "chamfer-feature";
  const valueLabel = isFillet ? "radius" : "distance";
  const title = isFillet ? "Fillet" : "Chamfer";
  const summary = isFillet
    ? `R ${formatLength(value)} mm · ${edgeSummary}`
    : `${formatLength(value)} mm · ${edgeSummary}`;
  return (
    <StagePopover
      kicker={isDraft ? "new feature" : `${kind} feature`}
      title={title}
      testId={`${prefix}-popover`}
      position={position}
      onMove={onMove}
      hint={replacing ? "click a replacement edge in the model" : "click edges in the model to add or remove them"}
      summary={summary}
      cancel={{
        label: "cancel",
        onClick: onCancel,
        testId: `${prefix}-cancel`,
      }}
      primary={{
        label: isDraft ? kind : "apply",
        onClick: onApply,
        testId: `${prefix}-apply`,
        disabled: edgeCount === 0 || !(value > 0) || Boolean(error) || missing.size > 0 || Boolean(replacing),
      }}
    >
      <InputRow
        label="edges"
        value={countLabel(edgeCount)}
        valueTestId={`${prefix}-edges`}
      />
      <PickList
        rows={edges.map((edge, index) => {
          const key = edgeRefKey(edge);
          const lost = missing.has(key);
          const length = edge.hint.length === undefined ? "—" : `${formatLength(edge.hint.length)} mm`;
          return {
            id: key,
            label: `Edge ${index + 1}`,
            detail: lost ? `lost · ${length}` : length,
            action: lost ? {
              label: replacing === key ? "cancel pick" : "reselect",
              active: replacing === key,
              onClick: () => onReselect(key),
              testId: `${kind}-reselect-edge-${index}`,
            } : undefined,
          };
        })}
        onRemove={onRemoveEdge}
        removeTestId={`${kind}-remove-edge`}
        testId={`${prefix}-edge-list`}
      />

      <MeasureField
        label={valueLabel}
        value={value}
        min={0.1}
        max={max}
        onChange={onValue}
        onEnd={onValueEnd}
        testId={`${prefix}-${valueLabel}`}
        sliderTestId={`${prefix}-${valueLabel}-slider`}
        ariaLabel={`${title} ${valueLabel} in millimetres`}
      />
      {error && <p className="feature-error" role="status" data-testid={`${prefix}-error`}>{error}</p>}
    </StagePopover>
  );
}
