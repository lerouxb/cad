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

**Placed solid selection (v34).** A multi-solid STEP file opens a chooser in the document menu. The list identifies each occurrence and, where available, its part name. Choosing one previews its exact solid at the placement supplied by the file. Import solid appends one ordinary body with its inherited colour. Cancelling discards the preview. Errors reading the file appear in the menu. A saved feature that can no longer resolve its selected solid reports a history error.

The JSON feature stores a path through the embedded file’s assembly labels. An ordinal distinguishes equally named siblings and identifies the solid within a compound part. The key is meaningful within those immutable source bytes. The feature ID identifies the resulting body for later operations. Existing v33 imports continue to rebuild using their original single-solid rule.
