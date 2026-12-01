import { Fragment, type PointerEvent } from "react";
import type { SketchPalette } from "../app/theme";
import { arcGeometry, arcPointAt } from "../core/sketch/geometry";
import { layoutNames, type SketchLayout } from "../core/sketch/layout";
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
  palette,
  px,
  hovered,
  onHover,
  onEdit,
}: Interaction & {
  layer: LayoutLayer;
}) {
  const { op, curves, positions, preview } = layer;
  const active = hovered === op.id || preview;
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
  if (!preview) {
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
        stroke={palette.layoutCopy}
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
          stroke={palette.layoutCopy}
          strokeWidth={1.3}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {onEdit && (
        <g
          data-layout-edges={op.id}
          stroke="transparent"
          strokeWidth={12}
          pointerEvents="stroke"
          cursor="pointer"
          onPointerEnter={() => onHover(op.id)}
          onPointerLeave={() => onHover(null)}
          onPointerDown={(event) => pick(event, op, onEdit)}
        >
          <title>Edit {layoutNames[op.kind]}</title>
          {curves.map((c) => (
            <Fragment key={c.id}>{shape(c)}</Fragment>
          ))}
        </g>
      )}
    </g>
  );
}

const markGlyph = {
  translate: "M-7 0H7 M2 -4l5 4-5 4",
  offset: "M-7 4v-8h12 M-3 6v-6h10",
  mirror: "M0 -5v10 M-8 0l4 -3v6z M8 0l-4 -3v6z",
  rectangular: "M-6 -4h12v8h-12z M-2 -4v8 M2 -4v8 M-6 0h12",
  circular: "M5 -1a5 5 0 1 0 -1 4 M2 -2l3 2 2 -3",
};

function sourceCentre(op: SketchLayout, sketch: Sketch, points: Record<string, Vec2>): Vec2 {
  const sources = new Set(op.source);
  const ids = new Set<string>();
  for (const curve of sketch.curves) {
    if (!sources.has(curve.id)) continue;
    if (curve.type === "line") {
      ids.add(curve.a);
      ids.add(curve.b);
    } else if (curve.type === "circle") ids.add(curve.center);
    else {
      ids.add(curve.start);
      ids.add(curve.end);
      if (op.kind !== "mirror") ids.add(curve.center);
    }
  }
  const positions = [...ids].map((id) => points[id]).filter((p) => p !== undefined);
  const centre: [number, number] = [0, 0];
  for (const p of positions) {
    centre[0] += p[0] / positions.length;
    centre[1] += p[1] / positions.length;
  }
  return centre;
}

type Placement = { position: Vec2; shift: Vec2; rotation: number; guide?: string };

function markPlacement(
  op: SketchLayout,
  source: Vec2,
  sketch: Sketch,
  points: Record<string, Vec2>,
  px: number,
): Placement {
  const [sx, sy] = source;
  if (op.kind === "translate") {
    const dx = Number.isFinite(op.dx) ? op.dx : 0;
    const dy = Number.isFinite(op.dy) ? op.dy : 0;
    return {
      position: [sx + dx / 2, sy + dy / 2], shift: [0, 1],
      rotation: Math.atan2(dy, dx) * 180 / Math.PI,
      guide: `M${sx} ${sy}l${dx} ${dy}`,
    };
  }
  if (op.kind === "rectangular") {
    const alongX = op.direction === "x";
    const pitch = Number.isFinite(op.spacing) ? op.spacing : 0;
    const span = pitch * (Number.isFinite(op.count) ? op.count - 1 : 0);
    const offset = -18 * px;
    const tick = 4 * px;
    const x = alongX ? sx : sx + offset;
    const y = alongX ? sy + offset : sy;
    const endX = alongX ? x + span : x;
    const endY = alongX ? y : y + span;
    const tickX = alongX ? 0 : tick;
    const tickY = alongX ? tick : 0;
    return {
      position: alongX ? [x + pitch / 2, y] : [x, y + pitch / 2],
      shift: alongX ? [0, -1] : [-1, 0],
      rotation: 0,
      guide: `M${x} ${y}L${endX} ${endY}
        M${x - tickX} ${y - tickY}l${2 * tickX} ${2 * tickY}
        M${endX - tickX} ${endY - tickY}l${2 * tickX} ${2 * tickY}`,
    };
  }
  if (op.kind === "circular") {
    const [cx, cy] = points[op.center] ?? source;
    const start = Math.atan2(sy - cy, sx - cx);
    const radius = Math.hypot(sx - cx, sy - cy) + 15 * px;
    const degrees = Math.abs(op.angle) === 360 ? (op.angle * (op.count - 1)) / op.count : op.angle;
    const end = start + (degrees * Math.PI) / 180;
    return {
      position: [cx + 16 * px, cy - 16 * px],
      shift: [1, -1],
      rotation: 0,
      guide:
        Number.isFinite(end) && points[op.center]
          ? `M${cx + radius * Math.cos(start)} ${cy + radius * Math.sin(start)} A${radius} ${radius} 0 ${Math.abs(degrees) > 180 ? 1 : 0} ${degrees > 0 ? 1 : 0} ${cx + radius * Math.cos(end)} ${cy + radius * Math.sin(end)}`
          : undefined,
    };
  }
  if (op.kind === "offset") {
    const curve = sketch.curves.find(c => c.id === op.source[0]);
    let anchor = source;
    if (curve?.type === "line") {
      const a = points[curve.a], b = points[curve.b];
      if (a && b) anchor = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    } else if (curve?.type === "circle") {
      const c = points[curve.center];
      if (c) anchor = [c[0] + curve.radius, c[1]];
    } else if (curve?.type === "arc") {
      const arc = arcGeometry(curve, points);
      if (arc) anchor = arcPointAt(arc, 0.5);
    }
    return { position: [anchor[0] + 14 * px, anchor[1] + 16 * px], shift: [1, 1], rotation: 0 };
  }
  const axis = allCurves(sketch).find((c) => c.id === op.axis);
  const a = axis?.type === "line" ? points[axis.a] : undefined;
  const b = axis?.type === "line" ? points[axis.b] : undefined;
  if (a && b) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length > 0) {
      const dx = (b[0] - a[0]) / length,
        dy = (b[1] - a[1]) / length;
      const t = (sx - a[0]) * dx + (sy - a[1]) * dy;
      return {
        position: [a[0] + t * dx, a[1] + t * dy],
        shift: [dx, dy],
        rotation: (Math.atan2(dy, dx) * 180) / Math.PI - 90,
      };
    }
  }
  return { position: source, shift: [0, 1], rotation: 0 };
}

export function LayoutMarks({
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
  if (!layers.length) return null;
  const placed = Object.values(points);
  const numbers = { rectangular: 0, circular: 0, mirror: 0, offset: 0, translate: 0 };
  return layers.map(({ op, preview }) => {
    const source = sourceCentre(op, sketch, points);
    const mark = markPlacement(op, source, sketch, points, px);
    let [x, y] = mark.position;
    const [dx, dy] = mark.shift;
    // Leave room to pick editable points and nearby relation marks.
    for (let i = 0; i < placed.length; i++) {
      if (!placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < 19 * px)) break;
      x += dx * 39 * px;
      y += dy * 39 * px;
    }
    placed.push([x, y]);
    const label = `Edit ${layoutNames[op.kind]} ${++numbers[op.kind]}`;
    const active = preview || hovered === op.id;
    return (
      <Fragment key={op.id}>
        {active && mark.guide && (
          <path
            d={mark.guide}
            fill="none"
            stroke={palette.construction}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        )}
        {active && op.kind === "circular" && points[op.center] && (
          <line
            x1={points[op.center]![0]}
            y1={points[op.center]![1]}
            x2={x}
            y2={y}
            stroke={palette.construction}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        )}
        <g
          data-layout-id={op.id}
          transform={`translate(${x} ${y}) scale(${px})`}
          role={onEdit ? "button" : undefined}
          aria-label={label}
          tabIndex={onEdit ? 0 : undefined}
          pointerEvents={onEdit ? "all" : "none"}
          cursor={onEdit ? "pointer" : undefined}
          onFocus={() => onEdit && onHover(op.id)}
          onBlur={() => onHover(null)}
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
          <g transform={`rotate(${mark.rotation})`}>
            <rect
              x={-12}
              y={-8}
              width={24}
              height={16}
              rx={2}
              fill={active ? palette.markerSoft : palette.halo}
              stroke={palette.layoutCopy}
            />
            <path
              d={markGlyph[op.kind]}
              stroke={palette.layoutCopy}
              fill="none"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </Fragment>
    );
  });
}
