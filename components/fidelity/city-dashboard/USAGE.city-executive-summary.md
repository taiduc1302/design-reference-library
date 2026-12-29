# City Executive Summary page — how to use it

A whole report page on a 1280 × 720 canvas: a dark navigation column, a header with the current selection, four cards (livability with its gap to all cities, the city's rank and tier, its strongest and its weakest dimension), four metric tiles and a panel that switches between a trend line, a column chart of every city's gap, and a ranking table. It ports the first page of a Power BI report with its measures; provenance and deviations are in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it as a ready page when your data is the source's own model: cities, years 2015 to 2024, and the five columns livability, housing affordability, transit, green space and emissions.

Do not use it when
- your subject is something else: every heading, card text, explanation, metric name and sentence is fixed (see [Hard-wired copy](#hard-wired-copy)). Build the page from `components/kit/` (the dashboard kit) instead;
- you need only one part: the cards, sparkline cells and charts exist as separate items of this library with their own usage pages;
- you want it to refuse bad data: this page checks nothing (see [What throws](#what-throws));
- your years are not 2015 to 2024 and the wording matters: the trend sentence compares these two years and says "over 10 years" whatever the data holds (see [Limits](#limits-and-deviations-worth-knowing)).

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-dashboard/city-dashboard.css` | Frame, layout, navigation, tiles, charts, table; scoped under `.cty`. No font file (Segoe UI, else the system UI font). |
| `components/fidelity/city-dashboard/city-dashboard.mjs` | ES module. It imports `city-data.mjs`, `city-page-html.mjs`, `city-native.mjs`, `city-art.mjs` and `city-rank-table.mjs` beside it, and `../city-ranking-cells/`, `../city-shared/` and `../peaches-kpi-row/`: serve all four folders (`scripts/export_component.py` copies exactly this set for the id `city-executive-summary`). |
| `components/fidelity/city-ranking-cells/city-ranking-cells.css` | Optional: sizes the three image columns of the Ranking view. The images also carry their size as attributes. |

The page below is [`usage-example.city-executive-summary.html`](./usage-example.city-executive-summary.html).

<!-- usage:begin example usage-example.city-executive-summary.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City Executive Summary page - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-dashboard.css">
<style>
  body { margin: 0; background: #E9E9EC; }
  #page { max-width: 1280px; margin: 0 auto; } /* the page is a 1280 x 720 canvas scaled to this width; below 1000 px it stacks */
</style>
</head>
<body>
<div id="page"></div>
<script type="module">
import { mountExecutiveSummary } from './city-dashboard.mjs';

// Fictional: five ports of the Harbourline Ferry Network, 2015 to 2024, in the column names of the source model.
const input = {
  city: 'Port Maren',
  year: 2024,
  metricOrder: 2, // 0 livability, 1 housing, 2 transit, 3 green space (has no tile), 4 emissions
  view: 'Trend',
  data: {
    cities: [
      { city: 'Port Maren', state: 'Maren Isles', region: 'North' },
      { city: 'Skerry Point', state: 'Maren Isles', region: 'North' },
      { city: 'Lantern Rock', state: 'Tidewater Union', region: 'West' },
      { city: 'Ansel Quay', state: 'Tidewater Union', region: 'South' },
      { city: 'Brightwater', state: 'Brightwater Sound', region: 'East' },
    ],
    rows: [
      { city: 'Port Maren', year: 2015, LivabilityComposite: 58.2, HousingAffordabilityIndex: 44.1, TransitScore: 62.3, GreenSpacePct: 24, EmissionsIndex: 55.4 },
      { city: 'Skerry Point', year: 2015, LivabilityComposite: 66.4, HousingAffordabilityIndex: 51, TransitScore: 70.2, GreenSpacePct: 31.5, EmissionsIndex: 44.8 },
      { city: 'Lantern Rock', year: 2015, LivabilityComposite: 61.9, HousingAffordabilityIndex: 36.4, TransitScore: 71, GreenSpacePct: 38.9, EmissionsIndex: 47.6 },
      { city: 'Ansel Quay', year: 2015, LivabilityComposite: 60.3, HousingAffordabilityIndex: 47.9, TransitScore: 55.3, GreenSpacePct: 19.2, EmissionsIndex: 66 },
      { city: 'Brightwater', year: 2015, LivabilityComposite: 65.1, HousingAffordabilityIndex: 33.8, TransitScore: 68.4, GreenSpacePct: 33, EmissionsIndex: 46.5 },
      { city: 'Port Maren', year: 2016, LivabilityComposite: 59.2, HousingAffordabilityIndex: 43.6, TransitScore: 64.1, GreenSpacePct: 24.9, EmissionsIndex: 54.3 },
      { city: 'Skerry Point', year: 2016, LivabilityComposite: 67.4, HousingAffordabilityIndex: 51.3, TransitScore: 71.8, GreenSpacePct: 32.1, EmissionsIndex: 44 },
      { city: 'Lantern Rock', year: 2016, LivabilityComposite: 61.9, HousingAffordabilityIndex: 36, TransitScore: 70.9, GreenSpacePct: 39.6, EmissionsIndex: 48 },
      { city: 'Ansel Quay', year: 2016, LivabilityComposite: 61.3, HousingAffordabilityIndex: 47.7, TransitScore: 56, GreenSpacePct: 19.7, EmissionsIndex: 65.3 },
      { city: 'Brightwater', year: 2016, LivabilityComposite: 65.9, HousingAffordabilityIndex: 34.2, TransitScore: 69.8, GreenSpacePct: 33.8, EmissionsIndex: 46 },
      { city: 'Port Maren', year: 2017, LivabilityComposite: 59.1, HousingAffordabilityIndex: 42.9, TransitScore: 64.7, GreenSpacePct: 24.6, EmissionsIndex: 53.7 },
      { city: 'Skerry Point', year: 2017, LivabilityComposite: 67.3, HousingAffordabilityIndex: 51.2, TransitScore: 72.4, GreenSpacePct: 31.7, EmissionsIndex: 43.8 },
      { city: 'Lantern Rock', year: 2017, LivabilityComposite: 60.9, HousingAffordabilityIndex: 35.2, TransitScore: 69.8, GreenSpacePct: 39.1, EmissionsIndex: 48.9 },
      { city: 'Ansel Quay', year: 2017, LivabilityComposite: 61.3, HousingAffordabilityIndex: 47.1, TransitScore: 55.6, GreenSpacePct: 19, EmissionsIndex: 65.1 },
      { city: 'Brightwater', year: 2017, LivabilityComposite: 65.7, HousingAffordabilityIndex: 34.2, TransitScore: 70, GreenSpacePct: 33.5, EmissionsIndex: 46.1 },
      { city: 'Port Maren', year: 2018, LivabilityComposite: 60.5, HousingAffordabilityIndex: 42.5, TransitScore: 67, GreenSpacePct: 26, EmissionsIndex: 52.4 },
      { city: 'Skerry Point', year: 2018, LivabilityComposite: 68.8, HousingAffordabilityIndex: 51.7, TransitScore: 74.5, GreenSpacePct: 32.8, EmissionsIndex: 42.7 },
      { city: 'Lantern Rock', year: 2018, LivabilityComposite: 61.4, HousingAffordabilityIndex: 35, TransitScore: 70.2, GreenSpacePct: 40.3, EmissionsIndex: 49 },
      { city: 'Ansel Quay', year: 2018, LivabilityComposite: 62.8, HousingAffordabilityIndex: 47.1, TransitScore: 56.9, GreenSpacePct: 20, EmissionsIndex: 64.2 },
      { city: 'Brightwater', year: 2018, LivabilityComposite: 67, HousingAffordabilityIndex: 34.8, TransitScore: 71.9, GreenSpacePct: 34.9, EmissionsIndex: 45.4 },
      { city: 'Port Maren', year: 2019, LivabilityComposite: 61.4, HousingAffordabilityIndex: 42.1, TransitScore: 68.7, GreenSpacePct: 26.7, EmissionsIndex: 51.3 },
      { city: 'Skerry Point', year: 2019, LivabilityComposite: 69.7, HousingAffordabilityIndex: 51.9, TransitScore: 76, GreenSpacePct: 33.3, EmissionsIndex: 42 },
      { city: 'Lantern Rock', year: 2019, LivabilityComposite: 61.3, HousingAffordabilityIndex: 34.5, TransitScore: 70.1, GreenSpacePct: 40.8, EmissionsIndex: 49.5 },
      { city: 'Ansel Quay', year: 2019, LivabilityComposite: 63.8, HousingAffordabilityIndex: 46.8, TransitScore: 57.5, GreenSpacePct: 20.3, EmissionsIndex: 63.5 },
      { city: 'Brightwater', year: 2019, LivabilityComposite: 67.7, HousingAffordabilityIndex: 35.2, TransitScore: 73.1, GreenSpacePct: 35.6, EmissionsIndex: 45 },
      { city: 'Port Maren', year: 2020, LivabilityComposite: 59.3, HousingAffordabilityIndex: 40.7, TransitScore: 67.4, GreenSpacePct: 24.5, EmissionsIndex: 51.8 },
      { city: 'Skerry Point', year: 2020, LivabilityComposite: 67.6, HousingAffordabilityIndex: 51.3, TransitScore: 74.6, GreenSpacePct: 30.9, EmissionsIndex: 42.7 },
      { city: 'Lantern Rock', year: 2020, LivabilityComposite: 58.3, HousingAffordabilityIndex: 33.2, TransitScore: 66.9, GreenSpacePct: 38.4, EmissionsIndex: 51.4 },
      { city: 'Ansel Quay', year: 2020, LivabilityComposite: 61.7, HousingAffordabilityIndex: 45.7, TransitScore: 55.1, GreenSpacePct: 17.7, EmissionsIndex: 64.4 },
      { city: 'Brightwater', year: 2020, LivabilityComposite: 65.5, HousingAffordabilityIndex: 34.6, TransitScore: 71.4, GreenSpacePct: 33.3, EmissionsIndex: 46.1 },
      { city: 'Port Maren', year: 2021, LivabilityComposite: 61.1, HousingAffordabilityIndex: 40.4, TransitScore: 69.9, GreenSpacePct: 26.2, EmissionsIndex: 50.2 },
      { city: 'Skerry Point', year: 2021, LivabilityComposite: 69.4, HousingAffordabilityIndex: 51.8, TransitScore: 77, GreenSpacePct: 32.3, EmissionsIndex: 41.6 },
      { city: 'Lantern Rock', year: 2021, LivabilityComposite: 59.1, HousingAffordabilityIndex: 33, TransitScore: 67.6, GreenSpacePct: 39.9, EmissionsIndex: 51.4 },
      { city: 'Ansel Quay', year: 2021, LivabilityComposite: 63.5, HousingAffordabilityIndex: 45.7, TransitScore: 56.6, GreenSpacePct: 19, EmissionsIndex: 63.2 },
      { city: 'Brightwater', year: 2021, LivabilityComposite: 67.1, HousingAffordabilityIndex: 35.2, TransitScore: 73.6, GreenSpacePct: 34.9, EmissionsIndex: 45.2 },
      { city: 'Port Maren', year: 2022, LivabilityComposite: 62.5, HousingAffordabilityIndex: 40.1, TransitScore: 72.1, GreenSpacePct: 27.4, EmissionsIndex: 48.9 },
      { city: 'Skerry Point', year: 2022, LivabilityComposite: 70.8, HousingAffordabilityIndex: 52.2, TransitScore: 79, GreenSpacePct: 33.3, EmissionsIndex: 40.6 },
      { city: 'Lantern Rock', year: 2022, LivabilityComposite: 59.5, HousingAffordabilityIndex: 32.7, TransitScore: 68, GreenSpacePct: 40.9, EmissionsIndex: 51.6 },
      { city: 'Ansel Quay', year: 2022, LivabilityComposite: 65, HousingAffordabilityIndex: 45.6, TransitScore: 57.7, GreenSpacePct: 19.8, EmissionsIndex: 62.3 },
      { city: 'Brightwater', year: 2022, LivabilityComposite: 68.3, HousingAffordabilityIndex: 35.8, TransitScore: 75.3, GreenSpacePct: 36.1, EmissionsIndex: 44.5 },
      { city: 'Port Maren', year: 2023, LivabilityComposite: 63.3, HousingAffordabilityIndex: 39.6, TransitScore: 73.8, GreenSpacePct: 28.2, EmissionsIndex: 47.9 },
      { city: 'Skerry Point', year: 2023, LivabilityComposite: 71.7, HousingAffordabilityIndex: 52.4, TransitScore: 80.5, GreenSpacePct: 33.8, EmissionsIndex: 39.8 },
      { city: 'Lantern Rock', year: 2023, LivabilityComposite: 59.4, HousingAffordabilityIndex: 32.2, TransitScore: 67.8, GreenSpacePct: 41.5, EmissionsIndex: 52 },
      { city: 'Ansel Quay', year: 2023, LivabilityComposite: 65.9, HousingAffordabilityIndex: 45.3, TransitScore: 58.4, GreenSpacePct: 20.2, EmissionsIndex: 61.7 },
      { city: 'Brightwater', year: 2023, LivabilityComposite: 69, HousingAffordabilityIndex: 36.1, TransitScore: 76.6, GreenSpacePct: 36.9, EmissionsIndex: 44.1 },
      { city: 'Port Maren', year: 2024, LivabilityComposite: 63.4, HousingAffordabilityIndex: 38.9, TransitScore: 74.6, GreenSpacePct: 28.1, EmissionsIndex: 47.2 },
      { city: 'Skerry Point', year: 2024, LivabilityComposite: 71.8, HousingAffordabilityIndex: 52.4, TransitScore: 81.3, GreenSpacePct: 33.6, EmissionsIndex: 39.5 },
      { city: 'Lantern Rock', year: 2024, LivabilityComposite: 58.6, HousingAffordabilityIndex: 31.5, TransitScore: 66.9, GreenSpacePct: 41.2, EmissionsIndex: 52.8 },
      { city: 'Ansel Quay', year: 2024, LivabilityComposite: 66.1, HousingAffordabilityIndex: 44.8, TransitScore: 58.2, GreenSpacePct: 19.7, EmissionsIndex: 61.4 },
      { city: 'Brightwater', year: 2024, LivabilityComposite: 69, HousingAffordabilityIndex: 36.2, TransitScore: 77, GreenSpacePct: 36.8, EmissionsIndex: 44.1 },
    ],
  },
};

const view = mountExecutiveSummary(document.querySelector('#page'), input, {
  hrefFor: () => null, // page links of the navigator: return a URL per page name, or null for buttons
  onChange: (state) => { document.title = `${state.city ?? 'All ports'}: ${state.view}`; }, // after a tile or view click
});
// view.update({ city: 'Skerry Point' }) merges into the state and re-renders; view.state reads it; view.destroy() removes the listeners.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders city-executive-summary.input.schema.json -->
Text the second example prints (asserted by the test): `Port Maren`, `Transit Quality`, `63.4`, `out of 5 cities`, `Lower Tier`, `+3.0 vs avg`, `-3.8 vs avg`, `+19.7%`, `YoY (2023–2024): +0.8 pts`, `5 of 10 years above avg`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`city-executive-summary.input.schema.json`](./city-executive-summary.input.schema.json); `examples[0]` is the demo fixture `BASE` from [`fixtures.mjs`](./fixtures.mjs) (twelve fictional cities, Copperton selected).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `EXEC_LAYOUT` | constant (object) | – |  |
| `VIEWS` | constant (array) | – |  |
| `TILE_ORDERS` | constant (array) | – |  |
| `computeExecutiveModel` | `computeExecutiveModel(data, state)` | 2 | Every figure of the page under the names of the source measures, with a list of `warnings` about the input. |
| `ownIds` | `ownIds(html, idPrefix)` | 2 | Gives the fixed `cty-…` ids of the markup (frame clip path, gradients of the sidebar, tile and cover art, the titles that label regions) the prefix, together with the references to them, so that two City pages on one page share no id. |
| `renderExecutiveSummary` | `renderExecutiveSummary(input, options = {})` | 1 | Executive Summary page. |
| `executiveSummaryPage` | `executiveSummaryPage(input, options = {})` | 1 | The page without the checks, for the report. |
| `nextMountPrefix` | `nextMountPrefix()` | 0 | The id prefix of the next City page mounted in this document. |
| `mountExecutiveSummary` | `mountExecutiveSummary(target, input, options = {})` | 2 | Mounts the page with its interactions; returns { update, state, destroy }. |
<!-- usage:end api -->

- **`renderExecutiveSummary(input, options)`** returns `<div class='cty' data-page='Executive Summary' data-view='…'>` as a string. `options` may be left out or null. `hrefFor(pageName)` (optional) returns the link of a page in the navigator; without it, or when it returns null, the entries are buttons. `idPrefix` (optional; starts with a letter, then letters, digits, `-` and `_`, at most 64; anything else is a `TypeError`) goes in front of every element id and the references to it; set it when a second City page shares the document. `animate: false` draws the trend lines of the ranking at once (default: in 1.5 s, as the source does).
- **`mountExecutiveSummary(target, input, options)`** renders into `target` (replacing its children), scales the canvas to the width of `target`, wires the clicks and keys, and returns `{ update(partialInput), state, destroy() }`.
  - `update` **merges** its argument into the current state (`update({ city: 'Skerry Point' })`), unlike the `update` of the single components, which take a complete input. When the merged state is refused it throws, and the page and `state` stay as they were.
  - `state` reads the current state (the input plus `view` and `metricOrder` as the reader left them).
  - Options: `hrefFor`, `idPrefix` and `animate` as above (without `animate` the reader's setting for reduced motion decides), but the second and later City pages of a document (this page or the full report) get their own prefix without being told (`cty2`, `cty3`, …); `onChange(state)` after the reader picks a tile or a view; `onAction(name, page)` when the reader presses the filter button (`'filter'`), the bell (`'notifications'`), the Tutorial button or a navigator button (`'page'` with the page name). The page itself opens no panel and navigates nowhere: that is yours to do.
  - `destroy` disconnects the resize observer, removes the listeners and empties `target`.
  - Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`. The mount uses the document of `target`, so it also works in a frame.
- **`computeExecutiveModel(data, state)`** returns `{ ctx, summary, trend, compare, ranking }`: every figure of the page under the names of the source measures (for example `summary['Avg Livability Score']`, `trend['Analysis - Trend Direction']`, `ranking.rows`), and `warnings`: a list of sentences about input that is drawn as the source draws it but is probably not meant. It names a header without a selected year, data that does not run from 2015 to 2024, a selected city without a row, rows of cities that are not listed, several rows for one city and year, and a score outside 0 to 100. It is empty for ordinary input and never printed. Note the two arguments: the data set, then `{ city, year, metricOrder, allYearsLabel }`.
- `executiveSummaryPage(input, options)` is the page without the checks (the full report uses it after its own), `nextMountPrefix()` the counter behind the automatic id prefix.
- `VIEWS` (`['Trend', 'Compare', 'Ranking']`), `TILE_ORDERS` (`[0, 1, 2, 4]`), `EXEC_LAYOUT` (the box of every visual on the canvas) and `SOURCE` are constants.

## Input

Schema: [`city-executive-summary.input.schema.json`](./city-executive-summary.input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input city-executive-summary.input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `data` | object | yes | – | The data set, in the column names of the source model. |
| `data.cities` | array of object | yes | – | Every city of the scorecard. Its length is the "out of N cities" of the rank card, and its order is the order of the columns in the Compare view. Limits: at least 1 items. |
| `data.cities[].city` | string | yes | – | City name; the key that `rows[].city` and the selected `city` must match exactly. Limits: not blank. |
| `data.cities[].state` | string | no | – | Not used by this page. |
| `data.cities[].country` | string | no | – | Not used by this page. |
| `data.cities[].region` | string | no | – | Not used by this page. |
| `data.rows` | array of object | yes | – | One row per city and year. The trend sentence compares 2015 with 2024 (fixed), so the page expects those ten years. |
| `data.rows[].city` | string | yes | – | City the row belongs to. A city that `cities` does not list counts in the averages of all cities only. Limits: not blank. |
| `data.rows[].year` | integer | yes | – | Calendar year. |
| `data.rows[].LivabilityComposite` | number \| null | no | – | Livability score; higher is better. Drives the first two cards and metric 0. Missing or null: no value for that city and year (the row is skipped in every average); anything else that is no finite number throws. |
| `data.rows[].HousingAffordabilityIndex` | number \| null | no | – | Housing cost index; lower is better. Metric 1. Missing or null: no value for that city and year (the row is skipped in every average); anything else that is no finite number throws. |
| `data.rows[].TransitScore` | number \| null | no | – | Transit score; higher is better. Metric 2. Missing or null: no value for that city and year (the row is skipped in every average); anything else that is no finite number throws. |
| `data.rows[].GreenSpacePct` | number \| null | no | – | Green space in per cent; higher is better. Metric 3 (no tile). Missing or null: no value for that city and year (the row is skipped in every average); anything else that is no finite number throws. |
| `data.rows[].EmissionsIndex` | number \| null | no | – | Emissions index; lower is better. Metric 4. Missing or null: no value for that city and year (the row is skipped in every average); anything else that is no finite number throws. |
| `city` | string \| null | no | `null` | The selected city, one of data.cities. null or missing: "All Cities" (averages over every city, no rank). A name that is not listed throws; a listed city without a row for the year has empty cards. Limits: not blank. |
| `year` | integer \| null | no | `null` | The selected year for the four cards and for the Compare and Ranking views. null or missing: the cards average all years, the views use the latest year of the data, and the header prints the current calendar year (source behaviour) unless allYearsLabel is given. A year without any row throws. |
| `metricOrder` | integer \| null | no | `0` | The metric of the tiles and of the Trend, Compare and Ranking views: 0 Livability Index, 1 Housing Affordability, 2 Transit Quality, 3 Green Space, 4 Emissions. Green Space has no tile, so with 3 no tile is marked. The four cards do not depend on it. null or missing: 0. Another value throws. Limits: ≥ 0, ≤ 4. |
| `view` | "Trend" \| "Compare" \| "Ranking" | no | `"Trend"` | Which of the three views the right-hand panel shows. Any other value shows Trend. |
| `tileImages` | object | no | – | Your picture for a metric tile, keyed by metric order. A tile without an entry, or with a URL that is not https, a relative path or an image data URI, keeps the placeholder drawing of this repository. |
| `tileImages.0` | string | no | – | Image URL for the tile of metric 0. Shown with an empty text alternative (the tile has a text label). |
| `tileImages.1` | string | no | – | Image URL for the tile of metric 1. Shown with an empty text alternative (the tile has a text label). |
| `tileImages.2` | string | no | – | Image URL for the tile of metric 2. Shown with an empty text alternative (the tile has a text label). |
| `tileImages.4` | string | no | – | Image URL for the tile of metric 4. Shown with an empty text alternative (the tile has a text label). |
| `decimal` | string | no | `"."` | Decimal separator of the chart labels, the Compare columns and the Ranking table (the source screenshot uses a comma). The cards and sentences always use a full stop. |
| `allYearsLabel` | string \| null | no | `null` | Text for the header after "Year:" when no year is selected, for example "All years". Without it the header prints the current calendar year, as the source does. Limits: not blank. |
<!-- usage:end input -->

### What throws

Every error names the field. `renderExecutiveSummary`, `mountExecutiveSummary`, its `update` and `computeExecutiveModel` check the same things.

<!-- usage:begin throws city-executive-summary.input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, an array) | `TypeError` | `input must be an object` |
| `data` missing | no data | `TypeError` | `data must have cities and rows arrays` |
| `data.rows` missing | rows missing or not an array (an empty array is a page without data yet) | `TypeError` | `data must have cities and rows arrays` |
| `data.cities` missing | cities missing or not an array | `TypeError` | `data must have cities and rows arrays` |
| `data.cities[0].city` missing | a city without a name | `TypeError` | `data.cities[0].city must be a non-empty string` |
| `data.cities[1].city` = `"Port Maren"` | a city listed twice (a rule JSON Schema cannot express) | `RangeError` | `data.cities[1].city "Port Maren" is listed twice` |
| `data.rows[3]` = `null` | a row that is not an object | `TypeError` | `data.rows[3] must be an object` |
| `data.rows[0].city` missing | a row without a city | `TypeError` | `data.rows[0].city must be a non-empty string` |
| `data.rows[0].year` missing | a row without an integer year | `TypeError` | `data.rows[0].year must be an integer year` |
| `data.rows[0].TransitScore` = `"62.3"` | a score that is neither a finite number nor null | `TypeError` | `data.rows[0].TransitScore must be a finite number or null` |
| `city` = `""` | empty, blank or not a string | `TypeError` | `city must be a non-empty string` |
| `city` = `"Nowhere"` | a city that data.cities does not list (a rule JSON Schema cannot express) | `RangeError` | `city "Nowhere" is not in data.cities` |
| `year` = `"2024"` | a year that is not an integer | `TypeError` | `year must be an integer year` |
| `year` = `2030` | a year without any row (a rule JSON Schema cannot express) | `RangeError` | `year 2030 has no row in data.rows` |
| `metricOrder` = `9` | a number other than 0 to 4 | `RangeError` | `metricOrder must be an integer from 0 to 4` |
| `metricOrder` = `"1"` | not a number | `TypeError` | `metricOrder must be an integer from 0 to 4` |
| `allYearsLabel` = `" "` | empty, blank or not a string | `TypeError` | `allYearsLabel must be a non-empty string` |
| `tileImages` = `"./transit.webp"` | tileImages is not an object keyed by metric order (a string, an array) | `TypeError` | `tileImages must be an object { metric order: url }` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks city-executive-summary.input.schema.json -->
| Input | Result (no error) |
|---|---|
| `city` missing | "All Cities": averages over all cities (livability 65.8, gap +0.0), and the rank card has no rank. |
| `year` missing | The cards show the mean of all years (60.8 instead of 63.4); the views still use 2024. The header prints the current calendar year, and computeExecutiveModel(data, state).warnings says so. |
| `metricOrder` missing | Livability Index. |
| `metricOrder` = `3` | Green Space is charted although it has no tile. |
| `view` missing | The Trend view. |
| `view` = `"trend"` | Not one of the three names (they start with a capital): the Trend view. |
| `view` = `"Ranking"` | The ranking table with its three image columns. |
| `view` = `"Compare"` | The column chart of every city's gap to the benchmark. |
| `decimal` = `","` | Chart labels with a comma; the cards keep the full stop. |
| `tileImages` = `{"2": "./transit.webp"}` | The Transit tile shows your picture. |
| `allYearsLabel` = `"All years"` | No effect while a year is selected; with `year: null` the header reads "Year: All years". |
| `data.rows[0].TransitScore` = `null` | A blank score for one year (2015 here): skipped in the averages. |
<!-- usage:end fallbacks -->

Not refused, but named by `computeExecutiveModel(data, state).warnings`: several rows for one city and year (they are averaged), rows of a city that is not listed, a score outside 0 to 100.

## Hard-wired copy

Everything except city names and numbers. Angle brackets mark inserted values.

<!-- usage:begin hard-wired -->
- `Executive Summary; City: / Metric: / Year: (header); All Cities (no city selected)`
- `Choose a Page; Welcome, Executive Summary, Performance, Ranking, Temporal Analysis; Tutorial; SUPPORT (navigation)`
- `Avg Livability Score, All Cities Avg, Gap; City Rank, Rank Context, out of <n> cities, Performance Tier, Upper Tier / Middle Tier / Lower Tier`
- `Strongest Dimension, Weakest Dimension, Dimension Value, Gap vs Avg, <gap> vs avg; Housing Affordability / Transit Score / Green Space / Emissions`
- `Quick Guide, Rank Insights and the explanation paragraph of each card`
- `Select a Metric Below to Begin; Choose from the metrics below to explore city performance trends and insights; Livability Index, Housing Affordability, Transit Quality, Emissions (tiles)`
- `Trend, Compare, Ranking (view switch)`
- `<city> <metric> is improving|declining|stable <pct> over 10 years; YoY (<year - 1>–<year>): <change> pts; <n> of <n> years above avg`
- `<city> <metric> (<value> pts) <pct> above|below benchmark; <n> cities above avg (<value> pts); <city> leads (<value>)`
- `Rank: #<n>; Current Value: <value> pts; Biggest YoY gain: <city> (<change> pts); Rank, City, Value, 10y Trend, Yoy, Gap (table)`
- `Benchmark (chart legend); Filters: choose a city or year; Notifications (button names)`
<!-- usage:end hard-wired -->

The thresholds are fixed too: "improving" or "declining" is a change of more than 2 points between 2015 and 2024; the tiers are the top third, the middle third and the rest of the ranking; "over 10 years" is printed for any data.

## Theming

`--cty-font` and `--cty-font-semibold` are **declared on `.cty` itself**: a value set on `:root` or a wrapper is ignored (measured). Override them with a rule on `.cty`.

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--cty-k` | `1` | `.cty` | Scale of the 1280 × 720 canvas: container width ÷ 1280, at most 1.5. Set by mountExecutiveSummary on every resize; without it the canvas stays at 1:1. Do not set it yourself. |
| `--cty-font` | `'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif` | `.cty` | Font stack of the page frame, the navigation, tiles, charts and table. The page header carries the source's inline "Segoe UI" and does not follow it. |
| `--cty-font-semibold` | `'Segoe UI Semibold', 'Segoe UI', system-ui, sans-serif` | `.cty` | Font stack of the two semibold titles: the navigation title and the title above the metric tiles. |
| `--x` | none | not declared, read without a fallback | Internal: left edge of a visual on the canvas, written into the markup from the report layout. |
| `--y` | none | not declared, read without a fallback | Internal: top edge of a visual on the canvas. |
| `--w` | none | not declared, read without a fallback | Internal: width of a visual on the canvas. |
| `--h` | none | not declared, read without a fallback | Internal: height of a visual on the canvas. |
| `--z` | `0` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: stacking order of a visual, as in the report. |
<!-- usage:end css-vars -->

There are no colour properties. The page's colours are literals in the stylesheet, in the frame drawing and in the inline styles that the ported measures bring with them; restyling means editing those. The matching values are collected as tokens in [`design-systems/city.css`](../design-systems/city.css) (`--city-nav-bg`, `--city-accent`, `--city-canvas`, …), which this page does not read.

## Sizing and responsive behaviour

- Give the host a width; the height follows. From 1000 px host width the page is the 1280 × 720 canvas scaled to the host (factor = width ÷ 1280, at most 1.5), so at 1280 px it is 720 px tall and at 1000 px about 563 px.
- Below 1000 px the canvas is given up for a stacked layout: navigation bar, header, cards two abreast, tiles, view switch, panel. Up to 520 px the cards go one per row. The filter and bell buttons are hidden in this layout.
- The scaling and the choice of layout are made by `mountExecutiveSummary` (a resize observer). String output alone stays at 1:1: 1280 px wide from 1000 px container width, stacked below.
- The example page shows no horizontal overflow at 1440 and 390 px (measured).

## Interaction and accessibility

What you can rely on (after `mountExecutiveSummary`):
- The four cards are focusable groups with a name; their explanation shows on hover, on keyboard focus and on tap (touch or pen), and Esc closes it.
- The metric tiles are a radio group: click or arrow keys choose a metric and keep the focus on the chosen tile. The view switch is three buttons with `aria-pressed`. The navigator is a list in a `nav` with `aria-current` on this page.
- The line chart has a text description that lists every year with the city's value and the benchmark.
- `prefers-reduced-motion: reduce` removes the card and tile transitions and draws the trend lines of the ranking at once (the page is drawn again when the setting changes); `forced-colors: active` is handled in the stylesheet.

Known gaps:
- Every tile and view change re-renders the whole page; focus is put back on the control that was used, other state (an open card) is lost.
- A second tap on an open card closes it here, but a mouse click does nothing although the cards show a pointer cursor.
- Text sizes are the report's (9 to 12 px for most labels) and shrink with the canvas between 1000 and 1280 px.
- In the stacked layout the filter and bell actions are not reachable.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderExecutiveSummary` and `computeExecutiveModel` need no DOM. The string is a complete picture of one state, but nothing in it reacts and the canvas is not scaled; mount on the same host in the browser to get both (the mount re-renders, it does not attach). City names and the `decimal` text are escaped.

## Limits and deviations worth knowing

- The sidebar art, the emblem and the tile pictures are this repository's own drawings: the source's photographs and event logo are not included (SOURCE.md D1). Pass `tileImages` for your own pictures.
- The filter, notification and Tutorial buttons only report through `onAction` (SOURCE.md D9); the full report (`city-report.mjs`) wires them.
- Without a selected year the header prints today's year, whatever the data holds (source behaviour, `SELECTEDVALUE(Year, YEAR(TODAY()))`). Pass `allYearsLabel: 'All years'` to print that text instead.
- The strongest and weakest dimension are chosen among housing, transit, green space and emissions; livability is not a candidate. With no city selected both cards name the same dimension with a gap of +0.0.
- The trend sentence always compares 2015 with 2024 and says "over 10 years"; data for other years leaves it at "stable" with no percentage. `warnings` says so.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [city-executive-summary.input.schema.json](./city-executive-summary.input.schema.json) · [usage-example.city-executive-summary.html](./usage-example.city-executive-summary.html) · evidence: [`docs/evidence/vf-05-city-exec/`](../../../docs/evidence/vf-05-city-exec/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
