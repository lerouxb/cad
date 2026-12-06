import { useLayoutEffect, useRef } from "react";
import type { Vec3 } from "../core/types";
import type { Viewport } from "../viewer/Viewport";

interface PointPicksProps<P> {
  viewport: Viewport;
  points: readonly P[];
  getKey: (point: P) => string;
  selected: (point: P) => boolean;
  onPick: (point: P) => void;
  linked?: (point: P) => boolean;
  onLink?: (point?: P) => void;
}

/** Keyboard-accessible model picks stay attached to their world positions during navigation. */
export function ModelPointPicks<P extends { position: Vec3; label: string }>({
  viewport, points, getKey, selected, linked, onLink, onPick,
}: PointPicksProps<P>) {
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = layer.current!;
    viewport.listenToProjection(() => {
      const rect = root.getBoundingClientRect();
      points.forEach((point, index) => {
        const button = root.children[index] as HTMLButtonElement;
        const screen = viewport.projectToCanvas(point.position, rect);
        button.hidden = !screen;
        if (screen) button.style.transform = `translate(${screen.x}px,${screen.y}px) translate(-50%,-50%)`;
      });
    });
    return () => viewport.listenToProjection();
  }, [viewport, points]);
  return <div className="hole-points" ref={layer}>{points.map(point =>
    <button className="hole-point" key={getKey(point)} type="button" aria-label={point.label} title={point.label}
      aria-pressed={selected(point)} data-linked={linked?.(point)} onClick={() => onPick(point)}
      onPointerEnter={() => onLink?.(point)} onPointerLeave={() => onLink?.()}
      onFocus={() => onLink?.(point)} onBlur={() => onLink?.()} />
  )}</div>;
}
