import type { ReactNode } from "react";
import { formatArea, formatEditable } from "../core/format";
import type { SketchRegion } from "../core/sketch/loops";
import type { ExtrudeOperation, RevolveAxis } from "../core/doc/types";
import type { SketchCurve } from "../core/sketch/types";
import { AngleField } from "./AngleField";
import { OPERATION_LABELS, OperationRow } from "./OperationRow";
import {
  countLabel,
  InputRow,
  PickList,
  ProfileAssistRow,
  type ProfileAssist,
} from "./PickRows";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface RevolvePopoverProps {
  sketchName: string;
  profiles: readonly SketchRegion[];
  axis: RevolveAxis | null;
  axisCandidates: readonly SketchCurve[];
  axisPicking: boolean;
  axisSource: "sketch" | "edge";
  datums: { id: string; name: string }[];
  onAxisSource(source: "sketch" | "edge"): void;
  onDatum(id: string): void;
  /** The stage the form is currently picking on. */
  angles: number;
  direction: "ccw" | "cw";
  operation: ExtrudeOperation;
  hasBase: boolean;
  /** A new draft with no body cannot join; an editor keeps join to show loss. */
  canJoin?: boolean;
  isDraft: boolean;
  previewReady: boolean;
  error?: string | null;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onSelectProfiles: () => void;
  onRemoveProfile: (index: number) => void;
  /** A model draft can pick regions on the model; the row then reads pick/done. */
  modelProfilePick?: boolean;
  profilePicking?: boolean;
  profileAssist?: ProfileAssist;
  onPickAxis: () => void;
  onAngle: (value: number) => void;
  onAngleEnd: () => void;
  onDirection: (direction: "ccw" | "cw") => void;
  targetRequired: boolean;
  targetRow: ReactNode;
  onOperation: (operation: ExtrudeOperation) => void;
  onApply: () => void;
  onCancel: () => void;
}

function lineLabel(curve: SketchCurve, index: number): string {
  return `line ${index + 1}${curve.construction ? " · construction" : ""}`;
}

/**
 * The revolve form. A profile is selected before the chip starts the draft; the
 * axis is an explicit sketch line or the X/Y reference, never a silent default.
 * The axis row enters a candidate pick instead of listing every line as chips.
 */
export function RevolvePopover({
  sketchName,
  profiles,
  axis,
  axisCandidates,
  axisPicking, axisSource, datums, onAxisSource, onDatum,
  angles,
  direction,
  operation,
  hasBase,
  canJoin = true,
  isDraft,
  previewReady,
  error,
  position,
  onMove,
  onSelectProfiles,
  onRemoveProfile,
  modelProfilePick = false,
  profilePicking = false,
  profileAssist,
  onPickAxis,
  onAngle,
  onAngleEnd,
  onDirection,
  targetRequired,
  targetRow,
  onOperation,
  onApply,
  onCancel,
}: RevolvePopoverProps) {
  const profileCount = profiles.length;
  const axisIndex =
    axis?.kind === "line"
      ? axisCandidates.findIndex((curve) => curve.id === axis.curveId)
      : -1;
  const axisLost = axis?.kind === "line" && axisIndex < 0;
  const axisLabel =
    axis === null
      ? "pick one"
      : axis.kind === "reference"
        ? axis.axis === "x"
          ? "X axis"
          : "Y axis"
        : axis.kind === "edge" ? "Model edge" : axis.kind === "datum" ? datums.find(d => d.id === axis.featureId)?.name ?? "Missing datum axis" : axisLost
          ? "lost · line removed"
          : lineLabel(axisCandidates[axisIndex]!, axisIndex);
  const hint = axisPicking
    ? axisSource === "edge" ? "click a straight edge on the model" : "click a sketch line or the X/Y reference · Esc exits the pick"
    : axisLost
      ? "the stored axis line was deleted; pick another axis"
      : profileCount === 0
        ? "pick at least one profile with select"
        : axis === null
          ? "pick an axis: a sketch line or X/Y"
          : "the profile must stay on one side of the axis";
  const summary = `${formatEditable(angles)}° · ${OPERATION_LABELS[operation]} · ${profileCount} profile${profileCount === 1 ? "" : "s"}`;
  return (
    <StagePopover
      kicker={isDraft ? "new feature" : "revolve feature"}
      title="Revolve"
      testId="revolve-popover"
      position={position}
      onMove={onMove}
      problem={{ message: axisLost || axisPicking ? null : error, testId: "revolve-error" }}
      hint={hint}
      dataAttributes={{ "data-preview-ready": String(previewReady), ...(error && { "data-preview-error": error }) }}
      summary={summary}
      cancel={{
        label: "cancel",
        onClick: onCancel,
        testId: "revolve-cancel",
      }}
      primary={{
        label: isDraft ? "revolve" : "apply",
        onClick: onApply,
        testId: "revolve-apply",
        disabled:
          targetRequired || profileCount === 0 ||
          axis === null || ((axis.kind === "edge" || axis.kind === "datum") && (!previewReady || axisPicking)) ||
          !(angles >= 1 && angles <= 360) ||
          Boolean(error),
      }}
    >
      <div className="feature-row">
        <span className="detail-key">sketch</span>
        <span className="detail-value">{sketchName}</span>
      </div>

      <InputRow
        label="profile"
        value={countLabel(profileCount)}
        valueTestId="revolve-profiles"
        action={{
          label: modelProfilePick
            ? profilePicking
              ? "done"
              : "pick"
            : "select",
          onClick: onSelectProfiles,
          testId: "revolve-select-profiles",
          active: false,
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
        removeTestId="revolve-remove-profile"
        testId="revolve-profile-list"
      />
      {profilePicking ? (
        <ProfileAssistRow assist={profileAssist} testPrefix="revolve" />
      ) : null}

      <InputRow
        label="axis"
        value={axisLabel}
        valueTestId="revolve-axis"
        action={{
          label: "pick",
          onClick: onPickAxis,
          testId: "revolve-axis-pick",
          active: axisPicking,
        }}
      />

      {axisPicking && <label className="feature-row"><span className="detail-key">Pick from</span>
        <select className="detail-select" aria-label="Revolve axis source" value={axisSource} onChange={event => {
          const value = event.currentTarget.value;
          if (value === "edge" || value === "sketch") onAxisSource(value);
          else onDatum(value.slice(6));
        }}>
          <option value="sketch">Sketch lines and axes</option><option value="edge">Model edge</option>
          {datums.map(d => <option value={"datum/" + d.id} key={d.id}>{d.name}</option>)}
        </select>
      </label>}
      <AngleField
        label="angle"
        value={angles}
        onChange={onAngle}
        onEnd={onAngleEnd}
        testId="revolve-angle"
        ariaLabel="Revolve angle in degrees"
      />

      {angles < 360 ? (
        <div className="feature-row">
          <span className="detail-key">direction</span>
          <span className="sc-chip-row">
            <button
              className={`sc-chip${direction === "ccw" ? " is-active" : ""}`}
              type="button"
              onClick={() => onDirection("ccw")}
              data-testid="revolve-ccw"
              aria-pressed={direction === "ccw"}
            >
              ccw
            </button>
            <button
              className={`sc-chip${direction === "cw" ? " is-active" : ""}`}
              type="button"
              onClick={() => onDirection("cw")}
              data-testid="revolve-cw"
              aria-pressed={direction === "cw"}
            >
              cw
            </button>
          </span>
        </div>
      ) : null}

      <div className="feature-row operation-row">
        <span className="detail-key">operation</span>
        <OperationRow
          value={operation}
          onChange={onOperation}
          hasBase={hasBase}
          canJoin={canJoin}
          testIdPrefix="revolve-operation"
        />
      </div>
      {targetRow}

    </StagePopover>
  );
}
