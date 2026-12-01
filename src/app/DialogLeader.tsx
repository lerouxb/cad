import { createContext, useLayoutEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";

type Anchor =
  | { kind: "body"; trigger: HTMLElement }
  | { kind: "feature" | "sketch"; id: string };

export const DialogAnchorContext = createContext<Anchor | null>(null);
type Point = { x: number; y: number };

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

function sketchMark(canvas: Element, id: string) {
  const match = CSS.escape(id);
  return canvas.querySelector(
    ["point", "geometry", "curve", "region", "dimension", "constraint", "mirror"]
      .map(kind => `[data-${kind}-id="${match}"]`).concat(`[data-projection-point-id][data-reference-id="${match}"]`).join(","),
  );
}

function pointOnMark(mark: Element, box: DOMRect): Point {
  if (mark instanceof SVGGeometryElement && (mark.hasAttribute("data-geometry-id") || mark.hasAttribute("data-curve-id"))) {
    const matrix = mark.getScreenCTM();
    if (matrix) return mark.getPointAtLength(mark.getTotalLength() / 2).matrixTransform(matrix);
  }
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function nextToSketch(
  canvas: Element, rect: DOMRect, origin: Point, w: number, h: number,
  fit: (x: number, y: number) => Point, fields?: DOMRect,
): Point {
  const choices = [
    fit(rect.right + 24, origin.y - h / 2), fit(rect.left - w - 24, origin.y - h / 2),
    fit(origin.x - w / 2, rect.bottom + 24), fit(origin.x - w / 2, rect.top - h - 24),
  ];
  if (fields) {
    choices.push(fit(fields.right + 12, origin.y - h / 2), fit(fields.left - w - 12, origin.y - h / 2),
      fit(origin.x - w / 2, fields.bottom + 12), fit(origin.x - w / 2, fields.top - h - 12));
  }
  // A selected label can sit in the middle of a small sketch. Also try
  // just outside its geometry so the next edge or point remains pickable.
  const obstacles = Array.from(canvas.querySelectorAll("[data-geometry-id], [data-point-id], [data-dimension-id]"),
    el => el.getBoundingClientRect());
  const bounds = obstacles.reduce((extent, box) => ({
    left: Math.min(extent.left, box.left), right: Math.max(extent.right, box.right),
    top: Math.min(extent.top, box.top), bottom: Math.max(extent.bottom, box.bottom),
  }), { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
  choices.push(fit(bounds.right + 16, origin.y - h / 2), fit(bounds.left - w - 16, origin.y - h / 2),
    fit(origin.x - w / 2, bounds.bottom + 16), fit(origin.x - w / 2, bounds.top - h - 16));
  const covers = (p: Point, r: DOMRect) => p.x < r.right + 5 && p.x + w > r.left - 5 &&
    p.y < r.bottom + 5 && p.y + h > r.top - 5;
  let home = choices[0]!;
  let lowestCost = Infinity;
  for (const p of choices) {
    if (fields && covers(p, fields)) continue;
    const cost = Number(covers(p, rect)) * (obstacles.length + 1) + obstacles.filter(r => covers(p, r)).length;
    if (cost < lowestCost) { home = p; lowestCost = cost; }
    if (cost === 0) break;
  }
  return home;
}

/** A leader and its editor share viewport coordinates, including while the
 * timeline scrolls or the sketch changes its SVG viewBox. */
export function useDialogLeader(ref: RefObject<HTMLDivElement | null>, anchor: Anchor | null, editor: string) {
  const wireRef = useRef<SVGSVGElement>(null);
  const moveRef = useRef<((x: number, y: number) => void) | null>(null);
  const kind = anchor?.kind;
  const trigger = anchor?.kind === "body" ? anchor.trigger : undefined;
  const id = anchor && anchor.kind !== "body" ? anchor.id : undefined;
  useLayoutEffect(() => {
    if (!kind || !ref.current || !wireRef.current) return;
    const panel = ref.current, wire = wireRef.current;
    const workspace = panel.closest(".workspace");
    if (!workspace) return;
    const stage = workspace.querySelector<HTMLElement>(".stage")!;
    const foot = workspace.querySelector(".stage-foot")!;
    const track = workspace.querySelector(".timeline-track")!;
    const canvas = kind === "sketch" ? workspace.querySelector(".sketch-canvas") : null;
    const modelTools = !canvas && stage.querySelector(".model-tools");
    const scope = canvas ?? track;
    let manual: Point | null = null;
    function target() {
      if (canvas && id) return sketchMark(canvas, id);
      if (trigger) return trigger.closest(".body-chip") ?? trigger.querySelector(".body-chip, .insert-mark") ?? trigger;
      const key = CSS.escape(id ?? "");
      const step = track.querySelector(`[data-feature-id="${key}"], [data-preview-id="${key}"]`);
      return step?.querySelector(".step-drawing");
    }
    const first = target();
    if (kind === "feature") first?.scrollIntoView({ block: "nearest", inline: "nearest" });
    function place() {
      const area = (canvas ?? stage).getBoundingClientRect();
      const bottom = Math.min(area.bottom, foot.getBoundingClientRect().top);
      const top = modelTools ? Math.max(area.top, modelTools.getBoundingClientRect().bottom) : area.top;
      panel.style.setProperty("--leader-width", Math.max(0, area.width - 16) + "px");
      const fields = !manual && canvas
        ? canvas.parentElement?.querySelector(".point-inline-editor")?.getBoundingClientRect() : undefined;
      let availableHeight = bottom - top - 16;
      // On a narrow stage the panel may only fit above or below the X/Y fields.
      if (fields && Math.max(fields.left - area.left, area.right - fields.right) < panel.offsetWidth + 20) {
        availableHeight = Math.min(availableHeight, Math.max(fields.top - top, bottom - fields.bottom) - 20);
      }
      panel.style.maxHeight = Math.max(0, availableHeight) + "px";
      const w = panel.offsetWidth, h = panel.offsetHeight;
      const fit = (x: number, y: number): Point => ({
        x: clamp(x, area.left + 8, area.right - w - 8),
        y: clamp(y, top + 8, bottom - h - 8),
      });
      const mark = target();
      const rect = mark?.getBoundingClientRect();
      const origin = rect && mark ? pointOnMark(mark, rect) : { x: area.left + 12, y: bottom };
      let home = fit(origin.x - w / 2, bottom - h - 8);
      if (canvas && rect && !manual) home = nextToSketch(canvas, rect, origin, w, h, fit, fields);
      const pos = manual ? fit(manual.x, manual.y) : home;
      panel.style.left = pos.x + "px";
      panel.style.top = pos.y + "px";
      wire.style.display = rect && rect.height + rect.width > 0 ? "" : "none";
      if (!rect || !mark) return;
      const history = track.getBoundingClientRect();
      let start: Point;
      const route: Point[] = [];
      let clipped: boolean;
      if (kind !== "sketch") {
        const gutter = mark.closest(".timeline-item")?.getBoundingClientRect().right ?? rect.right;
        start = { x: kind === "body" ? rect.right : origin.x, y: kind === "body" ? origin.y : rect.top };
        const x = clamp(start.x, history.left + 2, history.right - 2);
        clipped = x !== start.x;
        start.x = x;
        route.push(start);
        const stem = kind === "body" && !clipped ? clamp(gutter + 1, x, history.right - 2) : x;
        if (stem !== x) route.push({ x: stem, y: start.y });
        route.push({ x: stem, y: bottom - 2 });
      } else {
        clipped = origin.x < area.left || origin.x > area.right || origin.y < area.top || origin.y > bottom;
        start = { x: clamp(origin.x, area.left, area.right), y: clamp(origin.y, area.top, bottom) };
        route.push(start);
      }
      const last = route[route.length - 1]!;
      const end = { x: clamp(last.x, pos.x, pos.x + w), y: clamp(last.y, pos.y, pos.y + h) };
      // If a dragged editor covers its sketch mark, the editor hides the wire.
      const covered = kind === "sketch" && last.x === end.x && last.y === end.y;
      wire.style.visibility = covered ? "hidden" : "";
      route.push(end);
      const points = route.map(p => p.x + "," + p.y).join(" ");
      for (const stroke of wire.querySelectorAll("polyline")) stroke.setAttribute("points", points);
      const dot = wire.querySelector("circle")!;
      dot.setAttribute("cx", String(start.x));
      dot.setAttribute("cy", String(start.y));
      dot.style.display = clipped ? "none" : "";
    }
    moveRef.current = (x, y) => {
      manual = { x, y };
      panel.dataset.detached = "";
      place();
    };
    place();
    const resize = new ResizeObserver(place);
    for (const el of [stage, scope, foot, panel]) resize.observe(el);
    if (modelTools) resize.observe(modelTools);
    const changes = new MutationObserver(place);
    // The inline point editor is an HTML sibling of the SVG. It mounts and
    // updates its screen position after the sketch geometry has been drawn.
    changes.observe(canvas?.parentElement ?? scope, { childList: true, subtree: true, attributes: !!canvas,
      ...(canvas && { attributeFilter: ["style", "viewBox", "transform", "cx", "cy", "x1", "x2", "y1", "y2", "d", "r", "x", "y"] }) });
    track.addEventListener("scroll", place);
    return () => {
      resize.disconnect();
      changes.disconnect();
      track.removeEventListener("scroll", place);
      moveRef.current = null;
      delete panel.dataset.detached;
      panel.style.maxHeight = "";
    };
  }, [ref, kind, trigger, id, editor]);
  const workspace = anchor && document.querySelector(".workspace");
  const leader = workspace && createPortal(
    <svg className="dialog-leader" data-leader={kind} aria-hidden="true" ref={wireRef}>
      <polyline className="leader-halo" /><polyline /><circle r="2.5" />
    </svg>, workspace);
  return { leader, move: (x: number, y: number) => moveRef.current?.(x, y) };
}
