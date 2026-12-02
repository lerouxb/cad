import type { BodyStats } from "../core/kernel/protocol";
import { StagePopover, type PopoverPosition } from "./StagePopover";

/**
 * Default printer envelope. A document/profile setting can replace this later;
 * the check is informational, it does not gate the export (a slicer can split).
 */
export const BUILD_VOLUME_MM = [220, 220, 250] as const;

interface ExportPopoverProps {
  stats?: BodyStats;
  bodies: { id: string; name: string }[];
  bodyId: string;
  onBodyChange: (id: string) => void;
  /** Suggested file name, e.g. `Example.stl`. */
  fileName: string;
  /** Which action is in flight, if any. */
  busy: "stl" | "step" | null;
  error: string | null;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onExport: (format: "stl" | "step") => void;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `≈ ${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `≈ ${Math.round(bytes / 1024)} KB`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/**
 * The export page from mockup 05: the body it will produce, real health checks,
 * the binary STL size, and one quiet export action. The mesh is generated from
 * the B-rep at export time; nothing here is a frozen snapshot.
 */
export function ExportPopover({
  stats, bodies, bodyId, onBodyChange,
  fileName,
  busy,
  error,
  position,
  onMove,
  onExport,
  onClose,
}: ExportPopoverProps) {
  const dims = stats ? [
    stats.bounds[3] - stats.bounds[0],
    stats.bounds[4] - stats.bounds[1],
    stats.bounds[5] - stats.bounds[2],
  ] : [];
  const fits = dims.every(
    (size, index) => size <= BUILD_VOLUME_MM[index]! + 1e-6,
  );
  const healthy = stats?.valid ?? false;
  const stlBytes = 84 + 50 * (stats?.triangles ?? 0);
  const bodyCount = stats?.bodies === 1 ? "1 body" : `${stats?.bodies} bodies`;
  const shellCount = plural(stats?.shells ?? 0, "shell");

  return (
    <StagePopover
      kicker="export"
      title="Export solid"
      testId="export-page"
      position={position}
      onMove={onMove}
      hint="The mesh is generated from the exact B-rep when you export. Sketches and history stay in the .cad file."
      summary={
        busy
          ? "generating…"
          : `${fileName} · ${formatBytes(stlBytes)}`
      }
      cancel={{
        label: "close",
        onClick: onClose,
        testId: "export-page-close",
      }}
      secondary={{
        label: busy === "step" ? "exporting…" : "export STEP",
        onClick: () => onExport("step"),
        testId: "export-page-step",
        disabled: !healthy || busy !== null,
      }}
      primary={{
        label: busy === "stl" ? "exporting…" : "export STL →",
        onClick: () => onExport("stl"),
        testId: "export-page-stl",
        disabled: !healthy || busy !== null,
      }}
    >
      <label className="feature-row">
        <span className="detail-key">Export</span>
        <select aria-label="Export bodies" value={bodyId} disabled={busy !== null} onChange={event => onBodyChange(event.target.value)}>
          <option value="">All bodies</option>
          {bodies.map(body => <option key={body.id} value={body.id}>{body.name}</option>)}
        </select>
      </label>
      {stats ? <>
      <div className="feature-row">
        <span className="detail-key">bounds</span>
        <span className="detail-value" data-testid="export-bounds">{dims.map(n => Number(n.toFixed(3))).join(" × ")} mm</span>
      </div>
      <div className="feature-row">
        <span className="detail-key">body</span>
        <span className="detail-value" data-testid="export-page-body">
          {bodyCount} · {shellCount}
        </span>
      </div>
      <div className="feature-row">
        <span className="detail-key">volume</span>
        <span className="detail-value">
          {stats.volume.toFixed(1)} mm³
        </span>
      </div>
      <div className="feature-row">
        <span className="detail-key">triangles</span>
        <span className="detail-value">
          {stats.triangles.toLocaleString("en-US")}
        </span>
      </div>
      <div className="feature-row">
        <span className="detail-key">units</span>
        <span className="detail-value">millimetres</span>
      </div>
      <div className="feature-row">
        <span className="detail-key">scale</span>
        <span className="detail-value">1:1</span>
      </div>
      <div className="feature-row">
        <span className="detail-key">file</span>
        <span className="detail-value" data-testid="export-page-size">
          {formatBytes(stlBytes)}
        </span>
      </div>

      <div className="export-checks">
        <span
          className={`export-check${fits ? "" : " is-warn"}`}
          data-testid="export-page-fit"
          data-fits={fits}
        >
          {fits ? "fits" : "larger than"} {BUILD_VOLUME_MM.join(" × ")} mm build
          volume
        </span>
        <span
          className={`export-check${healthy ? "" : " is-warn"}`}
          data-testid="export-page-checks"
          data-valid={stats.valid}
        >
          {healthy ? "valid B-rep" : "invalid B-rep"}
        </span>
        {error ? (
          <span className="export-check is-warn" data-testid="export-page-error">
            {error}
          </span>
        ) : null}
      </div>
      </> : <p role="status">The selected body is unavailable at this step.</p>}
    </StagePopover>
  );
}
