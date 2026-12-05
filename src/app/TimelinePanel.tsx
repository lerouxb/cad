import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePopoverDrag } from "../ui/usePopoverDrag";

import { useDialogLeader } from "./DialogLeader";

/** Body editors point to the joined chip, including its visibility segment.
 * A Move or Combine step renders its target chip first. */
export function TimelinePanel({
  anchor,
  label,
  focusKey,
  dragTitle,
  children,
}: {
  anchor: HTMLElement;
  label: string;
  focusKey: string;
  dragTitle?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const direct = useDialogLeader(ref, dragTitle ? { kind: "body", trigger: anchor } : null, focusKey);
  const drag = usePopoverDrag(ref, direct.move);
  useLayoutEffect(() => {
    if (dragTitle) return;
    const panel = ref.current!;
    const track = anchor.closest(".timeline-track")!;
    const footer = track.parentElement!;
    function place() {
      const mark = anchor.closest(".body-chip")
        ?? anchor.querySelector(".step-bodies > .body-chip, .insert-mark")
        ?? anchor;
      const bounds = footer.getBoundingClientRect(),
        target = mark.getBoundingClientRect();
      const center = target.left + target.width / 2 - bounds.left;
      const left = Math.max(
        4,
        Math.min(center - panel.offsetWidth / 2, bounds.width - panel.offsetWidth - 4),
      );
      panel.style.left = left + "px";
      panel.style.bottom = bounds.bottom - target.top + 6 + "px";
      panel.style.setProperty("--pointer-x", center - left - panel.clientLeft + "px");
      panel.style.visibility = center < 0 || center > bounds.width ? "hidden" : "";
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(anchor);
    const chipRow = anchor.querySelector(".step-bodies");
    const chipChanges = new MutationObserver(place);
    if (chipRow) chipChanges.observe(chipRow, { childList: true, subtree: true });
    observer.observe(panel);
    observer.observe(footer);
    observer.observe(footer.closest(".workspace")!);
    observer.observe(track);
    track.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      chipChanges.disconnect();
      track.removeEventListener("scroll", place);
    };
  }, [anchor, focusKey, dragTitle]);
  useLayoutEffect(() => {
    const control = ref.current?.querySelector<HTMLElement>("[data-initial-focus]")
      ?? ref.current?.querySelector("button");
    control?.focus({ preventScroll: true });
  }, [focusKey, anchor]);
  return (
    <>{direct.leader}<div key={dragTitle ? "editor" : "menu"} data-linked={dragTitle ? "" : undefined} ref={ref} className="insert-menu" role="dialog" aria-label={label} data-insert-menu="">
      {dragTitle && (
        <div className="body-editor-handle" {...drag}>
          <h2 className="stage-popover-title">{dragTitle}</h2>
          <span className="stage-popover-grip" aria-hidden="true">drag</span>
        </div>
      )}
      {children}
    </div></>
  );
}
