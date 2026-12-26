# City trend sparkline — how to use it

A 76 × 22 px image for a table cell: a grey line of one city's overall score from a start year to the row's year, a faint blue area under it, a red dot on the lowest year and a blue dot on the highest. The line draws itself in over 1.2 s. It ports one Power BI measure that returns an SVG data URI; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it as the last column of a year-by-year table of the source scorecard, where every row shows the trend up to that row's year.

Do not use it when
- you have one series to plot: this component does not take a series, it takes the five scorecard dimensions and computes a fixed composite from them (see [Hard-wired copy](#hard-wired-copy)). For a plain sparkline use the domain-neutral kit in `components/kit/` (built separately; not part of this folder) or the generic `createSparkline(values, label)` in `components/src/components.mjs`;
- readers need values: there is no axis, no tooltip, and the vertical scale is stretched between the lowest and highest score of the drawn period, so a flat and a volatile city look alike;
- the image must follow your theme: colours are drawn inside the SVG.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-trend-sparkline/city-trend-sparkline.css` | Sizes the `<img class="cts">` and shields it from host CSS. Optional: the markup also carries `width="76" height="22"`. |
| `components/fidelity/city-trend-sparkline/city-trend-sparkline.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

No font file (the drawing has no text).

The page below is [`usage-example.html`](./usage-example.html): one sparkline at twice the source size.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City trend sparkline - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-trend-sparkline.css">
<style>
  body { margin: 16px; font: 12px system-ui, sans-serif; }
  #spark { --cts-width: 152px; --cts-height: 44px; } /* twice the source size; the drawing is vector */
</style>
</head>
<body>
<p>Port Maren, overall score 2018–2024</p>
<div id="spark"></div>
<script type="module">
import { mountSparkline } from './city-trend-sparkline.mjs';

// Fictional: five yearly scores of Port Maren, a port served by the Harbourline Ferry Network.
const input = {
  city: 'Port Maren',
  year: 2024,
  startYear: 2018,
  series: {
    livability: [{ year: 2018, value: 57.2 }, { year: 2019, value: 58.9 }, { year: 2020, value: 57.4 }, { year: 2021, value: 58.8 }, { year: 2022, value: 60.3 }, { year: 2023, value: 61.9 }, { year: 2024, value: 63.4 }],
    affordability: [{ year: 2018, value: 44.9 }, { year: 2019, value: 43.2 }, { year: 2020, value: 44 }, { year: 2021, value: 42.7 }, { year: 2022, value: 41.1 }, { year: 2023, value: 39.8 }, { year: 2024, value: 38.6 }],
    transit: [{ year: 2018, value: 66.4 }, { year: 2019, value: 68.9 }, { year: 2020, value: 61.2 }, { year: 2021, value: 64.7 }, { year: 2022, value: 69.5 }, { year: 2023, value: 72.8 }, { year: 2024, value: 74.6 }],
    emissions: [{ year: 2018, value: 55.1 }, { year: 2019, value: 53.8 }, { year: 2020, value: 49.6 }, { year: 2021, value: 51.3 }, { year: 2022, value: 50.2 }, { year: 2023, value: 48.7 }, { year: 2024, value: 46.9 }],
    greenSpace: [{ year: 2018, value: 22.8 }, { year: 2019, value: 23.6 }, { year: 2020, value: 24.1 }, { year: 2021, value: 24.9 }, { year: 2022, value: 25.4 }, { year: 2023, value: 26.8 }, { year: 2024, value: 27.5 }],
  },
};

const view = mountSparkline(document.querySelector('#spark'), input);
// view.update(nextInput) re-renders; view.destroy() removes the reduced-motion listener and the image.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Overall score 2018–2024: low in 2018, peak in 2024`.
<!-- usage:end renders -->

The `input` literal is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `SPARK_STATES.full` from [`fixtures.mjs`](./fixtures.mjs) (the fictional city Larkhaven, 2015–2024).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `computeSparklineModel` | `computeSparklineModel(input)` | 1 |  |
| `sparklineSvg` | `sparklineSvg(input, options = {})` | 1 | SVG_Raw of the measure. |
| `renderSparkline` | `renderSparkline(input, options)` | 2 | The measure's return value (encoded data URI, D1), or '' where the measure returns BLANK(). |
| `sparklineLabel` | `sparklineLabel(input)` | 1 |  |
| `renderSparklineImage` | `renderSparklineImage(input, options)` | 2 |  |
| `mountSparkline` | `mountSparkline(target, input, options = {})` | 2 | Mount an &lt;img&gt;; follows prefers-reduced-motion (no SMIL animation when reduced). |
| `sparklineSvgFromRows` | `sparklineSvgFromRows(rows, { gradId = 'gradBase', animate = true, bullets = true, dot = null, axis = null, colors = {} } = {})` | 1 | The sparkline of the measure for any series: the same VAR arithmetic (x = 5 + INT(74 * t), y = 4 + INT(16 * (value - min) / range), range 1 for a flat series) and the same elements, attributes and SMIL animations as sparklineSvg above and dimensionSparklineSvg (city-dimension-card). |
<!-- usage:end api -->

All functions take the same input object.

- **`renderSparklineImage(input, { animate })`** returns `<img class="cts" src="data:image/svg+xml;utf8,…" alt="…" width="76" height="22" decoding="sync">` as a string, or `''` when nothing is drawn (no city, or `year` before `startYear`). `animate` (default `true`) keeps the SMIL draw-in; `false` draws the final state.
- **`mountSparkline(target, input, options)`** puts the `<img>` into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. It turns the animation off when the user prefers reduced motion and re-renders when that preference changes; `options.animate` (boolean) overrides the preference. `destroy` removes that media-query listener. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeSparklineModel(input)`** returns `{ visible, rows: [{ year, score, x, y }], YMinValue, YMaxValue, LowYear, PeakYear, Points, … }` (or only `{ visible: false, … }`), and `warnings`: a list of sentences about input that is drawn as the source draws it but is probably not what you meant. It is empty for ordinary input and never part of the image: read it in a test or log it. Use `rows` when you want the composite scores themselves.
- `renderSparkline(input, options)` returns only the data URI; `sparklineSvg(input, options)` the SVG text; `sparklineLabel(input)` the text alternative. In all of them `options` may be left out or `null`.
- No events or callbacks. `SOURCE` records the pin.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `city` | string \| null | yes | – | With null nothing is drawn (the functions return an empty string). Leaving the member out throws, so that an empty cell is never an accident. The name is not shown; it only feeds the gradient id inside the SVG. An empty or blank string throws. Limits: not blank. |
| `year` | integer | yes | – | Last year drawn: the line runs from startYear to this year and the x axis spans exactly that period. A year before startYear draws nothing. A year beyond the data squeezes the line into the left part of the image. |
| `startYear` | integer | no | `2015` | First year of the x axis (hard-coded to 2015 in the source). Pass it whenever your data starts in another year, otherwise the line starts part-way across the image. The text alternative names the years that have data, and computeSparklineModel(input).warnings says when the data starts after startYear. |
| `series` | object | yes | – | The five dimension series. Overall score per year = (livability + affordability + transit + (100 - emissions) + greenSpace) / 5; the formula is fixed. A year that one series lacks counts as 0 for that series, as a blank does in the source (a missing emissions year therefore gets the full 100 for emissions, the best possible value). The image shows no sign of it; computeSparklineModel(input).warnings names the series and the years. All five are validated even when nothing is drawn. |
| `series.livability` | array of object | yes | – | Livability score per year (0-100 in the source). Limits: at least 1 items. |
| `series.livability[].year` | integer | yes | – | Calendar year; one row per year. |
| `series.livability[].value` | number | yes | – | Value for that year. Only the shape matters: the line is stretched between the lowest and highest overall score. |
| `series.affordability` | array of object | yes | – | Housing affordability index per year. Limits: at least 1 items. |
| `series.affordability[].year` | integer | yes | – | Calendar year; one row per year. |
| `series.affordability[].value` | number | yes | – | Value for that year. Only the shape matters: the line is stretched between the lowest and highest overall score. |
| `series.transit` | array of object | yes | – | Transit score per year. Limits: at least 1 items. |
| `series.transit[].year` | integer | yes | – | Calendar year; one row per year. |
| `series.transit[].value` | number | yes | – | Value for that year. Only the shape matters: the line is stretched between the lowest and highest overall score. |
| `series.emissions` | array of object | yes | – | Emissions index per year; enters the score inverted (100 - value). Limits: at least 1 items. |
| `series.emissions[].year` | integer | yes | – | Calendar year; one row per year. |
| `series.emissions[].value` | number | yes | – | Value for that year. Only the shape matters: the line is stretched between the lowest and highest overall score. |
| `series.greenSpace` | array of object | yes | – | Green space percentage per year. Limits: at least 1 items. |
| `series.greenSpace[].year` | integer | yes | – | Calendar year; one row per year. |
| `series.greenSpace[].value` | number | yes | – | Value for that year. Only the shape matters: the line is stretched between the lowest and highest overall score. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, an array) | `TypeError` | `input must be an object` |
| `city` missing | the member is missing or undefined (null is accepted) | `TypeError` | `city is required: pass the name, or null when no city is selected (nothing is then drawn)` |
| `city` = `" "` | empty or blank string (null is accepted) | `TypeError` | `city must be a non-empty string` |
| `year` missing | missing or not an integer | `TypeError` | `year must be an integer year` |
| `startYear` = `"2018"` | not an integer (a string, a fraction, null) | `TypeError` | `startYear must be an integer year` |
| `series` missing | missing: the first dimension is reported | `TypeError` | `series.livability must be an array` |
| `series.livability` missing | missing or not an array | `TypeError` | `series.livability must be an array` |
| `series.affordability` missing | missing or not an array | `TypeError` | `series.affordability must be an array` |
| `series.transit` missing | missing or not an array | `TypeError` | `series.transit must be an array` |
| `series.emissions` missing | missing or not an array | `TypeError` | `series.emissions must be an array` |
| `series.greenSpace` missing | missing or not an array | `TypeError` | `series.greenSpace must be an array` |
| `series.livability[0].year` missing | missing or not an integer (same for the other four series) | `TypeError` | `series.livability[0].year must be an integer year` |
| `series.livability[0].value` missing | missing or not a finite number | `TypeError` | `series.livability[0].value must be a finite number` |
| `series.affordability[0].year` missing | missing or not an integer | `TypeError` | `series.affordability[0].year must be an integer year` |
| `series.affordability[0].value` missing | missing or not a finite number | `TypeError` | `series.affordability[0].value must be a finite number` |
| `series.transit[0].year` missing | missing or not an integer | `TypeError` | `series.transit[0].year must be an integer year` |
| `series.transit[0].value` missing | missing or not a finite number | `TypeError` | `series.transit[0].value must be a finite number` |
| `series.emissions[0].year` missing | missing or not an integer | `TypeError` | `series.emissions[0].year must be an integer year` |
| `series.emissions[0].value` missing | missing or not a finite number | `TypeError` | `series.emissions[0].value must be a finite number` |
| `series.greenSpace[0].year` missing | missing or not an integer | `TypeError` | `series.greenSpace[0].year must be an integer year` |
| `series.greenSpace[0].value` missing | missing or not a finite number | `TypeError` | `series.greenSpace[0].value must be a finite number` |
| `series.transit` = `[{"year": 2020, "value": 61.2}, {"year": 2020, "value": 6…` | two rows for the same year (a rule JSON Schema cannot express) | `RangeError` | `series.transit has two rows for 2020` |
| `series` = `{"livability": [], "affordability": [], "transit": [], "e…` | no series has a year between startYear and year | `RangeError` | `series has no year in the sparkline range` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `city` = `null` | Nothing is drawn: an empty string, and mount leaves the host empty. |
| `year` = `2017` | Year before startYear: nothing is drawn (empty string). |
| `year` = `2018` | Year equal to startYear: a single point, no low/peak dots. |
| `startYear` missing | The axis starts in 2015 although the data starts in 2018: the line begins a third of the way across (as the source would draw it). The text alternative names the years that have data, and computeSparklineModel(input).warnings reports the gap. |
| `series.emissions[1]` missing | The 2019 row of one series is missing: it counts as 0 and the image is drawn all the same (here emissions 2019 then scores the full 100 and 2019 becomes the peak). computeSparklineModel(input).warnings names the series and the year. |
| `series.transit[0].value` = `640` | No range check: a value outside 0 to 100 is drawn as it is and flattens the rest of the line. computeSparklineModel(input).warnings names it. |
<!-- usage:end fallbacks -->

Also accepted: series of different lengths. The years drawn are the union of all five; where a series has no row the value counts as 0 (for emissions that is the best possible value: the year gets the full 100), and `computeSparklineModel(input).warnings` names the series and the years. The schema asks for at least one row per series; the code would accept an empty one and count it as 0 throughout.

## Hard-wired copy

Nothing is printed in the image. Fixed are the text alternative (English) and the composite:

<!-- usage:begin hard-wired -->
- `Overall score <startYear>–<year>: low in <year>, peak in <year> (text alternative)`
- `Overall score <year>: one year of data (text alternative)`
- `The score formula: (livability + affordability + transit + (100 - emissions) + greenSpace) / 5`
<!-- usage:end hard-wired -->

## Theming

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--cts-width` | `76px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Displayed width of the image. |
| `--cts-height` | `22px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Displayed height of the image. The drawing is 84 × 28: keep roughly 3:1 or it is stretched (object-fit: fill). |
<!-- usage:end css-vars -->

Neither property is declared in the stylesheet, so both can be set on any ancestor; the nearest one wins (measured). Colours are inside the SVG and cannot be themed: line `#B8B8B8`, area gradient from `#0066CC`, low dot `#C75B5B`, peak dot `#0066CC`, white dot outlines. They equal `--city-accent` and `--city-negative` of [`design-systems/city.css`](../design-systems/city.css), but there is no hook. For a themed line, draw your own from `computeSparklineModel(input).rows`.

## Sizing and responsive behaviour

- Vector drawing with `viewBox="0 0 84 28"`, displayed at 76 × 22 px (the source table's image size) with `object-fit: fill`. Any size works; keep about 3:1.
- It is a fixed-size image and does not respond to its container; `max-width: none` stops host rules such as `img { max-width: 100% }` from shrinking it.
- The background is transparent.
- Dots have a 3-unit radius: at the source size they overlap when low and peak are adjacent years.

## Interaction and accessibility

- No interaction, not focusable.
- `alt` names the period and the low and peak years ("Overall score 2018–2024: low in 2018, peak in 2024"); values are not in it — print them in the table.
- Motion: after `mountSparkline` the draw-in is skipped under `prefers-reduced-motion: reduce`. With the string functions it is **on by default** — pass `{ animate: false }` when you cannot check the preference (server rendering).
- The animation is SMIL inside an image: it runs once when the image is decoded and restarts whenever the `<img>` is re-created (every `update`).
- Under `forced-colors` the image keeps its own colours; the `#B8B8B8` line is 2.0:1 on white.
- Not run: screen readers, Firefox, Safari.

## Server-side and string rendering

Every function except `mountSparkline` is pure and needs no DOM. Use `renderSparklineImage(input, { animate: false })` on a server. The data URI is percent-encoded (about 1.9 kB per image with animation).

## Limits and deviations worth knowing

- The x axis is the calendar span `startYear … year`, not the data: with the default `startYear` of 2015 and data that starts later, the line starts part-way across (source arithmetic, kept). The text alternative names the years that have data, and `computeSparklineModel(input).warnings` reports the late start.
- The low dot marks the earliest year with the lowest score, the peak dot the latest year with the highest.
- A flat series is drawn along the bottom band.
- Y positions are rounded down to whole units of a 16-unit band (as the source does), so small differences disappear.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
