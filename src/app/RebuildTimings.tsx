import { useId, useState } from "react";
import type { FeatureBuildStatus, KernelFeature } from "../core/kernel/protocol";
import type { RebuildResult } from "../core/rebuild/types";

type Reading = Pick<FeatureBuildStatus, "elapsedMs" | "cached" | "status">;

function TimingCell({ reading }: { reading?: Reading }) {
  if (!reading) return <td>—</td>;
  const state = reading.status !== "ok" ? reading.status : reading.cached ? "hit" : "built";
  return <td data-ms={reading.elapsedMs} data-cache-hit={reading.cached}>
    {reading.elapsedMs < 0.1 ? "<0.1" : reading.elapsedMs.toFixed(1)} ms · {state}
  </td>;
}

export function RebuildTimings({ elapsed, features, workers, requests }: {
  elapsed: number | null;
  features: RebuildResult["features"];
  workers: readonly FeatureBuildStatus[];
  requests: readonly KernelFeature[];
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const completed = new Map(open ? workers.map(w => [w.buildKey, w]) : []);
  const keys = new Map(open ? requests.map(r => [r.featureId, r.cacheKey]) : []);
  return <>
    <button className="text-action stage-meta timing-trigger" type="button" popoverTarget={id}
      aria-label="Rebuild timings" title="Inspect per-step rebuild timings" aria-expanded={open}>
      {elapsed === null ? "Timings" : `${elapsed.toFixed(0)} ms`}
    </button>
    <div id={id} popover="auto" className="timing-panel" role="dialog" aria-label="Rebuild timings"
      onToggle={event => setOpen(event.newState === "open")}>
      {open && <table>
        <caption>Rebuild timings</caption>
        <thead><tr><th scope="col">Step</th><th scope="col">History</th><th scope="col">Solid</th></tr></thead>
        <tbody>{features.map(f => <tr key={f.featureId} data-timing-step={f.featureId}>
          <th scope="row">{f.name}</th><TimingCell reading={f} />
          <TimingCell reading={completed.get(keys.get(f.featureId))} />
        </tr>)}</tbody>
      </table>}
    </div>
  </>;
}
