# Testing

The suite is split by what it costs and what it proves. Keep it that way.

| Layer | Command | What belongs here |
| --- | --- | --- |
| Pure core | `npm test` (`src/**/*.test.ts`) | geometry, constraints, regions, migrations, rebuild keys, kernel numbers, screen-space rules. No DOM, no WASM worker unless the test is explicitly a kernel test. |
| Browser | `npm run e2e` (fail-fast) | the *wiring*: a gesture reaches the right document mutation, a popover edits the right feature, a failure is visible. |
| Whole picture | `npm run e2e:all` | what CI runs (1 worker). Local iteration uses the fail-fast script. |

## Local verification and recovery

1. While iterating, run the owning file or case, e.g.
   `npm run e2e -- e2e/measure.spec.ts -g "plate thickness"`. It uses the dev
   server on port 4173. `npm run verify` checks types, lint, typography and all
   unit tests. TypeScript and ESLint keep local caches in `node_modules/.cache/cad`.
   The lint command gives Node a 4 MB stack for React Compiler analysis. If the
   compiler aborts a function, `react-hooks/pipeline-error` fails lint at that
   function and includes the reason. For a stack overflow, extract a component
   or hook from the affected function and recheck it without the lint cache.
2. Run `npm run precommit` for the final tree. After verify, the full suite
   builds once and serves its own production bundle on port 4174. Edits on the
   dev server cannot reload that bundle while the run is in progress.
3. On failure, use the file and line in Playwright’s report with
   `npm run e2e -- path/to/file.spec.ts:123`. After a scoped fix, rerun the
   affected cases, then `npm run verify && npm run e2e:resume`. Resume builds
   the current code and runs everything except the completed passes recorded
   by the full run. Focused traces live in `test-results/focused`, full traces in
   `test-results/full`. A focused pass leaves the full checkpoint intact.
4. Start a fresh `npm run e2e:full` after a change with broad effects on earlier
   passes. Resume also starts fresh if there is no checkpoint. CI collects the
   entire failure report with `npm run e2e:all`.

Local Playwright runs use six workers on machines with at least ten available
logical CPUs and 16 GiB of RAM. Smaller machines use up to four workers. To
compare full runs or leave more capacity for other work, set the count for a
single command, e.g. `CAD_E2E_WORKERS=4 npm run precommit`. CI uses one worker.

On the 10-CPU, 16 GiB development machine, the 246-case suite gave full
precommit times of 178, 162, 153, 151 and 171 seconds at four through eight
workers respectively. Ten workers timed out during solver startup. Six and
seven finished within three seconds of each other, with six using about 10%
less CPU time. Remeasure when the workload or hardware changes.

## Agent feedback timing · 7 December 2026

The two changes below overlapped in the same local session. Timings start at the first write to the checkout and end at the verified commit. First feedback is the earliest identifiable test or compiler result in the retained logs. A quiet typecheck on the blend change has no recorded completion timestamp.

| Change | Edit to first feedback | Edit to first passing browser journey | Edit to commit | Full verification |
| --- | ---: | ---: | ---: | --- |
| Blend-edge selection (`e1d4023`) | 1m 07s, blend journey passed | 1m 07s | 14m 26s | 3m 06s to the marquee failure, including 137 passes. After the fix, the focused marquee took 7.5s, verification in the project directory took 6s, and resuming the remaining 152 tests took 2m 35s. |
| Lip and groove (`be247b0`) | 17s, type errors | 13m 06s | 18m 55s | The final gate passed on its first run in 5m 19s. About 46s preceded Chromium and 4m 33s went to the full browser command. The first focused browser attempt had already reported an invalid fixture document 2m 23s after the edit. |

Across the combined **25m 11s**, the two features’ verification commands occupied about **15m 27s** of wall time. About **56s** more fell inside foreground tool calls. The remaining **8m 48s** includes preparing edits, interpreting results and other interleaved work. These are unions of intervals from timestamped session calls and local command logs. An approval, command and returned result share a single tool interval, so pure transport overhead cannot be isolated. Median call-to-result time was 0.11s in the blend window and 0.12s in the seam window. The two rows above should not be added.

The saved seam trace shows Chromium launched in **0.12s** and navigation took **0.56s**. Vite returned HTTP 403 for the kernel WASM from a copied checkout. The browser reported the compile error, then the fixture waited another **58s** for a ready badge. On a healthy, timestamped precommit replay, static verification took 5.9s and starting the full runner, bundling and serving the app took a further 1.3s before the test list began. Individual test durations overlap across six workers.

The largest time savings came from the retry path.

1. **Surface a terminal startup error immediately.** Two seam runs waited out the same bad WASM response. Their intervals overlapped and occupied **1m 50s** altogether. With the same Pocket enclosure journey, production assets and a local HTTP 403 for the same WASM URL, the old fixture reported failure in **61.34s** and the updated fixture in **1.65s**. Both commands exited unsuccessfully. The new diagnostic names the engine and includes its compile error. Healthy engines still have the existing startup allowance.
2. **Verify the scoped fix in the project checkout.** Running verification from a temporary source copy with linked dependencies consumed **53s** and failed lint there. The same staged blend revision verified in **6s** in the project directory. Keep other edits out of that checkout until a failing gate has resumed. Resuming from the checkpoint preserved the 137 passing cases.
3. **Include the neighbouring gesture when a dialog changes its footprint.** The new blend journey passed, but the taller selection popover covered the starting point of a box drag. Run the blend journey and the model marquee case together before precommit when changing that popover. In this run the failure surfaced 3m 06s into the gate, and the repaired marquee case took 7.5s on its own. This moves feedback earlier. The total commit-time saving depends on where the suite stops and how many cases resume.

## Layout

For PCB import, part selection and fit-check controls, use
`e2e/fixtures/wristle-fit-subset.step`. Its ten solids come from the KiCad
assembly and include the board, two instances of a resistor, the side switch
and part of the radio module. These preserve the case and lid collisions.
The enclosure export journey uses the full `wristle.step` to check every one
of the 152 placed solids against the finished case and lid.

```
e2e/
  support/
    app.ts        fixture, resetExample(), volume/bounds readers, error collector
    sketch.ts     sketch-canvas gestures (millimetres -> screen via the SVG CTM)
    model.ts      viewport picking, hover scans, edge selection, camera settle
    workflow.ts   timeline/insert/support flows shared by feature tests
    fixtures.ts   documents built in the test process and opened through the UI
  example.spec.ts      the example document, region selection, timeline basics
  support.spec.ts      face/plane/datum sketches, projections, support loss
  blends.spec.ts       fillet/chamfer create, edit, fail, recover
  multiple-bodies.spec.ts    independent previews, target recovery, per-body picking and STEP solids
  independent-outputs.spec.ts    profile edits, named outputs, visibility and downstream Move
  split-body.spec.ts     signed halves, downstream references, failed splits and explicit repair
  model-picking.spec.ts filters, Select Other, box/lasso, shared-face-pair edges, cube and projection changes during a feature preview
  measure.spec.ts      body/face/edge/two-target measurements, selection readouts, plate thickness and two-hole spacing
  modes.spec.ts        Enter/Escape exits, leave-as-cancel, editor reversion
  extrude.spec.ts      extrude create/edit/cancel, symmetric, through-all
  shell.spec.ts        face multi-selection, box/lasso faces, shell create/edit/fail
  sketch.spec.ts       sketch tools, constraints, dimensions, region gestures
  sketch-layout.spec.ts mirrored arc profile, pattern pitch marks, closed-loop offset, undo/redo, round trip and downstream extrude/cut volumes
  variants.spec.ts     collinear, rectangle/circle/arc create variants
  selection.spec.ts    profile→extrude, marquee+delete, mixed dimensions, face actions
  documents.spec.ts    autosave, files, download/open, export page + STL/STEP, boot from a saved doc
```

The `app` fixture resets the shared page automatically, loads the requested
example once, and waits for its mesh. A raw browser-context test pays only for
its own page. Use `test.use({ startingExample: "locating-plate" })` for a whole
spec. For a single case, declare a test with its starting state.

```ts
const roomTest = testWithExample("listening-room");
roomTest("moves the lamp", async ({ app }) => { /* exercise the chip */ });
```

Use `testWithExample(null)` when the test supplies a file or exercises the
example menu itself. For a drawing journey that starts with an empty XY sketch,
request `{ emptySketch: page }`. This fixture opens File → New file on the warm
page and starts in the sketch editor. For Extrude and Revolve, `applyFeaturePreview(page, id)`
waits for the current preview to succeed before clicking Apply. A terminal
preview error reports the dialog and diagnostic immediately.

## Rules that keep a change cheap

1. **The example's dimensions live in one place.**
   `src/core/doc/exampleMetrics.ts` exports `EXAMPLE_PLATE`,
   `examplePlateVolume()`, `exampleSolidPlateVolume()`, `exampleBounds()` and
   `exampleVerticalEdgeMidpoints()`. The document, the sketch demo and the tests
   import them. Do not paste `60 * 40 * 12 - Math.PI * 8 * 8 * 12` into a test:
   resizing the example should be one edit, not thirty.
2. **Never assert a screen coordinate as a golden.** Derive it: `sketchPoint()`
   maps sketch millimetres through the SVG's screen CTM, `scanVisibleEdges()`
   finds hoverable model edges in one browser round trip. Pixel picks may only
   be used as *inputs* after being derived, never as expected values.
3. **Assert on authoritative state readouts.** The selection popover publishes
   `data-edge-refs` (faces: `data-face-refs`); the health readout publishes
   `data-bodies`/`data-shells`/`data-valid`; the stage publishes `data-picked-face`,
   `data-hover-kind`,
   `data-hover-edge-length`,
   `data-hover-edge-ref`, `data-camera`, `data-camera-up`,
   `data-sketch-frame`, `data-extrude-handle*`, `data-revolve-end` and
   `data-axis-hover`; the mesh publishes bounds/volume/faces.
   A test that clicks a pixel and then guesses what got selected is a future
   flake. Click, read the readout, compare the stable ref.
4. **A still camera is a precondition.** `fitView()` and every orbit in a test
   must be followed by `waitForCameraSettled()`. Orbit damping moves the camera
   for several frames; a screen-space scan taken mid-drift can miss an edge on
   one row and hit it on another. Picking itself always refreshes the camera
   matrix, so a still camera is only needed for scans. `clickSketch()` in a
   model draft projects the local sketch point with those camera/frame datasets
   (and arms the profile row when needed), so it waits for the camera too;
   `dragSketch()` uses the projected four-corner screen box for a model box.
5. **Prefer extending a journey that already reaches the right state.** For
   example, the joining-extrude test can check the default operation while its
   dialog is open, before it applies the feature. Put the assertion at the first
   point the result is observable. Use a named `test.step` for a short follow-on
   action so a failure identifies the gesture that broke. Start a separate case
   when it needs a different setup, a reset mid-journey, or independent diagnosis.
   The invalid-radius fillet test shares the creation helper and stays independently
   runnable because it exercises recovery from a kernel failure.
6. **Interaction tests prove wiring, not maths.** If an assertion is about a
   volume, a bound, a face count or a solve outcome, the number belongs in a
   `core` test where it runs in milliseconds. The e2e test then checks that the
   UI shows that result (with `toBeCloseTo(..., -1)` tolerance where meshing
   sampling matters).
7. **The shared page is a fixture, not a dumping ground.** One worker-scoped
   page per worker keeps the WASM warm. Do not add `page.goto()` per test; a
   test that must boot from a saved document uses its own context and starts with its saved data.
8. **Test ids are part of the UI contract.** Popovers, tools, filters and
   readouts expose a `data-testid` (and, where useful, data attributes). Prefer
   them over CSS classes and text, which are visual decisions.

## Coverage map and deliberate overlap

The November 2026 audit consolidated four browser cases. A face-supported boss
journey checks initial volume, bounds and rebuild status, then edits the support
and checks the downstream result. The joining-extrude journey checks the default
operation before creating the feature. Finishing an idle sketch with Enter is
covered by the selection-to-model journey, including the resulting history cursor.
The projection picker checks Cancel and an empty-stage click as named steps on
the same sketch, checking its projections after each dismissal.

Keep tests independent when they exercise different recovery paths or different
kernel inputs. In particular:

- The example-registry unit tests check document structure and serialization.
  The example-menu browser cases build the B-rep and check its health.
- Through-hole and blind-hole offsets exercise different axial extents and caps.
  A two-target Measure-mode test and ordinary Shift-selection also exercise
  separate input routes.
- `the example's suppressed fillet/chamfer` (role remap on the authored
  document) vs `creates a fillet on four vertical edges` / `creates a chamfer`
  (creating a step from the UI).
- `flips a face sketch support and keeps that side stable` (side stability under
  a body edit) vs `keeps a face sketch attached when its source body changes`
  (downstream boss follows the face and its projections survive).
- `creates an offset datum plane and sketches on it` (support selected from the
  popover's datum list) vs `picks a datum plane and starts a sketch on it` (the
  datum is ray-picked in 3D).
- `box-selects profile regions` vs `lasso-selects profile regions` (window vs
  crossing rules).

If you think a test is redundant, check this list first, then delete the weaker
one only if the remaining test still fails when the behaviour breaks (revert the
fix locally and run it).

## When a fixture change ripples

If changing the example geometry touches more than the example's own files, the
suite is leaking a literal. Find it with:

```bash
rg '60 \* 40|Math\.PI \* 8|"-30,-20|data-count", "7"' e2e src
```

Every hit is either a shared constant that should move to `exampleMetrics.ts`
or a coordinate that should be derived by a helper. Fix the leak, not the
individual assertions.

## Populated PCB import benchmark

Run `npm run profile:wristle` outside the test suite. It builds the production app and opens the Wristle enclosure from the example menu, then reloads the same saved document. Each board size gets a fresh Chromium process. The smaller trial substitutes only the STEP source. Both trials build the enclosure through the lid recess and check the number of imported solids.

Three fresh-browser trials per fixture on 4 December 2026 gave these medians before display caching. Times are milliseconds. Buffer bytes count transferred geometry arrays. Pick groups and other structured-cloned metadata also travel in the message.

| Solids | Path | Complete view | Faces | Edges | Pick data | Bounds and health | Delivery | Buffer bytes |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | Example | 1,517 | 258 | 2 | 318 | 91 | 2 | 1,450,536 |
| 10 | Reload | 1,951 | 271 | 2 | 320 | 92 | 2 | 1,450,536 |
| 152 | Example | 5,063 | 698 | 9 | 1,898 | 540 | 16 | 5,172,168 |
| 152 | Reload | 5,686 | 724 | 9 | 1,918 | 555 | 17 | 5,172,168 |

The clock starts at the example click or navigation start. Worker timers separate face tessellation, wireframe generation and packing, topology references and pick groups, and exact health and bounds. Delivery runs from just before posting to the page’s message listener. Presentation ends one animation frame after the completed view reaches the DOM. Total time also includes STEP import, enclosure construction and app startup. Peak RSS sums Chromium processes every 250 ms on systems with `ps` and can double-count shared pages. Storage uses Chromium’s IndexedDB usage estimate for the origin.

### Saved assembly display cache

The benchmark now compares an empty origin, a reload of the saved document and a reload after deleting only the display database. Each row is the median of three trials. Sizes are origin-wide after the build, including the saved document and repopulated cache.

| PCB solids | Path | Complete view (ms) | Drawing to receipt (ms) | Reused solids | Peak browser RSS (MiB) | IndexedDB (KiB) |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 10 | Example | 1,487 | 675 | 0 | 993 | 784 |
| 10 | Saved reload | 1,303 | 62 | 10 | 995 | 784 |
| 10 | Evicted reload | 1,953 | 689 | 0 | 1,081 | 788 |
| 152 | Example | 5,184 | 3,144 | 0 | 1,152 | 3,048 |
| 152 | Saved reload | 2,414 | 76 | 152 | 1,240 | 3,048 |
| 152 | Evicted reload | 5,426 | 3,108 | 0 | 1,259 | 3,048 |

Measured on 4 December 2026. Before caching, IndexedDB used 268 KiB and 948 KiB for the two fixtures. The full assembly saved about three seconds per reload for 2,100 KiB of extra storage. The worker keeps one assembly’s display data and rebuilds exact solids from the embedded STEP on every fresh open. Its key includes the STEP digest, selected occurrences, feature identity, meshing tolerance, library versions and cache format. Edited or moved bodies are drawn from their new solids.

After the timed opens, the benchmark resolves a face from the display pick groups through exact measurement, compares the source colours and runs Check Fit against the case and lid. A translated occurrence must move 5 mm while its unchanged neighbours still hit the cache.

### Per-step rebuild timings

Click the elapsed time in the model status line to see each step’s history evaluation and solid build. The benchmark reads this same table on cold open and after changing Switch surround from 2.28 to 2.38 mm. Each cell below is the median worker time from three Chromium runs on 5 December 2026. A hit reused the exact solid in all three trials. The full browser suite was running concurrently.

| Solid step | 10 solids, cold | 10 solids, edit | 152 solids, cold | 152 solids, edit |
| --- | ---: | ---: | ---: | ---: |
| Populated Wristle PCB | 187.8 ms | hit | 800.5 ms | hit |
| Switch surround | 10.7 ms | hit | 10.2 ms | hit |
| Fit SW1 housing | 73.2 ms | 48.9 ms | 76.0 ms | 63.2 ms |
| U4 lid recess | 4.4 ms | 2.2 ms | 4.3 ms | 2.8 ms |

The edit column captures the full rebuild after Apply. The live preview has already built the modified switch surround, so this pass can reuse it. Tessellation, transfer and presentation are measured separately in the complete-view benchmark above.
