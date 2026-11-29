import { memo } from "react";
import type { Feature } from "../core/doc/types";
import { sampleArc, sketchGeometry } from "../core/sketch/geometry";
import type { Sketch } from "../core/sketch/types";
import type { Vec2 } from "../core/types";

function SketchDrawing({ sketch }: { sketch: Sketch }) {
  const { points } = sketchGeometry(sketch);
  const strokes: { vertices: Vec2[]; construction?: boolean }[] = [];
  const dots: Vec2[] = [];
  const used = new Set<string>();
  for (const curve of sketch.curves) {
    if ("reference" in curve && curve.reference) continue;
    let vertices: Vec2[];
    if (curve.type === "line") {
      used.add(curve.a).add(curve.b);
      vertices = [points[curve.a], points[curve.b]].filter((p): p is Vec2 => !!p);
    } else if (curve.type === "arc") {
      used.add(curve.start).add(curve.end).add(curve.center);
      vertices = sampleArc(curve, curve.start, curve.end, points, true, Math.PI / 12);
    } else {
      used.add(curve.center);
      const center = points[curve.center];
      if (!center) continue;
      vertices = Array.from({ length: 33 }, (_, i) => {
        const angle = (i * Math.PI) / 16;
        return [
          center[0] + curve.radius * Math.cos(angle),
          center[1] + curve.radius * Math.sin(angle),
        ];
      });
    }
    strokes.push({ vertices, construction: curve.construction });
  }
  for (const p of sketch.points) if (!p.reference && !used.has(p.id)) dots.push([p.x, p.y]);
  // Project into the same oblique view as the solid stamps, then fit once.
  const project = ([x, y]: Vec2): Vec2 => [x + y * 0.45, x * 0.14 - y * 0.55];
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const vertices of [...strokes.map((s) => s.vertices), dots]) {
    for (const p of vertices) {
      const [x, y] = project(p);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (!Number.isFinite(left)) return null;
  const scale = Math.min(55 / Math.max(1, right - left), 25 / Math.max(1, bottom - top));
  function fit(p: Vec2): Vec2 {
    const [x, y] = project(p);
    return [33 + (x - (left + right) / 2) * scale, 18 + (y - (top + bottom) / 2) * scale];
  }
  return (
    <>
      {strokes.map((s, i) => (
        <polyline
          key={i}
          points={s.vertices.map((p) => fit(p).join(",")).join(" ")}
          strokeDasharray={s.construction ? "2 2" : undefined}
        />
      ))}
      {dots.map((p, i) => {
        const [cx, cy] = fit(p);
        return <circle key={i} cx={cx} cy={cy} r="1.6" fill="currentColor" />;
      })}
    </>
  );
}

const plate = "M4 20 39 8 62 14 26 27Z M4 20v5l22 8 36-13v-6 M26 27v6";
const paths = {
  datum: "M3 21 39 7 63 14 27 28Z M11 23 48 10",
  extrude: plate,
  revolve:
    "M16 10a15 5 0 1 0 30 0 15 5 0 1 0-30 0 M16 10v16a15 5 0 0 0 30 0V10 M23 10a8 2.5 0 1 0 16 0 8 2.5 0 1 0-16 0",
  shell: plate + " M12 20 39 11 54 15 26 24Z M39 11v5l-19 6",
  fillet:
    "M5 19 37 8Q40 7 43 8L58 13Q65 15 58 18L29 28Q26 29 23 28L7 23Q1 21 5 19Z M5 21v5l18 7q3 1 6 0l30-11q3-1 3-5 M26 29v5",
  chamfer: "M4 19 37 8l7 0 15 5 3 4-32 11-7 0-19-6Z M4 22v4l19 7h7l32-11v-5 M23 28v5m7-5v5",
  offset: plate + " M36 16V2m-4 4 4-4 4 4",
};

export const FeatureDrawing = memo(function FeatureDrawing({ feature }: { feature: Feature }) {
  return (
    <svg
      className="step-drawing"
      viewBox="0 0 66 36"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {feature.type === "sketch" ? (
        <SketchDrawing sketch={feature.sketch} />
      ) : (
        <path
          d={paths[feature.type]}
          strokeDasharray={feature.type === "datum" ? "3 2" : undefined}
        />
      )}
    </svg>
  );
});
