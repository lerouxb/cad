import { Fragment, type PointerEvent } from "react";
import type { SketchPalette } from "../app/theme";
import { arcGeometry } from "../core/sketch/geometry";
import type { SketchLayout } from "../core/sketch/layout";
import { allCurves, type Sketch, type SketchArc, type SketchCurve } from "../core/sketch/types";
import type { Vec2 } from "../core/types";

export function arcPathData(arc: SketchArc, points: Record<string, Vec2>): string | null {
  const geometry = arcGeometry(arc, points);
  const start = points[arc.start],
    end = points[arc.end];
  if (!geometry || !start || !end) return null;
  const large = geometry.sweep > Math.PI ? 1 : 0;
  return `M ${start[0]} ${start[1]} A ${geometry.radius} ${geometry.radius} 0 ${large} 1 ${end[0]} ${end[1]}`;
}

export interface LayoutLayer {
  op: SketchLayout;
  preview: boolean;
  curves: SketchCurve[];
  positions: Record<string, Vec2>;
}

type Interaction = {
  palette: SketchPalette;
  px: number;
  hovered: string | null;
  onHover: (id: string | null) => void;
  onEdit?: (op: SketchLayout) => void;
};

function pick(event: PointerEvent<SVGElement>, op: SketchLayout, edit: (op: SketchLayout) => void) {
  if (event.button !== 0 || !event.isPrimary) return;
  event.preventDefault();
  event.stopPropagation();
  edit(op);
}

export function SketchLayoutLayer({
  layer,
  color,
  palette,
  px,
  hovered,
  onHover,
  onEdit,
}: Interaction & {
  layer: LayoutLayer;
  color: string;
}) {
  const { op, curves, positions, preview } = layer;
  const mirror = op.kind === "mirror";
  const active = mirror && (hovered === op.id || preview);
  const endpoints = new Set<string>();
  const diamonds: Vec2[] = [];
  function shape(c: SketchCurve) {
    if (c.type === "line") {
      const a = positions[c.a]!,
        b = positions[c.b]!;
      return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} vectorEffect="non-scaling-stroke" />;
    }
    if (c.type === "circle") {
      const p = positions[c.center]!;
      return <circle cx={p[0]} cy={p[1]} r={c.radius} vectorEffect="non-scaling-stroke" />;
    }
    return <path d={arcPathData(c, positions) ?? ""} vectorEffect="non-scaling-stroke" />;
  }
  if (mirror && !preview) {
    for (const curve of curves) {
      if (curve.type === "circle") {
        const [x, y] = positions[curve.center]!;
        diamonds.push([x + curve.radius, y]);
      } else {
        const [a, b] = curve.type === "arc" ? [curve.start, curve.end] : [curve.a, curve.b];
        endpoints.add(a);
        endpoints.add(b);
      }
    }
    for (const id of endpoints) diamonds.push(positions[id]!);
  }
  return (
    <g fill="none" pointerEvents="none">
      {active && (
        <g stroke={palette.markerSoft} strokeWidth={preview ? 9 : 6}>
          {curves.map((c) => (
            <Fragment key={c.id}>{shape(c)}</Fragment>
          ))}
        </g>
      )}
      <g
        data-layout-preview={preview}
        stroke={mirror ? palette.mirror : color}
        strokeWidth={1.5}
        opacity={preview ? 0.65 : 1}
      >
        {curves.map((c) => (
          <g key={c.id} strokeDasharray={preview || c.construction ? "5 4" : undefined}>
            {shape(c)}
          </g>
        ))}
      </g>
      {diamonds.map(([x, y], i) => (
        <rect
          key={i}
          x={-2.4}
          y={-2.4}
          width={4.8}
          height={4.8}
          transform={`translate(${x} ${y}) scale(${px}) rotate(45)`}
          fill={palette.halo}
          stroke={palette.mirror}
          strokeWidth={1.3}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {mirror && onEdit && (
        <g
          data-mirror-edges={op.id}
          stroke="transparent"
          strokeWidth={12}
          pointerEvents="stroke"
          cursor="pointer"
          onPointerEnter={() => onHover(op.id)}
          onPointerLeave={() => onHover(null)}
          onPointerDown={(event) => pick(event, op, onEdit)}
        >
          <title>Mirrored geometry · edit mirror</title>
          {curves.map((c) => (
            <Fragment key={c.id}>{shape(c)}</Fragment>
          ))}
        </g>
      )}
    </g>
  );
}

/** Project the source onto its axis. Keep the screen-sized mark clear of
 * editable vertices and other mirrors that share this part of the axis. */
export function MirrorMarks({
  layers,
  sketch,
  points,
  palette,
  px,
  hovered,
  onHover,
  onEdit,
}: Interaction & {
  layers: LayoutLayer[];
  sketch: Sketch;
  points: Record<string, Vec2>;
}) {
  const placed: Vec2[] = [];
  return layers.map(({ op, preview }) => {
    if (op.kind !== "mirror") return null;
    const axis = allCurves(sketch).find((c) => c.id === op.axis);
    const sourceIds = new Set(op.source);
    const sourcePoints = new Set<string>();
    for (const curve of sketch.curves) {
      if (!sourceIds.has(curve.id)) continue;
      if (curve.type === "line") {
        sourcePoints.add(curve.a);
        sourcePoints.add(curve.b);
      } else if (curve.type === "arc") {
        sourcePoints.add(curve.start);
        sourcePoints.add(curve.end);
      } else sourcePoints.add(curve.center);
    }
    const a = axis?.type === "line" ? points[axis.a] : undefined;
    const b = axis?.type === "line" ? points[axis.b] : undefined;
    let [x, y] = a ?? [0, 0];
    let count = 0;
    for (const id of sourcePoints) {
      const p = points[id];
      if (!p) continue;
      count++;
      x += (p[0] - x) / count;
      y += (p[1] - y) / count;
    }
    let dx = 0,
      dy = 1;
    if (a && b) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length > 0) {
        dx = (b[0] - a[0]) / length;
        dy = (b[1] - a[1]) / length;
        const t = (x - a[0]) * dx + (y - a[1]) * dy;
        x = a[0] + t * dx;
        y = a[1] + t * dy;
      }
    }
    // A lost input still needs a visible handle to repair or remove its relation.
    const occupied = [...placed, ...Object.values(points)];
    for (let i = 0; i < occupied.length; i++) {
      if (!occupied.some((p) => Math.hypot(p[0] - x, p[1] - y) < 19 * px)) break;
      x += dx * 39 * px;
      y += dy * 39 * px;
    }
    placed.push([x, y]);
    const label = `Edit Sketch mirror ${placed.length}`;
    return (
      <g
        key={op.id}
        data-mirror-id={op.id}
        transform={`translate(${x} ${y}) scale(${px})`}
        role={onEdit ? "button" : undefined}
        aria-label={label}
        tabIndex={onEdit ? 0 : undefined}
        pointerEvents={onEdit ? "all" : "none"}
        cursor={onEdit ? "pointer" : undefined}
        onPointerEnter={() => onEdit && onHover(op.id)}
        onPointerLeave={() => onHover(null)}
        onPointerDown={(event) => onEdit && pick(event, op, onEdit)}
        onKeyDown={(event) => {
          if (onEdit && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            event.stopPropagation();
            onEdit(op);
          }
        }}
      >
        <title>{label}</title>
        <g transform={`rotate(${(Math.atan2(dy, dx) * 180) / Math.PI - 90})`}>
          <rect
            x={-12}
            y={-8}
            width={24}
            height={16}
            rx={2}
            fill={preview || hovered === op.id ? palette.markerSoft : palette.halo}
            stroke={palette.mirror}
          />
          <path
            d="M0 -5v10 M-8 0l4 -3v6z M8 0l-4 -3v6z"
            stroke={palette.mirror}
            fill="none"
            strokeLinejoin="round"
          />
        </g>
      </g>
    );
  });
}
