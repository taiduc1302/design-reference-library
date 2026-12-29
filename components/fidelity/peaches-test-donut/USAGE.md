# Peaches test donut — how to use it

A dark square tile (400 × 400 px at source size) with a ring of up to four translucent arcs and two lines of text in the hole: a small caption and a large figure. It ports a measure the author named a test and used on no report page; treat it as a reference drawing, not as a finished chart. Provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it as a quiet decorative share ring beside a figure that is explained elsewhere on the page, in the warm dark look of the Peaches report.

Do not use it when
- readers must compare the parts: the arcs have no labels, no legend and no values, and their contrast against the tile is about 1.6:1 (SOURCE.md N4). The values are only in the text alternative. For a readable donut use `components/kit/` (the charts kit);
- you have more than four parts, or a part of zero;
- the centre figure should follow the data: it is a text you pass in;
- the tile must sit on a light surface or in another palette: the colours are fixed in the drawing.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/peaches-test-donut/peaches-test-donut.css` | Size and background of the tile; scoped under `.wtd`. |
| `components/fidelity/fonts/fonts.css` | Optional. The drawing names the fonts Jost and Cormorant Garamond but does not load them; with this sheet (and its font files and licence texts) the two lines use them, without it the browser's default font. |
| `components/fidelity/peaches-test-donut/peaches-test-donut.mjs` | ES module. It imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve both folders. |

The page below is [`usage-example.html`](./usage-example.html); it works when `peaches-test-donut/`, `peaches-kpi-row/` and `fonts/` under `components/fidelity/` are served from the same site.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peaches test donut - usage example (fictional data)</title>
<link rel="stylesheet" href="../fonts/fonts.css"><!-- Jost and Cormorant Garamond, which the drawing names -->
<link rel="stylesheet" href="./peaches-test-donut.css">
<style>
  body { margin: 16px; background: #F5F5F4; }
  #donut { max-width: 400px; } /* the tile is a square, at most 400 px wide */
</style>
</head>
<body>
<div id="donut"></div>
<script type="module">
import { mountTestDonut } from './peaches-test-donut.mjs';

// Fictional: weekly sailings from three ports of the Harbourline Ferry Network.
const input = {
  segments: [
    { label: 'Port Maren', value: 412 },
    { label: 'Skerry Point', value: 268 },
    { label: 'Lantern Rock', value: 141 },
  ],
  label: 'SAILINGS',
  valueText: '821', // not computed: the sum, formatted by the caller
};

const view = mountTestDonut(document.querySelector('#donut'), input);
// view.update(nextInput) re-renders; view.destroy() empties the host.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `SAILINGS 821. Port Maren 50.2%, Skerry Point 32.6%, Lantern Rock 17.2%`, `SAILINGS`, `821`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `DONUT_BASE` from [`fixtures.mjs`](./fixtures.mjs), which reproduces the numbers written into the source measure.

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `DONUT` | constant (object) | – | Ring constants of the measure: radius 90, stroke 24, dash lengths on 565 units (2πr = 565.49, truncated by the author). |
| `SEGMENT_COLORS` | constant (array) | – | Arc colours in source order. |
| `apportion` | `apportion(values, total)` | 2 | Largest-remainder rounding of shares to whole units that sum to `total` (ties: earlier segment first). |
| `computeDonutModel` | `computeDonutModel(input)` | 1 |  |
| `donutSvg` | `donutSvg(input, options = {})` | 1 | The measure's &lt;svg&gt; element (same elements, attributes and indentation), plus a title for assistive technology. |
| `renderTestDonut` | `renderTestDonut(input, options = {})` | 1 | The measure's 400 x 400 tile (`.wtd`) with the donut. |
| `mountTestDonut` | `mountTestDonut(target, input, options = {})` | 2 |  |
<!-- usage:end api -->

- **`renderTestDonut(input, { idPrefix })`** returns `<figure class="wtd" data-status="test-draft">` with the SVG inside, as a string. `idPrefix` (optional) is the stem of the id of the SVG's `<title>`; default `wtd-<n>` from a counter that grows with every call. It must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters); anything else throws `TypeError`.
- **`mountTestDonut(target, input, options)`** renders into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. `update` takes a complete input; `destroy` empties `target`. It adds no listeners. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeDonutModel(input)`** returns `arcs[]` (`label`, `value`, `color`, `length`, `dasharray`, `dashoffset`), `label`, `valueText` and `total` (the sum of the values).
- **`donutSvg(input, { idPrefix })`** returns the `<svg>` element alone, with the same `idPrefix` rule and default as `renderTestDonut`.
- **`apportion(values, total)`** is the rounding behind the arcs: whole units that sum to `total`, largest remainder first.
- No events or callbacks; nothing reacts to the pointer or the keyboard.
- `DONUT` (ring geometry) and `SEGMENT_COLORS` (the four arc colours in order) are frozen constants; `SOURCE` records the pin and the status `TEST_DRAFT`.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `segments` | array of object | yes | – | The parts, drawn clockwise from 3 o'clock in the four source colours, in this order. Each arc is the part's share of the sum, rounded to whole units of a 565-unit ring (largest remainder, so the arcs always close the ring). No part is sorted, merged or labelled on the ring. Limits: at least 1 items, at most 4 items. |
| `segments[].label` | string | yes | – | Name of the part. Used only in the text alternative ("Port Maren 50.2%"); nothing on the ring shows it. Limits: not blank. |
| `segments[].value` | number | yes | – | Size of the part in any unit; only the ratio to the sum matters. The text alternative prints the share with one decimal. Limits: &gt; 0. |
| `label` | string \| null | no | `"SHARE"` | Small caption in the hole, printed as given (the source writes it in capitals). null or a missing member gives "SHARE". An empty string is accepted and leaves the line empty. |
| `valueText` | string | yes | – | The large text in the hole, printed as given. It is not computed from the segments: format it yourself ("821", "63.2%"). Ten characters ("12,345,678") fit the hole; see the sizing notes of the usage page. Limits: not blank. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object | `TypeError` | `input must be an object` |
| `segments` missing | missing, not an array, or empty | `RangeError` | `segments must contain 1-4 parts` |
| `segments` = `[{"label": "A", "value": 1}, {"label": "B", "value": 1}, …` | more than four parts (there are four colours) | `RangeError` | `segments must contain 1-4 parts` |
| `segments[0].label` missing | missing, not a string, empty or blank | `TypeError` | `segments[0].label must be a non-empty string` |
| `segments[0].value` missing | missing or not a number | `TypeError` | `segments[0].value must be a finite number` |
| `segments[1].value` = `0` | zero or negative | `RangeError` | `segments[1].value must be a positive number` |
| `segments[1].value` = `"268"` | a number written as a string | `TypeError` | `segments[1].value must be a finite number` |
| `segments` = `[{"label": "A", "value": 1e+308}, {"label": "B", "value":…` | values whose sum is not a finite number (a rule JSON Schema cannot express) | `RangeError` | `segments: the sum of the values is too large` |
| `label` = `5` | not a string | `TypeError` | `label must be a string` |
| `valueText` missing | missing, not a string, empty or blank | `TypeError` | `valueText must be a non-empty string` |
| `valueText` = `821` | a number instead of text | `TypeError` | `valueText must be a non-empty string` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `label` missing | The caption reads "SHARE". |
| `label` = `""` | An empty caption line; the text alternative starts with the figure. |
| `segments` = `[{"label": "All sailings", "value": 7}]` | One part: a closed ring in the first colour. |
| `segments[2].value` = `0.01` | A share below 0.09 % rounds to 0 units: the arc is not drawn, the text alternative says 0%. |
| `valueText` = `"1,234,567 sailings"` | Not shortened or scaled: the text is wider than the hole and runs over the ring. |
<!-- usage:end fallbacks -->

Not validated: the length of `label` and `valueText`, and whether `valueText` has anything to do with the segments.

## Hard-wired copy

<!-- usage:begin hard-wired -->
- `SHARE (caption when no label is given)`
- `<label> <valueText>. <part> <share>%, … (text alternative of the drawing)`
<!-- usage:end hard-wired -->

Both visible lines come from the input; only the default caption and the wording of the text alternative are fixed.

## Theming

<!-- usage:begin css-vars -->
The stylesheet declares and reads no custom properties.
<!-- usage:end css-vars -->

The tile colour `rgba(55,42,35,1)` is set twice: as the background of `.wtd` in the stylesheet and as the fill of the hole inside the drawing. A rule on `.wtd` changes the first only (measured), so a different tile colour leaves a dark disc in the middle. The arc colours (the `SEGMENT_COLORS` export), the text colours and the two font names are attributes of the SVG and are not read from any custom property. The component resets inherited text styles (measured for `letter-spacing`). Matching token file: [`design-systems/peaches.css`](../design-systems/peaches.css) — the first arc is `--peach-accent` at 35 % opacity, the second `--peach-accent-light` at 25 %, the third `--peach-accent-soft` at 20 %, the fourth `--peach-warning` at 20 %. The component does not read `--peach-*` itself.

## Sizing and responsive behaviour

- The tile is a square: `width: min(400px, 100%)` of its host, never wider than 400 px. The drawing takes 75 % of it and scales with it; the text scales too (11 and 24 units of a 300-unit drawing).
- There are no breakpoints. At 390 px viewport width the example shows the tile at the full width of its host.
- Text is neither wrapped nor shrunk. Measured in Chromium with the two fonts loaded, against the 130-unit hole: the figure `12,345,678` is 91 units wide, `1,234,567 sailings` 154 (it runs over the ring); the caption `SAILINGS PER WEEK` is 135 units wide and already touches the ring.

## Interaction and accessibility

What you can rely on:
- The SVG has `role="img"` and a `<title>` that reads the caption, the figure and each part with its share in per cent (one decimal).
- Nothing is focusable and nothing moves.
- `forced-colors: active` keeps the tile's own colours and adds an outline.

Known gaps:
- The arcs are told apart by faint colour alone (about 1.6:1 against the tile) and the caption is white at 30 % opacity (2.62:1, SOURCE.md N4).
- The shares in the text alternative are computed from the values; the visible figure is your text. They can contradict each other.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderTestDonut`, `donutSvg` and `computeDonutModel` need no DOM, and the string output is complete: there is no behaviour to attach. Pass `idPrefix` for stable ids. `mountTestDonut` re-renders; it does not attach to existing markup. Labels and texts are escaped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- The ring has 565 units while the true circumference is 565.49: a gap of half a unit stays at 3 o'clock (SOURCE.md N3).
- Arcs are whole units, so a part below about 0.09 % of the sum disappears and shares are drawn in steps of about 0.18 %.
- Colours follow the position in `segments`, not the label: reorder the list and the colours move.
- The source's own centre figure "63.2%" matches none of its arcs (SOURCE.md N2); the fixture keeps it.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-misc/`](../../../docs/evidence/vf-04-misc/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
