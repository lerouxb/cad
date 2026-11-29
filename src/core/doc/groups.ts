import { newId } from "../sketch/create";
import type { Doc, Feature, TimelineGroup } from "./types";

export function stepGroup(doc: Doc, id: string | undefined): TimelineGroup | undefined {
  return id === undefined ? undefined : doc.groups?.find(group => group.members.includes(id));
}

export function edgeMember(group: TimelineGroup, id: string): boolean {
  return group.members[0] === id || group.members.at(-1) === id;
}

/** A step drop edits membership only. Joining groups would merge two named objects. */
export function groupDropError(doc: Doc, id: string, target: string): string | null {
  const from = doc.features.findIndex(f => f.id === id);
  const to = doc.features.findIndex(f => f.id === target);
  if (from < 0 || to < 0 || Math.abs(from - to) !== 1) return "Choose an adjacent step.";
  const a = stepGroup(doc, id), b = stepGroup(doc, target);
  if (a && b) return a.id === b.id ? "Already grouped." : "Lift the step out of its group first.";
  return null;
}

export function groupSteps(doc: Doc, id: string, target: string): Doc {
  if (groupDropError(doc, id, target)) return doc;
  const group = stepGroup(doc, id) ?? stepGroup(doc, target);
  const members = new Set([...(group?.members ?? []), id, target]);
  const ordered = doc.features.filter(f => members.has(f.id)).map(f => f.id);
  if (group) return { ...doc, groups: doc.groups!.map(g => g === group ? { ...g, members: ordered } : g) };
  return { ...doc, groups: [...(doc.groups ?? []), { id: newId("group"), name: "Group", members: ordered }] };
}

export function disbandGroup(doc: Doc, id: string): Doc {
  if (!doc.groups?.some(g => g.id === id)) return doc;
  return { ...doc, groups: doc.groups.filter(group => group.id !== id) };
}

export function renameGroup(doc: Doc, id: string, name: string): Doc {
  const group = doc.groups?.find(g => g.id === id);
  if (!group || !name.trim() || name.trim() === group.name) return doc;
  return { ...doc, groups: doc.groups!.map(g => g === group ? { ...g, name: name.trim() } : g) };
}

export function liftFromGroup(doc: Doc, id: string): Doc {
  const group = stepGroup(doc, id);
  if (!group || !edgeMember(group, id)) return doc;
  if (group.members.length === 2) return disbandGroup(doc, group.id);
  return { ...doc, groups: doc.groups!.map(g => g === group ? { ...g, members: g.members.filter(m => m !== id) } : g) };
}

export function insertIntoGroup(doc: Doc, features: Feature[], index: number): Doc {
  const group = stepGroup(doc, features[index - 1]?.id);
  if (!group) return { ...doc, features };
  const members = [...group.members];
  members.splice(members.indexOf(features[index - 1]!.id) + 1, 0, features[index]!.id);
  return { ...doc, features, groups: doc.groups!.map(g => g === group ? { ...g, members } : g) };
}

export function moveGroupedStep(doc: Doc, features: Feature[], id: string, index: number): {doc: Doc} | {error: string} {
  const group = stepGroup(doc, id);
  if (group && !edgeMember(group, id)) return { error: "Lift a step at the edge of the group." };
  const left = stepGroup(doc, features[index - 1]?.id);
  const right = stepGroup(doc, features[index + 1]?.id);
  if (left && left === right && left !== group) return { error: "Drop on an adjacent step to join its group." };
  if (!group) return { doc: { ...doc, features } };
  if (left !== group && right !== group) return { doc: { ...liftFromGroup(doc, id), features } };
  const members = features.filter(f => group.members.includes(f.id)).map(f => f.id);
  return { doc: { ...doc, features, groups: doc.groups!.map(g => g === group ? { ...g, members } : g) } };
}
