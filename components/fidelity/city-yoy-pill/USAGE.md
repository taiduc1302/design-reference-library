# City YoY pill — how to use it

A 76 × 22 px image for a table cell: the change of a value from the previous year, as signed text in a rounded pill. The three largest improvements of the series are blue, the three largest deteriorations red, everything else plain dark grey; a year without a predecessor shows a grey dash. It ports five Power BI measures that return an SVG data URI; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it in a "year / value / change" table where the reader should spot the best and worst years of one series at a glance.

Do not use it when
- the change is not between consecutive integer years (it always compares `year` with `year - 1`);
- changes can be nine characters or more (100 000 and above): from there the digits are squeezed to stay inside the pill and soon become hard to read;
- you need the pill to follow your theme: its colours and font are drawn inside the image and cannot be styled;
- the direction of "good" matters and your metric is not one of the five source dimensions. The dimension key is only a direction switch (`emissions` = lower is better, the other four = higher is better), so another metric can borrow a key, but that is a workaround; the domain-neutral kit in `components/kit/` (built separately) is the intended route.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-yoy-pill/city-yoy-pill.css` | Sizes the `<img class="cyp">` and shields it from host CSS. Optional: the markup also carries `width="76" height="22"`. |
| `components/fidelity/city-yoy-pill/city-yoy-pill.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

No font file: the image asks for Segoe UI, then the system UI font (an SVG used as an image cannot load web fonts).

The page below is [`usage-example.html`](./usage-example.html): one table row per year of the same series.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City YoY pill - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-yoy-pill.css">
<style>
  body { margin: 16px; font: 12px system-ui, sans-serif; }
  td, th { padding: 2px 10px 2px 0; text-align: left; }
</style>
</head>
<body>
<table>
  <thead><tr><th scope="col">Year</th><th scope="col">Transit</th><th scope="col">Change</th></tr></thead>
  <tbody id="rows"></tbody>
</table>
<script type="module">
import { mountYoyPill } from './city-yoy-pill.mjs';

// Fictional: transit score of Port Maren, a port served by the Harbourline Ferry Network.
const input = {
  dimension: 'transit',
  year: 2020,
  highlight: 'top3',
  series: [
    { year: 2015, value: 62.3 }, { year: 2016, value: 63.1 }, { year: 2017, value: 65.8 }, { year: 2018, value: 66.4 },
    { year: 2019, value: 68.9 }, { year: 2020, value: 61.2 }, { year: 2021, value: 64.7 }, { year: 2022, value: 69.5 },
    { year: 2023, value: 72.8 }, { year: 2024, value: 74.6 },
  ],
};

// One pill per table row: the same series, a different `year`.
for (const { year, value } of input.series) {
  const row = document.querySelector('#rows').insertRow();
  row.insertCell().textContent = year;
  row.insertCell().textContent = value.toFixed(1);
  mountYoyPill(row.insertCell(), { ...input, year });
}
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `2020: -7.7 vs 2019, among the three worst changes`.
<!-- usage:end renders -->

The `input` literal is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `PILL_STATES.good` from [`fixtures.mjs`](./fixtures.mjs) (livability 2018 of the fictional city Larkhaven, one of its three largest rises).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `PILL_DIMENSIONS` | constant (object) | – |  |
| `PILL_COLORS` | constant (object) | – | _BgColor / _TextColor of the measure, by state. |
| `computeYoyPillModel` | `computeYoyPillModel(input)` | 1 |  |
| `yoyPillSvg` | `yoyPillSvg(input)` | 1 | The SVG document of SVGOutput (same elements, attributes and whitespace as the measure; a long change is squeezed to fit, D4). |
| `renderYoyPill` | `renderYoyPill(input)` | 1 | The measure's return value: an encoded SVG data URI (D1). |
| `yoyPillLabel` | `yoyPillLabel(input)` | 1 | Text alternative: the value and what it means (the source image has none; D3). |
| `renderYoyPillImage` | `renderYoyPillImage(input)` | 1 | &lt;img&gt; markup at the table image size (CSS: .cyp). |
| `mountYoyPill` | `mountYoyPill(target, input)` | 2 |  |
| `pillSvg` | `pillSvg(text, state = 'neutral', colors = PILL_COLORS)` | 1 | The pill of the measure for any text and state: the same SVG document as yoyPillSvg above, with the same guard for a text that is too long for the pill. |
<!-- usage:end api -->

All functions take the same input object.

- **`renderYoyPillImage(input)`** returns `<img class="cyp" src="data:image/svg+xml;utf8,…" alt="…" width="76" height="22" decoding="sync">` as a string. This is the one to use in HTML.
- **`mountYoyPill(target, input)`** puts that `<img>` into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. No options, no listeners. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeYoyPillModel(input)`** returns `{ state: 'none' | 'good' | 'bad' | 'neutral', Change, FormattedValue, CurrentValue, PrevValue, HasPrevious, _BgColor, _TextColor, … }`. Use `state` and `FormattedValue` to draw your own pill in HTML/CSS when you need theming.
- `renderYoyPill(input)` returns only the data URI (for `background-image` or your own `<img>`); `yoyPillSvg(input)` the SVG document as text; `yoyPillLabel(input)` the text alternative.
- No events or callbacks.
- `PILL_COLORS` (fill and text colour per state), `PILL_DIMENSIONS` and `SOURCE` are frozen constants.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `dimension` | "livability" \| "affordability" \| "transit" \| "emissions" \| "greenSpace" | yes | – | Only decides the direction of "good": for emissions a fall is good (blue) and a rise bad (red); for the other four a rise is good. The name is not printed. |
| `year` | integer | yes | – | The year shown. The pill prints value(year) - value(year - 1) with a sign and one decimal ("+3.5", "-7.7"; a change that rounds to zero from below prints "-0.0"). The series must contain this year. |
| `series` | array of object | yes | – | The measure per year, any order, one row per year. Used for the change and for ranking all year-on-year changes of the series. Limits: at least 1 items. |
| `series[].year` | integer | yes | – | Calendar year. |
| `series[].value` | number | yes | – | Value for that year. A change wider than about five characters ("+123.4") overflows the 90 px pill and is cut off. |
| `highlight` | "top3" \| "all-years" \| null | no | `"top3"` | "top3": blue for the three largest good changes of the series, red for the three largest bad ones (ties at the third place are all coloured), dark grey text without a fill otherwise. "all-years": reproduces how the published DAX evaluates, where every year with a previous value is coloured (blue when the series average is positive; for emissions red). Missing or null: "top3". |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object | `TypeError` | `input must be an object` |
| `dimension` missing | missing or not one of the five keys | `RangeError` | `dimension must be one of livability, affordability, transit, emissions, greenSpace` |
| `highlight` = `"top5"` | not "top3" or "all-years" | `RangeError` | `highlight must be "top3" or "all-years"` |
| `series` missing | missing or not an array | `TypeError` | `series must be an array` |
| `series[0].year` missing | missing or not an integer | `TypeError` | `series[0].year must be an integer year` |
| `series[0].value` missing | missing or not a finite number | `TypeError` | `series[0].value must be a finite number` |
| `series` = `[{"year": 2020, "value": 61.2}, {"year": 2020, "value": 6…` | two rows for the same year (a rule JSON Schema cannot express) | `RangeError` | `series has two rows for 2020` |
| `year` missing | missing or not an integer | `TypeError` | `year must be an integer year` |
| `year` = `2030` | the series has no row for the year (a rule JSON Schema cannot express) | `RangeError` | `series has no row for 2030` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `highlight` missing | "top3" ranking. |
| `highlight` = `"all-years"` | Every year with a previous value is coloured; the text alternative drops the ranking words. |
| `year` = `2015` | First year of the series: a grey em dash, no fill. |
| `series[4]` missing | No row for the year before (2019 removed): treated like a first year, not as a two-year change. |
<!-- usage:end fallbacks -->

## Hard-wired copy

The pill itself prints only the number. The text alternative is fixed English:

<!-- usage:begin hard-wired -->
- `— (em dash for a year without a previous value)`
- `<year>: <change> vs <year - 1> (text alternative)`
- `, among the three best changes / , among the three worst changes (text alternative, "top3" only)`
- `<year>: no previous year (text alternative)`
<!-- usage:end hard-wired -->

## Theming

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--cyp-width` | `76px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Displayed width of the image. |
| `--cyp-height` | `22px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Displayed height of the image. The drawing is 90 × 28: keep roughly that ratio or it is stretched (object-fit: fill). |
<!-- usage:end css-vars -->

Neither property is declared in the stylesheet, so both can be set on any ancestor (measured on the table). Nothing else is themable: the fills (`#E3F2FD`, `#FFEBEE`), text colours (`#1565C0`, `#C62828`, `#424242`, `#9E9E9E`), the 14 px semibold text and the 14 px corner radius are inside the SVG. For a themed pill build it from `computeYoyPillModel`. There is no `--city-*` hook; the colours equal `--city-accent-soft` / `--city-accent-strong` and `--city-negative-soft` / `--city-negative-strong` of [`design-systems/city.css`](../design-systems/city.css).

## Sizing and responsive behaviour

- Intrinsic drawing 90 × 28 px, displayed at 76 × 22 px (the source table's image size) with `object-fit: fill`, i.e. slightly compressed vertically, as in the source.
- It is a fixed-size image: it does not respond to its container. Change `--cyp-width` / `--cyp-height` to resize; `max-width: none` stops host rules such as `img { max-width: 100% }` from shrinking it.
- The neutral and "no previous year" states have a transparent fill: they take the cell background.

## Interaction and accessibility

- No interaction, not focusable.
- `alt` carries the year, the signed change, the comparison year and, for coloured pills in `top3` mode, "among the three best/worst changes" — the colour is therefore not the only carrier.
- Blue on light blue is 5.0:1 and red on light pink 4.9:1 for 14 px semibold text (computed from the constants); the neutral state inherits your cell background, check it yourself.
- No animation, so nothing changes under `prefers-reduced-motion`. Under `forced-colors` the image keeps its own colours.
- Known gaps: the `alt` wording is English and fixed; the grey dash (`#9E9E9E`) is 2.7:1 on white. Not run: screen readers, Firefox, Safari.

## Server-side and string rendering

Every function except `mountYoyPill` is pure and needs no DOM; `renderYoyPillImage` output can be written straight into server-rendered HTML. The data URI is percent-encoded, so it is safe inside an attribute.

## Limits and deviations worth knowing

- Ranking is over the whole `series` you pass: pass the same series for every row of a table, otherwise the colours are not comparable.
- "Top 3" keeps ties: four years can be blue when two share third place. A series with fewer than three rises colours all of them.
- A missing previous year is "no previous year", never a multi-year change.
- `highlight: 'all-years'` exists only to reproduce the published report (see note N1 in SOURCE.md); it colours nearly every row.
- The pill has room for about eight characters (`+12340.6`). A longer change keeps all its digits but is squeezed (`textLength`) to stay inside the pill; the measure has no such guard.
- Each pill is a separate SVG document of about 0.6 kB in the `src` attribute.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
