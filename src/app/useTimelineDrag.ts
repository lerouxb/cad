import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import { edgeMember, groupDropError, stepGroup } from "../core/doc/groups";
import { moveFeature } from "../core/doc/selectors";
import type { Doc } from "../core/doc/types";

/** Keep per-frame drag feedback off the CAD render/rebuild path. All document
 * changes still go through the same validated, undoable move on release. */
export function useTimelineDrag(
  trackRef: RefObject<HTMLDivElement | null>,
  doc: Doc,
  onMove: (id: string, index: number) => void,
  onGroup: (id: string, target: string) => void,
  onLiftOut: (id: string) => void,
  onStart: () => void,
  onBlocked: (message: string) => void,
) {
  const cancel = useRef<() => boolean>(() => false);
  const current = useEffectEvent(() => doc);
  const group = useEffectEvent(onGroup);
  const liftOut = useEffectEvent(onLiftOut);
  const start = useEffectEvent(onStart);
  const move = useEffectEvent(onMove);
  const blocked = useEffectEvent(onBlocked);
  useEffect(() => {
    const track = trackRef.current!;
    let press: {
      id: string;
      pointer: number;
      x: number;
      y: number;
      slot: SVGSVGElement;
      cell: HTMLElement;
    } | null = null;
    let lift: HTMLDivElement | null = null,
      gap: HTMLElement | null = null;
    let x = 0,
      y = 0,
      frame = 0,
      ignoreClick = false;
    let targetId = "", action: "gap" | "group" | "lift" = "gap";
    let index = -1,
      reason = "";
    function aim() {
      if (!press || !lift) return;
      const rect = track.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom && x >= rect.left && x <= rect.right) {
        if (x < rect.left + 24) track.scrollLeft -= 8;
        if (x > rect.right - 24) track.scrollLeft += 8;
      }
      const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-insert-index], [data-feature-id], [data-lift-group], [data-group-stack]");
      const next = hit && track.contains(hit) ? hit : null;
      if (gap !== next) {
        if (gap) delete gap.dataset.drop;
        gap = next;
        index = -1;
        reason = "";
        if (gap) {
          const doc = current();
          const from = doc.features.findIndex((f) => f.id === press!.id);
          const sourceGroup = stepGroup(doc, press.id);
          let hint: string;
          if (gap.dataset.liftGroup) {
            action = "lift";
            reason = sourceGroup?.id === gap.dataset.liftGroup ? "" : "Choose your group.";
            hint = "Release this step in place";
          } else if (gap.dataset.insertIndex !== undefined) {
            action = "gap";
            const position = Number(gap.dataset.insertIndex);
            index = position - Number(position > from);
            const result = moveFeature(doc, press.id, index);
            reason = "error" in result ? result.error : index === from ? "Already here" : "";
            if (sourceGroup && !reason &&
              ![doc.features[position - 1], doc.features[position]].some(f => f && sourceGroup.members.includes(f.id))) {
              reason = `Lift out of ${sourceGroup.name} first.`;
            }
            hint = "Drop here to reorder";
          } else {
            action = "group";
            const folded = doc.groups?.find(g => g.id === gap!.dataset.groupStack);
            targetId = gap.dataset.featureId ?? folded?.members.find(id => !groupDropError(doc, press!.id, id)) ?? "";
            reason = groupDropError(doc, press.id, targetId) ?? "";
            const existing = sourceGroup ?? stepGroup(doc, targetId);
            hint = existing ? `Join ${existing.name}` : "Group together";
          }
          gap.dataset.drop = reason ? "blocked" : "legal";
          lift.lastElementChild!.textContent = reason || hint;
        } else lift.lastElementChild!.textContent = "Aim at a gap or an adjacent step";
      }
      lift.style.left = Math.max(4, Math.min(innerWidth - lift.offsetWidth - 4, x + 10)) + "px";
      lift.style.top = Math.max(4, y - lift.offsetHeight - 8) + "px";
    }
    function tick() {
      aim();
      frame = requestAnimationFrame(tick);
    }
    function stop() {
      if (!press) return false;
      const dragging = !!lift;
      const pointer = press.pointer;
      delete press.cell.dataset.lifted;
      press = null;
      if (track.hasPointerCapture(pointer)) track.releasePointerCapture(pointer);
      cancelAnimationFrame(frame);
      lift?.remove();
      lift = null;
      if (gap) delete gap.dataset.drop;
      gap = null;
      for (const el of track.querySelectorAll<HTMLElement>("[data-available], [data-can-group]")) {
        delete el.dataset.available;
        delete el.dataset.canGroup;
      }
      delete track.dataset.dragging;
      if (dragging) ignoreClick = true;
      return dragging;
    }
    cancel.current = stop;
    function down(e: PointerEvent) {
      ignoreClick = false;
      const slot = (e.target as Element).closest<SVGSVGElement>(".step-drawing");
      const cell = slot?.closest<HTMLElement>("[data-feature-id]");
      if (!slot || !cell || !e.isPrimary || e.button !== 0) return;
      press = {
        id: cell.dataset.featureId!,
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        slot,
        cell,
      };
    }
    function motion(e: PointerEvent) {
      if (!press || e.pointerId !== press.pointer) return;
      x = e.clientX;
      y = e.clientY;
      if (lift || Math.hypot(x - press.x, y - press.y) < 6) return;
      const doc = current();
      const sourceGroup = stepGroup(doc, press.id);
      if (sourceGroup && !edgeMember(sourceGroup, press.id)) {
        stop();
        ignoreClick = true;
        blocked("Move a step at the edge of its group.");
        return;
      }
      for (const el of track.querySelectorAll<HTMLElement>("[data-lift-group], [data-feature-id]")) {
        if (sourceGroup && el.dataset.liftGroup === sourceGroup.id) el.dataset.available = "";
        if (el.dataset.featureId && !groupDropError(doc, press.id, el.dataset.featureId)) el.dataset.canGroup = "";
      }
      start();
      track.setPointerCapture(e.pointerId);
      track.dataset.dragging = "";
      press.cell.dataset.lifted = "";
      lift = document.createElement("div");
      lift.className = "timeline-lift";
      const name = document.createElement("b");
      name.textContent = press.cell.querySelector(".step-name")?.textContent ?? "";
      const hint = document.createElement("span");
      hint.textContent = "Aim at a gap";
      lift.append(press.slot.cloneNode(true), name, hint);
      track.parentElement!.append(lift);
      tick();
    }
    function up(e: PointerEvent) {
      if (!press || e.pointerId !== press.pointer) return;
      x = e.clientX;
      y = e.clientY;
      aim();
      const id = press.id;
      const targeted = Boolean(gap);
      if (!stop() || !targeted) return;
      if (reason) {
        if (reason !== "Already here") blocked(reason);
      } else if (action === "group") group(id, targetId);
      else if (action === "lift") liftOut(id);
      else move(id, index);
    }
    function click(e: MouseEvent) {
      if (ignoreClick && e.detail !== 0) {
        ignoreClick = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
    track.addEventListener("pointerdown", down);
    track.addEventListener("click", click, true);
    window.addEventListener("pointermove", motion);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      track.removeEventListener("pointerdown", down);
      track.removeEventListener("click", click, true);
      window.removeEventListener("pointermove", motion);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
    };
  }, [trackRef]);
  return cancel;
}
