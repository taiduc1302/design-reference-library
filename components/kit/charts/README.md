# Chart kit

Line chart, bar and column chart, sparkline and delta pill in the look of the City Sustainability Scorecard port, for any data. No dependencies, no build step.

```html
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

`kit-charts.css` is the only sheet to link: it imports the ports' stylesheets. Every example is live in [`examples/gallery.html`](./examples/gallery.html) (serve the repository root over HTTP).

## Charts

| Function (`render…` / `mount…`) | Styles | Limits |
|---|---|---|
| `LineChart` | `city` (default): direct labels on first, last and turning points, legend; `city-temporal`: title, subtitle, right-hand value axis | 1 primary + 3 series + 2 benchmarks, 240 points |
| `BarChart` | `city`, with `orientation: 'vertical'` (columns from a reference line) or `'horizontal'` (ranking bars) | 1 series, 40 categories |
| `Sparkline` | `city` | 1 series, 500 points |
| `DeltaPill` | `city` | one value |

**Data.** `{ categories: (string | number)[], series: [{ name, values: (number | null)[], role? }] }`. `role` is `primary` (first series by default), `series` or `benchmark`. `null` is a gap; an empty list draws an empty state. Categories that are all rising numbers give a continuous axis. The delta pill also takes `{ value, previous }` or `{ delta }`.

**Options of every chart:** `style`, `title` (also the accessible name), `description` (replaces the generated text alternative), `format: { decimals, prefix, suffix, compact, sign, grouping }` or a function, `locale` / `decimal`. `LineChart` and `BarChart` also take `width`, `height` and `table: true` (adds a visually hidden data table).

| Chart | Further options |
|---|---|
| `LineChart` | `axis: 'smart' \| 'data' \| { min, max }`, `subtitle` and `titleColor` (`city-temporal`) |
| `BarChart` | `orientation`, `reference: number \| { value, label }`, `highlight: category`, `sort`, `rampStep` (grey ramp by distance from the reference), `subtitle` |
| `Sparkline` | `width`, `height`, `fluid`, `markers: 'extremes' \| 'selected' \| 'none'`, `selected: category`, `lowerIsBetter`, `axisLabels`, `colors`, `animate` |
| `DeltaPill` | `at: category`, `highlight: 'top3' \| 'sign' \| 'none'`, `lowerIsBetter`, `colors`, `width`, `height` |

## Colours

Set the custom properties on `.kc` or any ancestor: `--kc-series-1` … `--kc-series-4`, `--kc-benchmark`, `--kc-label`, `--kc-grid`, `--kc-reference`, `--kc-highlight`, `--kc-bar`, `--kc-ramp-1` … `--kc-ramp-4`, `--kc-focus`, `--kc-surface`. Defaults are the author's values. The sparkline and the pill are SVG images, as in the source report, so CSS cannot reach inside them: use `options.colors`.

## Behaviour and accessibility

- A mounted line or bar chart is one Tab stop. Arrow keys, Home and End read the values in a tooltip and a polite live region; Escape closes it. Pointer hover shows the same tooltip.
- Each chart has an accessible name and a text alternative with the range, low and peak.
- `prefers-reduced-motion` removes the entrance motion. `forced-colors` keeps the marks visible.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme, touch devices.

## Where the look comes from

"City Sustainability Scorecard" by Gus Bavia, MIT ([licence copy](./LICENSE-city-sustainability-scorecard.txt)), `gusbavia/city-sustainability-scorecard` at `87020be37c73b8b5e34c91407919987e55e75780`. Provenance per file is in the `SOURCE.md` of each port.

| Kit chart | Port function it is built on |
|---|---|
| Line, `city` | `city-dashboard/city-native.mjs` (`LINE_CHART`, `monotonePath`, `labelIndexes`, `niceStep`), `city-data.mjs` (`smartAxis`) |
| Line, `city-temporal` | `city-dashboard/city-report-native.mjs` (`TEMPORAL_CHART`, `autoAxis`, `axisTicks`) |
| Columns | geometry of `renderColumnChart` in `city-native.mjs`, `city-data.mjs` (`barChartColor`) |
| Ranking bars | `city-report-native.mjs` (`BAR_CHART`, `tickStep`) |
| Sparkline | `city-trend-sparkline.mjs` (`sparklineSvgFromRows`) |
| Delta pill | `city-yoy-pill.mjs` (`pillSvg`, `PILL_COLORS`) |

The two `*FromRows` / `pillSvg` functions were added to the ports for the kit; the ports' own output did not change.

Additions that the source does not have: smart label thinning, tooltips and keyboard access, more than two lines, colour roles, the reference line and value plates on ranking bars, empty and stress states.

## Checks

- `node --test components/tests/kit-charts.test.mjs`
- `python scripts/qa_kit_charts.py` — pixel equivalence with the ports, the gallery at 1440 / 1024 / 768 / 390 / 320 px with and without reduced motion, keyboard walk, hostile host CSS, forced colours. Evidence: [`docs/evidence/kit-charts/`](../../../docs/evidence/kit-charts/).

Not built: radar, donut, heatmap, waterfall and area charts, and the Assisted Report and Peaches chart styles. For a radar use the port [`city-radar`](../../fidelity/city-radar/) (five fixed axes).
