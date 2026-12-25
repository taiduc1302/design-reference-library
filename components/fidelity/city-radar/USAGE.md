# City radar — how to use it

A five-axis radar chart (inline SVG, 500 × 500 units): four grey rings at 25/50/75/100 %, a dashed outer pentagon, one blue data polygon with a soft glow, a dot and a rounded value at each corner, and a two-line label per axis. It ports one Power BI measure; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it to show the profile of **one** city across the five source dimensions on a common 0–100 scale.

Do not use it when
- your axes are not the five source dimensions or not five in number: axis labels, order and count are fixed (see [Hard-wired copy](#hard-wired-copy)). For other axes use the domain-neutral kit in `components/kit/` (built separately; not part of this folder);
- you want to compare two or more series: there is one polygon and no legend;
- values are not percentages of a common maximum: every value is printed with `%` and plotted against 100;
- readers must compare magnitudes precisely: a radar encodes them as distances on different angles. A sorted bar list reads more accurately.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-radar/city-radar.css` | Sizing, the gradient stop colours and the font; scoped under `.crd`. No font file (Segoe UI, else the system UI font). |
| `components/fidelity/city-radar/city-radar.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

The page below is [`usage-example.html`](./usage-example.html).

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City radar - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-radar.css">
<style>
  body { margin: 16px; }
  #radar { max-width: 515px; aspect-ratio: 515 / 508; } /* the chart fills its host; 515 x 508 is the source size */
</style>
</head>
<body>
<div id="radar"></div>
<script type="module">
import { mountRadar } from './city-radar.mjs';

// Fictional: 2024 scores of Port Maren, a port served by the Harbourline Ferry Network.
const input = {
  city: 'Port Maren',
  scores: { livability: 63.4, affordability: 38.6, transit: 74.6, emissions: 46.9, greenSpace: 27.5 },
};

const view = mountRadar(document.querySelector('#radar'), input);
// view.update(nextInput) re-renders; view.destroy() removes the reduced-motion listener and the markup.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Port Maren: performance by dimension — Transit Quality 75%, Livability Index 63%, Green Space % 28%, Housing Affordability 39%, Emissions Index 47%`, `75%`, `63%`, `28%`, `39%`, `47%`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `BASE_RADAR` from [`fixtures.mjs`](./fixtures.mjs) (the fictional city Larkhaven).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `RADAR_AXES` | constant (array) | – | Axis order and angles of the measure (degrees, SVG y down), with its label copy and anchors. |
| `computeRadarModel` | `computeRadarModel(input)` | 1 | Mirror of the measure VARs. |
| `renderRadar` | `renderRadar(input, { idPrefix, animate = true, fit } = {})` | 1 |  |
| `fitRadarLabels` | `fitRadarLabels(root)` | 1 | Squeeze every axis label that is wider than its room (`data-room` on its group) so that it stays inside the drawing. |
| `mountRadar` | `mountRadar(target, input, options = {})` | 2 | Mount into a host; follows prefers-reduced-motion (no SMIL entry animation when reduced) and keeps the axis labels inside the drawing. |
<!-- usage:end api -->

- **`renderRadar(input, { idPrefix, animate, fit })`** returns `<div class="crd"><div class="crd-box"><svg class="crd-svg" role="img" …>` as a string.
  - `idPrefix` (optional) is the stem of the ids of the title, the gradient and the glow filter; default `crd-<n>` from a counter that grows with every call. It must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters); anything else throws `TypeError`. Use a different one per chart on the page.
  - `animate` (default `true`) keeps the SMIL entry animation (polygon fades in over 0.8 s, dots grow one after another until 1.2 s); `false` draws the final state.
  - `fit` (default `'source'`): `'contain'` scales the chart to the smaller side of its host so that nothing is cut; see [Sizing and responsive behaviour](#sizing-and-responsive-behaviour). Any other value throws `RangeError`.
- **`mountRadar(target, input, options)`** renders into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. It turns the animation off when the user prefers reduced motion and re-renders when that preference changes; `options.animate` overrides the preference, `options.idPrefix` and `options.fit` are passed on. `destroy` removes the media-query listener and empties `target`. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeRadarModel(input)`** returns the geometry: `axes[]` (`key`, `score`, `dataX`, `dataY`, `labelX`, `labelY`, `valueText`, …), `rings[]`, `OuterPentagon`, `DataPolygon` (point strings) and the constants `CenterX`, `CenterY`, `MaxRadius`.
- No events or callbacks; no hover or tooltip.
- **`fitRadarLabels(root)`** squeezes every axis label that is wider than its room in the drawing and returns how many it changed; labels that fit are left alone. It needs a browser. `mountRadar` calls it after each render and once more when the page's fonts have loaded.
- `RADAR_AXES` (frozen: axis order, angle, labels) and `SOURCE`.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `city` | string \| null | no | – | Used only in the accessible name of the chart ("Port Maren: performance by dimension — …"). Missing, null, empty or blank: the name starts with "performance by dimension". Any other value that is not a string throws. |
| `scores` | object | yes | – | One value per axis, all five required. 0 is the centre, 100 the outer ring. Values are not clamped: above 100 the point is drawn outside the dashed pentagon (and may leave the image), below 0 it crosses the centre. Each value is printed next to its point as a whole number with a percent sign, whatever its unit. |
| `scores.transit` | number | yes | – | Top axis, labelled "Transit Quality". |
| `scores.livability` | number | yes | – | Upper right axis, labelled "Livability Index". |
| `scores.greenSpace` | number | yes | – | Lower right axis, labelled "Green Space %". |
| `scores.affordability` | number | yes | – | Lower left axis, labelled "Housing Affordability". |
| `scores.emissions` | number | yes | – | Upper left axis, labelled "Emissions Index". Drawn like the others: a high value reaches outward although lower emissions are better. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object | `TypeError` | `input must be an object` |
| `city` = `{"name": "Port Maren"}` | not a string and not null (an object, a number, a list) | `TypeError` | `city must be a string or null` |
| `scores` missing | missing or not an object | `TypeError` | `scores must be an object` |
| `scores.transit` missing | missing or not a finite number | `TypeError` | `scores.transit must be a finite number` |
| `scores.livability` missing | missing or not a finite number | `TypeError` | `scores.livability must be a finite number` |
| `scores.greenSpace` missing | missing or not a finite number | `TypeError` | `scores.greenSpace must be a finite number` |
| `scores.affordability` missing | missing or not a finite number | `TypeError` | `scores.affordability must be a finite number` |
| `scores.emissions` missing | missing or not a finite number | `TypeError` | `scores.emissions must be a finite number` |
| `scores.transit` = `"74.6"` | numeric string instead of a number | `TypeError` | `scores.transit must be a finite number` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `city` missing | The accessible name has no city prefix. |
| `city` = `"  "` | A blank name counts as no city. |
| `scores.transit` = `150` | Not clamped: the label reads 150% and the point lies outside the chart (y = -20 in the 500-unit drawing, so it is cut off). |
| `scores.greenSpace` = `0` | The point sits on the centre; its label reads 0%. |
<!-- usage:end fallbacks -->

## Hard-wired copy

<!-- usage:begin hard-wired -->
- `Transit Quality, Livability Index, Green Space %, Housing Affordability, Emissions Index (axis labels, in this clockwise order from the top)`
- `25%, 50%, 75%, 100% (ring labels)`
- `<value>% (a percent sign after every value)`
- `<city>: performance by dimension — <label> <value>%, … (accessible name)`
<!-- usage:end hard-wired -->

The labels are the frozen `RADAR_AXES` export; there is no label option.

## Theming

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--crd-min-height` | `240px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Minimum height of the chart block (keeps it visible in a host without height). A host shorter than this is overflowed. |
| `--crd-accent` | `#0066CC` (`var()` fallback) | not declared: set it on the root element or any ancestor | Outline and area of the data polygon, value dots and value labels. |
| `--crd-dot-ring` | `white` (`var()` fallback) | not declared: set it on the root element or any ancestor | Ring around each value dot. Set it to your background colour on a dark host. |
| `--crd-text` | `#1a1a1a` (`var()` fallback) | not declared: set it on the root element or any ancestor | First line of each axis label ("Transit"). |
| `--crd-muted` | `#999999` (`var()` fallback) | not declared: set it on the root element or any ancestor | Second line of each axis label and the ring labels. The 25, 50 and 75 % labels are lighter (#999999) than the rest (#666666) until you set it. |
| `--crd-grid` | `#e8e8e8` (`var()` fallback) | not declared: set it on the root element or any ancestor | Rings, spokes and the dashed outer pentagon. They are five greys (#e8e8e8 to #c0c0c0) until you set it; then all take the one colour. |
<!-- usage:end css-vars -->

None of the six is declared by the stylesheet: each is read with the source colour as its fallback, so you can set them on the chart, on a wrapper or on `:root` (measured). The colours are also SVG attributes in the markup (the look of the string without the stylesheet): blue `#0066CC` for the polygon outline, dots and values; greys `#e8e8e8`–`#c0c0c0` for rings, spokes and pentagon; `#1a1a1a` / `#666666` / `#999999` for text. Every coloured element has a class (`.crd-data`, `.crd-dot`, `.crd-value`, `.crd-name`, `.crd-sub`, `.crd-ring-1` … `.crd-ring-4`, `.crd-ring-label`, `.crd-spoke`, `.crd-outline`, `.crd-stop-a`, `.crd-stop-b`) for finer rules. The area under the polygon is the accent at 40 % to 10 % opacity. The matching token file is [`design-systems/city.css`](../design-systems/city.css): `--crd-accent` = `--city-accent`; the chart does not read `--city-*` itself.

## Sizing and responsive behaviour

Measured in Chromium:
- The chart is a square as wide as the host minus 20 px (10 px side padding): 495 px in the 515 px source container, 338 px in a 358 px host.
- The chart is centred in a box 95 % as high as the host and **clipped** to it, as in the source. A host that is wider than tall cuts the chart top and bottom (a 800 × 300 host shows the middle 285 px of a 780 px chart). Keep the host about square or taller than wide (the source container is 515 × 508, which clips 6 px top and bottom, empty margin), or pass the option `fit: 'contain'`: the chart is then scaled to the smaller side of the host and centred, and nothing is cut (measured: a 300 px chart in the 800 × 300 host).
- A host without a height grows to fit the chart. `--crd-min-height` (240 px) is a floor: a 200 × 200 host is overflowed by 40 px.
- `.crd` is a size container: in a shrink-to-fit host (`inline-block` without width) it collapses to 0 px wide.
- No breakpoints. Text is part of the SVG and scales with it: the 9 px axis sub-labels are about 6 px in a 358 px host.
- With Segoe UI the outer labels span x = 2 … 499 of the 500-unit drawing (measured): they just fit. In a wider font "Emissions" and "Livability" would be cut at the image edge (measured before the repair: 12 px in Verdana, 6 px in Tahoma). `mountRadar` therefore measures the labels after rendering and squeezes the ones that are too wide (`textLength`); with `renderRadar` alone call `fitRadarLabels(host)` in the browser after you insert the string, or keep a font as narrow as Segoe UI.

## Interaction and accessibility

- The SVG has `role="img"` and a `<title>` that lists every axis with its value; it is the accessible name. There is no data table: add one nearby if the values matter.
- Not focusable, no keyboard or pointer interaction.
- Motion: after `mountRadar` the entry animation is skipped under `prefers-reduced-motion: reduce`. With `renderRadar` alone it is **on by default**; pass `{ animate: false }` when you cannot check the preference.
- `forced-colors: active`: the chart keeps its own colours (`forced-color-adjust: none`) on the system background; on a dark system theme the grey rings and dark labels have low contrast.
- Value labels are `#0066CC` at 10 px (5.6:1 on white); ring labels `#999999` at 8 px are 2.85:1.
- Not run: screen readers, Firefox, Safari.

## Server-side and string rendering

`renderRadar` and `computeRadarModel` need no DOM. On a server pass both `idPrefix` (stable, unique) and `animate: false`. `mountRadar` re-renders; it does not attach to existing markup.

## Limits and deviations worth knowing

- Values are rounded to whole numbers for the labels (63.4 → `63%`); the polygon uses the exact value.
- Value labels have fixed offsets from their dots. Near the centre they overlap each other and the 25 % ring label.
- No clamping (as in the source): a score of 150 is drawn 90 units outside the ring and cut off by the image edge.
- Emissions points outward like the other axes, so a "large" polygon is not uniformly good.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
