import { Fragment, type ReactNode } from "react";
import type { Doc, Feature, TimelineGroup } from "../core/doc/types";

interface Props {
  doc: Doc;
  originSteps: ReadonlySet<string>;
  preview?: { id: string; index: number; node: ReactNode };
  collapsed: ReadonlySet<string>;
  onFold: (group: TimelineGroup) => void;
  onEdit: (group: TimelineGroup, trigger: HTMLButtonElement) => void;
  gap: (index: number, before?: Feature) => ReactNode;
  children: (feature: Feature, index: number) => ReactNode;
}

export function TimelineContents({ doc, originSteps, preview, collapsed, onFold, onEdit, gap, children }: Props) {
  const first = new Map(doc.groups?.map(group => [group.members[0], group]));
  const items: ReactNode[] = [<Fragment key="first-gap">{gap(0)}</Fragment>];
  function cell(feature: Feature, index: number) {
    const draft = preview?.index === index + 1 ? preview : undefined;
    return [
      <Fragment key={feature.id}>{children(feature, index)}</Fragment>,
      draft && <Fragment key={draft.id}>
        <span className="insert-gap preview-join" aria-hidden="true">
          <span className="pencil-join">
            <svg className="pencil-arrow" viewBox="0 0 84 12"><path d="M1 7 81 5m-7-4 7 4-7 5" /></svg>
          </span>
        </span>
        {draft.node}
      </Fragment>,
    ];
  }
  for (let index = 0; index < doc.features.length;) {
    const feature = doc.features[index]!;
    const group = first.get(feature.id);
    if (!group) {
      items.push(...cell(feature, index), <Fragment key={`gap-${feature.id}`}>{gap(index + 1, feature)}</Fragment>);
      index++;
      continue;
    }
    const folded = collapsed.has(group.id);
    const originCount = folded ? group.members.filter(id => originSteps.has(id)).length : 0;
    const foldLabel = folded ? "Expand group" : "Collapse group";
    items.push(
      <section key={group.id} className="timeline-group" aria-label={group.name} data-group-id={group.id}>
        <div className="group-bracket">
          <button type="button" title={foldLabel} aria-label={foldLabel} aria-expanded={!folded}
            onClick={() => onFold(group)}>{folded ? "▸" : "▾"}</button>
          <button type="button" className="group-name" aria-label={`Edit group ${group.name}`}
            onClick={event => onEdit(group, event.currentTarget)}>{group.name}</button>
          <span className="group-lift" data-lift-group={group.id}>↑ Lift out of {group.name}</span>
        </div>
        {folded ? <button type="button" className="group-stack" data-group-stack={group.id}
          onClick={() => onFold(group)}>{group.members.length} steps
            {originCount > 0 && <span className="geometry-origin-mark">{originCount} {originCount === 1 ? "origin" : "origins"}</span>}
          </button> :
          group.members.flatMap((id, offset) => {
            const at = index + offset, member = doc.features[at]!;
            return [offset > 0 && <Fragment key={`before-${id}`}>{gap(at, doc.features[at - 1])}</Fragment>, ...cell(member, at)];
          })}
      </section>,
    );
    index += group.members.length;
    items.push(<Fragment key={`after-${group.id}`}>{gap(index, doc.features[index - 1])}</Fragment>);
  }
  return items;
}
