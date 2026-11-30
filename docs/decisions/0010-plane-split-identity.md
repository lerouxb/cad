# ADR 0010 — Body identity after a plane split

Accepted, 2026-11-30.

Schema v25 records the target body ID and a world plane or earlier datum ID.
The worker creates one body on each side. Its ID combines the split step ID
with the sign of the side relative to the resolved plane normal. Moving a
datum past the midpoint can reverse the halves’ relative sizes while both IDs
stay stable. Each half inherits the input’s appearance until it has its own override.

The input body ends at a successful split. A later feature that used the whole
input must choose a half explicitly. If a datum disappears, the plane misses,
or either side would contain multiple solids, the split reports an error and
retains the input. Restoring a valid plane restores both IDs and their downstream references.
