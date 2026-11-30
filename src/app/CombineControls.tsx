import type { CombineFeature } from "../core/doc/types";

interface Props {
  feature: CombineFeature;
  bodies: { id: string; name: string }[];
  affected: string[];
  ready: boolean;
  error?: string;
  onChange: (feature: CombineFeature) => void;
  onApply: () => void;
  onCancel: () => void;
}

export function CombineControls({
  feature,
  bodies,
  affected,
  ready,
  error,
  onChange,
  onApply,
  onCancel,
}: Props) {
  const bodyRow = (label: string, key: "targetBodyId" | "toolBodyId") => {
    const other = key === "targetBodyId" ? feature.toolBodyId : feature.targetBodyId;
    return (
      <label className="feature-row">
        <span className="detail-key">{label}</span>
        <select
          aria-label={label}
          data-initial-focus={key === "targetBodyId" || undefined}
          className="detail-select"
          value={feature[key]}
          onChange={(event) => onChange({ ...feature, [key]: event.target.value })}
        >
          {!bodies.some((body) => body.id === feature[key]) && (
            <option value={feature[key]}>Missing body</option>
          )}
          {bodies.map((body) => (
            <option key={body.id} value={body.id} disabled={body.id === other}>
              {body.name}
            </option>
          ))}
        </select>
      </label>
    );
  };
  return (
    <form
      className="body-controls combine-controls"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onApply();
      }}
    >
      <div className="insert-menu-head">Combine</div>
      {bodyRow("Target body", "targetBodyId")}
      {bodyRow("Tool body", "toolBodyId")}
      <button
        className="grid-option"
        type="button"
        onClick={() =>
          onChange({
            ...feature,
            targetBodyId: feature.toolBodyId,
            toolBodyId: feature.targetBodyId,
          })
        }
      >
        Swap bodies
      </button>
      <span className="detail-key">Operation</span>
      <div className="seg" role="group" aria-label="Operation">
        {(["join", "cut", "intersect"] as const).map((operation) => (
          <button
            key={operation}
            type="button"
            className={`seg-option${feature.operation === operation ? " is-active" : ""}`}
            aria-pressed={feature.operation === operation}
            onClick={() => onChange({ ...feature, operation })}
          >
            {operation}
          </button>
        ))}
      </div>
      <span className="detail-key">After Combine</span>
      <div className="seg" role="group" aria-label="After Combine">
        {[true, false].map((keepTool) => (
          <button
            key={String(keepTool)}
            type="button"
            className={`seg-option${feature.keepTool === keepTool ? " is-active" : ""}`}
            aria-pressed={feature.keepTool === keepTool}
            onClick={() => onChange({ ...feature, keepTool })}
          >
            {keepTool ? "Keep tool" : "Consume"}
          </button>
        ))}
      </div>
      <div className="combine-feedback" role="status">
        {error ||
          (!feature.keepTool && affected.length > 0
            ? `Consuming the tool breaks ${affected.join(", ")}.`
            : feature.keepTool
              ? "The tool stays a separate body."
              : "The tool ends at this step.")}
      </div>
      <div className="body-actions">
        <button type="button" className="grid-option" onClick={onCancel}>
          Cancel
        </button>
        <button className="grid-option" disabled={!ready}>
          Apply
        </button>
      </div>
    </form>
  );
}
