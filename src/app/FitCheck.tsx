import { useEffect, useRef, useState } from "react";
import { bodyCreatorId } from "../core/doc/bodies";
import type { FitResult } from "../core/kernel/protocol";

import type { SavedSection } from "../core/doc/types";
import type { Viewport } from "../viewer/Viewport";

type Choice = { id: string; name: string };

export function FitCheck({ imports, bodies, saved, initialSection, viewport, onCheck, located, clearLocation, onLocate, onClose }: {
  saved: readonly SavedSection[]; initialSection: string; viewport: Viewport;
  imports: Choice[]; bodies: Choice[]; onCheck(targetId: string, importId: string): Promise<FitResult>;
  located: string | null; clearLocation(): void; onLocate(id: string | null): void; onClose(): void;
}) {
  const [importId, setImportId] = useState(imports[0]!.id);
  const targets = bodies.filter(b => bodyCreatorId(b.id) !== importId);
  const [chosen, setChosen] = useState("");
  const targetId = targets.find(b => b.id === chosen)?.id ?? targets[0]?.id;
  const [result, setResult] = useState<FitResult | null>(null);
  const [sectionName, setSectionName] = useState(initialSection);
  const section = saved.find(s => s.name === sectionName);
  useEffect(() => {
    const overlaps = (result?.findings ?? []).flatMap(f =>
      f.kind === "overlap" && f.mesh && (!located || located === f.bodyId) ? [{ bodyId: f.bodyId, mesh: f.mesh }] : []);
    viewport.setSection(section?.frame.origin ?? null, section?.frame.normal, section?.offset, section?.flip, overlaps);
  }, [viewport, section, result, located]);
  useEffect(() => () => viewport.setSection(null), [viewport]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  useEffect(() => () => {
    request.current++;
    clearLocation();
  }, [clearLocation]);

  function reset() {
    request.current++;
    onLocate(null);
    setResult(null);
    setBusy(false);
    setError("");
  }
  async function check() {
    if (!targetId) return;
    reset();
    const id = request.current;
    setBusy(true);
    try {
      const answer = await onCheck(targetId, importId);
      if (request.current === id) setResult(answer);
    } catch (e) {
      if (request.current === id) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (request.current === id) setBusy(false);
    }
  }

  const overlaps = result?.findings.filter(f => f.kind === "overlap") ?? [];
  const contacts = result?.findings.filter(f => f.kind === "contact") ?? [];
  const failed = result?.findings.filter(f => f.kind === "failed") ?? [];
  const groups = [{ label: "Overlapping", rows: overlaps }, { label: "Touching", rows: contacts }, { label: "Could not check", rows: failed }];
  const summary = result && [
    `${result.clear + result.findings.length} solids`, `${result.clear} clear`,
    `${overlaps.length} overlapping`, `${contacts.length} touching`, ...(failed.length ? [`${failed.length} unchecked`] : []),
  ].join(" · ");

  return <section className="fit-check navigation-panel" aria-label="Enclosure fit check">
    <strong>Fit check</strong>
    <label>STEP import <select value={importId} onChange={event => { reset(); setImportId(event.target.value); }}>
      {imports.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
    </select></label>
    <label>Target body <select value={targetId ?? ""} onChange={event => { reset(); setChosen(event.target.value); }}>
      {targets.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select></label>
    {saved.length > 0 && <label>Section <select aria-label="Fit check section" value={sectionName} onChange={event => setSectionName(event.target.value)}>
      <option value="">Whole model</option>
      {saved.map(s => <option key={s.name}>{s.name}</option>)}
    </select></label>}
    <div className="fit-actions"><button disabled={busy || !targetId} onClick={check}>Check fit</button>
      <button onClick={onClose}>Close fit check</button></div>
    <div role="status">{busy ? "Checking solids…" : error || summary}</div>
    {section && overlaps.length > 0 && <p>Red marks show shared material where it crosses this section.</p>}
    {groups.map(({ label, rows }) => {
      if (!rows.length) return null;
      return <fieldset key={label}><legend>{label}</legend>
        {rows.map(f => <div className="fit-hit" key={f.bodyId}>
          <span>{bodies.find(b => b.id === f.bodyId)?.name ?? f.bodyId}
            {f.kind === "overlap" && ` · ${Number(f.volume.toPrecision(6))} mm³`}
            {f.kind === "overlap" && section && f.displayError && ` · ${f.displayError}`}
            {f.kind === "failed" && ` · ${f.message}`}</span>
          <button aria-pressed={located === f.bodyId} onClick={() => onLocate(located === f.bodyId ? null : f.bodyId)}>
            {located === f.bodyId ? "Show assembly" : "Locate"}
          </button>
        </div>)}
      </fieldset>;
    })}
  </section>;
}
