import { useRef, type PointerEvent, type RefObject } from "react";

/** Report the panel's top-left corner in viewport coordinates, preserving
 * where the pointer grabbed its header. */
export function usePopoverDrag(
  panel: RefObject<HTMLDivElement | null>,
  onMove: (left: number, top: number) => void,
) {
  const grab = useRef<{ id: number; dragging: boolean; x: number; y: number; left: number; top: number } | null>(null);
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button !== 0 || !event.isPrimary || !panel.current) return;
      const { left, top } = panel.current.getBoundingClientRect();
      grab.current = { id: event.pointerId, dragging: false, x: event.clientX, y: event.clientY, left, top };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const start = grab.current;
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (!start.dragging && Math.hypot(dx, dy) < 3) return;
      start.dragging = true;
      onMove(start.left + dx, start.top + dy);
    },
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
      if (grab.current?.id === event.pointerId) grab.current = null;
    },
  };
}
