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
export function cityPageHeader({ title, city, metricOrder = 0, year, period = '2015-2024' }) {
  const items = HEADER_VARIANTS[title];
  if (!items) throw new Error(`unknown header ${title}`);
  const value = { City: city ?? 'All Cities', Metric: (METRICS[metricOrder] ?? METRICS[0]).name, Year: daxText(year ?? new Date().getFullYear()), Period: period };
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
