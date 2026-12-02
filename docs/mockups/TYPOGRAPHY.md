# Typography

The app uses **Instrument Lettering** in day and night modes. Condensed names let the timeline carry longer feature names beside the drawings. Controls use a wider sans face and dimensions keep fixed-width digits.

Carbon print uses white paper and black ink by day, charcoal paper and chalk ink by night. Controls and labels are semibold. A 2 px rule separates the major workspace sections, and a 3 px ink rule caps the feature dialog. Timeline drawings use a heavier stroke and a 62% highlighter wash on the focused step. [Colour study](../../work/workspace-ink.html)

See the [specimen page](typography.html) for the nine roles at actual size.

## Families

| Token | Family | Use |
| --- | --- | --- |
| `--font-sans` | Helvetica Neue / system sans | Labels, controls and prose |
| `--font-heading` | DIN Condensed / Arial Narrow / Roboto Condensed | Names, titles, body names, file names |
| `--font-mono` | System mono | Measurements, data and compact metadata |

The app uses an installed DIN Condensed or Arial Narrow face when available. It bundles the bold Latin subset of Roboto Condensed (SIL Open Font License) for other systems.

## App roles

| Token | Family | Size | Weight | Leading | Tracking | Use |
| --- | --- | --- | --- | --- | --- | --- |
| `--type-display` | Condensed | 27 | 700 | `--leading-display` | `--tracking-display` | Panel, body, export and error titles |
| `--type-name` | Condensed | 21 | 700 | `--leading-name` | `--tracking-name` | File name, timeline step, body name |
| `--type-row` | Condensed | 17 | 700 | `--leading-row` | `--tracking-row` | Support rows and material names |
| `--type-prose` | Sans | 12 | 400 | `--leading-prose` | `--tracking-prose` | Notes, descriptions, error copy |
| `--type-control` | Sans | 11 | 600 | `--leading-control` | `--tracking-control` | Actions, tools, view controls |
| `--type-menu` | Sans | 14 | 500 | `--leading-menu` | normal | Document menu actions and file entries |
| `--type-value` | Mono | 11 | 400 | `--leading-value` | `--tracking-value` | Measurements and state values |
| `--type-label` | Sans | 11 | 600 | `--leading-label` | `--tracking-label` | Uppercase labels and section heads |
| `--type-micro` | Mono | 10 | 400 | `--leading-micro` | `--tracking-micro` | Step meta, timestamps, tiny notes |

Weights are limited to `--weight-regular` (400), `--weight-medium` (500),
`--weight-strong` (600) and `--weight-heading` (700).

## Editorial layer

The index is a design document, not an app surface. It gets three deliberate
exceptions:

| Token | Use |
| --- | --- |
| `--type-editorial-display` | Index headline, fluid `clamp(46px, 7.5vw, 86px)` |
| `--type-editorial-title` | Study titles, 28px |
| `--type-editorial-lede` | Index introduction, 15px |

These do not leak into the app. App screens use the nine roles above.

## Rules

1. **Every text element maps to a role.** If no role fits, add a deliberate
   token here instead of inventing a one-off size.
2. **No raw typography values outside the token block.** Component rules use
   `var(--type-*)`, `var(--font-*)`, `var(--weight-*)`, `var(--leading-*)` and
   `var(--tracking-*)`.
3. **Uppercase is a label treatment**, not a heading treatment.
4. **Numbers, measurements and state values are mono.**
5. **Names and titles use bold condensed lettering.** Labels, controls and prose use the sans family.
6. **Leading and tracking belong to the role**, not to individual components.
7. **The highlighter is colour, not type.** Typography stays ink; the marker is
   a state treatment.

## Audit

```bash
node docs/mockups/check-typography.mjs
```

The check:

- skips the central `/* typography tokens: start|end */` block;
- fails on any raw `font-family`, `font-size`, `font-weight`, `line-height` or
  `letter-spacing` outside it;
- fails if the token block has a family, role or weight that is not in the
  expected list;
- fails if a component references a typography token that is not defined;
- scans HTML inline styles for typography declarations.

Adding a family or role is therefore a deliberate change: update this document and
the expected list in `check-typography.mjs` together.
