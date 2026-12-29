/**
 * Dashboard kit — author presets: "City Sustainability Scorecard" content expressed as kit input.
 *
 * The copy, icon choices, colour rules and number formats below are Gus Bavia's (MIT License, Copyright (c)
 * 2026 Gus Bavia; gusbavia/city-sustainability-scorecard @ 87020be37c73b8b5e34c91407919987e55e75780), as
 * ported in components/fidelity/city-dashboard/. Each function turns the port's model into the plain JSON a
 * kit item takes; rendering that JSON gives the port's own output (components/tests/kit-dashboard.test.mjs,
 * scripts/qa_kit_dashboard.py). Use them as worked examples of the generic API, or as defaults to edit.
 */
import { formatDax, daxText, isBlank, METRICS } from '../../../fidelity/city-dashboard/city-data.mjs';
import { HEADER_VARIANTS, DIM_TIPS } from '../../../fidelity/city-dashboard/city-page-html.mjs';
import { computeExecutiveModel, EXEC_LAYOUT, VIEWS, TILE_ORDERS } from '../../../fidelity/city-dashboard/city-dashboard.mjs';
import { PAGES, renderLineChart, renderColumnChart } from '../../../fidelity/city-dashboard/city-native.mjs';
import { PANEL_LAYOUT } from '../../../fidelity/city-dashboard/city-report.mjs';
import { computePerformanceInsightModel } from '../../../fidelity/city-performance-insight/city-performance-insight.mjs';
import { filterPanelValues } from '../../../fidelity/city-dashboard/city-report-data.mjs';
import { years as dataYears } from '../../../fidelity/city-dashboard/city-data.mjs';
import { renderRankTableWithCells } from '../../../fidelity/city-dashboard/city-rank-table.mjs';

/** Options that reproduce the source: a BLANK measure prints nothing (the kit's own default is an en dash). */
export const CITY_OPTIONS = Object.freeze({ placeholder: '' });

const str = (v) => (isBlank(v) ? '' : String(v));

// ---------------------------------------------------------------- Page 1 cards → stat card
export const CITY_CARD_COPY = Object.freeze({
  livability: {
    label: 'Avg Livability Score', rows: ['All Cities Avg', 'Gap'],
    explanation: {
      title: 'Quick Guide',
      body: ['This score represents the overall ', { strong: 'quality of life' }, '. It combines safety, healthcare, and culture.'],
      notes: [
        { term: 'Benchmark', text: 'The typical score across all monitored cities.' },
        { term: 'Gap', text: 'How much this city is performing above or below that average.' },
      ],
    },
  },
  rank: {
    label: 'City Rank', rows: ['Rank Context', 'Performance Tier'],
    explanation: {
      title: 'Rank Insights',
      body: ['This shows where the city stands compared to all others. A lower number means ', { strong: 'better performance' }, '.'],
      notes: [
        { term: 'Performance Tier', text: "A classification from 'Elite' to 'Improving' based on percentile." },
        { term: 'Context', text: 'Total number of cities being compared in this metric.' },
      ],
    },
  },
  strongest: { label: 'Strongest Dimension', rows: ['Dimension Value', 'Gap vs Avg'], footnote: 'This represents your most significant competitive advantage.' },
  weakest: { label: 'Weakest Dimension', rows: ['Dimension Value', 'Gap vs Avg'] },
});

/** Page 1 - Card - Livability HTML. `m` = executiveSummaryMeasures(). */
export function cityLivabilityCard(m) {
  const c = CITY_CARD_COPY.livability;
  return {
    id: 'livability', ariaLabel: 'Average livability score', icon: 'users', tone: 'accent',
    value: formatDax(m['Avg Livability Score'], '0.0'), label: c.label,
    rows: [
      { label: c.rows[0], value: formatDax(m['All Cities Avg Livability'], '0.0') },
      { label: c.rows[1], value: str(m['Gap with Sign']), emphasis: true, tone: { delta: m['Gap Absolute'] ?? 0, goodWhen: 'up' } },
    ],
    explanation: c.explanation,
  };
}

/** Page 1 - Card - Rank HTML. */
export function cityRankCard(m) {
  const c = CITY_CARD_COPY.rank;
  return {
    id: 'rank', ariaLabel: 'City rank', icon: 'trophy', tone: 'accent',
    value: daxText(m['Rank Display']), label: c.label,
    rows: [
      { label: c.rows[0], value: str(m['Rank Context']) },
      { label: c.rows[1], value: daxText(m['Performance Tier']), emphasis: true },
    ],
    explanation: c.explanation,
  };
}

/** IconSVG = SWITCH(TRUE(), …) of the Strongest/Weakest cards, as icon names. */
export function cityDimensionIconName(name, kind) {
  if (name === 'Transit Quality' || name === 'Transit Score' || name === 'Transit') return 'transit';
  if (name === 'Green Space') return 'green';
  if (name === 'Emissions') return 'leaf';
  if (name === 'Housing Affordability') return 'house';
  if (name === 'Livability Index' || name === 'Livability') return 'users';
  return kind === 'strongest' ? 'leaf' : 'house';
}

/** Page 1 - Card - Strongest / Weakest Dimension HTML. `dim` = { name, value, gapText }. */
export function cityDimensionCard(dim, kind) {
  const c = CITY_CARD_COPY[kind];
  const raw = dim.gapText;
  // GapValue = IFERROR(VALUE(PATHITEM(SUBSTITUTE(RawGapText, " ", "|"), 1)), 0)
  const parsed = isBlank(raw) ? NaN : Number(String(raw).split(' ')[0]);
  const gapValue = Number.isFinite(parsed) ? parsed : 0;
  const name = dim.name;
  const lowerBetter = name === 'Housing Affordability' || name === 'Emissions';
  const tone = { delta: isBlank(raw) ? null : gapValue, goodWhen: lowerBetter ? 'down' : 'up', whenMissing: 'good' };
  const tips = DIM_TIPS[kind];
  return {
    id: kind, ariaLabel: c.label, icon: cityDimensionIconName(name, kind), tone,
    value: isBlank(name) ? 'N/A' : name, valueKind: 'text', label: c.label,
    rows: [
      { label: c.rows[0], value: isBlank(dim.value) ? '-' : daxText(dim.value) },
      { label: c.rows[1], value: isBlank(raw) ? '-' : raw, emphasis: true, tone },
    ],
    explanation: {
      title: isBlank(name) ? '' : name,
      body: tips[name] ?? tips._,
      footnote: kind === 'strongest' ? c.footnote : `Analysis based on ${formatDax(gapValue / 100, '0%')} variance from global benchmark.`,
    },
  };
}

/** The four Page-1 cards from executiveSummaryMeasures(). */
export function cityStatCards(summary) {
  return {
    livability: cityLivabilityCard(summary),
    rank: cityRankCard(summary),
    strongest: cityDimensionCard(summary.strongest, 'strongest'),
    weakest: cityDimensionCard(summary.weakest, 'weakest'),
  };
}

// ---------------------------------------------------------------- page headers
/** Page-N - Header - Title and Context: the port's five variants as { title, context }. */
export function cityPageHeader({ title, city, metricOrder = 0, year, period = '2015-2024', allYearsLabel = null }) {
  const items = HEADER_VARIANTS[title];
  if (!items) throw new Error(`unknown header ${title}`);
  const value = { City: city ?? 'All Cities', Metric: (METRICS[metricOrder] ?? METRICS[0]).name, Year: daxText(year ?? allYearsLabel ?? new Date().getFullYear()), Period: period };
  return { title, context: items.map((k) => ({ label: k, value: value[k], accent: k === 'Metric' })) };
}

// ---------------------------------------------------------------- chart headers (HTML Header V2)
const metricName = (order, fallback = '') => (METRICS[order] ? METRICS[order].name : fallback);
const MUTED = { tone: 'muted', weight: 500 };
/** The author reserves 250 px at the right of both lines for the Trend / Compare / Ranking toggle. */
export const CITY_HEADER_RESERVE = 250;

/** Page 1 - Line Chart - HTML Header V2. `tm` = trendMeasures(); `ctx` = { city, metricOrder }. */
export function cityLineHeader(tm, ctx) {
  const order = ctx.metricOrder;
  const pct = tm['Analysis - Period Change %'];
  const known = order >= 0 && order <= 4;
  const tone = known ? { delta: pct, goodWhen: order === 1 || order === 4 ? 'down' : 'up' } : 'good';
  const year = tm.currentYear;
  return {
    pill: { text: ctx.city ?? 'All Cities', variant: 'solid' },
    title: [`${metricName(order)} is ${str(tm['Analysis - Trend Direction'])}`, { icon: pct >= 0 ? 'trend-up' : 'trend-down', tone }],
    headline: [{ text: formatDax(pct, '+0.0%;-0.0%'), tone, keep: true }, ' ', { text: 'over 10 years', ...MUTED }],
    sub: [`YoY (${daxText(year - 1)}–${daxText(year)}): `, { text: `${formatDax(tm['Analysis - YoY Change'], '+0.0;-0.0')} pts`, tone: 'strong', weight: 600 },
      ` • ${formatDax(tm['Analysis - Years Above Average'], '0')} of 10 years above avg`],
    reserve: CITY_HEADER_RESERVE,
  };
}

/** Page 1 - Bar Chart - HTML Header V2. `cm` = compareMeasures(). */
export function cityBarHeader(cm, ctx) {
  const order = ctx.metricOrder;
  const lowerBetter = order === 1 || order === 4;
  const tone = (lowerBetter ? !cm.isAbove : cm.isAbove) ? 'good' : 'bad';
  return {
    pill: { text: daxText(cm.selectedCityName), variant: 'gradient' },
    title: [`${metricName(order)} `, { text: `(${formatDax(cm.selectedValue, '0.0')} pts)`, tone: 'accent', weight: 600 }],
    headline: [{ text: `${cm.gap >= 0 ? '+' : '-'}${formatDax(Math.abs(cm.gap), '0.0%')}`, tone }, ' ', { text: `${cm.isAbove ? 'above' : 'below'} benchmark`, ...MUTED }],
    sub: `${daxText(cm.citiesAbove)} cities above avg (${formatDax(cm.benchmark, '0.0')} pts) • ${daxText(cm.topCityName)} leads (${formatDax(cm.topValue, '0.0')}) • Year: ${daxText(cm.currentYear)}`,
    reserve: CITY_HEADER_RESERVE,
  };
}

/** Page 1 - Table - HTML Header V2. `rm` = rankingMeasures(). */
export function cityTableHeader(rm, ctx) {
  const gain = !isBlank(rm.topImprovementValue) && rm.topImprovementValue > 0;
  return {
    pill: { text: daxText(rm.selectedCityName), variant: 'gradient' },
    title: [`${metricName(ctx.metricOrder, 'Selected Metric')} Rank: `, { text: `#${daxText(rm.cityRank)}`, tone: 'accent', weight: 700 }],
    headline: [{ text: 'Current Value:', ...MUTED }, ' ', { text: formatDax(rm.selectedValue, '0.0'), tone: 'accent' }, { text: ' pts', ...MUTED, size: 'small' }],
    sub: gain
      ? ['Biggest YoY gain: ', { text: `${daxText(rm.topImproverName)} (+${formatDax(rm.topImprovementValue, '0.0')} pts)`, tone: 'ink', weight: 600 }, ` • Year: ${daxText(rm.currentYear)}`]
      : `Stable performance across cities • Year: ${daxText(rm.currentYear)}`,
    reserve: CITY_HEADER_RESERVE,
  };
}

// ---------------------------------------------------------------- Executive Summary page → report shell
export const CITY_BRAND = Object.freeze({ lines: ['CITY', 'SUSTAIN-', 'ABILITY'], monogram: 'CS' });
export const CITY_NAV = Object.freeze({
  title: 'Choose a Page',
  pages: Object.freeze([
    { id: 'Welcome', label: 'Welcome', icon: 'home' },
    { id: 'Executive Summary', label: 'Executive Summary', icon: 'document' },
    { id: 'Performance', label: 'Performance', icon: 'building' },
    { id: 'Ranking', label: 'Ranking', icon: 'trophy' },
    { id: 'Temporal Analysis', label: 'Temporal Analysis', icon: 'clock' },
  ]),
});
export const CITY_SUPPORT = Object.freeze({ label: 'SUPPORT', action: { id: 'tutorial', label: 'Tutorial' } });
export const CITY_ACTIONS = Object.freeze([
  { id: 'filter', label: 'Filters: choose a city or year', icon: 'filter' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
]);
/** Frame shapes of Page_17161849696096181.svg: two panels, four cards. */
export const CITY_EXEC_FRAMES = Object.freeze([
  { x: 236, y: 315, w: 401, h: 369 }, { x: 656, y: 315, w: 584, h: 369 },
  { x: 236, y: 110, w: 234, h: 182 }, { x: 491, y: 110, w: 234, h: 182 }, { x: 1001, y: 110, w: 234, h: 182 }, { x: 746, y: 110, w: 234, h: 182 },
]);
export const CITY_TILES_COPY = Object.freeze({ title: 'Select a Metric Below to Begin', subtitle: 'Choose from the metrics below to explore city performance trends and insights' });
const TILE_ART_NAMES = ['skyline', 'house', 'transit', 'park', 'industry'];

/**
 * The Executive Summary page as report-shell input. `input` is what the port's renderExecutiveSummary takes
 * ({ data, city, year, metricOrder, view, tileImages?, decimal?, allYearsLabel? }) and is checked in the same way: a city
 * that is not listed or a year without a row throws, with the same message. The three charts are the port's own (charts
 * are not part of the dashboard kit) and go in as slot markup. `animate: false` draws the trend lines of the ranking at
 * once: pass it when the reader prefers reduced motion, the markup cannot ask.
 */
export function cityExecutiveShell(input, { hrefFor = () => null, animate } = {}) {
  const view = VIEWS.includes(input.view) ? input.view : 'Trend';
  const m = computeExecutiveModel(input.data, input);
  const L = EXEC_LAYOUT;
  const at = (key) => ({ id: key, as: key, x: L[key].x, y: L[key].y, w: L[key].w, h: L[key].h, z: L[key].z });
  const cards = cityStatCards(m.summary);
  const decimal = input.decimal ?? '.';
  const views = {
    Trend: [
      { ...at('lineHeader'), item: { type: 'chart-header', input: cityLineHeader(m.trend, m.ctx) } },
      { ...at('lineChart'), html: renderLineChart({ series: m.trend.series, axis: m.trend.axis, decimal, title: `${METRICS[m.ctx.metricOrder]?.name ?? 'Metric'}: selected city versus all-cities benchmark, ${m.trend.series[0]?.year ?? ''}–${m.trend.currentYear ?? ''}` }) },
    ],
    Compare: [
      { ...at('barHeader'), item: { type: 'chart-header', input: cityBarHeader(m.compare, m.ctx) } },
      { ...at('columnChart'), html: renderColumnChart({ columns: m.compare.columns, selectedCity: m.ctx.city, decimal }) },
    ],
    Ranking: [
      { ...at('tableHeader'), item: { type: 'chart-header', input: cityTableHeader(m.ranking, m.ctx) } },
      { ...at('table'), html: renderRankTableWithCells(m.ranking.rows, input.data, m.ctx, { decimal, metricName: METRICS[m.ctx.metricOrder]?.name, animate }) },
    ],
  };
  return {
    page: 'Executive Summary',
    brand: CITY_BRAND,
    nav: { ...CITY_NAV, pages: CITY_NAV.pages.map((p) => ({ ...p, href: hrefFor(p.id) ?? undefined })) },
    support: CITY_SUPPORT,
    header: cityPageHeader({ title: 'Executive Summary', city: m.ctx.city, metricOrder: m.ctx.metricOrder, year: m.ctx.year, allYearsLabel: input.allYearsLabel }),
    actions: CITY_ACTIONS,
    frames: CITY_EXEC_FRAMES,
    visuals: [
      ...['livability', 'rank', 'strongest', 'weakest'].map((key) => ({ ...at(key), item: { type: 'stat-card', input: cards[key] } })),
      { ...at('tiles'), item: { type: 'tile-slicer', input: { ...CITY_TILES_COPY, active: String(m.ctx.metricOrder),
        tiles: TILE_ORDERS.map((o) => ({ id: String(o), label: METRICS[o].name, ...(input.tileImages?.[o] ? { image: input.tileImages[o] } : { art: TILE_ART_NAMES[o] }) })) } } },
      { ...at('toggle'), item: { type: 'toggle', input: { ariaLabel: 'Chart view', options: VIEWS.map((v) => ({ id: v, label: v })), active: view } } },
      { pane: view, visuals: views[view] },
    ],
  };
}
// ---------------------------------------------------------------- filter pane → filter panel
export const CITY_FILTER_COPY = Object.freeze({
  title: 'Filters & Settings', subtitle: Object.freeze(['Select city and year to explore', 'performance metrics across time']),
  city: Object.freeze({ label: 'City', hint: 'Compare individual city or view all' }),
  year: Object.freeze({ label: 'Year', hint: 'Historical data from 2015 to 2024' }),
  summary: 'Active Filters', footnote: Object.freeze({ label: 'Last refreshed', value: '16/01/2026' }), close: 'Close filters',
});
/** Where the author laid a slicer over the measure (its visual container on the canvas). */
const slicerAt = (b) => ({ x: b.x, y: b.y, w: b.w, h: b.h });

/**
 * The filter pane ("Filter Panel - Complete" with the City and Year slicers) as filter-panel input.
 * `state` = { data, city, year }: `year` is the year the page filters by (null = all years).
 */
export function cityFilterPanel(state) {
  const c = CITY_FILTER_COPY;
  const v = filterPanelValues({ city: state.city ?? null, year: state.year ?? null });
  const L = PANEL_LAYOUT.filter;
  return {
    title: c.title, subtitle: [...c.subtitle],
    groups: [
      { id: 'city', ...c.city, options: state.data.cities.map((x) => ({ id: x.city, label: x.city })), value: state.city ?? null, none: { option: 'All', summary: v.SelectedCity }, at: slicerAt(L.city) },
      { id: 'year', ...c.year, options: dataYears(state.data).map((y) => ({ id: String(y), label: String(y) })), value: isBlank(state.year) ? null : String(state.year), none: { option: 'All', summary: String(v.SelectedYear) }, at: slicerAt(L.year) },
    ],
    summary: { label: c.summary }, footnote: { ...c.footnote },
    actions: { clear: false, close: c.close },
  };
}
// ---------------------------------------------------------------- notification panels → notification panel
const NOTE_TONE = { red: 'critical', amber: 'warning', blue: 'info', brand: 'accent' };
const noteBody = (body) => body.map((s) => (typeof s === 'string' ? s : s.strong !== undefined ? { strong: s.strong } : { value: s.em, tone: NOTE_TONE[s.tone] }));
/**
 * A view of the port's notification measures (computeNotificationsModel, computePage2NotificationsModel,
 * computeInsightsPanelModel in city-notifications-panel.mjs) as notification-panel input.
 */
export function cityNotifications(view) {
  if (view.empty !== undefined) return { title: 'Notifications', items: [], empty: view.empty };
  return {
    title: view.title, subtitle: view.subtitle, badge: { text: view.badge.text, tone: NOTE_TONE[view.badge.tone] },
    items: view.cards.map((c) => ({ tone: NOTE_TONE[c.tone], icon: c.icon, label: c.label, meta: c.meta, title: c.title, body: noteBody(c.body) })),
    footer: { icon: view.footer.icon, label: view.footer.label, title: view.footer.title, body: noteBody(view.footer.body) },
  };
}
// ---------------------------------------------------------------- performance insight → insight panel
/** "Page 2 - Insight - Performance Analysis" as insight-panel input. `input` = { city, scores } of the port. */
export function cityPerformanceInsight(input) {
  const m = computePerformanceInsightModel(input);
  return {
    title: `${m.SelectedCityName} demonstrates ${m.OverallCategory} urban performance `,
    body: ['Excels in ', { value: m.StrongestDimension }, ` (${m.maxText}%), while `, { value: m.WeakestDimension }, ` (${m.minText}%) presents the key development opportunity. `,
      ...(m.IsBalanced ? ['Performance is ', { value: 'well-balanced', tone: 'good' }, ' across metrics.'] : [{ value: 'Variance', tone: 'bad' }, ' suggests focused intervention potential.']),
      ' ', { strong: `${m.DimensionsAboveAvg}/5 dimensions` }, ' exceed baseline.'],
  };
}
export { PAGES as CITY_PAGES };
