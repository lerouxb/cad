import type { SketchCurveLink } from "../core/doc/types";
import { formatArea, formatLength } from "../core/format";
import type { EdgeRef, TopoRef } from "../core/kernel/protocol";
import { faceRefKey } from "../core/doc/datum";
import { edgeRefKey } from "../core/kernel/protocol";
import { countLabel, InputRow, PickList } from "./PickRows";
import { StagePopover, type PopoverPosition } from "./StagePopover";

interface ProjectPopoverProps {
  vertex: boolean;
  lostVertices: readonly { id: string; label: string }[];
  onVertex: (vertex: boolean, repairId?: string) => void;
  curves: readonly Omit<SketchCurveLink, "id">[];
  pickedCurves: readonly SketchCurveLink[];
  existingLinks: readonly SketchCurveLink[];
  onCurve: (source: Omit<SketchCurveLink, "id">, replaceId?: string) => void;
  onRemoveCurve: (id: string) => void;
  faces: readonly TopoRef[];
  edges: readonly EdgeRef[];
  busy: boolean;
  error?: string | null;
  position: PopoverPosition;
  onMove: (position: PopoverPosition) => void;
  onRemoveFace: (index: number) => void;
  onRemoveEdge: (index: number) => void;
  onApply: () => void;
  onCancel: () => void;
}

function faceDetail(face: TopoRef): string {
  const surface = face.hint.surfaceType
    ? face.hint.surfaceType.toLowerCase()
    : "face";
  return face.hint.area === undefined
    ? surface
    : `${surface} · ${formatArea(face.hint.area)} mm²`;
}

function edgeDetail(edge: EdgeRef): string {
  return edge.hint.length === undefined
    ? "edge"
    : `${formatLength(edge.hint.length)} mm`;
}

/**
 * Project picked body faces and edges into the active sketch as fixed
 * references. This is a sketch edit, not a history feature.
 */
export function ProjectPopover({
  faces,
  edges, vertex, lostVertices, onVertex, curves, pickedCurves, existingLinks, onCurve, onRemoveCurve,
  busy,
  error,
  position,
  onMove,
  onRemoveFace,
  onRemoveEdge,
  onApply,
  onCancel,
}: ProjectPopoverProps) {
  const count = faces.length + edges.length + pickedCurves.length;
  const chooseCurve = (label: string, replace?: SketchCurveLink) => (
    <select aria-label={label} value="" onChange={event => {
      const curve = curves[Number(event.target.value)];
      if (curve) onCurve(curve, replace?.id);
    }}>
      <option value="" disabled>{label}…</option>
      {curves.map((curve, i) => (!replace || curve.curveType === replace.curveType) &&
        ![...existingLinks, ...pickedCurves].some(link => link.id !== replace?.id &&
          curve.sketchId === link.sketchId && curve.curveId === link.curveId) &&
        <option key={i} value={i}>{curve.label}</option>)}
    </select>
  );
  return (
    <StagePopover
      kicker="project"
      title="Project geometry"
      testId="project-popover"
      position={position}
      onMove={onMove}
      problem={{ message: error, testId: "project-error" }}
      hint="Click faces or edges on the body. Shift adds or removes."
      summary={`${count} selected · project`}
      cancel={{ label: "cancel", onClick: onCancel, testId: "project-cancel" }}
      primary={{
        label: busy ? "projecting…" : "project",
        onClick: onApply,
        testId: "project-apply",
        disabled: count === 0 || busy || (vertex && edges.length !== 2),
      }}
    >
      {curves.length > 0 && <label className="field-row"><span className="tool-kicker">Sketch curve</span>
        {chooseCurve("Choose earlier curve")}</label>}
      {existingLinks.map(link => <label className="field-row" key={link.id}>
        <span>{link.label}</span>{chooseCurve("Replace source", link)}</label>)}
      <PickList rows={pickedCurves.map(link => ({ id: link.id, label: link.label, detail: "linked" }))}
        onRemove={index => onRemoveCurve(pickedCurves[index]!.id)} testId="project-curves" removeTestId="project-remove-curve" />
      <InputRow
        label="faces"
        value={countLabel(faces.length)}
        valueTestId="project-faces"
      />
      <PickList
        rows={faces.map((face, index) => ({
          id: faceRefKey(face),
          label: `Face ${index + 1}`,
          detail: faceDetail(face),
        }))}
        onRemove={onRemoveFace}
        removeTestId="project-remove-face"
        testId="project-face-list"
      />

      <InputRow
        label="edges"
        value={countLabel(edges.length)}
        valueTestId="project-edges"
      />
      {(edges.length === 2 || vertex) && <label className="field-row">
        <input type="checkbox" checked={vertex} onChange={event => onVertex(event.target.checked)} />
        Project shared vertex
      </label>}
      {lostVertices.map(p => <button key={p.id} type="button" className="text-action" onClick={() => onVertex(true, p.id)}>
        Reselect {p.label}
      </button>)}
      <PickList
        rows={edges.map((edge, index) => ({
          id: edgeRefKey(edge),
          label: `Edge ${index + 1}`,
          detail: edgeDetail(edge),
        }))}
        onRemove={onRemoveEdge}
        removeTestId="project-remove-edge"
        testId="project-edge-list"
      />
    </StagePopover>
  );
}
