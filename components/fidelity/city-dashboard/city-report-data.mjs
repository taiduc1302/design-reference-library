// City Sustainability Scorecard — measure semantics of the Performance, Ranking, Temporal Analysis and
// 10 Year Overview pages (VF-05 city pages), ported from the author's DAX.
// Source: gusbavia/city-sustainability-scorecard@87020be37c73b8b5e34c91407919987e55e75780 (MIT), dax/**.
// Same data shape and filter-context convention as city-data.mjs:
//   ctx = { city: string|null, year: number|null }  (null = no filter on that column).
// Each function names the measure(s) it reproduces. BLANK is `null`; DAX BLANK arithmetic and comparison
// rules (BLANK = 0 in arithmetic and against numbers) are reproduced where the measures depend on them.
import { METRICS, avgMetric, allCities, years as allYears, divide, subtract, isBlank, formatDax, trendMeasures } from './city-data.mjs';

/** Dimension keys of the VF-04 components (city-shared CITY_DIMENSIONS) → Parameter order / data column. */
export const DIMS = Object.freeze({
  livability: { order: 0, column: 'LivabilityComposite', name: 'Livability' },
  affordability: { order: 1, column: 'HousingAffordabilityIndex', name: 'Housing' },
  transit: { order: 2, column: 'TransitScore', name: 'Transit' },
  greenSpace: { order: 3, column: 'GreenSpacePct', name: 'Green Space' },
  emissions: { order: 4, column: 'EmissionsIndex', name: 'Emissions' },
});
const DIM_KEYS = ['livability', 'affordability', 'transit', 'emissions', 'greenSpace'];

/** DAX comparison with BLANK treated as 0 (number context). */
const n0 = (v) => (isBlank(v) ? 0 : v);

/** VALUES('City Metrics'[Year]) in the filter context. */
export function contextYears(data, ctx = {}) {
  const ys = allYears(data);
  return ctx.year === null || ctx.year === undefined ? ys : ys.filter((y) => y === ctx.year);
}

/** [Avg <dimension>] for the city (null = all cities) and one year. */
const avgAt = (data, dim, city, year) => avgMetric(data, DIMS[dim].order, { city, year });

/** Yearly series of the city's measure and the all-cities measure (`Page 2 - Avg Global … (All Cities)`). */
export function dimensionSeries(data, dim, ctx = {}) {
  return contextYears(data, ctx).map((year) => ({ year, city: avgAt(data, dim, ctx.city ?? null, year), bench: avgAt(data, dim, null, year) }));
}

// ---------------------------------------------------------------- Temporal Analysis (dax/10, 11, 12)

/**
 * The five line charts of the Temporal Analysis page. Strings are the measures' literal text.
 * `higher`: Analysis - Trend Direction (X) treats +5 % as improving (false: −5 % improving, Housing/Emissions);
 * Years Above Avg (X) uses `>` (false: `<`); best/worst TOPN order of the subtitle.
 */
export const TEMPORAL_CHARTS = Object.freeze([
  { dim: 'livability', key: 'liv', titleLead: 'Livability is ', higher: true,
    measures: { title: 'Page 2 - Temporal Analysis - Title', subtitle: 'Page 2 - Temporal Analysis - Subtitle', color: 'Page 2 - Livability - Color', trend: 'Analysis - Trend Direction (Livability)', above: 'Analysis - Years Above Avg (Livability)' } },
  { dim: 'affordability', key: 'hou', titleLead: 'Housing Affordability is ', higher: false,
    measures: { title: 'Page 2 - Housing Affordability - Title', subtitle: 'Page 2 - Housing Affordability - Subtitle', color: 'Page 2 - Housing - Color', trend: 'Analysis - Trend Direction (Housing)', above: 'Analysis - Years Above Avg (Housing)' } },
  { dim: 'transit', key: 'tra', titleLead: 'Transit Quality is ', higher: true,
    measures: { title: 'Page 2 - Transit Quality - Title', subtitle: 'Page 2 - Transit Quality - Subtitle', color: 'Page 2 - Transit - Color', trend: 'Analysis - Trend Direction (Transit)', above: 'Analysis - Years Above Avg (Transit)' } },
  { dim: 'emissions', key: 'emi', titleLead: 'Emission Levels ', higher: false,
    measures: { title: 'Page 2 - Emissions - Title', subtitle: 'Page 2 - Emissions - Subtitle', color: 'Page 2 - Emissions - Color', trend: 'Analysis - Trend Direction (Emissions)', above: 'Analysis - Years Above Avg (Emissions)' } },
  { dim: 'greenSpace', key: 'grn', titleLead: 'Green Space is ', higher: true,
    measures: { title: 'Page 2 - Green Space - Title', subtitle: 'Page 2 - Green Space - Subtitle', color: 'Page 2 - Green Space - Color', trend: 'Analysis - Trend Direction (Green Space)', above: 'Analysis - Years Above Avg (Green Space)' } },
]);

/** Analysis - Period Change % (X): DIVIDE(Last − First, First, 0) between MIN and MAX year of the context. */
export function periodChange(data, dim, ctx = {}) {
  const ys = contextYears(data, ctx);
  if (!ys.length) return null;
  const first = avgAt(data, dim, ctx.city ?? null, ys[0]);
  const last = avgAt(data, dim, ctx.city ?? null, ys[ys.length - 1]);
  return divide(subtract(last, first), first, 0);
}

/** Analysis - Trend Direction (X): ±5 % rule; Housing and Emissions improve when the value falls. */
export function trendDirection(pct, higher) {
  const p = n0(pct);
  if (higher) return p >= 0.05 ? 'improving' : p <= -0.05 ? 'declining' : 'stable';
  return p <= -0.05 ? 'improving' : p >= 0.05 ? 'declining' : 'stable';
}

/** Analysis - Years Above Avg (X): COUNTROWS(FILTER(VALUES(Year), CityScore >|< GlobalAvg)); BLANK when none.
 *  CitySelected = SELECTEDVALUE(City): with no city the city score is BLANK (= 0 in the comparison). */
export function yearsAbove(series, higher, citySelected) {
  const count = series.filter((p) => {
    const c = citySelected ? n0(p.city) : 0;
    return higher ? c > n0(p.bench) : c < n0(p.bench);
  }).length;
  return count === 0 ? null : count;
}

/** MAXX(TOPN(1, YearlyScores, [@Score], order), Year | [@Score]): ties keep every tied row; BLANK sorts lowest. */
export function topnYear(series, order) {
  if (!series.length) return { year: null, score: null };
  const key = (p) => (isBlank(p.city) ? -Infinity : p.city);
  const best = order === 'DESC' ? Math.max(...series.map(key)) : Math.min(...series.map(key));
  const tied = series.filter((p) => key(p) === best);
  const scores = tied.map((p) => p.city).filter((v) => !isBlank(v));
  return { year: Math.max(...tied.map((p) => p.year)), score: scores.length ? Math.max(...scores) : null };
}

/** Page 2 - <X> - Color. */
export const trendColor = (trend) => (trend === 'improving' ? '#4A9B9B' : trend === 'declining' ? '#C75B5B' : '#666666');
/** TrendEmoji of the title measures. */
export const trendGlyph = (trend) => ({ improving: '↗', declining: '↘', stable: '→' }[trend] ?? '');

/** DAX implicit number → text for a year (`"Best: " & BestYear`). */
const yearText = (y) => (isBlank(y) ? '' : String(y));

/**
 * Everything the Temporal Analysis page shows. `metricOrder` is the Parameter selection seen by
 * [Analysis - Period Change %] — the page has no parameter slicer, so it is null (BLANK) by default (N-T1).
 */
export function temporalMeasures(data, ctx = {}) {
  const city = ctx.city ?? null;
  // [Analysis - Period Change %] = DIVIDE(Change, [Selected City Metric] @2015, 0) with Parameter Order.
  const pctAll = trendMeasures(data, { city, year: ctx.year ?? null, metricOrder: ctx.metricOrder ?? null })['Analysis - Period Change %'];
  const charts = TEMPORAL_CHARTS.map((c) => {
    const series = dimensionSeries(data, c.dim, { city, year: ctx.year ?? null });
    const pct = periodChange(data, c.dim, { city, year: ctx.year ?? null });
    const trend = trendDirection(pct, c.higher);
    const above = yearsAbove(series, c.higher, city !== null);
    // Subtitle: best = TOPN DESC for "higher is better" measures (Housing/Emissions: ASC).
    const best = topnYear(series, c.higher ? 'DESC' : 'ASC');
    const worst = topnYear(series, c.higher ? 'ASC' : 'DESC');
    const title = `${c.titleLead}${trend} ${trendGlyph(trend)}`;
    const subtitle = `${formatDax(pctAll, '+0.0%;-0.0%')} over 10 years • Best: ${yearText(best.year)} (${formatDax(best.score, '0.0')}) • ` +
      `Worst: ${yearText(worst.year)} (${formatDax(worst.score, '0.0')}) • ${formatDax(above, '0')} of 10 years above avg`;
    return { ...c, series, pct, trend, above, best, worst, title, subtitle, color: trendColor(trend) };
  });
  return { city, charts, overall: overallPerformance(charts) };
}

/** Page 2 - Overall Performance Card HTML: VARs of the measure. `charts` from temporalMeasures. */
export function overallPerformance(charts) {
  const by = Object.fromEntries(charts.map((c) => [c.dim, c]));
  const v = (d) => by[d].pct;
  const LivChange = v('livability'), HousChange = v('affordability'), TransChange = v('transit'), GreenChange = v('greenSpace'), EmissChange = v('emissions');
  const x = n0;
  const OverallScore = x(LivChange) * 0.3 + (x(HousChange) * -1) * 0.2 + x(TransChange) * 0.2 + x(GreenChange) * 0.15 + (x(EmissChange) * -1) * 0.15;
  const MetricsImproving = ['livability', 'affordability', 'transit', 'greenSpace', 'emissions'].filter((d) => by[d].trend === 'improving').length;
  const disp = { Livability: x(LivChange), Housing: x(HousChange) * -1, Transit: x(TransChange), 'Green Space': x(GreenChange), Emissions: x(EmissChange) * -1 };
  const order = ['Livability', 'Housing', 'Transit', 'Green Space'];
  const MaxChange = Math.max(...Object.values(disp));
  const MinChange = Math.min(...Object.values(disp));
  const BestMetric = order.find((k) => disp[k] === MaxChange) ?? 'Emissions';
  const WorstMetric = order.find((k) => disp[k] === MinChange) ?? 'Emissions';
  const raw = { Livability: LivChange, Housing: HousChange, Transit: TransChange, 'Green Space': GreenChange, Emissions: EmissChange };
  return { OverallScore, MetricsImproving, BestMetric, WorstMetric, BestValue: raw[BestMetric], WorstValue: raw[WorstMetric] };
}

// ---------------------------------------------------------------- Ranking (dax/09, 11, 12, 13)

export const RANKING_CHARTS = Object.freeze([
  { dim: 'livability', label: 'Livability', title: 'Livability Bar Chart', measure: 'Bar Chart - Livability', icon: 'Icon - Livability', subtitle: 'Subtitle - Livability', better: '>=', words: ['above', 'below'], tail: ' average' },
  { dim: 'affordability', label: 'Affordability', title: 'Affordability Bar Chart', measure: 'Bar Chart - Housing', icon: 'Icon - Housing', subtitle: 'Subtitle - Housing', better: '<=', words: ['more affordable', 'less affordable'], tail: ' than average' },
  { dim: 'transit', label: 'Transit', title: 'Transit Bar Chart', measure: 'Bar Chart - Transit', icon: 'Icon - Transit', subtitle: 'Subtitle - Transit', better: '>=', words: ['above', 'below'], tail: ' average' },
  { dim: 'emissions', label: 'Emissions', title: 'Emissions Bar Chart', measure: 'Bar Chart - Emissions', icon: 'Icon - Emissions', subtitle: 'Subtitle - Emissions', better: '<=', words: ['cleaner', 'more polluting'], tail: ' than average' },
  { dim: 'greenSpace', label: 'Green Space', title: 'Green Space Bar Chart', measure: 'Bar Chart - Green', icon: 'Icon - Green Space', subtitle: 'Subtitle - Green Space', better: '>=', words: ['above', 'below'], tail: ' average' },
]);

/** Subtitle - <X>: "<City> is 4.2 points above average" (Housing/Emissions inverted wording), or the prompt. */
export function rankingSubtitle(data, chart, ctx = {}) {
  const city = ctx.city ?? null;
  if (city === null) return 'Select a city to compare';
  const value = avgMetric(data, DIMS[chart.dim].order, { city, year: ctx.year ?? null });
  const avg = avgMetric(data, DIMS[chart.dim].order, { city: null, year: ctx.year ?? null });
  const diff = subtract(value, avg);
  const good = chart.better === '>=' ? n0(diff) >= 0 : n0(diff) <= 0;
  return `${city} is ${formatDax(Math.abs(n0(diff)), '0.0')} points ${good ? chart.words[0] : chart.words[1]}${chart.tail}`;
}

/** Bar Chart - <X> per city on the City Slicer axis (sorted by the measure, descending) and
 *  Bar Chart Color - <X>: #0066CC for the slicer-selected city, #E0E0E0 otherwise. */
export function rankingBars(data, chart, ctx = {}) {
  return allCities(data)
    .map((c) => ({ city: c, value: avgMetric(data, DIMS[chart.dim].order, { city: c, year: ctx.year ?? null }) }))
    .filter((r) => !isBlank(r.value))
    .sort((a, b) => b.value - a.value || a.city.localeCompare(b.city))
    .map((r) => ({ ...r, color: ctx.city != null && r.city === ctx.city ? '#0066CC' : '#E0E0E0' }));
}

/** Input of the VF-04 city-rank-card: every city with its values for the year and the year before. */
export function rankCardInput(data, dim, ctx = {}) {
  const year = ctx.year ?? allYears(data).at(-1);
  const pick = (c, y) => {
    const v = avgAt(data, dim, c, y);
    return isBlank(v) ? undefined : { [dim]: v };
  };
  return { dimension: dim, city: ctx.city, year, cities: allCities(data).map((c) => ({ name: c, current: pick(c, year), previous: pick(c, year - 1) })) };
}

export function rankingMeasuresPage(data, ctx = {}) {
  return RANKING_CHARTS.map((chart) => ({ ...chart, bars: rankingBars(data, chart, ctx), subtitleText: rankingSubtitle(data, chart, ctx) }));
}

// ---------------------------------------------------------------- Performance + 10 Year Overview (VF-04 component inputs)

/** Yearly series per dimension for the city (all cities when null): { livability: [{year, value}], … }. */
export function citySeries(data, city) {
  return Object.fromEntries(DIM_KEYS.map((d) => [d, allYears(data)
    .map((year) => ({ year, value: avgAt(data, d, city ?? null, year) }))
    .filter((r) => !isBlank(r.value))]));
}

/** [Avg …] of the five dimensions in the context (city, year): radar / insight scores. */
export function contextScores(data, ctx = {}) {
  return Object.fromEntries(DIM_KEYS.map((d) => [d, avgMetric(data, DIMS[d].order, { city: ctx.city ?? null, year: ctx.year ?? null })]));
}

/** Rows of the "Historical Performance Data" tableEx: one per year, ordered by Year descending (OrderBy Direction 2). */
export function historyRows(data, ctx = {}) {
  return contextYears(data, ctx).slice().reverse().map((year) => ({
    year,
    values: Object.fromEntries(DIM_KEYS.map((d) => [d, avgAt(data, d, ctx.city ?? null, year)])),
  }));
}

/** Filter Panel - Complete: SELECTEDVALUE(City, "All Cities"), SELECTEDVALUE(Year, "All Years"). */
export const filterPanelValues = (ctx = {}) => ({ SelectedCity: ctx.city ?? 'All Cities', SelectedYear: ctx.year ?? 'All Years' });

export { DIM_KEYS, METRICS };
