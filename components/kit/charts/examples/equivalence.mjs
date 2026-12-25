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
import { renderSparklineImage, computeSparklineModel } from '../../../fidelity/city-trend-sparkline/city-trend-sparkline.mjs';
import { SPARK_STATES } from '../../../fidelity/city-trend-sparkline/fixtures.mjs';
import { dimensionSparklineSvg, computeDimensionCardModel } from '../../../fidelity/city-dimension-card/city-dimension-card.mjs';
import { BASE_CARDS, CARD_STATES } from '../../../fidelity/city-dimension-card/fixtures.mjs';
import { renderYoyPillImage } from '../../../fidelity/city-yoy-pill/city-yoy-pill.mjs';
import { PILL_STATES } from '../../../fidelity/city-yoy-pill/fixtures.mjs';
import { svgDataUri } from '../../../fidelity/city-shared/city-shared.mjs';
import { chartSpec, mountChart as mountAssistedChart } from '../../../fidelity/assisted-report/charts.mjs';
import { FIN } from '../../../fidelity/assisted-report/fixtures.mjs';
import { buildTrendSvg, trendFmtVal } from '../../../fidelity/peaches-dashboard/peaches-measures.mjs';
import { overviewTrend, context } from '../../../fidelity/peaches-dashboard/peaches-data.mjs';
import { tradeBars, renderTradeBars } from '../../../fidelity/peaches-dashboard/peaches-page-trade.mjs';
import { modelFor, normaliseState } from '../../../fidelity/peaches-dashboard/peaches-dashboard.mjs';
import { BASE as PEACHES_BASE, STATES as PEACHES_STATES } from '../../../fidelity/peaches-dashboard/fixtures.mjs';
import { renderLineChart, mountLineChart } from '../line.mjs';
import { renderSparkline, mountSparkline, renderDeltaPill, mountDeltaPill } from '../spark.mjs';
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

// ---- sparkline images (Page 4 "Overall Trend Sparkline", Page 2 dimension cards) and YoY pills
const IMG_CSS = ['/components/fidelity/city-trend-sparkline/city-trend-sparkline.css', '/components/fidelity/city-yoy-pill/city-yoy-pill.css'];
const sparkPair = kitPair(renderSparkline, mountSparkline);
const pillPair = kitPair(renderDeltaPill, mountDeltaPill);
const trendSpark = (key) => {
  const input = SPARK_STATES[key];
  const m = computeSparklineModel(input);
  return sparkPair({
    title: `Overall Trend Sparkline — ${key}`, css: IMG_CSS, size: { width: 76, height: 22 }, background: '#F7F7F9',
    portHtml: () => renderSparklineImage(input, { animate: false }),
    data: { categories: m.rows.map((r) => r.year), series: [{ name: 'Overall score', values: m.rows.map((r) => r.score) }] },
    options: { style: 'city', animate: false, id: m.GradID },
  });
};
const cardSpark = (input, key) => {
  const m = computeDimensionCardModel(input);
  return sparkPair({
    title: `Dimension card sparkline — ${key}`, css: IMG_CSS, size: { width: 194, height: 66 }, background: '#FFFFFF',
    // .cdc-img of the card: display block, width 100 % of the 194 px card content box, height auto
    portHtml: () => `<img src="${svgDataUri(dimensionSparklineSvg(input, { animate: false })).replace(/&/g, '&amp;')}" alt="" style="display:block;width:100%;height:auto;max-width:none">`,
    markup: false,
    data: { categories: m.rows.map((r) => r.year), series: [{ name: input.dimension, values: m.rows.map((r) => r.value) }] },
    options: { style: 'city', animate: false, id: m.GradID, fluid: true, axisLabels: true, markers: 'selected', selected: m.SelectedYear ?? undefined, lowerIsBetter: ['affordability', 'emissions'].includes(input.dimension) },
  });
};
const pill = (key) => {
  const input = PILL_STATES[key];
  return pillPair({
    title: `YoY pill — ${key}`, css: IMG_CSS, size: { width: 76, height: 22 }, background: '#F7F7F9',
    portHtml: () => renderYoyPillImage(input),
    data: { categories: input.series.map((r) => r.year), series: [{ name: input.dimension, values: input.series.map((r) => r.value) }] },
    options: { style: 'city', at: input.year, highlight: 'top3', lowerIsBetter: input.dimension === 'emissions' },
  });
};

// ---- Assisted Report charts. The port draws into an element of the page (its size, a canvas for label widths), so
// its side is mounted; its markup for the string comparison comes from the same spec with the measurer both sides share.
// `approx`: the kit's plain string render estimates label widths (no canvas), which moves the plot by a few pixels;
// scripts/qa_kit_charts.py reports that difference and requires 0 for the mounted chart and for the string render
// that is given a real measurer (options.measure).
const AR_CSS = ['/components/fidelity/fonts/fonts.css', '/components/fidelity/assisted-report/assisted-report.css'];
const AR_ID = 'kcq';
const countChars = (str) => String(str).length * 6; // one measurer for both sides of the string comparison
const canvasMeasure = (doc) => { const ctx = doc.createElement('canvas').getContext('2d'); return (str, font) => { ctx.font = font; return ctx.measureText(str).width; }; };
const assistedPair = (render, mount) => ({ chart, title, size, background, data, options }) => {
  const opts = { style: 'assisted', width: size.width, height: size.height, ...options };
  return {
    title, css: AR_CSS, size, background, data, options: opts, approx: true,
    // the chart box of the source page (.ar-chart) at the compared size, on the panel colour instead of the page colour
    portFrame: `<div class='ar-root' style='background:none'><div class='ar-chart' data-slot style='height:${size.height}px'></div></div>`,
    port: (target) => { mountAssistedChart(target, chart, FIN, { reduce: true }); },
    kit: fill(render(data, opts)),
    kitExact: (target) => fill(render(data, { ...opts, measure: canvasMeasure(target.ownerDocument) }))(target),
    kitMount: (target) => mount(target, data, opts),
    portHtml: () => { const spec = chartSpec(chart, FIN); return spec.draw(spec.layout(size.width, size.height, countChars), 1, null).replaceAll('{id}', AR_ID); },
    kitHtml: () => render(data, { ...opts, id: AR_ID, measure: countChars }),
  };
};
const assistedLinePair = assistedPair(renderLineChart, mountLineChart);
const usd = { decimals: 1, prefix: '$', suffix: 'B' };

// ---- Peaches charts (Overview trend chart, Trade share bars). Both sides are plain markup.
const PEACH_CSS = ['/components/fidelity/fonts/fonts.css', '/components/fidelity/peaches-dashboard/peaches-dashboard.css'];
const peachState = (state) => { const s = normaliseState(state); const model = modelFor(s.data); return { s, model, ctx: context(model, s) }; };
const trendPair = (key, state) => {
  const { s, model, ctx } = peachState({ ...state, page: 'Overview' });
  const t = overviewTrend(model, ctx, s.metric);
  const size = { width: 566, height: 191 };
  return cityLinePair({
    title: `Peaches Overview trend chart — ${key}`, css: PEACH_CSS, size, background: '#FFFFFF',
    // the chart element of the visual (.wt-chart) at the size the page gives it; the header above it is page copy
    portFrame: `<div class='wopd'><div class='wt-chart' data-slot style='width:${size.width}px;height:${size.height}px'></div></div>`,
    portHtml: () => buildTrendSvg(t, size.width, size.height, { idPrefix: AR_ID }).svg,
    data: { categories: t.years.map((y) => "'" + String(y).slice(2)), series: [{ name: s.metric, values: t.vals.map((v) => (Number.isNaN(v) ? null : v)) }] },
    options: { style: 'peaches', id: AR_ID, header: false, ...size, title: t.title, axis: t.isBalance ? 'zero' : 'data', format: (v) => trendFmtVal(v, { isProd: t.isProd, isBal: t.isBalance }) },
  });
};
const sharePair = (key, state) => {
  const { s, model, ctx } = peachState({ ...state, page: 'Trade' });
  const b = tradeBars(model, ctx, s.tradeFlow);
  return cityBarPair({
    title: `Peaches Trade share bars — ${key}`, css: PEACH_CSS, size: { width: 469, height: 280 }, background: '#F5F5F4',
    portFrame: "<div class='wopd'><div data-slot style='width:469px;height:280px'></div></div>",
    portHtml: () => renderTradeBars(b),
    data: { categories: b.rows.map((r) => r.name), series: [{ name: 'Export', values: b.rows.map((r) => r.exp) }, { name: 'Import', values: b.rows.map((r) => r.imp) }] },
    options: { style: 'peaches', width: 469, height: 280, title: `${s.tradeFlow.toLowerCase()} SHARE BY CONTINENT`, subtitle: 'Export vs import proportion per region', hint: 'Trade Flow', focusSeries: s.tradeFlow, highlight: b.selContinent || undefined },
  });
};
const ostrel = modelFor(PEACHES_STATES.sparse.data).byName.get('Ostrel');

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
  ...Object.fromEntries(['full', 'third', 'first', 'declining', 'flat'].map((key) => [`sparkline.city-trend.${key}`, trendSpark(key)])),
  ...Object.fromEntries(BASE_CARDS.map((input) => [`sparkline.city-card.${input.dimension}`, cardSpark(input, `${input.dimension} ${input.year}`)])),
  'sparkline.city-card.declining-emissions': cardSpark(CARD_STATES.declining[4], 'Marrowdale emissions 2024'),
  'sparkline.city-card.mid-year': cardSpark(CARD_STATES.midYear[0], 'livability 2020'),
  'sparkline.city-card.no-year': cardSpark(CARD_STATES.noYear[0], 'transit, no year'),
  ...Object.fromEntries(['first', 'good', 'bad', 'neutral', 'emissionsGood', 'emissionsBad', 'negativeZero', 'wide'].map((key) => [`delta-pill.city.${key}`, pill(key)])),
  'line.assisted.area': assistedLinePair({
    chart: 'revenue-area', title: 'Assisted Report area chart (quarterly revenue)', size: { width: 1104, height: 420 }, background: '#0d0d0d',
    data: { categories: FIN.quarters, series: [{ name: 'Revenue', values: FIN.revenueByQuarter }] },
    options: { title: 'Quarterly revenue', area: true, markers: false, labels: 'last', categoryStep: 4, padding: { right: 40 }, format: usd },
  }),
  'line.assisted.markers': assistedLinePair({
    chart: 'margin-line', title: 'Assisted Report line chart with markers (margin by year)', size: { width: 588, height: 300 }, background: '#0d0d0d',
    data: { categories: FIN.years, series: [{ name: 'Adj. EBITDA margin', values: FIN.marginByYear }] },
    // padding.right 8 is the source's grid: its last category label reaches 4 px into the panel padding (the kit default makes room for it)
    options: { title: 'Adjusted EBITDA margin by year', markers: true, labels: 'all', axis: { min: 18 }, padding: { right: 8 }, format: { decimals: 1, suffix: '%' } },
  }),
  'bar.assisted': assistedPair(renderBarChart, mountBarChart)({
    chart: 'segment-bars', title: 'Assisted Report horizontal bars (revenue by segment)', size: { width: 588, height: 300 }, background: '#ffffff',
    data: { categories: FIN.segments.map((s) => s.name), series: [{ name: 'FY25 revenue', values: FIN.segments.map((s) => s.revenue) }] },
    options: { title: 'Revenue by segment', sort: 'desc', format: usd },
  }),
  ...Object.fromEntries([['revenue', FIN.revenueMonthly], ['fcf', FIN.fcfMonthly]].map(([key, values]) => [`sparkline.assisted.${key}`, { ...assistedPair(renderSparkline, mountSparkline)({
    chart: `spark-${key}`, title: `Assisted Report KPI sparkline — ${key}`, size: { width: 302, height: 42 }, background: '#0d0d0d',
    data: { categories: FIN.months, series: [{ name: `Monthly ${key}`, values }] }, options: {},
  }), approx: false }])),
  'line.peaches.production': trendPair('Production', PEACHES_BASE),
  'line.peaches.balance': trendPair('Trade Balance (zero line)', PEACHES_STATES.tradeBalance),
  'line.peaches.gaps': trendPair('one country with two missing years', { ...PEACHES_STATES.sparse, continent: ostrel.continent, country: 'Ostrel' }),
  'bar.peaches.first': sharePair('Export in focus', PEACHES_BASE),
  'bar.peaches.second': sharePair('Import in focus', PEACHES_STATES.importFlow),
  'bar.peaches.highlight': sharePair('one row highlighted', PEACHES_STATES.europe),
};

/** Markup with the text alternative removed (it is generated differently by design) — for string comparison. */
export const comparable = (html) => html.replace(/^<svg [^>]*>([\s\S]*)<\/svg>$/, '$1').replace(/<desc>[\s\S]*?<\/desc>/g, '').replace(/ aria-label='[^']*'/g, '').replace(/ data-dim='[^']*'/g, '')
  .replace(/ data-kc-[a-z]+='[^']*'/g, '').replace(/--cat:min\(50%, ([\d.]+px)\)/g, '--cat:$1').replace(/ alt="[^"]*"/g, '');
