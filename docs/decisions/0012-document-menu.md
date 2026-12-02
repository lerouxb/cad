# ADR 0012 — Document menu and import identity

Accepted, 2026-12-01.

The filename opens commands for the current model. **In this browser** identifies
the autosaved documents and leads to the full local library. **On disk** groups
the editable .cad download and the solid export. The
[study](../../work/file-dropdown.html) also explored opening the library first.

A disk file can contain an older version of a document saved in this browser.
Match by document ID. On a match, show the incoming filename and local name
before writing anything. Opening a separate copy gives the imported document a
fresh ID and preserves its feature references. Replacing uses the incoming ID
and contents. Cancel leaves both versions intact. Documents can share a name.

**Single-solid STEP import (v33).** Import STEP body… under On disk appends a body to the current document. The step owns the source text and its body ID. Undo removes the import, and reopening the .cad rebuilds it without access to the original file. A failed import stays visible in history and preserves the earlier bodies. A storage failure leaves the editable download available.

The imported solid uses the ordinary body controls. Its filename and provenance belong to its creating step. A root part colour supplies its default appearance, with the same material and finish defaults as other bodies. A user override belongs to the document and Default restores the imported colour.
