/**
 * Equivalence pairs: for every kit chart, the fidelity port's chart drawn with the source page's data and
 * options (`port`) and the kit chart fed the same data in the uniform shape (`kit`). scripts/qa_kit_charts.py
 * renders both at the port's size in the same Chromium and requires a pixel difference of 0.00 %;
 * components/tests/kit-charts.test.mjs compares the markup where both sides are plain strings.
 *
 * port(target) / kit(target) fill a DOM element; portHtml() / kitHtml() exist where no DOM is needed.
 * `portFrame` is the markup around the port's chart (its root class and visual-container box); the chart goes into [data-slot].
 */
import { renderLineChart as portLineChart } from '../../../fidelity/city-dashboard/city-native.mjs';
import { computeExecutiveModel } from '../../../fidelity/city-dashboard/city-dashboard.mjs';
import { METRICS } from '../../../fidelity/city-dashboard/city-data.mjs';
import { REPLICA } from '../../../fidelity/city-dashboard/fixtures.mjs';
import { renderTemporalChart, TEMPORAL_CHART } from '../../../fidelity/city-dashboard/city-report-native.mjs';
import { temporalMeasures } from '../../../fidelity/city-dashboard/city-report-data.mjs';
import { TEMPORAL_REPLICA } from '../../../fidelity/city-dashboard/report-fixtures.mjs';
import { renderColumnChart } from '../../../fidelity/city-dashboard/city-native.mjs';
import { renderBarChart as portBarChart } from '../../../fidelity/city-dashboard/city-report-native.mjs';
import { rankingMeasuresPage } from '../../../fidelity/city-dashboard/city-report-data.mjs';
import { REPORT_STATES } from '../../../fidelity/city-dashboard/report-fixtures.mjs';
import { renderLineChart, mountLineChart } from '../line.mjs';
import { renderBarChart, mountBarChart } from '../bar.mjs';

const CITY_CSS = ['/components/fidelity/city-dashboard/city-dashboard.css', '/components/fidelity/city-dashboard/city-report.css'];
const fill = (html) => (target) => { const t = target.ownerDocument.createElement('template'); t.innerHTML = html; target.replaceChildren(t.content); };
const pair = (def) => ({ port: fill(def.portHtml()), kit: fill(def.kitHtml()), ...def });
/** City pairs: static markup on both sides, plus the mounted kit chart (canvas text measurement, tooltips wired). */
const kitPair = (render, mount) => (def) => pair({ ...def, kitHtml: () => render(def.data, def.options), kitMount: (target) => mount(target, def.data, def.options) });
const cityLinePair = kitPair(renderLineChart, mountLineChart);
const cityBarPair = kitPair(renderBarChart, mountBarChart);

// ---- Executive Summary "Compare" column chart and the Ranking page bar charts
const ranking = REPORT_STATES.ranking;
const rankingCharts = rankingMeasuresPage(ranking.data, { city: ranking.city, year: ranking.year });
const rankingPair = (chart) => cityBarPair({
  title: `Ranking bar chart — ${chart.title}`,
  css: CITY_CSS, size: { width: 180, height: 362 }, background: '#FFFFFF',
  // visual container 180 × 362 with padding 5 (data-pad='5')
  portFrame: "<div class='cty'><div data-slot style='box-sizing:content-box;padding:5px;width:170px;height:352px'></div></div>",
  kitFrame: "<div data-slot style='box-sizing:content-box;padding:5px;width:170px'></div>",
  portHtml: () => portBarChart(chart, { decimal: ranking.decimal ?? '.' }),
  data: { categories: chart.bars.map((b) => b.city), series: [{ name: chart.label, values: chart.bars.map((b) => b.value) }] },
  options: { style: 'city', orientation: 'horizontal', title: chart.title, subtitle: chart.subtitleText, highlight: ranking.city, height: 352 },
});

// ---- Executive Summary line chart (REPLICA = the figures on the author's screenshot, decimal comma)
const exec = computeExecutiveModel(REPLICA.data, REPLICA);
const execTitle = `${METRICS[exec.ctx.metricOrder].name}: selected city versus all-cities benchmark, ${exec.trend.series[0].year}–${exec.trend.currentYear}`;

// ---- Temporal Analysis charts (axes MEASURED on the author's screenshot)
const temporal = temporalMeasures(TEMPORAL_REPLICA.data, { city: TEMPORAL_REPLICA.city, year: TEMPORAL_REPLICA.year });
const temporalPair = (chart) => cityLinePair({
  title: `Temporal Analysis line chart — ${chart.title}`,
  css: CITY_CSS, size: { width: 464, height: 174 }, background: '#FFFFFF',
  // the port's chart sits in its 464 × 174 visual container (position: absolute children)
  portFrame: "<div class='cty'><div data-slot style='position:relative;width:464px;height:174px'></div></div>",
  portHtml: () => renderTemporalChart(chart, { axis: TEMPORAL_REPLICA.axes[chart.dim], decimal: TEMPORAL_REPLICA.decimal }),
  data: {
    categories: chart.series.map((p) => p.year),
    series: [{ name: 'Selected city', role: 'primary', values: chart.series.map((p) => p.city) }, { name: 'All cities', role: 'benchmark', values: chart.series.map((p) => p.bench) }],
  },
  options: { style: 'city-temporal', title: chart.title, subtitle: chart.subtitle, titleColor: chart.color, axis: TEMPORAL_REPLICA.axes[chart.dim], decimal: TEMPORAL_REPLICA.decimal,
    benchmarkOpacity: TEMPORAL_CHART.benchOpacity[chart.dim] ?? TEMPORAL_CHART.benchOpacity.default, subtitleGap: TEMPORAL_CHART.subtitleSpacing[chart.dim] },
});

export const EQUIVALENCE = {
  'line.city': cityLinePair({
    title: 'Executive Summary line chart (lineChart 20caf)',
    css: CITY_CSS, size: { width: 560, height: 225 }, background: '#FFFFFF',
    portFrame: "<div class='cty'><div data-slot></div></div>",
    portHtml: () => portLineChart({ series: exec.trend.series, axis: exec.trend.axis, decimal: REPLICA.decimal, title: execTitle }),
    data: {
      categories: exec.trend.series.map((p) => p.year),
      series: [
        { name: 'Selected City', role: 'primary', values: exec.trend.series.map((p) => p.city) },
        { name: 'All Cities Benchmark', role: 'benchmark', values: exec.trend.series.map((p) => p.benchmark) },
      ],
    },
    options: { style: 'city', axis: 'smart', decimal: REPLICA.decimal, title: execTitle },
  }),
  ...Object.fromEntries(temporal.charts.map((chart) => [`line.city-temporal.${chart.dim}`, temporalPair(chart)])),
  'bar.city-column': cityBarPair({
    title: 'Executive Summary column chart, Compare view (clusteredColumnChart 7cc4e)',
    css: CITY_CSS, size: { width: 558, height: 213 }, background: '#FFFFFF',
    portFrame: "<div class='cty'><div data-slot></div></div>",
    portHtml: () => renderColumnChart({ columns: exec.compare.columns, selectedCity: exec.ctx.city, decimal: REPLICA.decimal }),
    data: { categories: exec.compare.columns.map((c) => c.city), series: [{ name: 'Gap vs benchmark', values: exec.compare.columns.map((c) => c.gap) }] },
    // labelFit: false = the port's layout (unshortened labels, which overlap for these names; the kit default fits them)
    options: { style: 'city', orientation: 'vertical', width: 557.14, height: 212.86, title: 'Gap versus benchmark by city', reference: { value: 0, label: 'Benchmark' }, highlight: exec.ctx.city, baseline: 'center', labelFit: false, decimal: REPLICA.decimal },
  }),
  ...Object.fromEntries(rankingCharts.map((chart) => [`bar.city-ranking.${chart.dim}`, rankingPair(chart)])),
};

/** Markup with the text alternative removed (it is generated differently by design) — for string comparison. */
export const comparable = (html) => html.replace(/<desc>[\s\S]*?<\/desc>/g, '').replace(/ aria-label='[^']*'/g, '').replace(/ data-dim='[^']*'/g, '')
  .replace(/ data-kc-[a-z]+='[^']*'/g, '').replace(/--cat:min\(50%, ([\d.]+px)\)/g, '--cat:$1');
