import { Fragment, type ReactNode } from "react";
import type { Doc, Feature, TimelineGroup } from "../core/doc/types";

interface Props {
  doc: Doc;
  collapsed: ReadonlySet<string>;
  onFold: (group: TimelineGroup) => void;
  onEdit: (group: TimelineGroup, trigger: HTMLButtonElement) => void;
  gap: (index: number, before?: Feature) => ReactNode;
  children: (feature: Feature, index: number) => ReactNode;
}

export function TimelineContents({ doc, collapsed, onFold, onEdit, gap, children }: Props) {
  const first = new Map(doc.groups?.map(group => [group.members[0], group]));
  const items: ReactNode[] = [<Fragment key="first-gap">{gap(0)}</Fragment>];
  for (let index = 0; index < doc.features.length;) {
    const feature = doc.features[index]!;
    const group = first.get(feature.id);
    if (!group) {
      items.push(<Fragment key={feature.id}>{children(feature, index)}{gap(index + 1, feature)}</Fragment>);
      index++;
      continue;
    }
    const folded = collapsed.has(group.id);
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
          onClick={() => onFold(group)}>{group.members.length} steps</button> :
          group.members.map((id, offset) => {
            const at = index + offset, member = doc.features[at]!;
            return <Fragment key={id}>{offset > 0 && gap(at, doc.features[at - 1])}{children(member, at)}</Fragment>;
          })}
      </section>,
    );
    index += group.members.length;
    items.push(<Fragment key={`after-${group.id}`}>{gap(index, doc.features[index - 1])}</Fragment>);
  }
  return items;
}
