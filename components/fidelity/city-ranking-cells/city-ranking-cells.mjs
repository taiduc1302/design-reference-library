/**
 * City ranking table cells - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, measures
 *   "Page 1 - Ranking Display Gap"       (dax/09-ranking/Page-1---Ranking-Display-Gap.dax)
 *   "Page 1 - Ranking Display Sparkline" (dax/06-html-visuals/Page-1---Ranking-Display-Sparkline.dax)
 *   "Page 1 - Ranking YoY Display"       (dax/09-ranking/Page-1---Ranking-YoY-Display.dax)
 * Each returns an SVG data URI shown as an image (77 x 22) in a column of the
 * Executive Summary ranking table (tableEx 214e0). Each compute*Model mirrors the
 * measure's VARs, with DAX BLANK arithmetic; each *Svg returns the measure's SVG
 * text exactly; render* returns an encoded data URI or an <img> string.
 */
import { CITY_SOURCE, escapeHtml, escapeXml, formatDax, requireText, requireYear, requireNumber, svgDataUri, daxInt, topnTies, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze([
    'dax/09-ranking/Page-1---Ranking-Display-Gap.dax',
    'dax/06-html-visuals/Page-1---Ranking-Display-Sparkline.dax',
    'dax/09-ranking/Page-1---Ranking-YoY-Display.dax',
  ]),
  licenseCopy: 'components/fidelity/city-ranking-cells/LICENSE-city-sustainability-scorecard.txt',
  /** grid.imageWidth / imageHeight of src/Report/sections/001_Executive Summary/visualContainers/…tableEx (214e0). */
  referenceSize: Object.freeze({ width: 77, height: 22 }),
  intrinsicSize: Object.freeze({ gap: Object.freeze({ width: 240, height: 75 }), yoy: Object.freeze({ width: 240, height: 75 }), sparkline: Object.freeze({ width: 84, height: 22 }) }),
});

/** _BgColor / _TextColor of the gap and YoY measures. */
export const CELL_COLORS = Object.freeze({
  top: Object.freeze({ bg: '#E3F2FD', text: '#1565C0' }),
  bottom: Object.freeze({ bg: '#FFEBEE', text: '#C62828' }),
  none: Object.freeze({ bg: 'transparent', text: '#252423' }),
});
/** XMinYear / XMaxYear of the sparkline measure (hard-coded in the source). */
export const SPARK_YEARS = Object.freeze({ min: 2015, max: 2024 });

// ------------------------------------------------------------------ DAX helpers
/** a - b with DAX BLANK (null) semantics: BLANK - BLANK = BLANK, otherwise BLANK counts as 0. */
export const daxSub = (a, b) => (a == null && b == null ? null : (a ?? 0) - (b ?? 0));
/** DIVIDE(a, b): BLANK numerator → BLANK; zero/BLANK denominator → BLANK. */
const daxDiv = (a, b) => (a == null || b == null || b === 0 ? null : a / b);
/** INT over BLANK stays BLANK. */
const int = (x) => (x == null ? null : daxInt(x));
const mul = (k, x) => (x == null ? null : k * x);
const add = (k, x) => (x == null ? k : k + x); // k + BLANK = k

/**
 * Validate the table data: [Selected Metric] for every city and year
 * (ALL('City Lookup'[City]) x 'City Metrics'[Year]). A year without a row is
 * BLANK for that city.
 */
function normalize(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const cities = input.cities;
  if (!cities || typeof cities !== 'object' || Array.isArray(cities)) throw new TypeError('cities must be an object { city: [{year, value}] }');
  const table = new Map();
  for (const [name, rows] of Object.entries(cities)) {
    requireText(name, 'cities key');
    if (!Array.isArray(rows)) throw new TypeError(`cities[${name}] must be an array`);
    const byYear = new Map();
    rows.forEach((r, i) => {
      const year = requireYear(r?.year, `cities[${name}][${i}].year`);
      if (byYear.has(year)) throw new RangeError(`cities[${name}] has two rows for ${year}`);
      byYear.set(year, requireNumber(r?.value, `cities[${name}][${i}].value`));
    });
    table.set(name, byYear);
  }
  if (table.size === 0) throw new RangeError('cities must contain at least one city');
  const city = input.city == null ? null : requireText(input.city, 'city');
  if (city !== null && !table.has(city)) throw new RangeError(`city "${city}" is not in cities`);
  const selectedYear = input.selectedYear == null ? null : requireYear(input.selectedYear, 'selectedYear');
  const value = (c, y) => table.get(c)?.get(y) ?? null;
  const years = [...new Set([...table.values()].flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
  // MAX('City Metrics'[Year]) in the row's filter context (the city, plus the year slicer when one year is selected).
  const ownYears = city === null ? years : [...table.get(city).keys()];
  const maxYear = input.year != null ? requireYear(input.year, 'year') : selectedYear ?? (ownYears.length ? Math.max(...ownYears) : null);
  // [All Cities Benchmark] = CALCULATE([Selected Metric], ALL(City)): AVERAGE over every city's row for the year.
  const benchmark = (y) => {
    if (input.benchmarks && Object.hasOwn(input.benchmarks, y)) return requireNumber(input.benchmarks[y], `benchmarks[${y}]`);
    const vals = [...table.keys()].map((c) => value(c, y)).filter((v) => v != null);
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  };
  return { table, city, selectedYear, value, years, maxYear, benchmark };
}

function topBottom(rows, key, city) {
  // TOPN over ALL(City); BLANK ranks as 0 (DAX comparison semantics; SOURCE.md N4).
  const k = (r) => key(r) ?? 0;
  const top = topnTies(rows, 3, k, 'DESC');
  const bottom = topnTies(rows, 3, k, 'ASC');
  return { IsTop3Positive: top.some((r) => r.city === city), IsTop3Negative: bottom.some((r) => r.city === city), Top3Positive: top.map((r) => r.city), Top3Negative: bottom.map((r) => r.city) };
}

const colours = (m) => {
  const state = m.IsTop3Positive ? 'top' : m.IsTop3Negative ? 'bottom' : 'none';
  return { state, _BgColor: CELL_COLORS[state].bg, _TextColor: CELL_COLORS[state].text };
};

// ------------------------------------------------------------------ gap
/**
 * "Page 1 - Ranking Display Gap": the row city's value minus the all-cities
 * benchmark for CurrentYear; blue for the three largest gaps, red for the three
 * smallest (ties included).
 * @param {{city: string, cities: Record<string, {year:number, value:number}[]>, selectedYear?: number|null, year?: number, benchmarks?: Record<number, number>}} input
 */
export function computeGapModel(input) {
  const d = normalize(input);
  if (d.city === null) throw new TypeError('city is required');
  const CurrentYear = d.maxYear;
  const CurrentValue = d.value(d.city, CurrentYear);
  const BenchmarkValue = d.benchmark(CurrentYear);
  const Gap = daxSub(CurrentValue, BenchmarkValue);
  const AllCitiesGap = [...d.table.keys()].map((c) => ({ city: c, gap: daxSub(d.value(c, CurrentYear), BenchmarkValue) }));
  const tb = topBottom(AllCitiesGap, (r) => r.gap, d.city);
  const m = { kind: 'gap', city: d.city, CurrentYear, CurrentValue, BenchmarkValue, Gap, AllCitiesGap, ...tb };
  return { ...m, ...colours(m), FormattedValue: Gap == null ? '' : formatDax(Gap, '+0.0;-0.0') };
}

// ------------------------------------------------------------------ YoY
/**
 * "Page 1 - Ranking YoY Display": the row city's change from CurrentYear - 1;
 * blue / red for the three largest / smallest changes among all cities.
 */
export function computeYoyModel(input) {
  const d = normalize(input);
  if (d.city === null) throw new TypeError('city is required');
  const CurrentYear = d.maxYear;
  const PrevYear = CurrentYear == null ? null : CurrentYear - 1; // no year at all (a row city without rows): not "-1"
  const CurrentValue = d.value(d.city, CurrentYear);
  const PrevValue = d.value(d.city, PrevYear);
  const Change = daxSub(CurrentValue, PrevValue);
  const AllCitiesYoY = [...d.table.keys()].map((c) => ({ city: c, change: daxSub(d.value(c, CurrentYear), d.value(c, PrevYear)) }));
  const tb = topBottom(AllCitiesYoY, (r) => r.change, d.city);
  const m = { kind: 'yoy', city: d.city, CurrentYear, PrevYear, CurrentValue, PrevValue, Change, AllCitiesYoY, ...tb };
  return { ...m, ...colours(m), FormattedValue: Change == null ? '' : formatDax(Change, '+0.0;-0.0') };
}

/** SVGOutput of the gap and YoY measures (same text, including the measure's line breaks and indentation). */
function pillSvg(m) {
  return `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='75'>
    <rect x='0' y='0' width='240' height='75' rx='38' fill='${escapeXml(m._BgColor)}'/>
    <text x='120' y='50' text-anchor='middle' font-family='system-ui,-apple-system,Segoe UI,sans-serif' font-size='40' font-weight='600' letter-spacing='-0.02em' fill='${escapeXml(m._TextColor)}'>${escapeXml(m.FormattedValue)}</text>
    </svg>`;
}
export const gapCellSvg = (input) => pillSvg(computeGapModel(input));
export const yoyCellSvg = (input) => pillSvg(computeYoyModel(input));

// ------------------------------------------------------------------ sparkline
/**
 * "Page 1 - Ranking Display Sparkline": the row city's metric 2015-2024 as an
 * area line in a 84 x 22 viewBox, plus a dot for the selected year (blue when it
 * did not fall from the year before, red otherwise).
 */
export function computeSparklineModel(input) {
  const d = normalize(input);
  const CurrentCity = d.city;
  const SelectedYear = d.selectedYear;
  const HasYearFilter = SelectedYear !== null;
  const XMinYear = SPARK_YEARS.min;
  const XMaxYear = SPARK_YEARS.max;
  if (CurrentCity === null) return { visible: false, CurrentCity, SelectedYear, HasYearFilter };
  // FILTER(ALL('City Metrics'[Year]), 2015 <= Year <= 2024): every year in the model, not only the city's.
  const SparklineTable = d.years.filter((y) => y >= XMinYear && y <= XMaxYear).map((year) => ({
    year, value: d.value(CurrentCity, year), x: 5 + daxInt(74 * ((year - XMinYear) / (XMaxYear - XMinYear))),
  }));
  if (SparklineTable.length === 0) throw new RangeError(`cities have no year between ${XMinYear} and ${XMaxYear}`);
  const present = SparklineTable.map((r) => r.value).filter((v) => v != null);
  const YMinValue = present.length ? Math.min(...present) : null; // MINX/MAXX skip BLANK
  const YMaxValue = present.length ? Math.max(...present) : null;
  const YRange = daxSub(YMaxValue, YMinValue);
  const SafeRange = (YRange ?? 0) === 0 ? 1 : YRange;
  const rows = SparklineTable.map((r) => ({ ...r, y: add(3, int(mul(16, daxDiv(daxSub(r.value, YMinValue), SafeRange)))) }));
  const Points = rows.map((r) => `${r.x},${22 - r.y}`).join(' ');
  const ValCurrent = HasYearFilter ? d.value(CurrentCity, SelectedYear) : null;
  const ValPrev = HasYearFilter ? d.value(CurrentCity, SelectedYear - 1) : null;
  const Diff = daxSub(ValCurrent, ValPrev);
  const up = (Diff ?? 0) >= 0;
  const SelectedX = HasYearFilter ? 5 + daxInt(74 * ((SelectedYear - XMinYear) / (XMaxYear - XMinYear))) : null;
  const SelectedY = HasYearFilter ? 22 - add(3, int(mul(16, daxDiv(daxSub(ValCurrent, YMinValue), SafeRange)))) : null;
  return {
    visible: true, CurrentCity, SelectedYear, HasYearFilter, XMinYear, XMaxYear, rows, YMinValue, YMaxValue, SafeRange, Points,
    ValCurrent, ValPrev, Diff, up, BulletColor: up ? '#0066CC' : '#C75B5B', SelectedX, SelectedY,
    // Source: "grad" & SUBSTITUTE(CurrentCity, " ", ""); characters unsafe in an XML id / url(#…) are dropped too (D2).
    GradID: 'grad' + CurrentCity.replace(/ /g, '').replace(/[^A-Za-z0-9_.-]/g, ''),
  };
}

/**
 * The SVG of SVGImageURL ('%23' written as '#'). `animate: false` omits the SMIL
 * <animate> elements and the dash offset and draws the end state (reduced motion; D3).
 */
export function sparklineCellSvg(input, { animate = true } = {}) {
  const m = computeSparklineModel(input);
  if (!m.visible) return '';
  const id = escapeXml(m.GradID);
  const dot = m.HasYearFilter
    ? `<circle cx='${m.SelectedX}' cy='${m.SelectedY}' r='3' fill='${m.BulletColor}' stroke='white' stroke-width='1'>`
      + (animate ? "<animate attributeName='opacity' from='0' to='1' dur='0.5s' begin='1s' fill='freeze' />" : '') + '</circle>'
    : '';
  return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 84 22'>"
    + '<defs>'
    + `<linearGradient id='${id}' x1='0' y1='0' x2='0' y2='22' gradientUnits='userSpaceOnUse'>`
    + "<stop stop-color='#0066CC' offset='0' />"
    + "<stop stop-color='transparent' offset='1' />"
    + '</linearGradient>'
    + '</defs>'
    + `<polyline fill='url(#${id})' fill-opacity='0.2' stroke='#BDBDBD' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round' `
    + `points='0 22 ${m.Points} 84 22'` + (animate ? " stroke-dasharray='500' stroke-dashoffset='500'>" : '>')
    + (animate ? "<animate attributeName='stroke-dashoffset' from='500' to='0' dur='1.2s' begin='0s' fill='freeze' />"
      + "<animate attributeName='fill-opacity' from='0' to='0.2' dur='0.5s' begin='1s' fill='freeze' />" : '')
    + '</polyline>'
    + dot
    + '</svg>';
}

// ------------------------------------------------------------------ outputs
/** The measures' return values as encoded data URIs (D1); '' where the sparkline measure returns BLANK(). */
export const renderGapCell = (input) => svgDataUri(gapCellSvg(input));
export const renderYoyCell = (input) => svgDataUri(yoyCellSvg(input));
export function renderSparklineCell(input, options) {
  const svg = sparklineCellSvg(input, options);
  return svg ? svgDataUri(svg) : '';
}

const fmtYear = (y) => (y == null ? '–' : String(y));

/** Text alternatives (the source images have none; D4). `metric` names the selected metric, e.g. "Livability". */
export function gapCellLabel(input, { metric } = {}) {
  const m = computeGapModel(input);
  const what = metric ? `${metric} ` : '';
  const rank = m.state === 'top' ? ', among the three largest gaps' : m.state === 'bottom' ? ', among the three smallest gaps' : '';
  return `${m.city} ${fmtYear(m.CurrentYear)}: ${what}${m.FormattedValue || 'no value'} vs the all-cities benchmark${rank}`;
}
export function yoyCellLabel(input, { metric } = {}) {
  const m = computeYoyModel(input);
  const what = metric ? `${metric} ` : '';
  const rank = m.state === 'top' ? ', among the three largest changes' : m.state === 'bottom' ? ', among the three smallest changes' : '';
  return `${m.city}: ${what}${m.FormattedValue || 'no value'} from ${fmtYear(m.PrevYear)} to ${fmtYear(m.CurrentYear)}${rank}`;
}
export function sparklineCellLabel(input, { metric } = {}) {
  const m = computeSparklineModel(input);
  if (!m.visible) return '';
  const what = metric ? `${metric} ` : '';
  const dot = m.HasYearFilter ? `; ${m.SelectedYear} marked, ${m.up ? 'not down' : 'down'} from ${m.SelectedYear - 1}` : '';
  return `${m.CurrentCity} ${what}trend ${m.XMinYear}–${m.XMaxYear}${dot}`;
}

const img = (uri, alt, kind) => (uri ? `<img class="crc" data-kind="${kind}" src="${escapeHtml(uri)}" alt="${escapeHtml(alt)}" width="77" height="22" decoding="sync">` : '');
/** <img> strings at the table image size (CSS: img.crc). */
export const renderGapCellImage = (input, opts) => img(renderGapCell(input), gapCellLabel(input, opts), 'gap');
export const renderYoyCellImage = (input, opts) => img(renderYoyCell(input), yoyCellLabel(input, opts), 'yoy');
export const renderSparklineCellImage = (input, opts = {}) => img(renderSparklineCell(input, opts), sparklineCellLabel(input, opts), 'sparkline');

const RENDER = { gap: renderGapCellImage, yoy: renderYoyCellImage, sparkline: renderSparklineCellImage };

/**
 * Mount one cell image into `target` (e.g. a <td>). The sparkline follows
 * prefers-reduced-motion unless `options.animate` is given.
 * @param {'gap'|'yoy'|'sparkline'} kind
 */
export function mountRankingCell(target, kind, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  if (!Object.hasOwn(RENDER, kind)) throw new RangeError('kind must be gap, yoy or sparkline');
  const media = kind === 'sparkline' ? target.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
  let current = input;
  const render = (data) => { current = data; replaceWithHtml(target, RENDER[kind](data, { ...options, animate: options.animate ?? !media?.matches })); };
  const onChange = () => render(current);
  render(input);
  media?.addEventListener?.('change', onChange);
  return { update: render, destroy() { media?.removeEventListener?.('change', onChange); target.replaceChildren(); } };
}
