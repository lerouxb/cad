import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Quaternion, Vector3 } from "three";
import type { Viewport } from "../viewer/Viewport";
import {
  cubeFaces,
  defaultGuides,
  type CubeFace,
  type OrbitMode,
  type Projection,
  type ViewGuides,
} from "../viewer/navigation";

interface Preferences {
  orbit: OrbitMode;
  projection: Projection;
  hidden: boolean;
  showEdges: boolean;
  guides: ViewGuides;
}
const storageKey = "cad.modelNavigation";
function loadPreferences(): Preferences {
  let saved: Partial<Preferences> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
  } catch {
    /* use defaults */
  }
  const guides = saved?.guides;
  return {
    orbit: saved?.orbit === "free" ? "free" : "upright",
    projection: saved?.projection === "orthographic" ? "orthographic" : "perspective",
    hidden: saved?.hidden === true,
    showEdges: saved?.showEdges !== false,
    guides: {
      origin: guides?.origin === true,
      planes: guides?.planes === true,
      surface: guides?.surface === "grid" || guides?.surface === "checks" ? guides.surface : "none",
      plane: guides?.plane === "XZ" || guides?.plane === "YZ" ? guides.plane : defaultGuides.plane,
    },
  };
}

function OrientationCube({
  viewport,
  snap,
}: {
  viewport: Viewport;
  snap: (side: CubeFace) => void;
}) {
  const [pose, setPose] = useState(() => new Quaternion());
  useEffect(() => {
    viewport.listenToOrientation(setPose);
    return () => viewport.listenToOrientation();
  }, [viewport]);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean; side?: CubeFace } | null>(
    null,
  );
  const inverse = pose.clone().invert();
  const project = (v: Vector3) => v.clone().applyQuaternion(inverse);
  function start(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current) return;
    event.preventDefault();
    const name = (event.target as Element).closest("[data-side]")?.getAttribute("data-side");
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      side: cubeFaces.find((face) => face.name === name),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  const aligned = cubeFaces.find((face) => project(face.normal).z > 0.99999);
  return (
    <>
      <svg
        className="navigation-cube"
        viewBox="0 0 110 106"
        role="group"
        aria-label="Orientation cube"
        onKeyDown={(event) => {
          if (
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            viewport.navigateKey(event.key)
          ) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onPointerDown={start}
        onPointerMove={(event) => {
          const d = drag.current;
          if (!d || d.id !== event.pointerId) return;
          const next = { x: event.clientX, y: event.clientY };
          if (!d.moved && Math.hypot(next.x - d.x, next.y - d.y) < 3) return;
          viewport.orbit(d, next, event.currentTarget.getBoundingClientRect());
          Object.assign(d, next, { moved: true });
        }}
        onPointerUp={(event) => {
          const d = drag.current;
          if (d?.id !== event.pointerId) return;
          drag.current = null;
          if (!d.moved && d.side) snap(d.side);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {cubeFaces.map((face) => {
          const normal = project(face.normal);
          if (normal.z < 0.015) return null;
          const right = project(new Vector3().crossVectors(face.up, face.normal));
          const up = project(face.up);
          const points = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]
            .map(([a, b]) =>
              [
                55 + 29 * (normal.x + a! * right.x + b! * up.x),
                53 - 29 * (normal.y + a! * right.y + b! * up.y),
              ].join(","),
            )
            .join(" ");
          const cx = 55 + 29 * normal.x,
            cy = 53 - 29 * normal.y;
          // Map the lettering onto the same face as the polygon. Flip both
          // axes together when rolled so the name stays upright and unmirrored.
          const sign = right.x < 0 ? -1 : 1;
          const labelTransform = `matrix(${sign * right.x} ${-sign * right.y} ${-sign * up.x} ${sign * up.y} ${cx} ${cy})`;
          const labelOpacity = Math.min(1, (normal.z - 0.28) / 0.22);
          return (
            <g
              key={face.name}
              role="button"
              tabIndex={0}
              aria-label={face.name + " · " + face.plane}
              data-side={face.name}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  event.stopPropagation();
                  snap(face);
                }
              }}
              onClick={(event) => {
                if (event.detail === 0) snap(face);
              }}
            >
              <title>
                {face.name} · {face.plane}
              </title>
              <polygon points={points} data-plane={face.plane} />
              {labelOpacity > 0 && (
                <text
                  transform={labelTransform}
                  opacity={labelOpacity}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {face.name.toUpperCase()}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="navigation-planes">
        {cubeFaces
          .filter((_, i) => i % 2 === 0)
          .map((face) => (
            <button
              key={face.name}
              aria-pressed={aligned?.plane === face.plane}
              title={`Look at ${face.plane} · ${face.name}`}
              onClick={() => snap(face)}
            >
              {face.plane}
            </button>
          ))}
      </div>
    </>
  );
}

export function ModelNavigation({
  viewport,
  optionsOpen,
  setOptionsOpen, sectionOpen, onSection, fitOpen, fitReady, onFit, children,
}: {
  viewport: Viewport;
  sectionOpen: boolean;
  fitOpen: boolean;
  fitReady: boolean;
  onFit: (() => void) | null;
  onSection: (() => void) | null;
  children?: React.ReactNode;
  optionsOpen: boolean;
  setOptionsOpen: (open: boolean) => void;
}) {
  const [prefs, setPrefs] = useState(loadPreferences);
  const root = useRef<HTMLElement>(null);
  const restore = useRef<HTMLButtonElement>(null),
    home = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    viewport.setOrbitMode(prefs.orbit);
  }, [prefs.orbit, viewport]);
  useEffect(() => {
    viewport.setProjection(prefs.projection);
  }, [prefs.projection, viewport]);
  useEffect(() => {
    viewport.setBodyEdgesVisible(prefs.showEdges);
  }, [prefs.showEdges, viewport]);
  useEffect(() => {
    viewport.setGuides(prefs.guides);
  }, [prefs.guides, viewport]);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {
      /* Private browsing can disable storage. */
    }
  }, [prefs]);
  useEffect(() => {
    if (!optionsOpen) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOptionsOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [optionsOpen, setOptionsOpen]);
  function guides(patch: Partial<ViewGuides>) {
    setPrefs((old) => ({ ...old, guides: { ...old.guides, ...patch } }));
  }
  function snap(side: CubeFace) {
    setOptionsOpen(false);
    guides({ plane: side.plane });
    viewport.navigateTo(side);
  }
  function visibility(hidden: boolean) {
    setOptionsOpen(false);
    setPrefs((old) => ({ ...old, hidden }));
    requestAnimationFrame(() => (hidden ? restore : home).current?.focus({ preventScroll: true }));
  }
  return (
    <aside className="model-navigation" aria-label="Model navigation" ref={root}>
      {prefs.hidden ? (
        <button
          ref={restore}
          className="restore-navigation"
          onClick={() => visibility(false)}
          title="Show view widget"
          aria-label="Show view widget"
        >
          ◇ View
        </button>
      ) : (
        <>
          <div className="navigation-tools">
            <button
              ref={home}
              aria-label="Home isometric view"
              title="Isometric view"
              onClick={() => {
                setOptionsOpen(false);
                viewport.navigateTo();
              }}
            >
              ⌂
            </button>
            <button
              aria-label="Hide view widget"
              title="Hide view widget"
              onClick={() => visibility(true)}
            >
              ×
            </button>
          </div>
          <OrientationCube viewport={viewport} snap={snap} />
          <button
            id="view-options-trigger"
            className="navigation-options-trigger"
            aria-controls={optionsOpen ? "view-options" : undefined}
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen(!optionsOpen)}
          >
            View options <span aria-hidden="true">▾</span>
          </button>
          {optionsOpen && (
            <div id="view-options" className="navigation-panel" role="group" aria-labelledby="view-options-trigger">
              <fieldset>
                <legend>Orbit</legend>
                {(["upright", "free"] as const).map((orbit) => (
                  <button
                    key={orbit}
                    aria-pressed={prefs.orbit === orbit}
                    onClick={() => setPrefs((old) => ({ ...old, orbit }))}
                  >
                    {orbit === "free" ? "Free" : "Upright"}
                  </button>
                ))}
              </fieldset>
              <fieldset>
                <legend>Projection</legend>
                {(["perspective", "orthographic"] as const).map((projection) => (
                  <button
                    key={projection}
                    aria-pressed={prefs.projection === projection}
                    onClick={() => setPrefs((old) => ({ ...old, projection }))}
                  >
                    {projection === "perspective" ? "Perspective" : "Orthographic"}
                  </button>
                ))}
              </fieldset>
              <fieldset>
                <legend>Display</legend>
                <button aria-pressed={sectionOpen} disabled={!onSection} onClick={() => { onSection?.(); setOptionsOpen(false); }}>
                  Section view
                </button>
                <label>
                  <input type="checkbox" checked={prefs.showEdges}
                    onChange={(event) => setPrefs({ ...prefs, showEdges: event.target.checked })} />
                  Body edges
                </label>
              </fieldset>
              {onFit && <fieldset><legend>Inspect</legend>
                <button aria-pressed={fitOpen} disabled={!fitReady} title={fitReady ? undefined : "Finish editing and wait for the model to rebuild."} onClick={() => { onFit(); setOptionsOpen(false); }}>Fit check</button>
              </fieldset>}
              <fieldset>
                <legend>Guides</legend>
                <label>
                  <input
                    type="checkbox"
                    checked={prefs.guides.origin}
                    onChange={(e) => guides({ origin: e.target.checked })}
                  />{" "}
                  Origin &amp; axes
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={prefs.guides.planes}
                    onChange={(e) => guides({ planes: e.target.checked })}
                  />{" "}
                  World planes
                </label>
                <label>
                  Surface{" "}
                  <select
                    value={prefs.guides.surface}
                    onChange={(e) => guides({ surface: e.target.value as ViewGuides["surface"] })}
                  >
                    <option value="none">None</option>
                    <option value="grid">Line grid</option>
                    <option value="checks">Checkerboard</option>
                  </select>
                </label>
                <label>
                  On plane{" "}
                  <select
                    value={prefs.guides.plane}
                    onChange={(e) => guides({ plane: e.target.value as ViewGuides["plane"] })}
                  >
                    {["XY", "XZ", "YZ"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
              </fieldset>
            </div>
          )}
        </>
      )}
      <div hidden={optionsOpen}>{children}</div>
    </aside>
  );
}
