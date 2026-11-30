import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Keep the pointer over the visible pencil cross or the menu button, including
 * when the track scrolls or the confirmation grows to list more dependants. */
export function TimelinePanel({
  anchor,
  label,
  focusKey,
  children,
}: {
  anchor: HTMLButtonElement;
  label: string;
  focusKey: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current!;
    const track = anchor.closest(".timeline-track")!;
    const footer = track.parentElement!;
    const mark = anchor.querySelector(".insert-mark") ?? anchor;
    function place() {
      const bounds = footer.getBoundingClientRect(),
        target = mark.getBoundingClientRect();
      const center = target.left + target.width / 2 - bounds.left;
      const left = Math.max(
        4,
        Math.min(center - panel.offsetWidth / 2, bounds.width - panel.offsetWidth - 4),
      );
      panel.style.left = left + "px";
      panel.style.bottom = bounds.bottom - target.top + 6 + "px";
      panel.style.setProperty("--pointer-x", center - left + "px");
      panel.style.visibility = center < 0 || center > bounds.width ? "hidden" : "";
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    observer.observe(footer);
    observer.observe(track);
    track.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      track.removeEventListener("scroll", place);
    };
  }, [anchor]);
  useLayoutEffect(() => {
    const control = ref.current?.querySelector<HTMLElement>("[data-initial-focus]")
      ?? ref.current?.querySelector("button");
    control?.focus({ preventScroll: true });
  }, [focusKey, anchor]);
  return (
    <div ref={ref} className="insert-menu" role="dialog" aria-label={label} data-insert-menu="">
      {children}
    </div>
  );
}
