import { describe, expect, it } from "vitest";
import { createBlankDocument, createSketchFeature } from "./create";
import { disbandGroup, groupSteps, liftFromGroup, renameGroup } from "./groups";
import { addSketchFeature, deleteFeature, moveFeature } from "./selectors";
import { migrateDoc } from "./migrations";

function part() {
  const doc = createBlankDocument();
  doc.features = ["a", "b", "c", "d", "e"].map(id => createSketchFeature(undefined, { id }));
  return doc;
}

describe("timeline group membership", () => {
  it("round-trips consecutive steps, preserves feature order and opens older files ungrouped", () => {
    const doc = part();
    const grouped = groupSteps(doc, "b", "a");
    const named = renameGroup(grouped, grouped.groups![0]!.id, "Footing");
    expect(named.features).toBe(doc.features);
    expect(migrateDoc(JSON.parse(JSON.stringify(named)))?.groups).toEqual(named.groups);
    expect(migrateDoc({ ...doc, schemaVersion: 17 })?.groups).toBeUndefined();
    expect(disbandGroup(named, named.groups![0]!.id).features).toBe(doc.features);
    for (const members of [["a"], ["b","a"], ["a","c"], ["a","b","missing"]]) {
      expect(migrateDoc({ ...doc, groups: [{ id: "g", name: "bad", members }] })).toBeNull();
    }
  });

  it("inherits the insertion gap, rejects split groups and dissolves singletons", () => {
    const grouped = groupSteps(part(), "b", "c");
    const expanded = addSketchFeature(grouped, { id: "new", afterFeatureId: "c" }).doc;
    expect(expanded.groups![0]!.members).toEqual(["b", "c", "new"]);
    expect(liftFromGroup(expanded, "c")).toBe(expanded);
    expect(moveFeature(expanded, "a", 2)).toHaveProperty("error");
    expect(groupSteps(grouped, "a", "e")).toBe(grouped);
    expect(moveFeature(grouped, "b", 4)).toMatchObject({ doc: { groups: [] } });
    expect(deleteFeature(grouped, "c").doc.groups).toEqual([]);
    expect(liftFromGroup(expanded, "new").groups).toEqual(grouped.groups);
  });
});
