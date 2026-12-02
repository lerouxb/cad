import { type Dispatch, type SetStateAction } from "react";
import { WORKSHOP_PARTS, GEOMETRY_STUDIES, type ExampleDefinition } from "../core/doc/examples";
import { DocumentMenu, type DocumentMenuActions } from "./DocumentMenu";
import type { Doc } from "../core/doc/types";
import { highlighterColor, type ThemeSettings } from "./theme";

interface DocumentHeaderProps {
  doc: Pick<Doc, "name" | "id">;
  fileMenu: DocumentMenuActions & { open: boolean; toggle(): void };
  examples: { open: boolean; toggle(): void; load(id: string): void };
  history: { canUndo: boolean; canRedo: boolean; undo(): void; redo(): void };
  clearDocument(): void;
  themeSettings: ThemeSettings;
  setThemeSettings: Dispatch<SetStateAction<ThemeSettings>>;
}

export function DocumentHeader({
  doc, fileMenu, examples, history, clearDocument, themeSettings, setThemeSettings,
}: DocumentHeaderProps) {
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
          title="Document menu"
          data-testid="file-menu"
        >
          <span className="doc-name" data-testid="doc-name">
            {doc.name}
          </span>
          <span className="doc-ext">.cad</span>
          <span className="doc-caret">▾</span>
        </button>
        {fileMenu.open && <DocumentMenu doc={doc} actions={fileMenu} />}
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
                <button className="example-item" role="menuitem" type="button" data-testid="example-wristle-fit" onClick={() => examples.load("wristle-fit")}>
                  <span className="example-name">Wristle enclosure fit</span>
                  <span className="example-note">Case, lid and mounting posts around the populated Wristle PCB</span>
                </button>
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
