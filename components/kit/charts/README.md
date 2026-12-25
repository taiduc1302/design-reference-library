# Chart kit

Line chart, bar and column chart, sparkline and delta pill for any data, in three looks taken from the ports: the City Sustainability Scorecard (`city`), the Assisted Report (`assisted`) and the Peaches report (`peaches`). The caller gives data and picks a style. No dependencies, no build step.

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
}, { title: 'On-time departures, %' });
// view.update(nextData, nextOptions); view.destroy();
</script>
```

`kit-charts.css` imports the ports' stylesheets. The `assisted` and `peaches` styles also need their typefaces (Instrument Sans, Jost): link `components/fidelity/fonts/fonts.css` before `kit-charts.css`, as the ports do; a font file is fetched only when a chart uses it, and without the sheet the charts fall back to the system sans-serif. A project that uses one look may delete the `@import` lines of the others. Every example is live in [`examples/gallery.html`](./examples/gallery.html) (serve the repository root over HTTP).

## Charts

| Function (`render…` / `mount…`) | Styles | Limits |
|---|---|---|
| `LineChart` | `city` (default): direct labels on first, last and turning points, legend; `city-temporal`: title, subtitle, right-hand value axis; `assisted`: nice value axis from zero, smoothed line, optional gradient area, dark or paper surface; `peaches`: one soft line with every value printed, the highest and lowest point called out and the largest rises and falls marked | 1 primary + 3 series + 2 benchmarks, 240 points; `peaches`: 1 series |
| `BarChart` | `city`, with `orientation: 'vertical'` (columns from a reference line) or `'horizontal'` (ranking bars); `assisted`: horizontal bars, name on the left, value at the bar's end, one bar accented; `peaches`: share bars, two series whose parts split each row 100 % | 1 series (`peaches`: exactly 2), 40 categories; `assisted` and `peaches` are horizontal only |
| `Sparkline` | `city`; `assisted`: accent line over a fading area, inline SVG | 1 series, 500 points |
| `DeltaPill` | `city` | one value |

**Data.** `{ categories: (string | number)[], series: [{ name, values: (number | null)[], role? }] }`. `role` is `primary` (first series by default), `series` or `benchmark`. `null` is a gap; an empty list draws an empty state. Values are 0 or between 1e-100 and 1e100 in size; anything else is refused. The default format prints one decimal: small values need `format: { decimals }` or a function. Categories that are all rising numbers give a continuous axis. The delta pill also takes `{ value, previous }` or `{ delta }`.

**Options of every chart:** `style`, `title` (also the accessible name), `description` (replaces the generated text alternative), `format: { decimals, prefix, suffix, compact, sign, grouping }` or a function, `locale` / `decimal`. `LineChart` and `BarChart` also take `width`, `height` and `table: true` (adds a visually hidden data table); line charts take `maxLabelChars` (2 or more) for the category labels. `highlight` must name one of the categories.

| Chart | Further options |
|---|---|
| `LineChart`, `city` styles | `axis: 'smart' \| 'data' \| { min, max }`, `subtitle` and `titleColor` (`city-temporal`) |
| `LineChart`, `assisted` | `surface: 'dark' \| 'paper'`, `axis: 'nice' \| { min, max }`, `area`, `markers`, `labels: 'all' \| 'last' \| 'none'`, `categoryStep` (label every n-th category), `padding: { left, right, top, bottom }`, `legend`, `colors: { series, benchmark }` |
| `LineChart`, `peaches` | `axis: 'data' \| 'zero'` (zero in view, with its line), `callouts: true \| false \| { high, low }` (captions, default PEAK and LOW), `changeMarks`, `changeLabels: [rise, fall]`, `subtitle`, `badge`, `header`, `colors: { line, high, low, accent }` |
| `BarChart`, `city` | `orientation`, `reference: number \| { value, label }`, `highlight: category`, `sort`, `rampStep` (grey ramp by distance from the reference), `subtitle` |
| `BarChart`, `assisted` | `surface` (default `'paper'`), `sort`, `highlight: category \| 'max' \| false` (default: the largest value), `colors: { bar, highlight }` |
| `BarChart`, `peaches` | `focusSeries: name` (the other part is dimmed and loses its percentages), `highlight: category` (the other rows are dimmed), `sort` (by the share of the first part, or of the one in focus), `subtitle`, `hint` (small caption top right), `colors: { first, second }` |
| `Sparkline`, `city` | `width`, `height`, `fluid`, `markers: 'extremes' \| 'selected' \| 'none'`, `selected: category`, `lowerIsBetter`, `axisLabels`, `colors`, `animate` |
| `Sparkline`, `assisted` | `surface`, `width` (300), `height` (42), `fluid`, `colors: { line }` |
| `DeltaPill` | `at: category`, `highlight: 'top3' \| 'sign' \| 'none'`, `lowerIsBetter`, `colors`, `width`, `height` |

`assisted` and `peaches` also take `id` (prefix of the gradient and clip-path ids; default: a hash of the finished drawing, in a mounted chart with the number of the mount, so two different charts on one page never share an id; when the same chart is written twice as a string and the first copy may be hidden, give each an `id`) and `measure: (text, cssFont) => px`. The `assisted` plot is laid out from the width of its axis labels: a mounted chart measures them with a canvas, a string render estimates them unless you pass a measurer (for example from a server-side canvas).

An area chart is `LineChart` with `style: 'assisted', area: true`.

## Colours

Set the custom properties on `.kc` or any ancestor: `--kc-series-1` … `--kc-series-4`, `--kc-benchmark`, `--kc-label`, `--kc-grid`, `--kc-reference`, `--kc-highlight`, `--kc-bar`, `--kc-ramp-1` … `--kc-ramp-4`, `--kc-focus`, `--kc-surface`. Defaults are the author's values. The sparkline and the pill are SVG images, as in the source report, so CSS cannot reach inside them: use `options.colors`. The `assisted` and `peaches` charts carry their colours as attributes of the markup, as their ports do: recolour them with `options.colors` too (`--kc-surface` and `--kc-focus` apply to them). An `assisted` chart paints its own surface, because its inks are made for it: `#0d0d0d` (dark) or white (paper).

## Behaviour and accessibility

- A mounted line or bar chart is one Tab stop. Arrow keys, Home and End read the values in a tooltip and a polite live region; Escape closes it. Pointer hover shows the same tooltip.
- Each chart has an accessible name and a text alternative with the range, low and peak.
- `prefers-reduced-motion` removes the entrance motion. `forced-colors` keeps the marks visible: the City charts take system colours; the `assisted` and `peaches` charts keep the author's colours on their own surface (a plate), with the focus ring and tooltip in system colours.
- A missing value (`null`) is a gap: lines and areas stop and start again, a bar row keeps its place without a bar, and the text alternative says "no data".
- There is no dark-mode switch: the `city` and `peaches` looks are light, `assisted` has its dark and its paper surface (`options.surface`).
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme, touch devices.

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

The two `*FromRows` / `pillSvg` functions were added to the City ports for the kit; the ports' own output did not change. The Assisted Report and Peaches ports were not changed: their specs are tied to the report's own figures, so `assisted.mjs` and `peaches.mjs` draw with the ports' exported functions in the ports' order, and the checks below hold the two together.

Additions that the sources do not have: smart label thinning, tooltips and keyboard access, more than two lines, colour roles, the reference line and value plates on ranking bars, empty and stress states; in `assisted` gaps, several series with a legend and negative bars; in `peaches` labels and number formats of your own (the source prints years and its own units), a single point, rows without data.

What the Peaches port does not have: a column chart. Its pages hold the trend chart and the share bars (both here), a share ring, a waffle and a tile map (not in the kit).

## Checks

- `node --test components/tests/kit-charts.test.mjs`
- `python scripts/qa_kit_charts.py` — pixel equivalence with the ports, the gallery at 1440 / 1024 / 768 / 390 / 320 px with and without reduced motion, keyboard walk, hostile host CSS, forced colours. Evidence: [`docs/evidence/kit-charts/`](../../../docs/evidence/kit-charts/).

Equivalence, for each style: the port's chart with the source page's data beside the kit chart fed the same data, same Chromium, device pixel ratio 2; 0 changed pixels are required, for the string render and for the mounted chart.

| Style | Charts of the port rebuilt through the kit |
|---|---|
| `city`, `city-temporal` | Executive Summary line and column chart, five Temporal Analysis charts, five ranking bar charts, sparklines, pills |
| `assisted` | quarterly area chart (1104 × 420), margin line with markers (588 × 300), segment bars (588 × 300), two KPI sparklines (302 × 42) |
| `peaches` | Overview trend chart in three states (production, trade balance with the zero line, one country with two missing years; 566 × 191, the plot without the page's header), Trade share bars in three states (469 × 280, whole visual) |

Where equality is not reached: the `assisted` plot starts where its axis labels end. A plain string render has no canvas and estimates their width, so its plot edge sits a few pixels off the port's: on 2026-12-25 that changed 0.04 % of the pixels of the area chart, 0.69 % of the margin line and 1.59 % of the segment bars. With `options.measure`, and in a mounted chart, the difference is 0; the script requires that and holds the estimate under 3 %.

Not built: radar, donut, heatmap, waterfall and stacked bar charts, the Assisted Report's waterfall, heatmap and donut as kit charts, and a vertical (column) form of the `assisted` and `peaches` bars. For a radar use the port [`city-radar`](../../fidelity/city-radar/) (five fixed axes).
