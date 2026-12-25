# City peak card — how to use it

A small dark card (184 × 213 px at source size) that summarises one scorecard dimension over a run of years: best year and value, worst year and value, the range between them, and a one-line recommended action. On hover, focus or tap an analysis panel slides up with a sentence about the range and a status. It ports five near-identical Power BI measures; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it for the five dimensions of the source scorecard — livability, housing affordability, transit, emissions, green space — when you have one value per year for one city, typically as a row of five cards.

Do not use it when
- your metric is not one of those five: the heading, icon, units, action sentences, analysis sentences and status phrases all come from a frozen per-dimension table and cannot be set through the input (see [Hard-wired copy](#hard-wired-copy)). For other metrics use the domain-neutral kit in `components/kit/` (built separately; not part of this folder);
- you need the city name on the card: it is not printed;
- readers need comfortable text: the card uses 7–10 px type at every size.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-peak-card/city-peak-card.css` | All layout and colour; scoped under `.cpk`. No font file (Segoe UI, else the browser's sans-serif). |
| `components/fidelity/city-peak-card/city-peak-card.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

The page below is [`usage-example.html`](./usage-example.html); it works when `city-peak-card/`, `city-shared/` and `peaches-kpi-row/` under `components/fidelity/` are served from the same site.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City peak card - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-peak-card.css">
<style>
  body { margin: 16px; background: #F3F5F8; }
  #card { width: 184px; height: 213px; } /* the card fills its host; 184 x 213 is the source size */
</style>
</head>
<body>
<div id="card"></div>
<script type="module">
import { mountPeakCard } from './city-peak-card.mjs';

// Fictional: transit score of Port Maren, a port served by the Harbourline Ferry Network.
const input = {
  dimension: 'transit',
  city: 'Port Maren',
  currentYear: 2025,
  series: [
    { year: 2016, value: 63.1 }, { year: 2017, value: 65.8 }, { year: 2018, value: 66.4 }, { year: 2019, value: 68.9 },
    { year: 2020, value: 61.2 }, { year: 2021, value: 64.7 }, { year: 2022, value: 69.5 }, { year: 2023, value: 72.8 },
    { year: 2024, value: 74.6 }, { year: 2025, value: 70.2 },
  ],
};

const view = mountPeakCard(document.querySelector('#card'), input);
// view.update(nextInput) re-renders; view.destroy() removes the listeners and the markup.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Transit`, `2024: 74.6`, `2020: 61.2`, `13.4`, `Urgent: modernize infrastructure, add routes, improve reliability.`, `Peaked in 2024 at 74.6 pts . The 13.4 pt swing reflects changes in network coverage and reliability.`, `Network degradation`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the first demo fixture, `BASE_PEAK_CARDS[0]` from [`fixtures.mjs`](./fixtures.mjs) (livability of the fictional city Larkhaven, 2015–2024).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `DIMENSIONS` | constant (object) | – | Per-measure differences, copied from the five DAX files. |
| `computePeakCardModel` | `computePeakCardModel(input)` | 1 | Mirror of the measure VARs. |
| `renderPeakCard` | `renderPeakCard(input, { idPrefix } = {})` | 1 | Returns escaped HTML; an empty string when no city is selected (source: BLANK()). |
| `mountPeakCard` | `mountPeakCard(target, input, options = {})` | 2 | Mount into a DOM element. |
<!-- usage:end api -->

- **`renderPeakCard(input, { idPrefix })`** returns one `<article class="cpk" data-dimension="…">` as a string, or `''` when `city` is null. Without the `city` member it throws. `idPrefix` (optional) is the stem of the ids that link the card to its heading and analysis; default `cpk-<n>` from a counter that grows with every call. It must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters); anything else throws `TypeError`.
- **`mountPeakCard(target, input, options)`** renders into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. `update` takes a complete input. `destroy` removes the listeners (one of them on `document`, for Esc) and empties `target`: call it when you remove the card. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computePeakCardModel(input)`** returns the values keyed by the source DAX variable names (`PeakYear`, `PeakValue`, `LowYear`, `Range`, `IsImproving`, `ActionPlan`, …) and the formatted strings (`peakText`, `lowText`, `rangeText`, `statusText`), plus `visible` and `warnings`: a list of sentences about input that is drawn as the source draws it but is probably not what you meant (no `currentYear` although the series ends in another year than 2024; no row for the year that is judged; a series that is not ten rows under the heading "10-Year Analysis"). It is empty for ordinary input and never printed on the card: read it in a test or log it.
- No events or callbacks.
- `DIMENSIONS` is the frozen per-dimension table (labels, thresholds, copy); `SOURCE` records the pin.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `dimension` | "livability" \| "affordability" \| "transit" \| "emissions" \| "greenSpace" | yes | – | Selects the icon, every label, the unit ("%" for greenSpace, none otherwise), the action and status copy, and the rule for "best": the highest value, except emissions where the lowest value is the peak. |
| `city` | string \| null | yes | – | Acts only as a switch: with a name the card renders, with null the function returns an empty string (the source measure returns BLANK when no city is selected). The name itself is never printed. Leaving the member out throws, and so does an empty or blank string. Limits: not blank. |
| `series` | array of object | yes | – | The dimension's value per year, any order, one row per year. Peak = best value, low = worst value; when several years tie, the latest year is named. RANGE = \|peak - low\|. The copy says "10-Year Analysis" for any number of rows (warnings names a series that is not ten rows). Limits: at least 1 items. |
| `series[].year` | integer | yes | – | Calendar year (any integer). Printed as "2024: 74.6". |
| `series[].value` | number | yes | – | Score for that year, printed with one decimal (rounded half away from zero). Scale is not checked; the copy says "pts" ("%" for greenSpace). |
| `currentYear` | integer | no | `2024` | Year compared with the peak to pick the action and status: "near peak" when its value is at least 95 % of the peak (emissions: at most 105 % of the best). If the series has no row for this year the value counts as 0, which reads as far below the peak (emissions: as on target). The default is the source's hard-coded 2024: pass it whenever your series ends in another year. computePeakCardModel(input).warnings says when the default does not fit the series or the year has no row. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object | `TypeError` | `input must be an object` |
| `dimension` missing | missing or not one of the five keys | `RangeError` | `dimension must be one of livability, affordability, transit, emissions, greenSpace` |
| `dimension` = `"safety"` | unknown dimension | `RangeError` | `dimension must be one of livability, affordability, transit, emissions, greenSpace` |
| `city` missing | member left out (null is the way to say "no city selected") | `TypeError` | `city is required: pass the name, or null when no city is selected (the card then renders nothing)` |
| `city` = `""` | empty or blank string (null is accepted) | `TypeError` | `city must be a non-empty string` |
| `series` missing | missing or not an array (checked even when city is null) | `TypeError` | `series must be an array` |
| `series` = `[]` | empty series | `RangeError` | `series must contain at least one year` |
| `series[0].year` missing | missing or not an integer | `TypeError` | `series[0].year must be an integer year` |
| `series[0].value` missing | missing or not a finite number | `TypeError` | `series[0].value must be a finite number` |
| `series` = `[{"year": 2020, "value": 61.2}, {"year": 2020, "value": 6…` | two rows for the same year (a rule JSON Schema cannot express) | `RangeError` | `series has two rows for 2020` |
| `currentYear` = `"2025"` | not an integer (a string, a fraction, null) | `TypeError` | `currentYear must be an integer year` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `city` = `null` | Nothing is rendered: the function returns an empty string and mount leaves the host empty. This is the only way to get an empty card. |
| `currentYear` missing | 2024 is compared with the peak instead of the last year; here that flips the status. Nothing on the card says so; computePeakCardModel(input).warnings does. |
| `currentYear` = `2030` | No row for that year: the value counts as 0, so the card reports a decline (also reported in warnings). |
| `series` = `[{"year": 2025, "value": 70.2}]` | One row: peak and low are the same year and RANGE is 0.0. |
<!-- usage:end fallbacks -->

Not validated: the scale of the values (negative numbers and values above 100 print as they are), gaps between years.

## Hard-wired copy

Chosen by `dimension`, never by the input. Angle brackets mark inserted values.

<!-- usage:begin hard-wired -->
- `Livability / Affordability / Transit / Emissions / Green Space (card heading, chosen by dimension)`
- `⭐ Peak, ▼ Low (emissions: ⭐ Best (Low), ▼ Worst (High))`
- `RANGE`
- `Action, followed by one of two fixed sentences per dimension, e.g. Expand coverage & increase peak frequency. / Urgent: modernize infrastructure, add routes, improve reliability.`
- `10-Year Analysis (whatever the length of the series)`
- `Peaked in <year> at <value> pts. (emissions: Lowest emissions in <year> at <value> pts.; greenSpace: <value>%)`
- `The <range> pt range indicates significant volatility|stability over the decade. (and the four other per-dimension range sentences)`
- `Status: / Trend: followed by one of two fixed phrases per dimension, e.g. Strong network / Network degradation`
- `pts, pt, % (units)`
<!-- usage:end hard-wired -->

The exact strings are the `DIMENSIONS` export. The thresholds are fixed too: "near peak" is within 5 % of the best value, and the range wording switches at 3 (livability), 5 (affordability, green space) and 10 (emissions) points.

## Theming

`--cpk-bg`, `--cpk-accent` and `--cpk-font` are **declared on `.cpk` itself**: a value set on `:root` or a wrapper is ignored (measured). Override them with a rule on `.cpk`. `--cpk-min-height` is only read, so it can be set on any ancestor.

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--cpk-bg` | `#0A1628` | `.cpk` | Card background and the background of the slide-up analysis. |
| `--cpk-accent` | `#4A9B9B` | `.cpk` | Icon stroke, tint (12 %), left rule and title of the Action block, focus outline. In a browser without color-mix() the tint stays the source teal. |
| `--cpk-font` | `Segoe UI, sans-serif` | `.cpk` | Font stack. The default has no generic system-ui step: off Windows it falls back to the browser's sans-serif. |
| `--cpk-min-height` | `213px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Minimum card height; keeps the slide-up working in an auto-height host. Lower it only if the host has a fixed height. |
<!-- usage:end css-vars -->

All text colours (`#FFFFFF`, `#C5D3E0`, `#8BA3B8`, `#7D92A8`, `#B8C9D9`) are literals for a dark card; a light `--cpk-bg` makes them unreadable. Matching token file: [`design-systems/city.css`](../design-systems/city.css) — `--cpk-bg` = `--city-nav-bg`, `--cpk-accent` = `--city-positive`, `--cpk-font` ≈ `--city-font`. The card does not read `--city-*` itself.

## Sizing and responsive behaviour

- The card is `width: 100%; height: 100%` of its host with a minimum height of 213 px. Give the host a size (184 × 213 px in the source). In an auto-height host the card is 213 px tall.
- Nothing scales: type stays at 7–18 px whatever the size. A wider host only adds empty space to the right; a taller one adds space below the Action block.
- `.cpk` is a size container. Below 150 px wide the peak value drops from 18 to 15 px and long strings may break anywhere. There are no other breakpoints.

## Interaction and accessibility

What you can rely on:
- The card is an `<article tabindex="0">` named by its heading and described by the analysis text.
- The analysis slides up on hover, on `:focus-visible` (2 px inset outline) and, after `mountPeakCard`, on touch or pen tap. Esc dismisses it however it was opened (hover, focus or tap) until the pointer leaves or focus moves.
- `prefers-reduced-motion: reduce` removes the 0.4 s slide. `forced-colors: active` adds a border and system colours.

Known gaps:
- Tap and Esc need `mountPeakCard`; string output alone has hover and focus only.
- While the analysis is shown the figures are hidden (it replaces the whole card).
- The card has `cursor: pointer` although a click does nothing.
- Text is 7–10 px. ⭐ and ▼ are emoji characters inside the labels and are read aloud by screen readers.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderPeakCard` and `computePeakCardModel` need no DOM. Pass `idPrefix` for stable ids. `mountPeakCard` re-renders; it does not attach to existing markup. Input values are escaped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- The panel title says "10-Year Analysis" and two sentences say "over the decade" for any series length (source copy).
- `currentYear` defaults to 2024 (hard-coded in the source). A series ending in 2025 without `currentYear: 2025` is judged on its 2024 value; a series without that year is judged on 0. Both cases, and a series that is not ten rows, are named in `computePeakCardModel(input).warnings`; the card itself is drawn as before.
- For emissions "peak" means the lowest year, and the range sentence calls any range a "reduction" even when emissions rose.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
