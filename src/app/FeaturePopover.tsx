import type { ReactNode } from "react";
import { formatArea, formatLength } from "../core/format";
import type { SketchRegion } from "../core/sketch/loops";
import type { ExtrudeFeature, SketchFeature } from "../core/doc/types";
import { MeasureField } from "./MeasureField";
import { OPERATION_LABELS, OperationRow } from "./OperationRow";
import {
  countLabel,
  InputRow,
  PickList,
  ProfileAssistRow,
  type ProfileAssist,
} from "./PickRows";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface FeaturePopoverProps {
  feature: ExtrudeFeature;
  sketches: readonly SketchFeature[];
  /** The regions currently selected, in the order they are listed. */
  profiles: readonly SketchRegion[];
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onCancel: () => void;
  onApply: () => void;
  onHeight: (height: number) => void;
  onHeightEnd: () => void;
  onStartOffset: (offset: number) => void;
  onSketchChange?: (sketchId: string) => void;
  onDirection: (mode: "one side" | "symmetric" | "two sides") => void;
  onReverseHeight: (value: number) => void;
  targetRow: ReactNode;
  limitRow: (side: "start" | "end") => ReactNode;
  onEndOffset: (offset: number) => void;
  onOperation: (operation: ExtrudeFeature["operation"]) => void;
  hasBase?: boolean;
  /** A new draft with no body cannot join; an editor keeps join to show loss. */
  canJoin?: boolean;
  onEnd: (end: ExtrudeFeature["end"]) => void;
  onSelectProfiles: () => void;
  onRemoveProfile: (index: number) => void;
  /** A new draft can pick regions on the model; the row then reads pick/done. */
  modelProfilePick?: boolean;
  profilePicking?: boolean;
  /** All / Voids / Auto under the profile list while the model pick is armed. */
  profileAssist?: ProfileAssist;
  /** Popover chrome. Drafts use the same form with different wording/test ids. */
  kicker?: string;
  title?: string;
  testId?: string;
  primaryLabel?: string;
  primaryDisabled?: boolean;
  previewReady: boolean;
  previewError?: string;
  primaryTestId?: string;
  cancelTestId?: string;
  showSketchRow?: boolean;
  hint?: string;
  summaryOverride?: string;
}

/**
 * Extrude form used by both the feature editor and the new-extrude draft. The
 * surrounding popover chrome (drag, footer, actions) lives in `StagePopover`.
 */
export function FeaturePopover({
  feature,
  sketches,
  profiles,
  position,
  onMove,
  onCancel,
  onApply,
  onHeight,
  onHeightEnd,
  onStartOffset,
  onSketchChange,
  onDirection,
  onReverseHeight,
  targetRow,
  limitRow,
  onEndOffset,
  onOperation,
  hasBase = true,
  canJoin = true,
  onEnd,
  onSelectProfiles,
  onRemoveProfile,
  modelProfilePick = false,
  profilePicking = false,
  profileAssist,
  kicker = "extrude feature",
  title,
  testId = "feature-popover",
  primaryLabel = "apply",
  primaryDisabled = false,
  previewReady,
  previewError,
  primaryTestId = "feature-popover-apply",
  cancelTestId = "feature-popover-cancel",
  showSketchRow = true,
  hint = "changes rebuild live · cancel reverts",
  summaryOverride,
}: FeaturePopoverProps) {
  const direction = feature.reverseHeight !== undefined ? "two sides" : feature.symmetric ? "symmetric" : "one side";
  const profileCount = profiles.length;
  const profileWords = `${profileCount} profile${profileCount === 1 ? "" : "s"}`;
  const summary =
    summaryOverride ??
    (feature.end === "toPlane" ? `to plane · ${OPERATION_LABELS[feature.operation]} · ${profileWords}` : feature.end === "throughAll"
      ? `through all · ${OPERATION_LABELS[feature.operation]} · ${profileWords}`
      : `${formatLength(feature.height)}${feature.reverseHeight !== undefined ? ` / ${formatLength(feature.reverseHeight)}` : ""} mm · ${OPERATION_LABELS[feature.operation]}${
          feature.symmetric ? " · symmetric" : ""
        } · ${profileWords}`);

  return (
    <StagePopover
      kicker={kicker}
      title={title ?? feature.name}
      testId={testId}
      position={position}
      onMove={onMove}
      hint={previewError ?? hint}
      dataAttributes={{ "data-preview-ready": String(previewReady), ...(previewError && { "data-preview-error": previewError }) }}
      summary={summary}
      cancel={{ label: "cancel", onClick: onCancel, testId: cancelTestId }}
      primary={{
        label: primaryLabel,
        onClick: onApply,
        testId: primaryTestId,
        disabled: primaryDisabled || profileCount === 0,
      }}
    >
      {showSketchRow && onSketchChange ? (
        <label className="feature-row">
          <span className="detail-key">sketch</span>
          <select
            className="detail-select"
            value={feature.sketchId}
            onChange={(event) => onSketchChange(event.target.value)}
            aria-label="Extrude source sketch"
            data-testid="extrude-sketch"
          >
            {sketches.map((sketch) => (
              <option key={sketch.id} value={sketch.id}>
                {sketch.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <InputRow
        label="profile"
        value={countLabel(profileCount)}
        valueTestId="extrude-profiles"
        action={{
          label: modelProfilePick
            ? profilePicking
              ? "done"
              : "pick"
            : "select",
          onClick: onSelectProfiles,
          testId: "popover-select-profiles",
        }}
      />
      <PickList
        rows={profiles.map((profile, index) => ({
          id: profile.id,
          label: `Profile ${index + 1}`,
          detail: `${formatArea(profile.area)} mm²${
            profile.kind === "void" ? " · void" : ""
          }`,
        }))}
        onRemove={onRemoveProfile}
        removeTestId="extrude-remove-profile"
        testId="extrude-profile-list"
      />
      {profilePicking ? (
        <ProfileAssistRow assist={profileAssist} testPrefix="extrude" />
      ) : null}

      {feature.end !== "throughAll" && limitRow("start")}
      {feature.end !== "throughAll" && <MeasureField
        label="start offset"
        value={feature.startOffset ?? 0}
        min={Math.min(-50, feature.startOffset ?? 0)}
        max={Math.max(50, feature.startOffset ?? 0)}
        numberStep="any"
        onChange={onStartOffset}
        onEnd={onHeightEnd}
        testId="extrude-start-offset"
        ariaLabel="Start offset in millimetres"
        sliderAriaLabel="Adjust start offset"
      />}
      {feature.end !== "toPlane" && <MeasureField
        label={direction === "two sides" ? "side 1" : "distance"}
        value={feature.height}
        min={0.1}
        max={100}
        disabled={feature.end === "throughAll"}
        onChange={onHeight}
        onEnd={onHeightEnd}
        testId="extrude-height"
        sliderTestId="height-slider"
        ariaLabel="Extrude height in millimetres"
        sliderAriaLabel="Extrude height"
      />}

      {feature.reverseHeight !== undefined && <MeasureField label="side 2" value={feature.reverseHeight}
        min={0.1} max={Math.max(100, feature.reverseHeight)} onChange={onReverseHeight} onEnd={onHeightEnd}
        testId="extrude-reverse-height" ariaLabel="Reverse distance in millimetres" sliderAriaLabel="Adjust reverse distance" />}

      <div className="feature-row operation-row">
        <span className="detail-key">direction</span>
        <div className="seg" role="group" aria-label="Extrude direction">
          {(["one side", "symmetric", "two sides"] as const).map(mode =>
            <button type="button" className={`seg-option${direction === mode ? " is-active" : ""}`}
              key={mode} disabled={feature.end !== "blind"} aria-pressed={direction === mode}
              data-testid={`extrude-${mode.replace(" ", "-")}`} onClick={() => onDirection(mode)}>{mode}</button>)}
        </div>
      </div>

      <div className="feature-row operation-row">
        <span className="detail-key">operation</span>
        <OperationRow
          value={feature.operation}
          onChange={onOperation}
          hasBase={hasBase}
          canJoin={canJoin}
          testIdPrefix="extrude-operation"
        />
      </div>
      {targetRow}

      <label className="feature-row">
        <span className="detail-key">end</span>
        <select
          className="detail-select"
          value={feature.end}
          onChange={(event) =>
            onEnd(event.target.value as ExtrudeFeature["end"])
          }
          aria-label="Extrude end condition"
          data-testid="extrude-end"
        >
          <option value="blind">blind</option>
          <option value="toPlane">up to face or datum</option>
          <option value="throughAll" disabled={feature.operation !== "cut"}>
            through all
          </option>
        </select>
      </label>
      {feature.end === "toPlane" && <>
        {limitRow("end")}
        <MeasureField label="end offset" value={feature.endOffset ?? 0}
          min={Math.min(-50, feature.endOffset ?? 0)} max={Math.max(50, feature.endOffset ?? 0)}
          numberStep="any" onChange={onEndOffset} onEnd={onHeightEnd} testId="extrude-end-offset"
          ariaLabel="End offset in millimetres" sliderAriaLabel="Adjust end offset" />
      </>}
    </StagePopover>
  );
}
