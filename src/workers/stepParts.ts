import type { LabelTag, OcctKernel, ShapeHandle } from "occt-wasm";
import type { StepPart } from "../core/kernel/protocol";

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export function stepColor(rgb: readonly number[]) {
  return "#" + rgb.map(c => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
}

/** Owns one placed solid per candidate. Occurrence paths are scoped to the immutable embedded file. */
export function readStepParts(kernel: OcctKernel, source: string) {
  using document = kernel.importXCAFFromSTEP(source);
  const parts: StepPart[] = [];
  const shapes = new Map<string, ShapeHandle>();
  const dispose = () => {
    for (const shape of shapes.values()) kernel.release(shape);
    shapes.clear();
  };

  function solidLabels(prototype: LabelTag, solids: ShapeHandle[]) {
    const labels = new Map<number, { name: string; color?: string }>();
    for (const tag of document.getSubShapes(prototype)) {
      const label = document.getLabelInfo(tag);
      if (label.shapeHandle === null) continue;
      const shape = label.shapeHandle;
      try {
        if (kernel.getShapeType(shape) !== "solid") continue;
        const index = solids.findIndex(solid => kernel.isSame(solid, shape));
        if (index >= 0) labels.set(index, { name: label.name, color: label.hasColor ? stepColor(label.color) : undefined });
      } finally {
        kernel.release(shape);
      }
    }
    return labels;
  }

  function walk(tags: LabelTag[], parent: number[], path: string, ancestors: Set<LabelTag>, parentColor?: string) {
    const seen = new Map<string, number>();
    for (const tag of tags) {
      const occurrence = document.getLabelInfo(tag);
      const prototype = document.getReferredLabel(tag) ?? tag;
      const part = prototype === tag ? occurrence : document.getLabelInfo(prototype);
      try {
        if (ancestors.has(prototype)) throw new Error("The STEP assembly contains a circular reference.");
        const instanceName = occurrence.name.startsWith("=>[") ? "" : occurrence.name;
        const name = instanceName || part.name || "Unnamed part";
        const sequence = (seen.get(name) ?? 0) + 1;
        seen.set(name, sequence);
        const key = path + "/" + encodeURIComponent(name) + ":" + sequence;
        const placement = kernel.composeTransform(parent, document.getLocation(tag));
        const color = occurrence.hasColor ? stepColor(occurrence.color) : part.hasColor ? stepColor(part.color) : parentColor;
        const children = document.getChildren(prototype);
        if (children.length) {
          walk(children, placement, key, new Set(ancestors).add(prototype), color);
          continue;
        }
        if (part.shapeHandle === null) continue;
        const solids = kernel.getSubShapes(part.shapeHandle, "solid");
        try {
          const labels = solidLabels(prototype, solids);
          for (const [index, solid] of solids.entries()) {
            const placed = kernel.transform(solid, placement);
            const id = key + "/" + (index + 1);
            shapes.set(id, placed);
            const b = kernel.getBoundingBox(placed);
            const label = sequence === 1 ? name : `${name} (${sequence})`;
            const sub = labels.get(index);
            parts.push({
              key: id,
              name: solids.length === 1 ? label : `${label} · ${sub?.name || `solid ${index + 1}`}`,
              model: part.name !== name ? part.name : undefined,
              color: occurrence !== part && occurrence.hasColor ? stepColor(occurrence.color) : sub?.color ?? color,
              min: [b.xmin, b.ymin, b.zmin],
              max: [b.xmax, b.ymax, b.zmax],
            });
          }
        } finally {
          for (const solid of solids) kernel.release(solid);
        }
      } finally {
        if (part !== occurrence && part.shapeHandle !== null) kernel.release(part.shapeHandle);
        if (occurrence.shapeHandle !== null) kernel.release(occurrence.shapeHandle);
      }
    }
  }

  try {
    walk(document.getRoots(), identity, "", new Set());
    return { parts, shapes, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
