import { formatArea } from "../core/format";
import type { TopoRef } from "../core/kernel/protocol";
import { faceRefKey } from "../core/doc/datum";
import type { ReactNode } from "react";

export interface PickRow {
  id: string;
  label: string;
  detail: string;
  action?: InputAction;
}

interface InputAction {
  label: string;
  onClick: () => void;
  testId?: string;
  /** The button is the active pick mode (e.g. `pick` while picking). */
  active?: boolean;
}

/**
 * The shared input row from PICKS.md: the family on the left, the count/value in
 * the middle, and at most one stage action on the right.
 */
export function InputRow({
  label,
  value,
  action,
  testId,
  valueTestId,
  children,
}: {
  label: string;
  value: ReactNode;
  action?: InputAction;
  testId?: string;
  valueTestId?: string;
  children?: ReactNode;
}) {
  return (
    <div className="feature-row" data-testid={testId}>
      <span className="detail-key">{label}</span>
      <span className="detail-value" data-testid={valueTestId}>
        {value}
      </span>
      {action ? (
        <button
          className={`text-action${action.active ? " is-primary" : ""}`}
          type="button"
          onClick={action.onClick}
          aria-pressed={action.active}
          data-testid={action.testId}
        >
          {action.label}
        </button>
      ) : null}
      {children}
    </div>
  );
}

/**
 * The shared input list: one `Kind N` row per picked item with a mono detail and
 * a per-item remove. Empty inputs render no list at all.
 */
export function PickList({
  rows,
  onRemove,
  removeTestId,
  testId,
}: {
  rows: readonly PickRow[];
  onRemove: (index: number) => void;
  /** `${prefix}-${index}` becomes the remove button's test id. */
  removeTestId: string;
  testId?: string;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="selection-list" data-testid={testId} data-count={rows.length}>
      {rows.map((row, index) => (
        <div className="selection-item" key={row.id}>
          <span>{row.label}</span>
          <span className="mono">{row.detail}</span>
          {row.action && (
            <button type="button" className="text-action" onClick={row.action.onClick}
              aria-pressed={row.action.active} data-testid={row.action.testId}>
              {row.action.label}
            </button>
          )}
          <button
            className="text-action is-quiet"
            type="button"
            onClick={() => onRemove(index)}
            data-testid={`${removeTestId}-${index}`}
          >
            remove
          </button>
        </div>
      ))}
    </div>
  );
}

/** Lost model faces keep their ordinal and can be repaired individually. */
export function facePickRows(
  faces: readonly TopoRef[], missing: ReadonlySet<string>, replacing: string | undefined,
  onReselect: (key: string) => void, kind: "shell" | "offset",
): PickRow[] {
  return faces.map((face, index) => {
    const key = faceRefKey(face);
    const surface = face.hint.surfaceType?.toLowerCase() ?? "face";
    const detail = face.hint.area === undefined ? surface : `${surface} · ${formatArea(face.hint.area)} mm²`;
    const row = { id: key, label: `Face ${index + 1}`, detail };
    if (!missing.has(key)) return row;
    return {
      ...row,
      detail: kind === "shell" ? "lost · opening face" : `lost · ${detail}`,
      action: {
        label: replacing === key ? "cancel pick" : "reselect",
        active: replacing === key,
        onClick: () => onReselect(key),
        testId: `${kind}-reselect-face-${index}`,
      },
    };
  });
}

export function countLabel(count: number): string {
  return `${count} selected`;
}

/** The All / Voids / Auto helper for a model profile pick. */
export interface ProfileAssist {
  regionCount: number;
  hasVoids: boolean;
  onAll: () => void;
  onVoids: () => void;
  /** An existing feature can clear back to the auto/largest fallback. */
  onAuto?: () => void;
}

/**
 * Bulk region helpers under the profile list. Shown only when there is more
 * than one face, and only while the model pick is armed so the wash shows the
 * result. Auto is only offered for an existing feature, whose empty list means
 * the auto/largest fallback; a new feature requires an explicit profile.
 */
export function ProfileAssistRow({
  assist,
  testPrefix,
}: {
  assist?: ProfileAssist;
  testPrefix: string;
}) {
  if (!assist || assist.regionCount <= 1) return null;
  return (
    <div className="feature-row" data-testid={`${testPrefix}-profile-assist`}>
      <span className="detail-key">all regions</span>
      <span className="sc-chip-row">
        <button
          className="sc-chip"
          type="button"
          onClick={assist.onAll}
          data-testid={`${testPrefix}-all-regions`}
        >
          all
        </button>
        {assist.hasVoids ? (
          <button
            className="sc-chip"
            type="button"
            onClick={assist.onVoids}
            data-testid={`${testPrefix}-all-voids`}
          >
            voids
          </button>
        ) : null}
        {assist.onAuto ? (
          <button
            className="sc-chip"
            type="button"
            onClick={assist.onAuto}
            data-testid={`${testPrefix}-auto-region`}
          >
            auto
          </button>
        ) : null}
      </span>
    </div>
  );
}
