import type { StepPart } from "../core/kernel/protocol";
import { useEffect, useRef, useState } from "react";
import { copyDocument } from "../core/doc/create";
import { deserializeDoc, loadFileIndex, type LocalFileEntry } from "../core/doc/persistence";
import type { Doc } from "../core/doc/types";
import { objectNameInput } from "../ui/objectNameInput";

export interface DocumentMenuActions {
  entries: readonly LocalFileEntry[];
  error: string | null;
  canExport: boolean;
  canExportView: boolean;
  downloadView(): void;
  download(): void;
  inspectStep(source: string): Promise<StepPart[]>;
  previewStep(filename: string, source: string, parts: StepPart[]): void;
  cancelStepPreview(): void;
  stepPreviewReady: boolean;
  stepPreviewError?: string;
  importStep(filename: string, source: string, part?: StepPart): void;
  openDocument(doc: Doc, replaceRevision?: string): void;
  openExport(): void;
  openLocal(entry: LocalFileEntry): void;
  deleteLocal(entry: LocalFileEntry): void;
  rename(name: string): void;
  copy(): void;
  create(): void;
}

interface ImportConflict {
  incoming: Doc;
  filename: string;
  localName: string;
  revision?: string;
}

export function DocumentMenu({ doc, actions }: {
  doc: Pick<Doc, "name" | "id">;
  actions: DocumentMenuActions;
}) {
  const [library, setLibrary] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ImportConflict | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ filename: string; source: string; parts: StepPart[]; selected: StepPart[] } | null>(null);
  const [reading, setReading] = useState(false);
  const stepInput = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const readSequence = useRef(0);
  useEffect(() => () => { readSequence.current++; }, []);

  async function importFile(file: File, step = false) {
    const sequence = ++readSequence.current;
    setReadError(null);
    setReading(false);
    try {
      const source = await file.text();
      if (sequence !== readSequence.current) return;
      if (step) {
        if (!source.trim()) { setReadError("The STEP file is empty."); return; }
        setReading(true);
        const parts = await actions.inspectStep(source);
        if (sequence !== readSequence.current) return;
        setReading(false);
        if (parts.length <= 1) actions.importStep(file.name, source);
        else {
          const selected = parts.slice(0, 1);
          setPicker({ filename: file.name, source, parts, selected });
          actions.previewStep(file.name, source, selected);
        }
        return;
      }
      const incoming = deserializeDoc(source);
      if (!incoming) {
        setReadError("That file is not a valid .cad document.");
        return;
      }
      const local = (await loadFileIndex()).find(entry => entry.id === incoming.id);
      if (sequence !== readSequence.current) return;
      if (local || incoming.id === doc.id) setConflict({ incoming, filename: file.name, localName: local?.name ?? doc.name, revision: local?.revision });
      else actions.openDocument(incoming);
    } catch (error) {
      if (sequence === readSequence.current) {
        setReading(false);
        setReadError(error instanceof Error ? error.message : "Could not open the file.");
      }
    }
  }

  const entries = library ? actions.entries : actions.entries.filter(entry => entry.id !== doc.id).slice(0, 2);
  const error = readError ?? actions.error;
  const fileList = (
    <div className="file-list" data-testid={library ? "local-file-list" : "recent-file-list"}>
      {entries.map(entry => (
        <div className="file-entry" key={entry.id}>
          <button type="button" className="file-row" data-testid={`local-file-${entry.id}`}
            onClick={() => actions.openLocal(entry)} aria-current={entry.id === doc.id ? "true" : undefined}>
            <span>{entry.name}.cad</span>
            <span className="file-row-meta" title={new Date(entry.updatedAt).toLocaleString()}>
              {entry.id === doc.id ? "Open here" : `${entry.featureCount} ${entry.featureCount === 1 ? "step" : "steps"}`}
            </span>
          </button>
          {library && entry.id !== doc.id && (removeId === entry.id ? (
            <div className="document-actions">
              <button type="button" className="file-primary" aria-label={`Confirm delete ${entry.name}`} onClick={() => {
                actions.deleteLocal(entry);
                setRemoveId(null);
              }}>Delete</button>
              <button type="button" onClick={() => setRemoveId(null)}>Cancel</button>
            </div>
          ) : (
            <button type="button" data-testid={`delete-file-${entry.id}`} aria-label={`Remove ${entry.name}`}
              onClick={() => setRemoveId(entry.id)}>Remove…</button>
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <div className="file-menu document-menu" data-testid="file-menu-popover" onKeyDown={event => {
      if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
      if (picker) { setPicker(null); actions.cancelStepPreview(); }
      else if (conflict) setConflict(null);
      else if (rename !== null) setRename(null);
      else if (removeId !== null) setRemoveId(null);
      else return;
      event.preventDefault();
      event.stopPropagation();
    }}>
      {picker ? (
        <section>
          <h2>Choose STEP solids</h2>
          <p>{picker.filename} · {picker.parts.length} solids</p>
          <select className="detail-select" aria-label="STEP solid" autoFocus multiple size={6} value={picker.selected.map(part => part.key)}
            onChange={event => {
              const keys = new Set(Array.from(event.currentTarget.selectedOptions, option => option.value));
              const selected = picker.parts.filter(part => keys.has(part.key));
              setPicker({ ...picker, selected });
              actions.previewStep(picker.filename, picker.source, selected);
            }}>
            {picker.parts.map(part => <option key={part.key} value={part.key}>
              {part.name}{part.model ? ` · ${part.model}` : ""}
            </option>)}
          </select>
          <p className="file-row-meta">{picker.selected.length === 1 ? `Size ${picker.selected[0]!.max.map((v, i) => Number((v - picker.selected[0]!.min[i]!).toFixed(2))).join(" × ")} mm` : `${picker.selected.length} solids selected`}</p>
          <p className="file-row-meta">Shift selects a range. Command or Ctrl selects individual solids.</p>
          <p role="status">{actions.stepPreviewError ?? (actions.stepPreviewReady ? "Preview at file placement" : "Building preview…")}</p>
          <div className="document-actions">
            <button type="button" onClick={() => { setPicker(null); actions.cancelStepPreview(); }}>Cancel</button>
            <button type="button" className="file-primary" disabled={!picker.selected.length || !actions.stepPreviewReady}
              onClick={() => actions.importStep(picker.filename, picker.source, picker.selected[0])}>{picker.selected.length > 1 ? "Import solids" : "Import solid"}</button>
          </div>
        </section>
      ) : conflict ? (
        <section>
          <h2>Already saved in this browser</h2>
          <p>Opening {conflict.filename}. A local version is saved as <strong>{conflict.localName}.cad</strong>.</p>
          <button type="button" autoFocus onClick={() => actions.openDocument(copyDocument(conflict.incoming))}>Open as a separate copy</button>
          <button type="button" onClick={() => actions.openDocument(conflict.incoming, conflict.revision)}>Replace local version</button>
          <button type="button" onClick={() => setConflict(null)}>Cancel</button>
        </section>
      ) : (
        <>
          {library ? (
            <>
              <button type="button" onClick={() => { setRemoveId(null); setLibrary(false); }}>‹ Document menu</button>
              <section>
                <h2>Saved in this browser</h2>
                {fileList}
              </section>
            </>
          ) : (
            <>
              <section>
                <h2>Current document</h2>
                {rename === null ? (
                  <button type="button" data-testid="rename-doc" onClick={() => setRename(doc.name)}>Rename…</button>
                ) : (
                  <form className="document-rename" onSubmit={event => {
                    event.preventDefault();
                    if (!rename.trim()) return;
                    actions.rename(rename.trim());
                    setRename(null);
                  }}>
                    <input {...objectNameInput} className="file-rename" aria-label="Document name" autoFocus
                      onFocus={event => event.currentTarget.select()} value={rename} data-testid="doc-rename-input" onChange={event => setRename(event.target.value)} />
                    <button type="submit" className="file-primary" disabled={!rename.trim()}>Apply</button>
                    <button type="button" onClick={() => setRename(null)}>Cancel</button>
                  </form>
                )}
                <button type="button" data-testid="copy-doc" onClick={actions.copy}>Make a copy</button>
              </section>
              <section>
                <h2>On disk</h2>
                <button type="button" onClick={() => stepInput.current?.click()}>Import STEP body…</button>
                <button type="button" data-testid="download-doc" onClick={actions.download}>Download editable .cad</button>
                <button type="button" data-testid="open-export" disabled={!actions.canExport} onClick={actions.openExport}
                  title={actions.canExport ? "Inspect and export the current body" : "There is no body at this step to export"}>Export solid…</button>
                <button type="button" disabled={!actions.canExportView} onClick={actions.downloadView}
                  title={actions.canExportView ? undefined : "Open the model view to save an image"}>Save model view as PNG</button>
              </section>
              <section>
                <h2>In this browser</h2>
                {fileList}
                <button type="button" onClick={() => { setLibrary(true); setRename(null); }}>All local files…</button>
              </section>
            </>
          )}
          <div className="document-actions document-footer">
            <button type="button" data-testid="new-file" onClick={actions.create}>New document</button>
            <button type="button" data-testid="open-doc" onClick={() => input.current?.click()}>Open .cad from disk…</button>
          </div>
        </>
      )}
      {reading && <p role="status">Reading STEP parts…</p>}
      {error && <span className="file-error" data-testid={readError ? "file-read-error" : undefined} role="alert">{error}</span>}
      <input ref={stepInput} type="file" accept=".stp,.step" hidden data-testid="step-import-input"
        onChange={event => {
          const file = event.target.files?.[0];
          event.currentTarget.value = "";
          if (file) void importFile(file, true);
        }} />
      <input ref={input} type="file" accept=".cad,.json,application/json" hidden data-testid="file-open-input"
        onChange={event => {
          const file = event.target.files?.[0];
          event.currentTarget.value = "";
          if (file) void importFile(file);
        }} />
    </div>
  );
}
