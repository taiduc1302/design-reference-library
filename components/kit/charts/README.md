# Chart kit

Ten chart types for any data in a neutral look of their own (`plain`, light and dark, no stylesheet needed). Line chart, bar and column chart, sparkline and delta pill also come in three looks taken from the ports: the City Sustainability Scorecard (`city`), the Assisted Report (`assisted`) and the Peaches report (`peaches`). Stacked bars, donut, waterfall, calendar heatmap, bullet and scatter chart also come in the City colours, as the kit's own code. The caller gives data and picks a style. No dependencies, no build step.

```html
<link rel="stylesheet" href="components/fidelity/fonts/fonts.css"><!-- only for the assisted and peaches styles -->
<link rel="stylesheet" href="components/kit/charts/kit-charts.css">
<div id="chart"></div>
<script type="module">
import { mountLineChart } from './components/kit/charts/index.mjs';

const view = mountLineChart(document.querySelector('#chart'), {
  categories: ['Jan', 'Feb', 'Mar', 'Apr'],
  series: [
    { name: 'Harbour Loop', values: [91.2, 89.8, 92.4, 93.1] },
    { name: 'Network average', role: 'benchmark', values: [90.1, 90.3, 90.9, 91.0] },
  ],
}, { style: 'plain', title: 'On-time departures, %' });
// view.update(nextData, nextOptions); view.destroy();
</script>
```

`kit-charts.css` imports the ports' stylesheets. The `assisted` and `peaches` styles also need their typefaces (Instrument Sans, Jost): link `components/fidelity/fonts/fonts.css` before `kit-charts.css`, as the ports do; a font file is fetched only when a chart uses it, and without the sheet the charts fall back to the system sans-serif. A project that uses one look may delete the `@import` lines of the others. Every example is live in [`examples/gallery.html`](./examples/gallery.html) (serve the repository root over HTTP).

## The plain style

`style: 'plain'` is the neutral look that goes with the other kits: Inter, one accent, light and dark. Take it unless the page is to look like one of the three reports. Every chart has it, and **it needs no stylesheet**: the rules travel inside the drawing, so the same string works in a page, on a slide of the deck kit and in a printed document. As the figure of a slide it grows with the slide.

```js
renderLineChart(data, { style: 'plain', title: 'Ridership', width: 640, theme: 'dark' });
```

- `theme`: `'light'` (default), `'dark'` or `'auto'` (follows the system). The default style is `city`, and that has a light look only: `'dark'` and `'auto'` without `style: 'plain'` are refused. The chart paints no ground; it stands on that of the page.
- Colours and typeface come from the page: `--look-accent`, `--look-text`, `--look-muted`, `--look-line`, `--look-surface`, `--look-font`, `--look-series-2` … `-6`, `--look-good`, `--look-bad`, and the same names after `--look-dark-` for the dark theme. All of them with their values: `PLAIN_ROLES` in [`plain-css.mjs`](./plain-css.mjs). The `--kc-…` properties below are for the other styles.
- Load Inter for the exact look ([`../type/type.css`](../type/)); without it the system's typeface is taken. A string render lays its text out with the widths of Inter, which are built in; a mounted chart measures the typeface of the page and is drawn again when that has loaded.
- `LineChart` also takes `axis: 'nice' | 'zero' | { min, max }`, `area: true` (one line, from zero), `labels: 'last' | 'all' | 'none'` and `reference: { value, label? }`. The names stand at the ends of the lines while they fit there, otherwise in a legend. Two benchmarks have two kinds of dashes. Dates (`'2027-03-01'`) and rising numbers stand on a true scale.
- `BarChart` draws one to three series side by side, with `orientation: 'auto' | 'vertical' | 'horizontal'`, `sort`, `highlight` (one bar picked out, the others quiet), `reference` and `labels`. Every bar carries its value; the axis comes back where the values do not fit. A fixed `axis` must hold zero.
- The name of a `reference` line stands at the line where it is free of bars, values and data lines, otherwise in the legend. The line itself stops at a value.
- `labels: 'all'` writes the values of the first line beside their points, clear of that line; one that finds no free place is left out, and the tooltip has it. The fixed `axis` of an `area` must hold zero.
- `Sparkline`: `area`, `width`, `height`. `DeltaPill`: an arrow and the change, `lowerIsBetter`, `highlight: 'sign' | 'none'`.

## Charts

| Function (`render…` / `mount…`) | Styles | Limits |
|---|---|---|
| `LineChart` | `city` (default): direct labels on first, last and turning points, legend; `city-temporal`: title, subtitle, right-hand value axis; `assisted`: nice value axis from zero, smoothed line, optional gradient area, dark or paper surface; `peaches`: one soft line with every value printed, the highest and lowest point called out and the largest rises and falls marked | 1 primary + 3 series + 2 benchmarks, 240 points; `peaches`: 1 series |
| `BarChart` | `city`, with `orientation: 'vertical'` (columns from a reference line) or `'horizontal'` (ranking bars); `assisted`: horizontal bars, name on the left, value at the bar's end, one bar accented; `peaches`: share bars, two series whose parts split each row 100 % | 1 series (`peaches`: exactly 2), 40 categories; `assisted` and `peaches` are horizontal only |
| `Sparkline` | `city`; `assisted`: accent line over a fading area, inline SVG | 1 series, 500 points |
| `DeltaPill` | `city` | one value |
| `StackedBarChart` | `city`: columns or bars whose parts stack from the zero line; values or shares | 6 series, 40 categories |
| `DonutChart` | `city`: ring with the total in the hole; the legend prints share and value | 1 series, 6 parts, no negative values |
| `WaterfallChart` | `city`: steps that hang on the running total, with totals in between | 30 steps |
| `CalendarChart` | `city`: one square per day, a column per week, up to five colour steps | 1 series, 800 days |
| `BulletChart` | `city`: value bar, target line and up to four bands per row, one scale from zero | 1 value and 1 target per row, 30 rows, 3 range limits |
| `ScatterChart` | `city`: points of up to three groups, each with a shape of its own | 3 groups, 500 points |

**Data.** `{ categories: (string | number)[], series: [{ name, values: (number | null)[], role? }] }`. `role` is `primary` (first series by default), `series` or `benchmark`. `null` is a gap; an empty list draws an empty state. Values are 0 or between 1e-100 and 1e100 in size; anything else is refused. The default format prints one decimal: small values need `format: { decimals }` or a function. Categories that are all rising numbers give a continuous axis. The delta pill also takes `{ value, previous }` or `{ delta }`.

Three charts read their data in a shape of their own:

- `WaterfallChart`: `{ steps: [{ name, value, type? }] }`. A step adds its value; `type: 'total'` shows the running total. A total may leave its value out; a value that the steps do not add up to is refused, at any size (`options.tolerance` allows for rounding), and so is a step without a value.
- `CalendarChart`: the categories are ISO dates (`'2025-03-01'`) in any order. Days between the first and the last date that are not given count as missing.
- `ScatterChart`: `{ series: [{ name, points: [{ x, y, label? }] }] }`. A point without `x` or `y` is not drawn; the chart prints how many there are.

Totals, running totals and differences keep every digit that the values have, up to 15. Where a number finds no room beside or under its bar it is left out; the tooltip has it, and up to 24 rows the text alternative.

**Numbers.** There is no sign between the thousands unless you ask for it: `format: { decimals: 0, prefix: '$' }` prints `$47500`, with `grouping: true` it is `$47,500`. The sign follows `locale`. `compact: true` prints `$47.5K` with one decimal.

**Options of every chart:** `style`, `title` (also the accessible name), `description` (replaces the generated text alternative), `format: { decimals, prefix, suffix, compact, sign, grouping }` or a function, `locale` / `decimal`. Every chart but the sparkline and the pill also takes `width`, `height` (not the calendar) and `table: true` (adds a visually hidden data table); line charts take `maxLabelChars` (2 or more) for the category labels. `highlight` must name one of the categories.

| Chart | Further options |
|---|---|
| `LineChart`, `city` styles | `axis: 'smart' \| 'data' \| { min, max }`, `subtitle` and `titleColor` (`city-temporal`) |
| `LineChart`, `assisted` | `surface: 'dark' \| 'paper'`, `axis: 'nice' \| { min, max }`, `area`, `markers`, `labels: 'all' \| 'last' \| 'none'`, `categoryStep` (label every n-th category), `padding: { left, right, top, bottom }`, `legend`, `colors: { series, benchmark }` |
| `LineChart`, `peaches` | `axis: 'data' \| 'zero'` (zero in view, with its line), `callouts: true \| false \| { high, low }` (captions, default PEAK and LOW), `changeMarks`, `changeLabels: [rise, fall]`, `subtitle`, `badge`, `header`, `colors: { line, high, low, accent }` |
| `BarChart`, `city` | `orientation`, `reference: number \| { value, label? }`, `highlight: category`, `sort`, `rampStep` (grey ramp by distance from the reference), `subtitle` |
| `BarChart`, `assisted` | `surface` (default `'paper'`), `sort`, `highlight: category \| 'max' \| false` (default: the largest value), `colors: { bar, highlight }` |
| `BarChart`, `peaches` | `focusSeries: name` (the other part is dimmed and loses its percentages), `highlight: category` (the other rows are dimmed), `sort` (by the share of the first part, or of the one in focus), `subtitle`, `hint` (small caption top right), `colors: { first, second }` |
| `Sparkline`, `city` | `width`, `height`, `fluid`, `markers: 'extremes' \| 'selected' \| 'none'`, `selected: category`, `lowerIsBetter`, `axisLabels`, `colors`, `animate` |
| `Sparkline`, `assisted` | `surface`, `width` (300), `height` (42), `fluid`, `colors: { line }` |
| Stacked, donut, waterfall, calendar, bullet, scatter | `patterns: true` (a texture beside each colour, also for the bands of the bullet chart; calendar: squares that grow with the value), `words` (the few words the chart writes itself, for example `{ total: 'Gesamt' }`), `legend: false` (not calendar and donut), `emptyText` |
| `StackedBarChart` | `mode: 'value' \| 'share'`, `orientation: 'auto' \| 'vertical' \| 'horizontal'` (auto: columns while every name and every total fits), `sort: 'desc' \| 'asc'` (by total), `labels: false`, `shareDecimals`, `incomplete: [categories]` (their values are not all known: the total gets the asterisk of a missing part, in mode `share` the row stays empty) |
| `DonutChart` | `centerLabel`, `sort`, `labels: false` (shares on the ring), `shareDecimals` |
| `WaterfallChart` | `orientation`, `lowerIsBetter`, `tolerance` |
| `CalendarChart` | `weekStart: 'monday' \| 'sunday'`; `locale` also sets the names of days and months; the height follows from the weeks, so `height` is refused |
| `BulletChart` | `ranges: [80, 90]`, `rangeLabels` (one more than the limits), `axis: { min, max }` (must hold zero) |
| `ScatterChart` | `xLabel`, `yLabel`, `xFormat`, `yFormat`, `xAxis` / `yAxis: { min, max, zero }`, `labels: 'none' \| 'all' \| [point labels]` (a label that finds no free place is left out; the tooltip has it) |
| `DeltaPill` | `at: category`, `highlight: 'top3' \| 'sign' \| 'none'`, `lowerIsBetter`, `colors`, `width`, `height` |

`assisted` and `peaches` also take `id` (prefix of the gradient and clip-path ids; default: a hash of the finished drawing, in a mounted chart with the number of the mount, so two different charts on one page never share an id; when the same chart is written twice as a string and the first copy may be hidden, give each an `id`) and `measure: (text, cssFont) => px`. The `assisted` plot is laid out from the width of its axis labels: a mounted chart measures them with a canvas, a string render estimates them unless you pass a measurer (for example from a server-side canvas).

An area chart is `LineChart` with `area: true`, in the styles `plain` and `assisted`.

## Colours

Set the custom properties on `.kc` or any ancestor: `--kc-series-1` … `--kc-series-6`, `--kc-benchmark`, `--kc-label`, `--kc-grid`, `--kc-reference`, `--kc-highlight`, `--kc-bar`, `--kc-ramp-1` … `--kc-ramp-4`, `--kc-focus`, `--kc-surface`. Defaults are the author's values. The sparkline and the pill are SVG images, as in the source report, so CSS cannot reach inside them: use `options.colors`. The `assisted` and `peaches` charts carry their colours as attributes of the markup, as their ports do: recolour them with `options.colors` too (`--kc-surface` and `--kc-focus` apply to them). An `assisted` chart paints its own surface, because its inks are made for it: `#0d0d0d` (dark) or white (paper).

The kit's own charts add `--kc-ink` (names and values), `--kc-on-series-1` … `-6` (text on a part), `--kc-positive`, `--kc-negative` and `--kc-total` (waterfall), `--kc-level-1` … `-5` (calendar) and `--kc-band-1` … `-4` (bullet). A colour is never the only sign: parts stand in the order of the legend and carry their value where it fits, waterfall labels have a sign, scatter groups have a shape, the calendar legend prints the limits of its steps. If you change a part's colour, check the text on it: the defaults have a contrast of 4.5:1 or more.

## Behaviour and accessibility

- A mounted line or bar chart is one Tab stop. Arrow keys, Home and End read the values in a tooltip and a polite live region; Escape closes it. Pointer hover shows the same tooltip; on a touch screen a tap shows it and leaves it there, a second tap or one beside the chart takes it away.
- Each chart has an accessible name and a text alternative with the range, low and peak; the kit's own charts name every value up to 24 rows or points, the calendar gives extremes and monthly averages.
- In the calendar Up and Down move by a day, Left and Right by a week. On the donut the pointer finds a part on the ring and in the legend.
- `prefers-reduced-motion` removes the entrance motion (the kit's own charts have none). `forced-colors` keeps the marks visible: the City charts take system colours; the kit's own charts replace hue by outline and texture; the `assisted` and `peaches` charts keep the author's colours on their own surface (a plate), with the focus ring and tooltip in system colours.
- A missing value (`null`) is a gap: lines and areas stop and start again, a bar row keeps its place without a bar, and the text alternative says "no data". In a stacked bar the total gets an asterisk, which also stands without a number (`labels: false`, or no room for it), or in share mode the row stays empty; the donut calls its sum the known total; a missing calendar day is an outline. Shares are never rounded to 0 % or 100 % unless that is what they are ("<1%").
- On paper a mounted chart wider than 640 px is drawn anew at that width and fills its place, so that its words keep their size (`beforeprint`; not with a fixed `width`). On a sheet across they come out larger. A chart that stands in a narrow column on paper is still made smaller: let it take the whole width there.
- On a page that is read from the right (`dir="rtl"`) the drawings and their tooltips still run from left to right, in every style.
- `theme` is for the `plain` style, in the others `'dark'` and `'auto'` are refused. The `city` and `peaches` looks are light, `assisted` has its dark and its paper surface (`options.surface`).
- Checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library). Touch is emulated. Not run: screen readers, a real Windows contrast theme, a real phone.

## Where the look comes from

Three reports by Gus Bavia, each MIT, each through its port in `components/fidelity/` (provenance per file is in the port's `SOURCE.md`):

| Style | Source | Pinned commit | Licence copy |
|---|---|---|---|
| `city`, `city-temporal` | `gusbavia/city-sustainability-scorecard` | `87020be37c73b8b5e34c91407919987e55e75780` | [LICENSE-city-sustainability-scorecard.txt](./LICENSE-city-sustainability-scorecard.txt) |
| `assisted` | `gusbavia/assisted-report` | `93d90e32f713d51234150fd0a1725f9531967625` | [LICENSE-assisted-report.txt](./LICENSE-assisted-report.txt) |
| `peaches` | `gusbavia/the-world-of-peaches` | `0692068e53acf75550c0290824f0fc0aa6090a8a` | [LICENSE-the-world-of-peaches.txt](./LICENSE-the-world-of-peaches.txt) |

The fonts (Instrument Sans, Jost) are the copies in `components/fidelity/fonts/` under the SIL Open Font License.

| Kit chart | Port function it is built on |
|---|---|
| Line, `city` | `city-dashboard/city-native.mjs` (`LINE_CHART`, `monotonePath`, `labelIndexes`, `niceStep`), `city-data.mjs` (`smartAxis`) |
| Line, `city-temporal` | `city-dashboard/city-report-native.mjs` (`TEMPORAL_CHART`, `autoAxis`, `axisTicks`) |
| Columns | geometry of `renderColumnChart` in `city-native.mjs`, `city-data.mjs` (`barChartColor`) |
| Ranking bars | `city-report-native.mjs` (`BAR_CHART`, `tickStep`) |
| Sparkline | `city-trend-sparkline.mjs` (`sparklineSvgFromRows`) |
| Delta pill | `city-yoy-pill.mjs` (`pillSvg`, `PILL_COLORS`) |
| Line, bars and sparkline, `assisted` | `assisted-report/charts.mjs` (`niceScale`, `smoothPath`, `crisp`, `roundRectPath`, `fontString`, `COLORS`, `DARK`, `PAPER`); drawing order of its `lineChart`, `segmentBars` and `spark` specs |
| Line, `peaches` | arithmetic and element order of `buildTrendSvg` in `peaches-dashboard/peaches-measures.mjs`; styles of `peaches-dashboard.css` |
| Share bars, `peaches` | markup of `renderTradeBars` in `peaches-dashboard/peaches-page-trade.mjs`; styles of `peaches-dashboard.css` |

`StackedBarChart`, `DonutChart`, `WaterfallChart`, `CalendarChart`, `BulletChart` and `ScatterChart` are original code of this repository (`marks.mjs`, `scale.mjs` and one module per chart). The `plain` style is original code too (`plain.mjs`, `plain-css.mjs`). In style `city` the six types use the City report's colours, text sizes and gridlines; no chart of a source stands behind them and no equality with one is claimed.

The two `*FromRows` / `pillSvg` functions were added to the City ports for the kit; the ports' own output did not change. The Assisted Report and Peaches ports were not changed: their specs are tied to the report's own figures, so `assisted.mjs` and `peaches.mjs` draw with the ports' exported functions in the ports' order, and the checks below hold the two together.

Additions that the sources do not have: smart label thinning, tooltips and keyboard access, more than two lines, colour roles, the reference line and value plates on ranking bars, empty and stress states; in `assisted` gaps, several series with a legend and negative bars; in `peaches` labels and number formats of your own (the source prints years and its own units), a single point, rows without data.

What the Peaches port does not have: a column chart. Its pages hold the trend chart and the share bars (both here), a share ring, a waffle and a tile map (not in the kit).

## Checks

- `node --test components/tests/kit-charts.test.mjs components/tests/kit-chart-types.test.mjs components/tests/kit-chart-plain.test.mjs`
- `python scripts/qa_kit_charts.py` — pixel equivalence with the ports, the gallery at 1440 / 1024 / 768 / 390 / 320 px with and without reduced motion, keyboard walk, hostile host CSS, forced colours; for the kit's own charts also overlapping or cut-off labels at 1440 / 390 / 320 px, pointer and arrow keys, a different sign for every part in forced colours. `stress` measures the odd inputs of [`kit-chart-stress.mjs`](../../tests/kit-chart-stress.mjs) with Inter loaded, as a string and mounted, at 200 to 900 px; `paper` puts a chart of every type into a printed document and on slides. Style `plain` is also compared without `kit-charts.css` under the hostile host CSS. Evidence: [`docs/evidence/kit-charts/`](../../../docs/evidence/kit-charts/).

Equivalence, for each style: the port's chart with the source page's data beside the kit chart fed the same data, same Chromium, device pixel ratio 2; 0 changed pixels are required, for the string render and for the mounted chart.

| Style | Charts of the port rebuilt through the kit |
|---|---|
| `city`, `city-temporal` | Executive Summary line and column chart, five Temporal Analysis charts, five ranking bar charts, sparklines, pills |
| `assisted` | quarterly area chart (1104 × 420), margin line with markers (588 × 300), segment bars (588 × 300), two KPI sparklines (302 × 42) |
| `peaches` | Overview trend chart in three states (production, trade balance with the zero line, one country with two missing years; 566 × 191, the plot without the page's header), Trade share bars in three states (469 × 280, whole visual) |

Where equality is not reached: the `assisted` plot starts where its axis labels end. A plain string render has no canvas and estimates their width, so its plot edge sits a few pixels off the port's: on 2026-12-25 that changed 0.04 % of the pixels of the area chart, 0.69 % of the margin line and 1.59 % of the segment bars. With `options.measure`, and in a mounted chart, the difference is 0; the script requires that and holds the estimate under 3 %.

Not built: radar, matrix heatmap (rows by columns), stacked areas, the Assisted Report's waterfall, heatmap and donut in their own look, and a vertical (column) form of the `assisted` and `peaches` bars. For a radar use the port [`city-radar`](../../fidelity/city-radar/) (five fixed axes).
