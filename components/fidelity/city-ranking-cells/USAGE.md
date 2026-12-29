# City ranking cells — how to use them

Three small images (77 × 22 px each) for the columns of a ranking table with one row per city: a **sparkline** of the city's metric from 2015 to 2024, a **YoY** pill with the change from the year before, and a **gap** pill with the distance to the mean of all cities. In each pill column the three largest values of the table are blue and the three smallest red. They port three Power BI measures that return SVG data URIs; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use them in a table of at least seven cities (or other units) that share one metric with yearly values, where the reader should spot the leaders and the laggards without reading every number.

Do not use them when
- the table has six rows or fewer: with three "largest" and three "smallest" every pill is coloured, and blue wins when a row is both;
- red must mean "worse": it marks the three smallest values, which may be rises (see the YoY fallbacks), and for a metric where lower is better the colours read the wrong way round. Nothing can be inverted;
- your history is not 2015–2024: the sparkline's window is fixed;
- the cells must follow your theme or font: colours and font are drawn inside the images;
- values can be wider than about nine characters (`+123456.7`): the text is not fitted to the pill.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-ranking-cells/city-ranking-cells.css` | Sizes `<img class="crc">` and shields it from host CSS. Optional: the markup also carries `width="77" height="22"`. |
| `components/fidelity/city-ranking-cells/city-ranking-cells.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

No font file: the images ask for the system UI font (an SVG used as an image cannot load web fonts).

The page below is [`usage-example.html`](./usage-example.html): one table row per city, three cells per row from the same object.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City ranking cells - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-ranking-cells.css">
<style>
  body { margin: 8px; font: 12px system-ui, sans-serif; }
  table { border-collapse: collapse; }
  td, th { padding: 3px 6px 3px 0; text-align: left; white-space: nowrap; } /* tight: three 77 px images per row must fit a phone */
</style>
</head>
<body>
<table>
  <thead><tr><th scope="col">Port</th><th scope="col">2024</th><th scope="col">10y trend</th><th scope="col">YoY</th><th scope="col">Gap</th></tr></thead>
  <tbody id="rows"></tbody>
</table>
<script type="module">
import { mountRankingCell } from './city-ranking-cells.mjs';

// Fictional: a punctuality score of eight ports of the Harbourline Ferry Network, 2015 to 2024. 2024 is selected.
const input = {
  city: 'Lantern Rock',
  selectedYear: 2024,
  cities: {
    'Port Maren': [{ year: 2015, value: 62.3 }, { year: 2016, value: 63.1 }, { year: 2017, value: 65.8 }, { year: 2018, value: 66.4 }, { year: 2019, value: 68.9 }, { year: 2020, value: 61.2 }, { year: 2021, value: 64.7 }, { year: 2022, value: 69.5 }, { year: 2023, value: 72.8 }, { year: 2024, value: 74.6 }],
    'Skerry Point': [{ year: 2015, value: 70.2 }, { year: 2016, value: 70.9 }, { year: 2017, value: 71.5 }, { year: 2018, value: 72.0 }, { year: 2019, value: 69.8 }, { year: 2020, value: 70.4 }, { year: 2021, value: 73.1 }, { year: 2022, value: 75.6 }, { year: 2023, value: 79.0 }, { year: 2024, value: 81.3 }],
    'Lantern Rock': [{ year: 2015, value: 71.0 }, { year: 2016, value: 71.4 }, { year: 2017, value: 72.2 }, { year: 2018, value: 72.9 }, { year: 2019, value: 70.1 }, { year: 2020, value: 71.8 }, { year: 2021, value: 72.6 }, { year: 2022, value: 73.9 }, { year: 2023, value: 73.5 }, { year: 2024, value: 66.9 }],
    'Ansel Quay': [{ year: 2015, value: 55.3 }, { year: 2016, value: 55.9 }, { year: 2017, value: 56.4 }, { year: 2018, value: 56.8 }, { year: 2019, value: 54.0 }, { year: 2020, value: 55.1 }, { year: 2021, value: 56.6 }, { year: 2022, value: 57.2 }, { year: 2023, value: 57.7 }, { year: 2024, value: 58.2 }],
    'Brightwater': [{ year: 2015, value: 68.4 }, { year: 2016, value: 69.0 }, { year: 2017, value: 70.3 }, { year: 2018, value: 71.1 }, { year: 2019, value: 68.7 }, { year: 2020, value: 70.5 }, { year: 2021, value: 72.4 }, { year: 2022, value: 74.0 }, { year: 2023, value: 75.1 }, { year: 2024, value: 77.0 }],
    'Tidewater Union': [{ year: 2015, value: 64.9 }, { year: 2016, value: 64.2 }, { year: 2017, value: 65.0 }, { year: 2018, value: 65.7 }, { year: 2019, value: 66.1 }, { year: 2020, value: 63.8 }, { year: 2021, value: 64.4 }, { year: 2022, value: 65.9 }, { year: 2023, value: 66.3 }, { year: 2024, value: 66.5 }],
    'Maren Isles': [{ year: 2015, value: 59.6 }, { year: 2016, value: 60.8 }, { year: 2017, value: 61.1 }, { year: 2018, value: 60.4 }, { year: 2019, value: 62.7 }, { year: 2020, value: 58.9 }, { year: 2021, value: 60.2 }, { year: 2022, value: 61.6 }, { year: 2023, value: 62.0 }, { year: 2024, value: 60.7 }],
    'Gull Sound': [{ year: 2015, value: 66.0 }, { year: 2016, value: 66.8 }, { year: 2017, value: 67.4 }, { year: 2018, value: 68.3 }, { year: 2019, value: 68.8 }, { year: 2020, value: 66.9 }, { year: 2021, value: 67.5 }, { year: 2022, value: 68.6 }, { year: 2023, value: 69.4 }, { year: 2024, value: 70.1 }],
  },
};

// One table row per port: the same `cities` and `selectedYear`, a different `city`. Each cell is an image.
for (const city of Object.keys(input.cities)) {
  const row = document.querySelector('#rows').insertRow();
  const rowInput = { ...input, city };
  row.insertCell().textContent = city;
  row.insertCell().textContent = input.cities[city].at(-1).value.toFixed(1);
  mountRankingCell(row.insertCell(), 'sparkline', rowInput, { metric: 'Punctuality' });
  mountRankingCell(row.insertCell(), 'yoy', rowInput, { metric: 'Punctuality' });
  mountRankingCell(row.insertCell(), 'gap', rowInput, { metric: 'Punctuality' });
}
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Lantern Rock 2024: -2.5 vs the all-cities benchmark`.
<!-- usage:end renders -->

<!-- usage:begin renders input-yoy.schema.json -->
Text the second example prints (asserted by the test): `Lantern Rock: -6.6 from 2023 to 2024, among the three smallest changes`.
<!-- usage:end renders -->

<!-- usage:begin renders input-sparkline.schema.json -->
Text the second example prints (asserted by the test): `Lantern Rock trend 2015–2024; 2024 marked, down from 2023`.
<!-- usage:end renders -->

The same input is `examples[1]` of all three schemas; `examples[0]` is the first demo row, `RANKING_ROWS[0]` from [`fixtures.mjs`](./fixtures.mjs) (the fictional city Larkhaven among eight, no year selected).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `CELL_COLORS` | constant (object) | – | _BgColor / _TextColor of the gap and YoY measures. |
| `SPARK_YEARS` | constant (object) | – | XMinYear / XMaxYear of the sparkline measure (hard-coded in the source). |
| `daxSub` | `daxSub(a, b)` | 2 | a - b with DAX BLANK (null) semantics: BLANK - BLANK = BLANK, otherwise BLANK counts as 0. |
| `computeGapModel` | `computeGapModel(input)` | 1 | "Page 1 - Ranking Display Gap": the row city's value minus the all-cities benchmark for CurrentYear; blue for the three largest gaps, red for the three smallest (ties included). |
| `computeYoyModel` | `computeYoyModel(input)` | 1 | "Page 1 - Ranking YoY Display": the row city's change from CurrentYear - 1; blue / red for the three largest / smallest changes among all cities. |
| `gapCellSvg` | `gapCellSvg(input)` | 1 |  |
| `yoyCellSvg` | `yoyCellSvg(input)` | 1 |  |
| `computeSparklineModel` | `computeSparklineModel(input)` | 1 | "Page 1 - Ranking Display Sparkline": the row city's metric 2015-2024 as an area line in a 84 x 22 viewBox, plus a dot for the selected year (blue when it did not fall from the year before, red otherwise). |
| `sparklineCellSvg` | `sparklineCellSvg(input, options = {})` | 1 | The SVG of SVGImageURL ('%23' written as '#'). |
| `renderGapCell` | `renderGapCell(input)` | 1 | The measures' return values as encoded data URIs (D1); '' where the sparkline measure returns BLANK(). |
| `renderYoyCell` | `renderYoyCell(input)` | 1 |  |
| `renderSparklineCell` | `renderSparklineCell(input, options)` | 2 |  |
| `gapCellLabel` | `gapCellLabel(input, options = {})` | 1 | Text alternatives (the source images have none; D4). |
| `yoyCellLabel` | `yoyCellLabel(input, options = {})` | 1 |  |
| `sparklineCellLabel` | `sparklineCellLabel(input, options = {})` | 1 |  |
| `renderGapCellImage` | `renderGapCellImage(input, opts)` | 2 | &lt;img&gt; strings at the table image size (CSS: img.crc). |
| `renderYoyCellImage` | `renderYoyCellImage(input, opts)` | 2 |  |
| `renderSparklineCellImage` | `renderSparklineCellImage(input, opts = {})` | 1 |  |
| `mountRankingCell` | `mountRankingCell(target, kind, input, options = {})` | 3 | Mount one cell image into `target` (e.g. a &lt;td&gt;). |
<!-- usage:end api -->

Each cell exists in five forms; `X` stands for `Gap`, `Yoy` or `Sparkline`:

- **`renderXCellImage(input, options)`** (`renderGapCellImage`, `renderYoyCellImage`, `renderSparklineCellImage`) returns `<img class="crc" data-kind="…" src="data:image/svg+xml;utf8,…" alt="…" width="77" height="22">` as a string. `options.metric` (optional text, e.g. `'Punctuality'`) is put into the text alternative; the sparkline also takes `options.animate` (default `true`; `false` draws the final state without the 1.2 s drawing animation). The sparkline returns `''` without a city.
- **`renderXCell(input)`** (`renderGapCell`, `renderYoyCell`, `renderSparklineCell`) returns only the data URI, for your own `<img>` or a CSS background.
- **`xCellSvg(input)`** (`gapCellSvg`, `yoyCellSvg`, `sparklineCellSvg`) returns the SVG text.
- **`xCellLabel(input, { metric })`** (`gapCellLabel`, `yoyCellLabel`, `sparklineCellLabel`) returns the text alternative.
- **`computeGapModel`, `computeYoyModel`, `computeSparklineModel`** return the values keyed by the source DAX variable names: for the pills `CurrentYear`, `CurrentValue`, `Gap` or `Change`, `IsTop3Positive`, `IsTop3Negative`, `Top3Positive`, `Top3Negative` (city names), `state` (`top`, `bottom`, `none`) and `FormattedValue`; for the sparkline `rows`, `Points`, `YMinValue`, `YMaxValue`, `SelectedX`, `SelectedY`, `BulletColor`, `GradID` and `visible`. Each model also has `warnings`: a list of sentences about input that is drawn as the source draws it but whose colours or numbers mislead (no value for the year, six cities or fewer, benchmarks without the year shown, a selected year that has no place in the image). It is empty for ordinary input and never printed. `dotVisible` of the sparkline is false when the dot lies outside the image.
- **`mountRankingCell(target, kind, input, options)`** renders one cell into `target` (for example a `<td>`, replacing its children) and returns `{ update(nextInput), destroy() }`. `kind` is `'gap'`, `'yoy'` or `'sparkline'`; anything else throws `RangeError: kind must be gap, yoy or sparkline`. The sparkline is drawn without animation when the user prefers reduced motion and is redrawn when that preference changes; `options.animate` overrides it, `options.metric` is passed on. `destroy` removes the media-query listener and empties `target`. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- No events or callbacks. `daxSub` is the helper for subtraction with missing values; `CELL_COLORS`, `SPARK_YEARS` and `SOURCE` are frozen constants.

## Input

The three cells of a row take the same object. One schema per cell records what that cell reads: [`input.schema.json`](./input.schema.json) (gap), [`input-yoy.schema.json`](./input-yoy.schema.json), [`input-sparkline.schema.json`](./input-sparkline.schema.json) (JSON Schema 2020-12). The tables are generated from them.

### Gap cell

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `city` | string | yes | – | The city of this table row; it must be a key of `cities`. Limits: not blank. |
| `cities` | object | yes | – | The metric of every city of the table, keyed by city name; each value is that city's yearly rows in any order. All cities are needed for every cell: they decide which three are blue and which three red, and their mean is the benchmark. With six cities or fewer every cell is coloured. Limits: at least 1 members. |
| `cities.<key>` | array of object | no | – | One city: its rows, one per year. An empty array is a city without values. The key is the city name and must not be blank. |
| `cities.<key>[].year` | integer | yes | – | Calendar year. |
| `cities.<key>[].value` | number | yes | – | The metric for that city and year (any unit; one decimal is printed). |
| `selectedYear` | integer \| null | no | `null` | The year picked in a year filter; the cell then shows that year. null or missing: the latest year for which the row city has a row. |
| `year` | integer | no | – | Overrides `selectedYear` and the latest-year rule. Rarely needed. |
| `benchmarks` | object \| null | no | `null` | Optional benchmark per year (key: the year, value: a finite number) to use in place of the mean of all cities; null means none. Only the entry for the year shown is read and checked. Without an entry for that year the mean is used, and computeGapModel(input).warnings says so. |
| `benchmarks.<key>` | number | no | – | Benchmark for the year named by the key. |
<!-- usage:end input -->

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, an array) | `TypeError` | `input must be an object` |
| `city` missing | missing or null | `TypeError` | `city is required` |
| `city` = `""` | empty, blank or not a string | `TypeError` | `city must be a non-empty string` |
| `city` = `"Nowhere"` | not a key of `cities` (a rule JSON Schema cannot express) | `RangeError` | `city "Nowhere" is not in cities` |
| `cities` missing | missing, null or an array | `TypeError` | `cities must be an object { city: [{year, value}] }` |
| `cities` = `{}` | no city at all | `RangeError` | `cities must contain at least one city` |
| `cities.Ansel Quay` = `{"year": 2024, "value": 58.2}` | a city whose value is not an array of rows | `TypeError` | `cities[Ansel Quay] must be an array` |
| `cities.Ansel Quay[0].year` missing | a row without an integer year (any city, not only the row city) | `TypeError` | `cities[Ansel Quay][0].year must be an integer year` |
| `cities.Ansel Quay[0].value` missing | a row without a finite number | `TypeError` | `cities[Ansel Quay][0].value must be a finite number` |
| `cities.Ansel Quay` = `[{"year": 2016, "value": 55.9}, {"year": 2016, "value": 5…` | two rows for the same year (a rule JSON Schema cannot express) | `RangeError` | `cities[Ansel Quay] has two rows for 2016` |
| `selectedYear` = `"2024"` | not an integer (null is accepted) | `TypeError` | `selectedYear must be an integer year` |
| `year` = `"2024"` | not an integer | `TypeError` | `year must be an integer year` |
| `benchmarks` = `{"2024": "60"}` | the benchmark of the year shown is not a finite number | `TypeError` | `benchmarks[2024] must be a finite number` |
| `benchmarks` = `[60]` | neither an object nor null | `TypeError` | `benchmarks must be an object { year: value }` |
<!-- usage:end throws -->

Accepted silently:

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `selectedYear` missing | The latest year of the row city is shown (2024 here, the same cell). |
| `benchmarks` = `{"2024": 60}` | The gap is taken against 60 instead of the mean of the eight cities (69.4). |
| `year` = `2020` | `year` wins over `selectedYear`: the 2020 gap, one of the three largest that year (blue). |
| `selectedYear` = `1999` | No city has a row for that year: an empty pill. All cities tie, so every cell is blue (source behaviour); the text alternative says "no value", and computeGapModel(input).warnings names the year. |
| `city` = `"Tidewater Union"` | Red marks the three smallest gaps of the table, here -2.9. |
| `benchmarks` = `null` | The same as leaving it out: the mean of all cities. |
| `benchmarks` = `{"2019": 60}` | No entry for the year shown: the mean of all cities, and a sentence in computeGapModel(input).warnings. |
<!-- usage:end fallbacks -->

### YoY cell

<!-- usage:begin input input-yoy.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `city` | string | yes | – | The city of this table row; it must be a key of `cities`. Limits: not blank. |
| `cities` | object | yes | – | The metric of every city of the table, keyed by city name; each value is that city's yearly rows in any order. All cities are needed for every cell: they decide which three are blue and which three red. With six cities or fewer every cell is coloured. Limits: at least 1 members. |
| `cities.<key>` | array of object | no | – | One city: its rows, one per year. An empty array is a city without values. The key is the city name and must not be blank. |
| `cities.<key>[].year` | integer | yes | – | Calendar year. |
| `cities.<key>[].value` | number | yes | – | The metric for that city and year (any unit; one decimal is printed). |
| `selectedYear` | integer \| null | no | `null` | The year picked in a year filter; the cell then shows that year against the year before. null or missing: the latest year for which the row city has a row. |
| `year` | integer | no | – | Overrides `selectedYear` and the latest-year rule. Rarely needed. |
| `benchmarks` | object | no | – | Accepted for symmetry with the gap cell; this cell neither reads nor checks it. |
| `benchmarks.<key>` | number | no | – | Not read by this cell. |
<!-- usage:end input -->

<!-- usage:begin throws input-yoy.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, an array) | `TypeError` | `input must be an object` |
| `city` missing | missing or null | `TypeError` | `city is required` |
| `city` = `""` | empty, blank or not a string | `TypeError` | `city must be a non-empty string` |
| `city` = `"Nowhere"` | not a key of `cities` (a rule JSON Schema cannot express) | `RangeError` | `city "Nowhere" is not in cities` |
| `cities` missing | missing, null or an array | `TypeError` | `cities must be an object { city: [{year, value}] }` |
| `cities` = `{}` | no city at all | `RangeError` | `cities must contain at least one city` |
| `cities.Ansel Quay` = `{"year": 2024, "value": 58.2}` | a city whose value is not an array of rows | `TypeError` | `cities[Ansel Quay] must be an array` |
| `cities.Ansel Quay[0].year` missing | a row without an integer year (any city, not only the row city) | `TypeError` | `cities[Ansel Quay][0].year must be an integer year` |
| `cities.Ansel Quay[0].value` missing | a row without a finite number | `TypeError` | `cities[Ansel Quay][0].value must be a finite number` |
| `cities.Ansel Quay` = `[{"year": 2016, "value": 55.9}, {"year": 2016, "value": 5…` | two rows for the same year (a rule JSON Schema cannot express) | `RangeError` | `cities[Ansel Quay] has two rows for 2016` |
| `selectedYear` = `"2024"` | not an integer (null is accepted) | `TypeError` | `selectedYear must be an integer year` |
| `year` = `"2024"` | not an integer | `TypeError` | `year must be an integer year` |
<!-- usage:end throws -->

Accepted silently:

<!-- usage:begin fallbacks input-yoy.schema.json -->
| Input | Result (no error) |
|---|---|
| `selectedYear` missing | The latest year of the row city is shown (2024 here, the same cell). |
| `selectedYear` = `2015` | No row for the year before: it counts as 0, so the "change" is the value itself (+71.0). |
| `city` = `"Tidewater Union"` | Red marks the three smallest changes of the table, not falls: +0.2 is red here because five ports rose more. |
| `city` = `"Gull Sound"` | Neither among the three largest nor the three smallest: dark text, no pill colour. |
| `benchmarks` = `{"2024": 60}` | Ignored: the same cell. |
| `selectedYear` = `1999` | No city has a row for that year: an empty pill, blue because all cities tie (source behaviour); computeYoyModel(input).warnings names the year. |
<!-- usage:end fallbacks -->

### Sparkline cell

<!-- usage:begin input input-sparkline.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `city` | string \| null | no | `null` | The city of this table row; it must be a key of `cities`. With null or without the member nothing is rendered (an empty string): the source measure returns BLANK when no single city is in context. Limits: not blank. |
| `cities` | object | yes | – | The metric of every city of the table, keyed by city name; each value is that city's yearly rows in any order. Only the row city's values are drawn, but the years of all cities define the x positions, and at least one city must have a year between 2015 and 2024. Limits: at least 1 members. |
| `cities.<key>` | array of object | no | – | One city: its rows, one per year. An empty array is a city without values. The key is the city name and must not be blank. |
| `cities.<key>[].year` | integer | yes | – | Calendar year. |
| `cities.<key>[].value` | number | yes | – | The metric for that city and year (any unit; one decimal is printed). |
| `selectedYear` | integer \| null | no | `null` | The year picked in a year filter: a dot marks it, blue when the value did not fall from the year before (a missing year before counts as 0), red when it fell. null or missing: no dot. A year outside 2015 to 2024 puts the dot outside the image. |
| `year` | integer | no | – | Accepted for symmetry with the pills; this cell neither reads nor checks it. |
| `benchmarks` | object | no | – | Accepted for symmetry with the gap cell; this cell neither reads nor checks it. |
| `benchmarks.<key>` | number | no | – | Not read by this cell. |
<!-- usage:end input -->

<!-- usage:begin throws input-sparkline.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, an array) | `TypeError` | `input must be an object` |
| `city` = `""` | empty, blank or not a string | `TypeError` | `city must be a non-empty string` |
| `city` = `"Nowhere"` | not a key of `cities` (a rule JSON Schema cannot express) | `RangeError` | `city "Nowhere" is not in cities` |
| `cities` missing | missing, null or an array | `TypeError` | `cities must be an object { city: [{year, value}] }` |
| `cities` = `{}` | no city at all | `RangeError` | `cities must contain at least one city` |
| `cities.Ansel Quay` = `{"year": 2024, "value": 58.2}` | a city whose value is not an array of rows | `TypeError` | `cities[Ansel Quay] must be an array` |
| `cities.Ansel Quay[0].year` missing | a row without an integer year (any city, not only the row city) | `TypeError` | `cities[Ansel Quay][0].year must be an integer year` |
| `cities.Ansel Quay[0].value` missing | a row without a finite number | `TypeError` | `cities[Ansel Quay][0].value must be a finite number` |
| `cities.Ansel Quay` = `[{"year": 2016, "value": 55.9}, {"year": 2016, "value": 5…` | two rows for the same year (a rule JSON Schema cannot express) | `RangeError` | `cities[Ansel Quay] has two rows for 2016` |
| `selectedYear` = `"2024"` | not an integer (null is accepted) | `TypeError` | `selectedYear must be an integer year` |
| `cities` = `{"Lantern Rock": [{"year": 2025, "value": 66.9}, {"year":…` | no city has a year between 2015 and 2024 (a rule JSON Schema cannot express) | `RangeError` | `cities have no year between 2015 and 2024` |
<!-- usage:end throws -->

Accepted silently:

<!-- usage:begin fallbacks input-sparkline.schema.json -->
| Input | Result (no error) |
|---|---|
| `city` missing | Nothing is rendered: an empty string, and mount leaves the cell empty. |
| `city` = `null` | Nothing is rendered (empty string). |
| `selectedYear` missing | The line without a dot. |
| `selectedYear` = `2020` | The value rose from 2019: a blue dot. |
| `selectedYear` = `1999` | A year outside 2015 to 2024: the source places the dot outside the image, so nothing is marked and the text alternative does not say so; computeSparklineModel(input).warnings names the year. |
| `year` = `2020` | Ignored: 2024 stays marked. |
| `year` = `"2020"` | Not checked either: the same cell. |
<!-- usage:end fallbacks -->

Not validated in any cell: the scale of the values and gaps between years. A city whose latest row is older than the others' is shown for its own latest year against that year's benchmark, and for every other row its missing value counts as 0, the smallest of all (SOURCE.md N4).

## Hard-wired copy

Nothing visible except the numbers; the fixed text is in the text alternatives. Angle brackets mark inserted values.

<!-- usage:begin hard-wired -->
- `<city> <year>: <metric> <gap> vs the all-cities benchmark (text alternative of the gap cell)`
- `, among the three largest gaps / , among the three smallest gaps`
- `<city>: <metric> <change> from <year - 1> to <year> (text alternative of the YoY cell)`
- `, among the three largest changes / , among the three smallest changes`
- `<city> <metric> trend 2015–2024 (text alternative of the sparkline cell)`
- `; <year> marked, down from <year - 1> / ; <year> marked, not down from <year - 1> (only when the dot lies inside the image)`
- `no value (in a text alternative when the cell is empty)`
- `2015–2024 (the fixed window of the sparkline)`
<!-- usage:end hard-wired -->

## Theming

Both properties are only read, never declared: set them on the image or on any ancestor, such as the table (measured).

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--crc-width` | `77px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Displayed width of each cell image. |
| `--crc-height` | `22px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Displayed height of each cell image. The pills are drawn 240 × 75 and the sparkline 84 × 22: at 77 × 22 the pills are stretched a little sideways, as in the report. Keep roughly that ratio (object-fit: fill). |
<!-- usage:end css-vars -->

The pill colours (`#1565C0` on `#E3F2FD`, `#C62828` on `#FFEBEE`, `#252423` on transparent), the sparkline's grey line, blue gradient and blue or red dot, and the font are inside the images and cannot be styled from the page. They are the `CELL_COLORS` export. Matching token file: [`design-systems/city.css`](../design-systems/city.css) — `--city-accent-strong` on `--city-accent-soft`, `--city-negative-strong` on `--city-negative-soft`. The plain pill has a transparent background and dark text: on a dark table it is unreadable.

## Sizing and responsive behaviour

- Every image is 77 × 22 px, whatever the viewport: the cells do not respond to width. Three of them in a row need 231 px before any text column: the example's five-column table fits a 390 px viewport only with 6 px cell padding (measured; with 10 px it was 412 px wide). On a narrower screen let the table's container scroll sideways or drop a column.
- The pills are drawn 240 × 75 and stretched to the image box (`object-fit: fill`); keep the ratio near 3.5:1 when you change the size.
- Pill text is 40 units in a 240-unit drawing, centred, not fitted. Measured in Chromium: `+1234.5` is 138 units wide, `+123456.7` 180; beyond that the text reaches the rounded ends.

## Interaction and accessibility

What you can rely on:
- Each image has a text alternative with the city, the year or years, the value and, for the pills, whether it is among the three largest or smallest; pass `metric` so that it also names what is measured.
- Nothing is focusable. The sparkline's only motion is its drawing animation, which `mountRankingCell` leaves out under `prefers-reduced-motion: reduce`.
- `forced-colors: active` keeps the images on white with an outline in the system colour.

Known gaps:
- Blue, red and plain are told apart by colour alone in the picture; only the text alternative says it in words.
- Rendered at 77 × 22 the pill text is about 12 px high; the sparkline has no axis, labels or values.
- String output of the sparkline animates unless you pass `animate: false`.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

Every `render…`, `…Svg`, `…Label` and `compute…` function works without a DOM. `mountRankingCell` re-renders; it does not attach to existing markup. City names are escaped in the text alternative and reduced to safe characters in the gradient id; the data URI is fully percent-encoded.

## Limits and deviations worth knowing

- "Three largest" keeps ties: four or more cells can be blue (SOURCE.md, `TOPN`).
- A missing previous year counts as 0, so the first year of a series shows the value itself as the change and is usually blue (SOURCE.md N3).
- A missing year inside 2015–2024 pulls the sparkline far below the image at that point (SOURCE.md N5).
- A selected year outside 2015–2024 puts the sparkline's dot outside the image, and one for which the city has no row puts it outside the image or off the line, because the missing value counts as 0 (source behaviour). The text alternative then does not say "marked", and `warnings` names the year.
- The source writes raw SVG after `data:image/svg+xml;utf8,`; here the URI is percent-encoded (SOURCE.md D1).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [input-yoy.schema.json](./input-yoy.schema.json) · [input-sparkline.schema.json](./input-sparkline.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-misc/`](../../../docs/evidence/vf-04-misc/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
