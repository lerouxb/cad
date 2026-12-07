import { AngleField } from "./AngleField";
import type { DatumPlaneDefinition, PlaneRef } from "../core/doc/types";
import { MeasureField } from "./MeasureField";
import { StagePopover, type PopoverPosition } from "./StagePopover";

export interface DatumPlaneDraft {
  /** Null while creating; the feature id while editing. */
  id: string | null;
  name?: string;
  kind: DatumPlaneDefinition["kind"];
  pointIds: [string, string, string];
  axisId: string;
  angle: number;
  base: PlaneRef;
  second: PlaneRef;
  distance: number;
}

export interface DatumSupportOption {
  key: string;
  label: string;
  ref: PlaneRef;
}

export function draftPlaneDefinition(draft: DatumPlaneDraft): DatumPlaneDefinition {
  if (draft.kind === "threePoints") return { kind: "threePoints", pointIds: draft.pointIds };
  if (draft.kind === "angled") return { kind: "angled", base: draft.base, axisId: draft.axisId, angle: draft.angle };
  if (draft.kind === "midplane") return { kind: "midplane", a: draft.base, b: draft.second };
  return { kind: "offset", base: draft.base, distance: draft.distance };
}

interface DatumPlanePopoverProps {
  axes: readonly { id: string; name: string }[];
  points: readonly { id: string; name: string }[];
  pointHint?: string;
  onPoint: (index: number, id: string) => void;
  valid: boolean;
  onAxis: (id: string) => void;
  onAngle: (angle: number) => void;
  draft: DatumPlaneDraft;
  options: readonly DatumSupportOption[];
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onCancel: () => void;
  onApply: () => void;
  onKind: (kind: DatumPlaneDefinition["kind"]) => void;
  onBase: (key: string) => void;
  onSecond: (key: string) => void;
  onDistance: (distance: number) => void;
}

function refKey(ref: PlaneRef): string {
  if (ref.kind === "world") return `world:${ref.plane}`;
  if (ref.kind === "profile") return `profile:${ref.featureId}:${ref.regionId}`;
  if (ref.kind === "face") return `face:${ref.ref.role}`;
  return `datum:${ref.featureId}`;
}

function optionLabel(options: readonly DatumSupportOption[], ref: PlaneRef): string {
  const key = refKey(ref);
  return options.find((option) => option.key === key)?.label ?? "unresolved";
}

/**
 * Datum-plane form. The same popover creates a new plane and edits an existing
 * history step; the geometry and its dependants rebuild only when applied.
 */
export function DatumPlanePopover({
  draft,
  options, axes, points, pointHint, onPoint, valid, onAxis, onAngle,
  position,
  onMove,
  onCancel,
  onApply,
  onKind,
  onBase,
  onSecond,
  onDistance,
}: DatumPlanePopoverProps) {
  const editing = draft.id !== null;
  const base = draft.base;
  const second = draft.second;
  const baseKey = options.some((option) => option.key === refKey(base))
    ? refKey(base)
    : "";
  const secondKey = options.some((option) => option.key === refKey(second))
    ? refKey(second)
    : "";

  const summary =
    draft.kind === "offset"
      ? `${draft.distance} mm · from ${optionLabel(options, base)}`
      : draft.kind === "threePoints" ? draft.pointIds.map(id => points.find(p => p.id === id)?.name ?? "…").join(" → ")
      : draft.kind === "angled" ? `${draft.angle}° · ${axes.find(a => a.id === draft.axisId)?.name ?? "choose a hinge"}`
      : `${optionLabel(options, base)} / ${optionLabel(options, second)}`;

  let hint = "Datum planes follow their supports.";
  if (draft.kind === "threePoints") hint = pointHint ?? "The first point sets the origin, the second sets X, and the third sets the side.";
  if (draft.kind === "angled" && !valid) hint = "Choose an earlier datum axis parallel to the starting plane.";
  if (draft.kind === "midplane" && !valid) hint = "Choose two parallel supports.";

  return (
    <StagePopover
      kicker={editing ? "datum plane" : "new feature"}
      title={draft.name ?? "Datum plane"}
      testId={editing ? "datum-popover" : "datum-draft-popover"}
      position={position}
      onMove={onMove}
      hint={hint}
      summary={summary}
      cancel={{
        label: "cancel",
        onClick: onCancel,
        testId: editing ? "datum-popover-cancel" : "datum-cancel",
      }}
      primary={{
        label: editing ? "apply" : "plane",
        onClick: onApply,
        testId: editing ? "datum-popover-apply" : "datum-apply",
        disabled: !valid || (draft.kind !== "threePoints" && !baseKey) || (draft.kind === "midplane" && !secondKey),
      }}
    >
      <div className="feature-row">
        <span className="detail-key">type</span>
        <span className="seg datum-plane-kinds" role="group" aria-label="Datum plane type">
          {(["offset", "midplane", "angled", "threePoints"] as const).map((kind) => (
            <button
              key={kind}
              className={draft.kind === kind ? "is-selected" : undefined}
              type="button"
              onClick={() => onKind(kind)}
              aria-pressed={draft.kind === kind}
              data-testid={`datum-kind-${kind}`}
            >
              {kind === "threePoints" ? "3 points" : kind}
            </button>
          ))}
        </span>
      </div>

      {draft.kind === "threePoints" ? draft.pointIds.map((id, index) => (
        <label className="feature-row" key={index}><span className="detail-key">Point {index + 1}</span>
          <select className="detail-select" aria-label={`Datum point ${index + 1}`} value={id}
            onChange={event => onPoint(index, event.target.value)}>
            <option value="">Choose point…</option>
            {id && !points.some(point => point.id === id) && <option value={id}>Unavailable point · choose replacement…</option>}
            {points.map(point => <option key={point.id} value={point.id}>{point.name}</option>)}
          </select>
        </label>
      )) : <>
        <label className="feature-row">
          <span className="detail-key">
            {draft.kind === "midplane" ? "first" : "base"}
          </span>
          <select
            className="detail-select"
            value={baseKey}
            onChange={(event) => onBase(event.target.value)}
            aria-label="Datum plane base"
            data-testid="datum-base"
          >
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        {draft.kind === "offset" ? (
          <MeasureField
            label="distance"
            value={draft.distance}
            min={-100}
            max={100}
            onChange={onDistance}
            testId="datum-distance"
            sliderTestId="datum-distance-slider"
            ariaLabel="Datum plane offset in millimetres"
          />
        ) : draft.kind === "angled" ? <>
          <label className="feature-row"><span className="detail-key">hinge</span>
            <select className="detail-select" aria-label="Hinge axis" value={draft.axisId} onChange={event => onAxis(event.target.value)}>
              <option value="">Choose axis…</option>
              {axes.map(axis => <option key={axis.id} value={axis.id}>{axis.name}</option>)}
            </select>
          </label>
          <AngleField signed label="angle" ariaLabel="Plane angle" testId="datum-angle" value={draft.angle} onChange={onAngle} />
        </> : (
          <label className="feature-row">
            <span className="detail-key">second</span>
            <select
              className="detail-select"
              value={secondKey}
              onChange={(event) => onSecond(event.target.value)}
              aria-label="Datum plane second base"
              data-testid="datum-second"
            >
              {options.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </>}
    </StagePopover>
  );
}
