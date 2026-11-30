import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePopoverDrag } from "../ui/usePopoverDrag";

function placeDetached(panel: HTMLElement, position: { x: number; y: number }) {
  const bounds = panel.closest(".workspace")!.getBoundingClientRect();
  panel.dataset.detached = "";
  panel.style.left = Math.max(bounds.left + 4, Math.min(position.x, bounds.right - panel.offsetWidth - 4)) + "px";
  panel.style.top = Math.max(bounds.top + 4, Math.min(position.y, bounds.bottom - panel.offsetHeight - 4)) + "px";
  panel.style.bottom = "auto";
  panel.style.visibility = "";
}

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
  const detached = useRef<{ x: number; y: number } | null>(null);
  const drag = usePopoverDrag(ref, (x, y) => {
    detached.current = { x, y };
    placeDetached(ref.current!, detached.current);
  });
  useLayoutEffect(() => {
    const panel = ref.current!;
    detached.current = null;
    delete panel.dataset.detached;
    panel.style.top = "";
    const track = anchor.closest(".timeline-track")!;
    const footer = track.parentElement!;
    function place() {
      const mark = anchor.closest(".body-chip")
        ?? anchor.querySelector(".step-bodies > .body-chip, .insert-mark")
        ?? anchor;
      if (detached.current) {
        placeDetached(panel, detached.current);
        return;
      }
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
  }, [anchor, focusKey]);
  useLayoutEffect(() => {
    const control = ref.current?.querySelector<HTMLElement>("[data-initial-focus]")
      ?? ref.current?.querySelector("button");
    control?.focus({ preventScroll: true });
  }, [focusKey, anchor]);
  return (
    <div ref={ref} className="insert-menu" role="dialog" aria-label={label} data-insert-menu="">
      {dragTitle && (
        <div className="insert-menu-head body-editor-handle" {...drag}>
          <span>{dragTitle}</span>
          <span className="stage-popover-grip" aria-hidden="true">drag</span>
        </div>
      )}
      {children}
    </div>
  );
}
