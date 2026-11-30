# ADR 0009 — Body identity in a multi-profile extrude

Accepted, 2026-11-30.

A New body extrude partitions its selected sketch regions by shared boundary
edges, including the boundary between a selected disk and its annulus. Each
connected group becomes one exact solid. Point contact leaves two bodies.

The primary profile keeps the creator's existing body ID. Other outputs derive
their IDs from the creator and the sorted region IDs in their group. Region IDs
come from sketch curves, so changes in area, mesh order, height or camera do
not affect them. Removing a secondary profile removes its output. Reinstating
the same profile restores its ID and presentation. A new combination of
secondary regions gets a new ID.

Schema v24 stores the primary region and per-output presentation on the
extrude. Earlier files keep their compound output and downstream targets on
load. Editing their profile selection can opt the feature into independent
outputs. Geometry caches exclude names, appearances and visibility.
