// City Sustainability Scorecard — measure semantics ported from the author's DAX.
// Source: gusbavia/city-sustainability-scorecard@87020be37c73b8b5e34c91407919987e55e75780 (MIT), dax/**.
// Each function names the measure it reproduces. Filter context is passed explicitly:
//   { city: string|null (null = no city filter), year: number|null (null = all years), metricOrder: 0..4|null }.
// Data shape (synthetic; mirrors src/Model/tables/City Metrics.tmdl + City Lookup.tmdl):
//   { cities: [{ city, state?, country?, region? }],
//     rows: [{ city, year, HousingAffordabilityIndex, TransitScore, GreenSpacePct, EmissionsIndex, LivabilityComposite }] }

export const METRICS = [
  // Parameter table (src/Model/tables/Parameter.tmdl): name, measure, order. `lowerIsBetter` follows
  // IsNegativeBenefit = MetricOrder = 1 || MetricOrder = 4 in the header measures.
  { order: 0, name: 'Livability Index', measure: 'Avg Livability Score', column: 'LivabilityComposite', lowerIsBetter: false },
  { order: 1, name: 'Housing Affordability', measure: 'Avg Housing Affordability', column: 'HousingAffordabilityIndex', lowerIsBetter: true },
  { order: 2, name: 'Transit Quality', measure: 'Avg Transit Score', column: 'TransitScore', lowerIsBetter: false },
  { order: 3, name: 'Green Space', measure: 'Avg Green Space', column: 'GreenSpacePct', lowerIsBetter: false },
  { order: 4, name: 'Emissions', measure: 'Avg Emissions', column: 'EmissionsIndex', lowerIsBetter: true },
];

// Analysis - Trend Direction / Period Change % hard-code 2015 and 2024 upstream.
export const PERIOD = { first: 2015, last: 2024 };

const BLANK = null;
export const isBlank = (v) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));

// ------------------------------------------------------------------ DAX formatting
/** DAX FORMAT for the patterns the scorecard uses: "0", "0.0", "0.00", "0%", "0.0%", with optional
 *  ";"-separated negative section ("+0.0;-0.0", "+0.0%;-0.0%"). Rounds half away from zero.
 *  The section is chosen by the sign of the unrounded value, as in DAX. */
export function formatDax(value, pattern) {
  if (isBlank(value)) return '';
  const sections = pattern.split(';');
  const negative = value < 0;
  let section = sections[0];
  let v = value;
  if (negative && sections.length > 1) { section = sections[1]; v = Math.abs(value); }
  const m = section.match(/^([^0#]*)([0#]+(?:\.[0#]+)?)(%?)(.*)$/);
  if (!m) throw new Error(`unsupported FORMAT pattern ${pattern}`);
  const [, prefix, digits, pct, suffix] = m;
  if (pct) v *= 100;
  const decimals = digits.includes('.') ? digits.split('.')[1].length : 0;
  const factor = 10 ** decimals;
  const rounded = Math.sign(v) * Math.round(Math.abs(v) * factor + 1e-9) / factor;
  const sign = negative && sections.length === 1 ? '-' : '';
  return `${prefix}${sign}${Math.abs(rounded).toFixed(decimals)}${pct}${suffix}`;
}

/** Implicit DAX number → text conversion (e.g. `[Strongest Dimension Value]` concatenated into HTML). */
export function daxText(value) {
  if (isBlank(value)) return '';
  if (typeof value !== 'number') return String(value);
  return String(Number(value.toPrecision(15)));
}

/** DIVIDE: a BLANK numerator gives BLANK; a BLANK or zero denominator gives the alternate result. */
export const divide = (a, b, alt = BLANK) => (isBlank(a) ? BLANK : isBlank(b) || b === 0 ? alt : a / b);
/** DAX subtraction: BLANK behaves as 0 unless both operands are BLANK. */
export const subtract = (a, b) => (isBlank(a) && isBlank(b) ? BLANK : (isBlank(a) ? 0 : a) - (isBlank(b) ? 0 : b));

// ------------------------------------------------------------------ model
function rowsFor(data, { city = null, year = null } = {}) {
  return data.rows.filter((r) => (city === null || r.city === city) && (year === null || r.year === year));
}

function average(rows, column) {
  const vals = rows.map((r) => r[column]).filter((v) => typeof v === 'number' && Number.isFinite(v));
  return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : BLANK;
}

/** Avg Livability Score / Avg Housing Affordability / Avg Transit Score / Avg Green Space / Avg Emissions. */
export function avgMetric(data, order, ctx = {}) {
  const metric = METRICS[order];
  return metric ? average(rowsFor(data, ctx), metric.column) : BLANK;
}

/** Selected Metric = SWITCH(SELECTEDVALUE(Parameter Order), 0..4 → the matching Avg measure, BLANK()). */
export const selectedMetric = (data, ctx) => (ctx.metricOrder === null || ctx.metricOrder === undefined ? BLANK : avgMetric(data, ctx.metricOrder, ctx));
/** All Cities Benchmark = CALCULATE([Selected Metric], ALL('City Lookup'[City])). */
export const allCitiesBenchmark = (data, ctx) => selectedMetric(data, { ...ctx, city: null });

export const allCities = (data) => data.cities.map((c) => c.city);
export const years = (data) => [...new Set(data.rows.map((r) => r.year))].sort((a, b) => a - b);

/** RANKX(ALL('City Lookup'[City]), expr, value, DESC, DENSE). */
export function denseRankDesc(values, value) {
  if (isBlank(value)) return BLANK;
  const distinct = [...new Set(values.filter((v) => !isBlank(v)))].sort((a, b) => b - a);
  const above = distinct.filter((v) => v > value).length;
  return above + 1;
}

/** Strongest/Weakest Dimension Name: gaps vs ALL-city averages, Housing and Emissions inverted;
 *  ties resolve in SWITCH order Housing → Transit → Green → Emissions. Livability is not a candidate. */
function dimensionGaps(data, ctx) {
  const dims = [
    { name: 'Housing Affordability', order: 1, invert: true },
    { name: 'Transit Score', order: 2, invert: false },
    { name: 'Green Space', order: 3, invert: false },
    { name: 'Emissions', order: 4, invert: true },
  ];
  return dims.map((d) => {
    const score = avgMetric(data, d.order, ctx);
    const avg = avgMetric(data, d.order, { ...ctx, city: null });
    const raw = isBlank(score) || isBlank(avg) ? BLANK : score - avg;
    return { ...d, score, avg, gap: isBlank(raw) ? BLANK : (d.invert ? -raw : raw) };
  });
}

function pickDimension(data, ctx, strongest) {
  const gaps = dimensionGaps(data, ctx);
  const valid = gaps.filter((g) => !isBlank(g.gap));
  if (!valid.length) return { name: BLANK, value: BLANK, gapText: BLANK };
  const target = strongest ? Math.max(...valid.map((g) => g.gap)) : Math.min(...valid.map((g) => g.gap));
  const hit = gaps.find((g) => g.gap === target);
  // * Dimension Value = SWITCH(name, … the city's Avg measure); * Dimension Gap = Sign & FORMAT(Gap,"0.0") & " vs avg".
  const gap = hit.score - hit.avg;
  return { name: hit.name, value: hit.score, gap, gapText: `${gap >= 0 ? '+' : ''}${formatDax(gap, '0.0')} vs avg` };
}

/** Everything Page 1 (Executive Summary) displays, named after the measures. */
export function executiveSummaryMeasures(data, ctx) {
  const { city = null, year = null, metricOrder = null } = ctx;
  const liv = avgMetric(data, 0, { city, year });
  const livAll = avgMetric(data, 0, { city: null, year });
  const gapAbsolute = subtract(liv, livAll);
  const perCity = allCities(data).map((c) => avgMetric(data, 0, { city: c, year }));
  const cityRank = city === null ? BLANK : denseRankDesc(perCity, liv);
  const total = data.cities.length;
  // Performance Tier ranks [Avg Livability Score] in the current context against ALL cities.
  const rankGlobal = denseRankDesc(perCity, liv);
  const percentile = divide(rankGlobal, total);
  const tier = isBlank(liv) ? BLANK : percentile <= 0.33 ? 'Upper Tier' : percentile <= 0.66 ? 'Middle Tier' : 'Lower Tier';
  return {
    'Avg Livability Score': liv,
    'All Cities Avg Livability': livAll,
    'Gap Absolute': gapAbsolute,
    'Gap with Sign': isBlank(gapAbsolute) ? '' : `${gapAbsolute >= 0 ? '+' : ''}${formatDax(gapAbsolute, '0.0')}`,
    'City Rank': cityRank,
    'Rank Display': isBlank(cityRank) ? BLANK : `#${cityRank}`,
    'Rank Context': `out of ${total} cities`,
    'Performance Tier': tier,
    strongest: pickDimension(data, { city, year }, true),
    weakest: pickDimension(data, { city, year }, false),
    selectedCity: city ?? 'All Cities',
    selectedMetricOrder: metricOrder,
    selectedYear: year,
  };
}

/** Analysis - Trend Direction / Period Change % / YoY Change / Years Above Average, plus the
 *  line chart series and the "Y Axis Min/Max Smart" measures (Page 1 - Line Chart). */
export function trendMeasures(data, ctx, period = PERIOD) {
  const { city = null, year = null, metricOrder = null } = ctx;
  const at = (y) => selectedMetric(data, { city, year: y, metricOrder });
  const bench = (y) => allCitiesBenchmark(data, { city, year: y, metricOrder });
  const first = at(period.first);
  const last = at(period.last);
  const change = subtract(last, first);
  const trend = isBlank(change) ? 'stable' : change > 2 ? 'improving' : change < -2 ? 'declining' : 'stable';
  // Period Change % = DIVIDE(Change, FirstYear, 0).
  const pct = divide(change, first, 0);
  const allYears = years(data);
  const maxYear = year ?? (allYears.length ? allYears[allYears.length - 1] : BLANK);
  const cur = at(maxYear);
  const prev = at(maxYear - 1);
  const yoy = subtract(cur, prev);
  const series = allYears.map((y) => ({ year: y, city: at(y), benchmark: bench(y) }));
  const above = series.filter((p) => !isBlank(p.city) && !isBlank(p.benchmark) && p.city > p.benchmark).length;
  return {
    'Analysis - Trend Direction': trend,
    'Analysis - Period Change %': pct,
    'Analysis - YoY Change': yoy,
    'Analysis - Years Above Average': above,
    currentYear: maxYear,
    series,
    axis: smartAxis(series),
  };
}

/** Page 1 - Line Chart - Y Axis Min/Max Smart. FLOOR/CEILING to the rounding factor. */
export function smartAxis(series) {
  const vals = series.flatMap((p) => [p.city, p.benchmark]).filter((v) => !isBlank(v));
  if (!vals.length) return { min: BLANK, max: BLANK };
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min;
  const padPct = range < 5 ? 0.15 : range < 10 ? 0.12 : range < 20 ? 0.10 : 0.08;
  const pad = range * padPct;
  const factor = range < 10 ? 1 : range < 30 ? 2 : 5;
  return { min: Math.floor((min - pad) / factor) * factor, max: Math.ceil((max + pad) / factor) * factor };
}

/** Page 1 - Bar Chart - HTML Header V2 values, and the column chart rows (gap vs benchmark per city). */
export function compareMeasures(data, ctx) {
  const { city = null, metricOrder = null } = ctx;
  const allYears = years(data);
  const currentYear = ctx.year ?? allYears[allYears.length - 1];
  const table = allCities(data).map((c) => ({ city: c, value: selectedMetric(data, { city: c, year: currentYear, metricOrder }) }));
  // TOPN(1, …, [@Value], DESC): ties return every tied row; MAXX then picks the alphabetically last name.
  const valid = table.filter((r) => !isBlank(r.value));
  const topValue = valid.length ? Math.max(...valid.map((r) => r.value)) : BLANK;
  const topNames = valid.filter((r) => r.value === topValue).map((r) => r.city).sort();
  const selectedValue = selectedMetric(data, { city, year: currentYear, metricOrder });
  const benchmark = allCitiesBenchmark(data, { city, year: currentYear, metricOrder });
  const gap = divide(isBlank(selectedValue) || isBlank(benchmark) ? BLANK : selectedValue - benchmark, benchmark, 0);
  return {
    currentYear, selectedCityName: city, selectedValue, benchmark, gap,
    isAbove: !isBlank(selectedValue) && !isBlank(benchmark) && selectedValue > benchmark,
    citiesAbove: valid.filter((r) => r.value > benchmark).length,
    topCityName: topNames.length ? topNames[topNames.length - 1] : BLANK,
    topValue,
    // Tooltip - Gap vs Benchmark (column chart value): city value − benchmark, per city.
    columns: table.map((r) => ({ city: r.city, gap: isBlank(r.value) || isBlank(benchmark) ? BLANK : r.value - benchmark, pct: divide(isBlank(r.value) ? BLANK : r.value - benchmark, benchmark, BLANK) })),
  };
}

/** Page 1 - Table - HTML Header V2 values and the tableEx rows (Page 1 - Ranking Fixed Rank,
 *  City, Page 1 - Ranking Display Value), evaluated for MAX(Year) of the current context. */
export function rankingMeasures(data, ctx) {
  const { city = null, metricOrder = null } = ctx;
  const allYears = years(data);
  const currentYear = ctx.year ?? allYears[allYears.length - 1];
  const value = (c, y) => selectedMetric(data, { city: c, year: y, metricOrder });
  const cities = allCities(data);
  const current = cities.map((c) => value(c, currentYear));
  const selectedValue = value(city, currentYear);
  const growth = cities.map((c, i) => ({ city: c, growth: subtract(current[i], value(c, currentYear - 1)) }));
  const validGrowth = growth.filter((g) => !isBlank(g.growth));
  const topGrowth = validGrowth.length ? Math.max(...validGrowth.map((g) => g.growth)) : BLANK;
  const topNames = validGrowth.filter((g) => g.growth === topGrowth).map((g) => g.city).sort();
  const rows = cities.map((c, i) => ({ city: c, value: current[i], rank: denseRankDesc(current, current[i]) }))
    .filter((r) => !isBlank(r.value))
    .sort((a, b) => a.rank - b.rank || a.city.localeCompare(b.city));
  return {
    currentYear, selectedCityName: city, selectedValue,
    cityRank: denseRankDesc(current, selectedValue),
    topImproverName: topNames.length ? topNames[topNames.length - 1] : BLANK,
    topImprovementValue: topGrowth,
    rows,
  };
}

/** Page 1 - Bar Chart Color: selected city blue, otherwise a grey ramp by gap vs benchmark. */
export function barChartColor(gap, isSelected) {
  if (isSelected) return '#0066CC';
  if (isBlank(gap)) return '#F0F0F0';
  return gap > 2 ? '#4A5D66' : gap > 0 ? '#6A7E88' : gap > -2 ? '#A0B1BA' : '#C5D1D8';
}
