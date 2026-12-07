import type {
  ArcVariant,
  CircleVariant,
  RectangleVariant,
  SketchTool,
} from "../sketch/SketchCanvas";
import type { ModelPickFilter, ModelPickTool } from "../viewer/Viewport";

export type SketchSelectionFilter = "all" | "points" | "curves" | "dimensions";

interface ModelToolbarProps {
  tool: ModelPickTool;
  filter: ModelPickFilter;
  measuring: boolean;
  draftOpen: boolean;
  pickingProfiles: boolean;
  pickingAxis: boolean;
  pickingSupport: boolean;
  selecting: boolean;
  filterLocked: boolean;
  onEndIsolation?: () => void;
  onMeasure: () => void;
  onDonePicking: () => void;
  onTool: (tool: ModelPickTool) => void;
  onFilter: (filter: ModelPickFilter) => void;
}

export function ModelToolbar({
  tool,
  filter,
  measuring,
  draftOpen,
  pickingProfiles,
  pickingAxis,
  pickingSupport,
  selecting,
  filterLocked,
  onEndIsolation,
  onMeasure,
  onDonePicking,
  onTool,
  onFilter,
}: ModelToolbarProps) {
  return (
    <div className="model-tools">
      {onEndIsolation && (
        <button className="grid-option" onClick={onEndIsolation}>
          End isolation
        </button>
      )}
      <div className="tool-line" role="toolbar" aria-label="Model tools">
        <span className="tool-kicker">tools</span>
        <ToolButton
          label="select"
          shortcut="v"
          active={tool === "select" && !measuring}
          onClick={() => onTool("select")}
          testId="model-tool-select"
          disabled={draftOpen && !pickingProfiles && !pickingAxis}
          title={
            draftOpen && !pickingProfiles && !pickingAxis
              ? "The draft preview owns the canvas; enter the profile/axis pick or cancel the form"
              : undefined
          }
        />
        <ToolButton
          label="box"
          shortcut="b"
          active={tool === "box"}
          onClick={() => onTool("box")}
          testId="model-tool-box"
          disabled={draftOpen && !pickingProfiles}
          title={
            draftOpen && !pickingProfiles
              ? "The draft preview owns the canvas; enter the profile pick or cancel the form"
              : undefined
          }
        />
        <ToolButton
          label="lasso"
          shortcut="g"
          active={tool === "lasso"}
          onClick={() => onTool("lasso")}
          testId="model-tool-lasso"
          disabled={draftOpen && !pickingProfiles}
          title={
            draftOpen && !pickingProfiles
              ? "The draft preview owns the canvas; enter the profile pick or cancel the form"
              : undefined
          }
        />
        <ToolButton
          label="measure"
          shortcut="m"
          active={measuring}
          onClick={onMeasure}
          testId="model-tool-measure"
          disabled={draftOpen}
          title={
            draftOpen ? "The draft preview owns the canvas; cancel the form to measure" : undefined
          }
        />
        {draftOpen ? (
          <span className="tool-note">
            {pickingAxis
              ? "axis · pick a line"
              : pickingProfiles
                ? "profiles · click a region"
                : "preview · orbit to inspect"}
          </span>
        ) : null}
        {pickingProfiles || pickingAxis ? (
          <button
            className="text-action"
            type="button"
            onClick={onDonePicking}
            data-testid="draft-profile-done"
          >
            done
          </button>
        ) : null}
      </div>
      <ToolOptionsRow
        kicker="filter"
        options={
          selecting && tool === "select"
            ? ["all", "edges", "faces", "profiles"]
            : ["all", "edges", "faces"]
        }
        value={pickingSupport || (filter === "profiles" && tool !== "select") ? "all" : filter}
        onChange={onFilter}
        note={pickingSupport ? "sketch support" : selectionFilterNote(filter)}
        testPrefix="model-filter"
        disabled={pickingSupport || draftOpen || filterLocked}
      />
    </div>
  );
}

interface SketchToolbarProps {
  tool: SketchTool;
  onTool: (tool: SketchTool) => void;
  filter: SketchSelectionFilter;
  onFilter: (filter: SketchSelectionFilter) => void;
  projecting: boolean;
  onProject: () => void;
  onClear: () => void;
  pickingExtrude: boolean;
  onFinish: () => void;
  polygonSides: number;
  setPolygonSides: (sides: number) => void;
  rectVariant: RectangleVariant;
  setRectVariant: (variant: RectangleVariant) => void;
  circleVariant: CircleVariant;
  setCircleVariant: (variant: CircleVariant) => void;
  arcVariant: ArcVariant;
  setArcVariant: (variant: ArcVariant) => void;
  referenceDimensions: boolean;
  setReferenceDimensions: (reference: boolean) => void;
}

interface SketchToolButton {
  label: SketchTool;
  shortcut?: string;
}

const selectionTools: SketchToolButton[] = [
  { label: "select", shortcut: "v" },
  { label: "box", shortcut: "b" },
  { label: "lasso", shortcut: "g" },
];

const drawingTools: SketchToolButton[] = [
  { label: "line", shortcut: "l" },
  { label: "point", shortcut: "p" },
  { label: "rect", shortcut: "r" },
  { label: "polygon" },
  { label: "slot" },
  { label: "circle", shortcut: "c" },
  { label: "arc", shortcut: "a" },
];

export function SketchToolbar({
  tool,
  onTool,
  filter,
  onFilter,
  projecting,
  onProject,
  onClear,
  pickingExtrude,
  onFinish,
  polygonSides,
  setPolygonSides,
  rectVariant,
  setRectVariant,
  circleVariant,
  setCircleVariant,
  arcVariant,
  setArcVariant,
  referenceDimensions,
  setReferenceDimensions,
}: SketchToolbarProps) {
  function toolButton({ label, shortcut }: SketchToolButton) {
    return (
      <ToolButton
        key={label}
        label={label}
        shortcut={shortcut}
        active={tool === label}
        onClick={() => onTool(label)}
        testId={`tool-${label}`}
      />
    );
  }

  return (
    <>
      <div className="tool-line" role="toolbar" aria-label="Sketch tools">
        <span className="tool-kicker">tools</span>
        {selectionTools.map(toolButton)}
        <span className="tool-separator" />
        {drawingTools.map(toolButton)}
        <span className="tool-separator" />
        <ToolButton label="project" active={projecting} onClick={onProject} testId="tool-project" />
        <span className="tool-separator" />
        <button
          className="text-action is-quiet"
          type="button"
          onClick={onClear}
          title="Clear this sketch's geometry"
          data-testid="clear-sketch"
        >
          clear sketch
        </button>
        <span className="tool-separator" />
        <button
          className="text-action is-primary"
          type="button"
          onClick={onFinish}
          title={pickingExtrude ? "Done selecting this extrude's profiles" : "Finish the sketch"}
          data-testid="finish-sketch"
        >
          {pickingExtrude ? "done" : "finish sketch"} <span className="key">↵</span>
        </button>
      </div>

      {tool === "select" ? (
        <ToolOptionsRow
          kicker="filter"
          options={["all", "points", "curves", "dimensions"]}
          value={filter}
          onChange={onFilter}
          note={selectionFilterNote(filter)}
          testPrefix="sketch-filter"
        />
      ) : tool === "polygon" ? (
        <div className="tool-options">
          <label className="tool-kicker">
            Sides{" "}
            <select
              aria-label="Polygon sides"
              value={polygonSides}
              onChange={(event) => setPolygonSides(Number(event.target.value))}
            >
              {Array.from({ length: 30 }, (_, i) => (
                <option key={i + 3}>{i + 3}</option>
              ))}
            </select>
          </label>
          <span className="tool-note">Pick the centre, then a corner.</span>
        </div>
      ) : tool === "slot" ? (
        <div className="tool-options">
          <span className="tool-kicker">centre-to-centre slot</span>
          <span className="tool-note">
            Pick two centres, then a point on the side to set the width.
          </span>
        </div>
      ) : tool === "rect" ? (
        <ToolOptionsRow
          kicker="rectangle"
          options={["corner", "center", "3-point"]}
          value={rectVariant}
          onChange={setRectVariant}
          note="corner drags two opposite corners; center starts at the middle; 3-point sets a side then the height"
          testPrefix="rect-variant"
        />
      ) : tool === "circle" ? (
        <ToolOptionsRow
          kicker="circle"
          options={["center", "2-point", "3-point"]}
          value={circleVariant}
          onChange={setCircleVariant}
          note="center then radius; two diameter ends; three points on the circle"
          testPrefix="circle-variant"
        />
      ) : tool === "arc" ? (
        <ToolOptionsRow
          kicker="arc"
          options={["3-point", "center", "tangent"]}
          value={arcVariant}
          onChange={setArcVariant}
          note="3-point: start, end, then the curve; center: centre, start, end; tangent: start on a line endpoint"
          testPrefix="arc-variant"
        />
      ) : tool === "dimension" ? (
        <div className="tool-options" role="toolbar" aria-label="New dimension">
          <span className="tool-kicker">new dimension</span>
          <span className="seg" role="group" aria-label="New dimension kind">
            <button
              type="button"
              className={!referenceDimensions ? "is-selected" : ""}
              aria-pressed={!referenceDimensions}
              onClick={() => setReferenceDimensions(false)}
              data-testid="dimension-kind-driving"
            >
              driving
            </button>
            <button
              type="button"
              className={referenceDimensions ? "is-selected" : ""}
              aria-pressed={referenceDimensions}
              onClick={() => setReferenceDimensions(true)}
              data-testid="reference-toggle"
            >
              reference
            </button>
          </span>
          <span className="tool-note">
            {referenceDimensions ? "measures only — no DOF spent" : "constrains the geometry"}
          </span>
        </div>
      ) : null}
    </>
  );
}

function selectionFilterNote(value: string): string {
  return value === "all" ? "Everything can be picked" : `Only ${value} can be picked`;
}

/**
 * The contextual row under the tool line. One option is on at a time; the row
 * only exists for tools that have options (select filters today, create
 * variants later). It is shared by sketch and model mode.
 */
function ToolOptionsRow<T extends string>({
  kicker,
  options,
  value,
  onChange,
  note,
  testPrefix,
  disabled = false,
}: {
  kicker: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  note: string;
  testPrefix: string;
  disabled?: boolean;
}) {
  return (
    <div className="tool-options" role="toolbar" aria-label="Tool options">
      {/* The current filter's consequence is a tooltip, not inline prose: it is
          self-evident from the enabled options and the hit feedback. */}
      <span className="tool-kicker" title={note}>
        {kicker}
      </span>
      {options.map((option) => (
        <button
          key={option}
          className={`tool-option${option === value ? " is-on" : ""}`}
          type="button"
          aria-pressed={option === value}
          disabled={disabled}
          title={disabled ? "The filter is fixed while this form is open" : undefined}
          onClick={() => onChange(option)}
          data-testid={`${testPrefix}-${option}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function ToolButton({
  label,
  shortcut,
  active,
  onClick,
  testId,
  disabled = false,
  title,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  onClick: () => void;
  testId: string;
  disabled?: boolean;
  title?: string;
}) {
  const labelText = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      className={`tool-button${active ? " is-active" : ""}`}
      type="button"
      title={title ?? labelText}
      aria-label={labelText}
      aria-pressed={active}
      disabled={disabled}
      // Pointer clicks should not leave focus on the toolbar (or on a timeline
      // step clicked earlier), so Enter keeps meaning "end the armed tool".
      onMouseDown={(event) => {
        event.preventDefault();
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body) active.blur();
      }}
      onClick={onClick}
      data-testid={testId}
    >
      <span className="tool-label">{label}</span>
      {shortcut ? <kbd className="tool-key">{shortcut}</kbd> : null}
    </button>
  );
}
