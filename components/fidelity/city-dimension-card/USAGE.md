# City dimension card — how to use it

A white card (222 × 191 px at source size) for one scorecard dimension of one city: an icon, the value of the selected year, a caption and a small line of the years 2015–2024 with a dot on the selected year. On hover, focus or tap a blue "Quick Guide" slides up and explains the figure. It ports six near-identical Power BI measures (five dimensions and their mean, the "Overall Baseline"); provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it as a row of five or six cards for the dimensions of the source scorecard — livability, housing affordability, transit, emissions, green space — when you hold one value per year from 2015 to 2024 for one city.

Do not use it when
- your metric is not one of those: caption, icon, unit and the Quick Guide text come from a frozen table and cannot be set through the input (see [Hard-wired copy](#hard-wired-copy)). For other metrics use the domain-neutral kit in `components/kit/`;
- your history does not run from 2015 to 2024: the x axis is fixed to those years. For a history that ends earlier pass `yearLabels: 'data'`, otherwise the source's "2024" stands under the last point; later years are not drawn at all (see [Limits](#limits-and-deviations-worth-knowing));
- you need the city name on the card: it is not printed;
- readers need the exact yearly values: the line has no scale, no tooltip and no table.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-dimension-card/city-dimension-card.css` | All layout and colour; scoped under `.cdc`. No font file (the system UI font; the image asks for Segoe UI first). |
| `components/fidelity/city-dimension-card/city-dimension-card.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

The page below is [`usage-example.html`](./usage-example.html): six cards from one data set. It works when `city-dimension-card/`, `city-shared/` and `peaches-kpi-row/` under `components/fidelity/` are served from the same site.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City dimension card - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-dimension-card.css">
<style>
  body { margin: 16px; background: #F3F5F8; }
  .cards { display: flex; flex-wrap: wrap; gap: 12px; }
  /* 222 x 191 is the source size. The card is 24 px taller than its host: clip it as the report does. */
  .cards > div { width: 222px; height: 191px; overflow: hidden; border-radius: 10px; }
</style>
</head>
<body>
<div class="cards" id="cards"></div>
<script type="module">
import { mountDimensionCard } from './city-dimension-card.mjs';

// Fictional: ten years of Port Maren, a port served by the Harbourline Ferry Network. 2021 is selected.
const input = {
  dimension: 'emissions',
  city: 'Port Maren',
  year: 2021,
  series: {
    livability: [
      { year: 2015, value: 58.2 }, { year: 2016, value: 59.1 }, { year: 2017, value: 60.4 }, { year: 2018, value: 61.0 }, { year: 2019, value: 62.3 },
      { year: 2020, value: 60.8 }, { year: 2021, value: 61.9 }, { year: 2022, value: 62.6 }, { year: 2023, value: 63.0 }, { year: 2024, value: 63.4 },
    ],
    affordability: [
      { year: 2015, value: 44.1 }, { year: 2016, value: 43.2 }, { year: 2017, value: 42.5 }, { year: 2018, value: 41.9 }, { year: 2019, value: 41.0 },
      { year: 2020, value: 40.6 }, { year: 2021, value: 40.1 }, { year: 2022, value: 39.7 }, { year: 2023, value: 39.2 }, { year: 2024, value: 38.9 },
    ],
    transit: [
      { year: 2015, value: 62.3 }, { year: 2016, value: 63.1 }, { year: 2017, value: 65.8 }, { year: 2018, value: 66.4 }, { year: 2019, value: 68.9 },
      { year: 2020, value: 61.2 }, { year: 2021, value: 64.7 }, { year: 2022, value: 69.5 }, { year: 2023, value: 72.8 }, { year: 2024, value: 74.6 },
    ],
    emissions: [
      { year: 2015, value: 55.4 }, { year: 2016, value: 54.1 }, { year: 2017, value: 53.3 }, { year: 2018, value: 52.0 }, { year: 2019, value: 51.2 },
      { year: 2020, value: 46.9 }, { year: 2021, value: 49.5 }, { year: 2022, value: 48.8 }, { year: 2023, value: 48.1 }, { year: 2024, value: 47.2 },
    ],
    greenSpace: [
      { year: 2015, value: 24.0 }, { year: 2016, value: 24.3 }, { year: 2017, value: 24.9 }, { year: 2018, value: 25.2 }, { year: 2019, value: 25.8 },
      { year: 2020, value: 26.4 }, { year: 2021, value: 26.9 }, { year: 2022, value: 27.3 }, { year: 2023, value: 27.8 }, { year: 2024, value: 28.1 },
    ],
  },
};

// One card per dimension from the same data; "overall" is the mean of the five series.
const views = ['emissions', 'overall', 'livability', 'affordability', 'transit', 'greenSpace'].map((dimension) => {
  const host = document.querySelector('#cards').appendChild(document.createElement('div'));
  return mountDimensionCard(host, { ...input, dimension });
});
// views[0].update(nextInput) re-renders; views[0].destroy() removes the listeners and the markup.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `49.5`, `Avg Emissions Index`, `Avg Emissions Index 2015–2024, 2021 marked`, `Quick Guide`, `This index indicates air pollution and greenhouse gas emissions. Lower values indicate better air quality .`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the first demo fixture, `BASE_CARDS[0]` from [`fixtures.mjs`](./fixtures.mjs) (the Overall Baseline of the fictional city Larkhaven, 2024 selected).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `CARD_DIMENSIONS` | constant (object) | – | Per-measure strings, copied from the six DAX files. |
| `computeDimensionCardModel` | `computeDimensionCardModel(input)` | 1 |  |
| `dimensionSparklineSvg` | `dimensionSparklineSvg(input, options = {})` | 1 | SVG_Raw of the measures (`animate: false` draws the end state for reduced motion). |
| `renderDimensionCard` | `renderDimensionCard(input, options = {})` | 1 | Returns escaped HTML. |
| `mountDimensionCard` | `mountDimensionCard(target, input, options = {})` | 2 | Hover (as source), keyboard focus or touch tap reveal the Quick Guide; Esc dismisses; reduced motion → still sparkline. |
<!-- usage:end api -->

- **`renderDimensionCard(input, { idPrefix, animate })`** returns one `<article class="cdc" data-dimension="…">` as a string; the sparkline is an `<img>` whose source is an SVG data URI.
  - `idPrefix` (optional) is the stem of the ids that link the card to its value, caption and guide; default `cdc-<n>` from a counter that grows with every call. It must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters); anything else throws `TypeError`.
  - `animate` (default `true`) keeps the drawing animation inside the image (the line draws over 1.2 s, then area and dot fade in); `false` draws the final state.
- **`mountDimensionCard(target, input, options)`** renders into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. It adds the touch and Esc behaviour and turns the animation off when the user prefers reduced motion at the time of each render; `options.animate` overrides that, `options.idPrefix` is passed on. `update` takes a complete input. `destroy` removes the listeners (one of them on `document`, for Esc) and empties `target`. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeDimensionCardModel(input)`** returns the values keyed by the source DAX variable names (`YMinValue`, `YMaxValue`, `Points`, `LastX`, `MidX`, `GradID`, `HasYearFilter`, `SelectedYear`), the plotted `rows`, `labels` (the year labels), `dot` (`Diff`, `BulletColor`, `SelectedX`, `SelectedY`, and `visible`, false for a year outside the axis; null without a year), the formatted `valueText`, and `warnings`: a list of sentences about input that is drawn as the source draws it but is probably not meant (data that ends before 2024, a selected year outside the axis, a value outside 0 to 100). It is empty for ordinary input and never printed.
- **`dimensionSparklineSvg(input, { animate })`** returns the SVG text of the image on its own (viewBox 84 × 28).
- No events or callbacks.
- `CARD_DIMENSIONS` is the frozen per-dimension table (caption, unit, icon, guide text, colour rule); `SOURCE` records the pin.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `dimension` | "livability" \| "affordability" \| "transit" \| "emissions" \| "greenSpace" \| "overall" | yes | – | Selects the icon, the caption, the unit ("%" for greenSpace only), the Quick Guide text and the colour rule of the dot: blue when the value did not fall from the year before, except affordability and emissions, where blue means it did not rise. "overall" is the mean of the five series per year and needs all five. |
| `city` | string | yes | – | Required, but never printed: it only forms the id of the gradient inside the sparkline image (letters, digits, "_" and "." are kept). null, a missing member or a blank string throws; unlike the peak card, this card has no "no city" state. Limits: not blank. |
| `year` | integer \| null | no | `null` | Selected year. Its value is the headline and a dot marks it on the line. It must have a row in the series (for "overall": in all five). With null or without the member there is no dot and the headline is the mean of every row of the series. The dot compares with year - 1; a missing previous year counts as 0. A year outside 2015 to 2024 has no place on the axis: its value is printed, but no dot marks it. |
| `yearLabels` | "source" \| "data" | no | `"source"` | The label under the last point of the line. "source": the literal "2024" of the source, whatever year that point has. "data": the year of the last point; "2015" and "2020" stay at their places on the axis and are left out where they would touch it. For a history that runs to 2024 both draw the same. |
| `series` | object | yes | – | The yearly series, keyed by dimension. Give the one the card shows, or all five (which "overall" needs). At least one row must lie in 2015 to 2024: that window is fixed, and so are the labels 2015, 2020 and 2024 (see yearLabels for a history that ends earlier). Limits: at least 1 members. |
| `series.livability` | array of object | for `livability` and `overall` | – | Yearly values behind the "Avg Livability Score" card, any order, one row per year. Read only when `dimension` is "livability" or "overall"; otherwise it is ignored and not validated. Limits: at least 1 items. |
| `series.livability[].year` | integer | yes | – | Calendar year. Only 2015 to 2024 are drawn; other years still count for the headline when no year is selected. |
| `series.livability[].value` | number | yes | – | Value for that year. The headline prints it with one decimal (rounded half away from zero); greenSpace adds "%". Scale is not checked. |
| `series.affordability` | array of object | for `affordability` and `overall` | – | Yearly values behind the "Avg Housing Affordability" card, any order, one row per year. Read only when `dimension` is "affordability" or "overall"; otherwise it is ignored and not validated. Limits: at least 1 items. |
| `series.affordability[].year` | integer | yes | – | Calendar year. Only 2015 to 2024 are drawn; other years still count for the headline when no year is selected. |
| `series.affordability[].value` | number | yes | – | Value for that year. The headline prints it with one decimal (rounded half away from zero); greenSpace adds "%". Scale is not checked. |
| `series.transit` | array of object | for `transit` and `overall` | – | Yearly values behind the "Avg Transit Score" card, any order, one row per year. Read only when `dimension` is "transit" or "overall"; otherwise it is ignored and not validated. Limits: at least 1 items. |
| `series.transit[].year` | integer | yes | – | Calendar year. Only 2015 to 2024 are drawn; other years still count for the headline when no year is selected. |
| `series.transit[].value` | number | yes | – | Value for that year. The headline prints it with one decimal (rounded half away from zero); greenSpace adds "%". Scale is not checked. |
| `series.emissions` | array of object | for `emissions` and `overall` | – | Yearly values behind the "Avg Emissions Index" card, any order, one row per year. Read only when `dimension` is "emissions" or "overall"; otherwise it is ignored and not validated. Limits: at least 1 items. |
| `series.emissions[].year` | integer | yes | – | Calendar year. Only 2015 to 2024 are drawn; other years still count for the headline when no year is selected. |
| `series.emissions[].value` | number | yes | – | Value for that year. The headline prints it with one decimal (rounded half away from zero); greenSpace adds "%". Scale is not checked. |
| `series.greenSpace` | array of object | for `greenSpace` and `overall` | – | Yearly values behind the "Green Space %" card, any order, one row per year. Read only when `dimension` is "greenSpace" or "overall"; otherwise it is ignored and not validated. Limits: at least 1 items. |
| `series.greenSpace[].year` | integer | yes | – | Calendar year. Only 2015 to 2024 are drawn; other years still count for the headline when no year is selected. |
| `series.greenSpace[].value` | number | yes | – | Value for that year. The headline prints it with one decimal (rounded half away from zero); greenSpace adds "%". Scale is not checked. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, an array) | `TypeError` | `input must be an object` |
| `dimension` missing | missing or not one of the six keys | `RangeError` | `dimension must be one of livability, affordability, transit, emissions, greenSpace, overall` |
| `dimension` = `"safety"` | unknown dimension | `RangeError` | `dimension must be one of livability, affordability, transit, emissions, greenSpace, overall` |
| `city` missing | missing, null, not a string, empty or blank | `TypeError` | `city must be a non-empty string` |
| `city` = `""` | empty string | `TypeError` | `city must be a non-empty string` |
| `year` = `"2021"` | not an integer (a string, a fraction) | `TypeError` | `year must be an integer year` |
| `year` = `2031` | the series has no row for the selected year (a rule JSON Schema cannot express) | `RangeError` | `series has no row for 2031` |
| `yearLabels` = `"years"` | not one of the two words | `RangeError` | `yearLabels must be "source" or "data"` |
| `series` missing | series missing or not an object: the series of the dimension is reported | `TypeError` | `series.emissions must be an array` |
| `series.emissions` missing | the series of the card's own dimension is missing or not an array | `TypeError` | `series.emissions must be an array` |
| `series.livability` missing | "overall" needs all five series | `TypeError` | `series.livability must be an array` |
| `series.affordability` missing | "overall" needs all five series | `TypeError` | `series.affordability must be an array` |
| `series.transit` missing | "overall" needs all five series | `TypeError` | `series.transit must be an array` |
| `series.emissions` missing | "overall" needs all five series | `TypeError` | `series.emissions must be an array` |
| `series.greenSpace` missing | "overall" needs all five series | `TypeError` | `series.greenSpace must be an array` |
| `series.emissions` = `[]` | no row at all, or none between 2015 and 2024 | `RangeError` | `series has no year between 2015 and 2024` |
| `series.emissions` = `[{"year": 2025, "value": 46.1}, {"year": 2026, "value": 4…` | rows only outside 2015 to 2024 (a rule JSON Schema cannot express) | `RangeError` | `series has no year between 2015 and 2024` |
| `series.emissions` = `[{"year": 2021, "value": 49.5}, {"year": 2021, "value": 4…` | two rows for the same year (a rule JSON Schema cannot express) | `RangeError` | `series.emissions has two rows for 2021` |
| `series.livability[0].year` missing | missing or not an integer (checked for the series the card reads) | `TypeError` | `series.livability[0].year must be an integer year` |
| `series.livability[0].value` missing | missing or not a finite number (checked for the series the card reads) | `TypeError` | `series.livability[0].value must be a finite number` |
| `series.affordability[0].year` missing | missing or not an integer (checked for the series the card reads) | `TypeError` | `series.affordability[0].year must be an integer year` |
| `series.affordability[0].value` missing | missing or not a finite number (checked for the series the card reads) | `TypeError` | `series.affordability[0].value must be a finite number` |
| `series.transit[0].year` missing | missing or not an integer (checked for the series the card reads) | `TypeError` | `series.transit[0].year must be an integer year` |
| `series.transit[0].value` missing | missing or not a finite number (checked for the series the card reads) | `TypeError` | `series.transit[0].value must be a finite number` |
| `series.emissions[0].year` missing | missing or not an integer (checked for the series the card reads) | `TypeError` | `series.emissions[0].year must be an integer year` |
| `series.emissions[0].value` missing | missing or not a finite number (checked for the series the card reads) | `TypeError` | `series.emissions[0].value must be a finite number` |
| `series.greenSpace[0].year` missing | missing or not an integer (checked for the series the card reads) | `TypeError` | `series.greenSpace[0].year must be an integer year` |
| `series.greenSpace[0].value` missing | missing or not a finite number (checked for the series the card reads) | `TypeError` | `series.greenSpace[0].value must be a finite number` |
<!-- usage:end throws -->

Rows that name a series other than `emissions` were tried on the first example (the Overall Baseline card, which reads all five), the others on the second. A series the card does not read is not checked at all.

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `year` missing | No dot; the headline is the mean of all rows (50.7 here) and the text alternative does not name a year. |
| `year` = `null` | Same as a missing year. |
| `year` = `2015` | No row for 2014: the previous value counts as 0, so the first year always reads as a rise (a red dot for emissions and affordability, a blue one for the others). |
| `year` = `2020` | Emissions fell from 2019: the dot is blue. |
| `series.emissions` = `[{"year": 2021, "value": 49.5}]` | One row: a single point; the labels 2015, 2020 and 2024 are still printed and "2024" sits under that point (computeDimensionCardModel(input).warnings says so). The text alternative names 2021 only. |
| `series.livability` missing | A series the card does not read may be left out. |
| `dimension` = `"greenSpace"` | The only dimension with a unit: "%" follows the value. |
| `yearLabels` = `"data"` | This history runs to 2024: the same three labels. |
| `series.emissions` = `[{"year": 2020, "value": 46.9}, {"year": 2021, "value": 4…` | Rows after 2024 are not drawn; the text alternative names the years that are. |
<!-- usage:end fallbacks -->

Not refused: values outside 0 to 100 (they print as they are) and a series that ends before 2024; `computeDimensionCardModel(input).warnings` names both. Gaps between years are not reported.

## Hard-wired copy

Chosen by `dimension`, never by the input. Angle brackets mark inserted values.

<!-- usage:begin hard-wired -->
- `Avg Livability Score / Avg Housing Affordability / Avg Transit Score / Avg Emissions Index / Green Space % / Overall Baseline (caption, chosen by dimension)`
- `Quick Guide, followed by one fixed explanation per dimension, e.g. This index indicates air pollution and greenhouse gas emissions. Lower values indicate better air quality.`
- `2015, 2020, 2024 (year labels inside the sparkline image; the last one names the year of the last point with yearLabels: "data")`
- `% (after the greenSpace value only)`
- `<caption> <first year>–<last year>, <year> marked (text alternative of the sparkline image; the years that have data)`
<!-- usage:end hard-wired -->

The exact strings are the `CARD_DIMENSIONS` export. The window 2015–2024 and the mid label 2020 are constants of the module.

## Theming

`--cdc-accent` is **declared on `.cdc` itself**: a value set on `:root` or a wrapper is ignored (measured). Override it with a rule on `.cdc`. `--cdc-min-height` is only read, so it can be set on any ancestor (measured).

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--cdc-accent` | `#0066CC` | `.cdc` | Background of the Quick Guide and the focus outline. The line, the dot and the gradient inside the sparkline image are drawn with their own literals (#0066CC, #C75B5B) and do not follow it. |
| `--cdc-min-height` | `191px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Minimum height of the card's content box (the card is 24 px taller: 12 px padding above and below). Keeps the card visible in a host without a height. |
<!-- usage:end css-vars -->

Everything else is a literal: white card, value `#1a1a1a`, caption `#666666`, icon stroke `#999999`, rule `#f0f0f0`. The sparkline is an image: its grey line, blue or red dot, gradient and label font cannot be styled from the page. Matching token file: [`design-systems/city.css`](../design-systems/city.css) — `--cdc-accent` = `--city-accent`, the red dot = `--city-negative`, the caption = `--city-text-secondary`. The card does not read `--city-*` itself.

## Sizing and responsive behaviour

- Give the host a size and `overflow: hidden` (222 × 191 px in the source). The card is `height: 100%` plus 12 px padding above and below with `box-sizing: content-box`, so it is 24 px taller than its host (measured: 215 px in a 191 px host). The source report clips that; without the clip the card covers what lies below it.
- In a host without a height the content box is at least 191 px (`--cdc-min-height`), the card 215 px.
- Nothing scales except the sparkline image, which is as wide as the card and a third as high. Measured at 191 px height: complete at 110, 150, 222 and 340 px wide. Computed from the stylesheet: beyond about 360 px the image no longer fits under the caption and its year labels are cut; make the host taller with it.
- Below about 150 px the caption wraps; at 110 px the Quick Guide text no longer fits the card and is cut (measured).
- `.cdc` is a size container, but the stylesheet holds no container query: there are no breakpoints.

## Interaction and accessibility

What you can rely on:
- The card is an `<article tabindex="0">` named by its value and caption and described by the Quick Guide text. The image has a text alternative ("Avg Emissions Index 2015–2024, 2021 marked").
- The guide slides up on hover, on `:focus-visible` (2 px inset outline) and, after `mountDimensionCard`, on touch or pen tap; a second tap closes it. Esc dismisses it however it was opened, until the pointer leaves or focus moves.
- `prefers-reduced-motion: reduce` removes the 0.4 s slide, and `mountDimensionCard` then draws the sparkline without its animation. `forced-colors: active` adds a border and system colours.

Known gaps:
- Tap and Esc need `mountDimensionCard`; string output alone has hover and focus only, and its image animates unless you pass `animate: false`.
- While the guide is shown the figure is hidden (it replaces the whole card).
- The dot's colour (blue or red) is the only sign of the direction of change; the text alternative does not say it.
- The card has `cursor: pointer` although a click does nothing. The bottom edge of the focus outline lies in the clipped 24 px.
- Year labels inside the image are `#9E9E9E` at about 9 px rendered size (2.68:1 on white, SOURCE.md N3).
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderDimensionCard`, `dimensionSparklineSvg` and `computeDimensionCardModel` need no DOM. Pass `idPrefix` for stable ids and `animate: false` for a still image. `mountDimensionCard` re-renders; it does not attach to existing markup. The data URI is fully percent-encoded and the city name only reaches an id after unsafe characters are dropped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- The axis is fixed (source behaviour, SOURCE.md N4). A series from 2018 to 2020 is drawn in the middle of the image, "2015" stays at the left edge, and "2024" is printed under the last point, on top of "2020" (seen in Chromium); `warnings` says so and `yearLabels: 'data'` prints the last year instead. A selected year after 2024 that has a row is accepted: its value is the headline and the dot lies outside the image, so the text alternative does not say "marked".
- The first year of a series always counts as a rise, because a missing previous year is 0 (SOURCE.md N1).
- Housing affordability is "lower is better" on this card (as its Quick Guide says) while the peak card of the same report treats higher as better (SOURCE.md N2).
- The headline without a year is the mean of all rows, including rows outside 2015–2024.
- A city is required although it is never shown (SOURCE.md D5).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
