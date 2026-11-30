# ADR 0011 — Translated body copies

Accepted, 2026-11-30.

Move and Copy use the same world-space delta, live preview and history editor.
Schema v26 adds an optional copy flag to the translation. A missing flag retains
the original Move behaviour. Copy keeps the input solid and creates a body ID
derived from the translation step and the role `copy`. It owns its face references,
visibility, name and appearance overrides. The source supplies the default appearance.

Editing Copy back to Move removes the copy at that point in history. An explicit
downstream reference to the copy is then missing. Restoring Copy restores its ID.
