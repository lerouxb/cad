import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { WORKSHOP_PARTS, GEOMETRY_STUDIES, type ExampleDefinition } from "../core/doc/examples";
import type { LocalFileEntry } from "../core/doc/persistence";
import type { Doc } from "../core/doc/types";
import { objectNameInput } from "../ui/objectNameInput";
import { highlighterColor, type ThemeSettings } from "./theme";

interface DocumentHeaderProps {
  doc: Pick<Doc, "name" | "id">;
  fileMenu: {
    open: boolean;
    entries: readonly LocalFileEntry[];
    deleteId: string | null;
    error: string | null;
    canExport: boolean;
    toggle(): void;
    download(): void;
    openFile(file: File): Promise<void>;
    openExport(): void;
    openLocal(entry: LocalFileEntry): void;
    deleteLocal(entry: LocalFileEntry): void;
    rename(name: string): void;
    copy(): void;
    create(): void;
  };
  examples: { open: boolean; toggle(): void; load(id: string): void };
  history: { canUndo: boolean; canRedo: boolean; undo(): void; redo(): void };
  clearDocument(): void;
  themeSettings: ThemeSettings;
  setThemeSettings: Dispatch<SetStateAction<ThemeSettings>>;
}

export function DocumentHeader({
  doc, fileMenu, examples, history, clearDocument, themeSettings, setThemeSettings,
}: DocumentHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [docRename, setDocRename] = useState<string | null>(null);
  // An outside pointerdown can dismiss the menu before the input receives blur.
  if (!fileMenu.open && docRename !== null) setDocRename(null);
  function commitRename() {
    if (docRename === null) return;
    fileMenu.rename(docRename);
    setDocRename(null);
  }

  const exampleMenuItem = (example: ExampleDefinition) => (
    <button
      key={example.id}
      className="example-item"
      type="button"
      role="menuitem"
      onClick={() => examples.load(example.id)}
      data-testid={`example-${example.id}`}
    >
      <span className="example-name">{example.label}</span>
      <span className="example-note">{example.description}</span>
    </button>
  );

  return (
    <header className="doc-head">
      <div className="doc-left">
        <button
          className={`doc-file${fileMenu.open ? " is-open" : ""}`}
          type="button"
          onClick={fileMenu.toggle}
          aria-expanded={fileMenu.open}
          title="File menu"
          data-testid="file-menu"
        >
          <span className="doc-name" data-testid="doc-name">
            {doc.name}
          </span>
          <span className="doc-ext">.cad</span>
          <span className="doc-caret">▾</span>
        </button>
        {fileMenu.open ? (
          <div className="file-menu" data-testid="file-menu-popover">
            {docRename !== null ? (
              <input
                {...objectNameInput}
                className="file-rename"
                value={docRename}
                autoFocus
                aria-label="Document name"
                data-testid="doc-rename-input"
                onChange={(event) => setDocRename(event.target.value)}
                onBlur={commitRename}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitRename();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    setDocRename(null);
                  }
                }}
              />
            ) : null}
            <button
              className="text-action"
              type="button"
              onClick={fileMenu.download}
              data-testid="download-doc"
            >
              download .cad
            </button>
            <button
              className="text-action"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="open-doc"
            >
              open .cad…
            </button>
            <button
              className="text-action"
              type="button"
              onClick={fileMenu.openExport}
              disabled={!fileMenu.canExport}
              title={
                fileMenu.canExport
                  ? "Inspect and export the current body"
                  : "There is no body at this step to export"
              }
              data-testid="open-export"
            >
              export…
            </button>
            <button
              className="text-action"
              type="button"
              onClick={() => setDocRename(doc.name)}
              data-testid="rename-doc"
            >
              rename
            </button>
            <button
              className="text-action"
              type="button"
              onClick={fileMenu.copy}
              data-testid="copy-doc"
            >
              make a copy
            </button>
            <button
              className="text-action"
              type="button"
              onClick={fileMenu.create}
              data-testid="new-file"
            >
              new file
            </button>
            <div className="file-list" data-testid="local-file-list">
              <span className="file-list-head">
                local files · {fileMenu.entries.length}
              </span>
              {fileMenu.entries.map((entry) => (
                <div className="file-entry" key={entry.id}>
                  <button
                    className={`file-row${entry.id === doc.id ? " is-current" : ""}`}
                    type="button"
                    onClick={() => fileMenu.openLocal(entry)}
                    data-testid={`local-file-${entry.id}`}
                  >
                    <span className="file-row-name">{entry.name}.cad</span>
                    <span className="file-row-meta">
                      {entry.featureCount} step
                      {entry.featureCount === 1 ? "" : "s"} ·{" "}
                      {formatFileWhen(entry.updatedAt)}
                    </span>
                  </button>
                  {entry.id !== doc.id ? (
                    <button
                      className="text-action is-quiet file-row-delete"
                      type="button"
                      onClick={() => fileMenu.deleteLocal(entry)}
                      data-testid={`delete-file-${entry.id}`}
                    >
                      {fileMenu.deleteId === entry.id ? "confirm" : "delete"}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
            <span className="file-note">offline · no sharing</span>
            {fileMenu.error ? (
              <span className="file-error" role="alert">
                {fileMenu.error}
              </span>
            ) : null}
          </div>
        ) : null}
        <input
          ref={fileInputRef}
          type="file"
          accept=".cad,.json,application/json"
          hidden
          data-testid="file-open-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void fileMenu.openFile(file);
            event.currentTarget.value = "";
          }}
        />
      </div>

      <div className="doc-actions" role="group" aria-label="Document actions">
        <button
          className="text-action"
          type="button"
          onClick={history.undo}
          disabled={!history.canUndo}
          data-testid="undo"
        >
          undo
        </button>
        <button
          className="text-action"
          type="button"
          onClick={history.redo}
          disabled={!history.canRedo}
          data-testid="redo"
        >
          redo
        </button>
        <span className="doc-sep" aria-hidden="true" />
        <div className="example-wrap">
          <button
            className="text-action"
            type="button"
            onClick={examples.toggle}
            aria-haspopup="menu"
            aria-expanded={examples.open}
            data-testid="load-example"
          >
            example <span className="doc-caret">▾</span>
          </button>
          {examples.open ? (
            <div
              className="file-menu example-menu"
              role="menu"
              aria-label="Examples"
              data-testid="example-menu"
            >
              {WORKSHOP_PARTS.map(exampleMenuItem)}
              <details className="example-studies">
                <summary className="text-action">Geometry studies</summary>
                {GEOMETRY_STUDIES.map(exampleMenuItem)}
              </details>
            </div>
          ) : null}
        </div>
        <button
          className="text-action"
          type="button"
          onClick={clearDocument}
          title="Clear the file and remove every step"
          data-testid="clear-document"
        >
          clear
        </button>
      </div>

      <div className="doc-right">
        <div className="appearance-controls" data-testid="appearance-controls">
          <div className="theme-switch" role="group" aria-label="Theme">
            <button
              className={`appearance-theme${themeSettings.mode === "day" ? " is-active" : ""}`}
              type="button"
              onClick={() => setThemeSettings((settings) => ({ ...settings, mode: "day" }))}
              aria-label="Day appearance"
              aria-pressed={themeSettings.mode === "day"}
              data-testid="theme-day"
            >
              <span className="theme-swatch is-day" />
            </button>
            <button
              className={`appearance-theme${themeSettings.mode === "night" ? " is-active" : ""}`}
              type="button"
              onClick={() => setThemeSettings((settings) => ({ ...settings, mode: "night" }))}
              aria-label="Night appearance"
              aria-pressed={themeSettings.mode === "night"}
              data-testid="theme-night"
            >
              <span className="theme-swatch is-night" />
            </button>
          </div>
          <div className="highlight-dots" role="group" aria-label="Highlighter colour">
            {(["yellow", "pink", "blue", "green"] as const).map((highlight) => {
              const color = highlighterColor(highlight, themeSettings.mode);
              return (
                <button
                  key={highlight}
                  className={`highlight-dot${themeSettings.highlight === highlight ? " is-active" : ""}`}
                  type="button"
                  style={{ background: color.color }}
                  onClick={() =>
                    setThemeSettings((settings) => ({ ...settings, highlight }))
                  }
                  aria-label={`${highlight} highlighter`}
                  aria-pressed={themeSettings.highlight === highlight}
                  data-testid={`highlight-${highlight}`}
                />
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}

function formatFileWhen(updatedAt: number): string {
  const elapsed = Math.max(0, Date.now() - updatedAt);
  if (elapsed < 60_000) return "just now";
  if (elapsed < 3_600_000) {
    return `${Math.max(1, Math.floor(elapsed / 60_000))} min ago`;
  }
  if (elapsed < 86_400_000) {
    return `${Math.floor(elapsed / 3_600_000)} h ago`;
  }
  return new Date(updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
