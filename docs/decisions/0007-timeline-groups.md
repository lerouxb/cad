# ADR 0007 — Timeline groups

Accepted, 2026-11-29.

A group belongs to a part. Schema v18 records its stable ID, editable name and
ordered member feature IDs. Members are consecutive and a step belongs to at
most one group. Two steps are the minimum. Earlier files open ungrouped.

Group edits use document undo. Grouping and disbanding preserve feature order,
so the rebuild engine receives exactly the same features. Insertion inherits
the group on the left of the actual insertion point. Removing a member dissolves
a group that would contain one step. The dependency checks still govern reorder.

Disclosure belongs to the current view. Reopening a file expands its groups.
Collapsing over the cursor clears it and displays the full model.
