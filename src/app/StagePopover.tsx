import {
  useRef, useContext,
  type ReactNode,
} from "react";
import { DialogAnchorContext, useDialogLeader } from "./DialogLeader";
import { usePopoverDrag } from "../ui/usePopoverDrag";

export interface PopoverPosition {
  x: number;
  y: number;
}

export interface PopoverAction {
  label: string;
  onClick: () => void;
  testId?: string;
  disabled?: boolean;
}

interface StagePopoverProps {
  kicker: string;
  title: string;
  testId: string;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  children: ReactNode;
  hint?: string;
  problem?: { message?: string | null; testId: string };
  summary: string;
  primary?: PopoverAction;
  /** A second footer action, before cancel (e.g. fillet + chamfer). */
  secondary?: PopoverAction;
  cancel?: PopoverAction;
  destructive?: PopoverAction;
  className?: string;
  dataCount?: number;
  /** Extra data attributes for tests that read authoritative UI state. */
  dataAttributes?: Record<string, string | number>;
}

/**
 * The one floating surface from the studies: kicker + title in a draggable
 * header, rows in the body, a quiet hint, and one footer with the summary on
 * the left and actions on the right.
 */
export function StagePopover({
  kicker,
  title,
  testId,
  position,
  onMove,
  children,
  hint,
  problem,
  summary,
  primary,
  secondary,
  cancel,
  destructive,
  className,
  dataCount,
  dataAttributes,
}: StagePopoverProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const anchor = useContext(DialogAnchorContext);
  const direct = useDialogLeader(rootRef, anchor, testId);
  const drag = usePopoverDrag(rootRef, (left, top) => {
    if (anchor) return direct.move(left, top);
    const root = rootRef.current;
    const parent = root?.parentElement;
    if (!root || !parent) return;
    const parentRect = parent.getBoundingClientRect();
    const maxX = Math.max(8, parentRect.width - root.offsetWidth - 8);
    const maxY = Math.max(8, parentRect.height - root.offsetHeight - 8);
    onMove({
      x: Math.max(8, Math.min(maxX, left - parentRect.left)),
      y: Math.max(8, Math.min(maxY, top - parentRect.top)),
    });
  });

  return (
    <>{direct.leader}<div
      data-linked={anchor ? "" : undefined}
      ref={rootRef}
      className={`stage-popover${className ? ` ${className}` : ""}`}
      style={anchor ? undefined : { left: `clamp(8px, ${position.x}px, calc(100% - var(--stage-dialog-width) - 8px))`, top: position.y }}
      role="dialog"
      aria-label={`${title} · ${kicker}`}
      data-testid={testId}
      data-count={dataCount}
      {...dataAttributes}
    >
      <div
        className="stage-popover-head"
        {...drag}
      >
        <div className="stage-popover-head-top">
          <span className="stage-popover-kicker">{kicker}</span>
          <span className="stage-popover-grip" aria-hidden="true">
            drag
          </span>
        </div>
        <span className="stage-popover-title">{title}</span>
      </div>

      <div className="stage-popover-body">{children}</div>

      {(hint || problem?.message) && <div className="stage-popover-hint">
        {problem?.message
          ? <span className="feature-error" role="status" data-testid={problem.testId}>{problem.message}</span>
          : hint}
      </div>}

      <div className="stage-popover-foot">
        <span className="stage-popover-summary">{summary}</span>
        <span className="stage-popover-actions">
          {destructive ? (
            <button
              className="text-action is-quiet stage-popover-destructive"
              type="button"
              onClick={destructive.onClick}
              disabled={destructive.disabled}
              data-testid={destructive.testId}
            >
              {destructive.label}
            </button>
          ) : null}
          {secondary ? (
            <button
              className="text-action is-quiet"
              type="button"
              onClick={secondary.onClick}
              disabled={secondary.disabled}
              data-testid={secondary.testId}
            >
              {secondary.label}
            </button>
          ) : null}
          {cancel ? (
            <button
              className="text-action is-quiet"
              type="button"
              onClick={cancel.onClick}
              disabled={cancel.disabled}
              data-testid={cancel.testId}
            >
              {cancel.label}
            </button>
          ) : null}
          {primary ? (
            <button
              className="text-action is-primary"
              type="button"
              data-dialog-primary=""
              onClick={primary.onClick}
              disabled={primary.disabled}
              data-testid={primary.testId}
            >
              {primary.label}
            </button>
          ) : null}
        </span>
      </div>
    </div></>
  );
}
