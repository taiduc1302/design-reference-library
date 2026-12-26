/**
 * City YoY Pill - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, measures "Page 4 - <Dimension> YoY
 * Pill" (dax/10-temporal-analysis/Page-4---{Livability,Affordability,Transit,
 * Emissions,Green-Space}-YoY-Pill.dax). The measures return an SVG data URI for
 * an image column of the "Historical Performance Data" table; the five differ
 * only in the measure and, for Emissions, the inverted good/bad ranking.
 */
import { CITY_SOURCE, escapeXml, escapeHtml, formatDax, requireYear, svgDataUri, topnTies, yearSeries, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze([
    'dax/10-temporal-analysis/Page-4---Livability-YoY-Pill.dax',
    'dax/10-temporal-analysis/Page-4---Affordability-YoY-Pill.dax',
    'dax/10-temporal-analysis/Page-4---Transit-YoY-Pill.dax',
    'dax/10-temporal-analysis/Page-4---Emissions-YoY-Pill.dax',
    'dax/10-temporal-analysis/Page-4---Green-Space-YoY-Pill.dax',
  ]),
  /** SVG canvas 90 x 28; shown at the table's image size 76 x 22 (grid.imageWidth/imageHeight of "14000_Historical Performance Data"). */
  intrinsicSize: Object.freeze({ width: 90, height: 28 }),
  referenceSize: Object.freeze({ width: 76, height: 22 }),
});

export const PILL_DIMENSIONS = Object.freeze({
  livability: 'Avg Livability Score',
  affordability: 'Avg Housing Affordability',
  transit: 'Avg Transit Score',
  emissions: 'Avg Emissions',
  greenSpace: 'Avg Green Space',
});

/** _BgColor / _TextColor of the measure, by state. */
export const PILL_COLORS = Object.freeze({
  none: Object.freeze({ bg: 'transparent', text: '#9E9E9E' }),
  good: Object.freeze({ bg: '#E3F2FD', text: '#1565C0' }),
  bad: Object.freeze({ bg: '#FFEBEE', text: '#C62828' }),
  neutral: Object.freeze({ bg: 'transparent', text: '#424242' }),
});

/**
 * @param {object} input
 * @param {keyof PILL_DIMENSIONS} input.dimension
 * @param {{year:number, value:number}[]} input.series  the measure per year for the city (ALLSELECTED cities in the source)
 * @param {number} input.year  the table row's year (SELECTEDVALUE('City Metrics'[Year]))
 * @param {'top3'|'all-years'} [input.highlight='top3']  see SOURCE.md N1: 'top3' ranks the real year-on-year
 *   changes (the measure's stated intent); 'all-years' reproduces how the published DAX evaluates
 *   AllYearsYoY (every year ties, so every year with a previous value is highlighted).
 */
export function computeYoyPillModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  if (!Object.hasOwn(PILL_DIMENSIONS, input.dimension)) throw new RangeError(`dimension must be one of ${Object.keys(PILL_DIMENSIONS).join(', ')}`);
  const highlight = input.highlight ?? 'top3';
  if (highlight !== 'top3' && highlight !== 'all-years') throw new RangeError('highlight must be "top3" or "all-years"');
  const series = yearSeries(input.series, 'series');
  const CurrentYear = requireYear(input.year, 'year');
  const valueAt = (y) => series.find((r) => r.year === y)?.value;
  const CurrentValue = valueAt(CurrentYear);
  if (CurrentValue === undefined) throw new RangeError(`series has no row for ${CurrentYear}`);
  const PrevValue = valueAt(CurrentYear - 1);
  const HasPrevious = PrevValue !== undefined;
  const Change = HasPrevious ? CurrentValue - PrevValue : null;
  const lowerIsBetter = input.dimension === 'emissions';

  let IsTop3Positive = false;
  let IsTop3Negative = false;
  if (highlight === 'top3') {
    const yoy = series.filter((r) => valueAt(r.year - 1) !== undefined).map((r) => ({ year: r.year, change: r.value - valueAt(r.year - 1) }));
    const ups = yoy.filter((r) => r.change > 0);
    const downs = yoy.filter((r) => r.change < 0);
    // Emissions: negative changes are good (TOPN ASC), positive changes bad (TOPN DESC).
    const good = lowerIsBetter ? topnTies(downs, 3, (r) => r.change, 'ASC') : topnTies(ups, 3, (r) => r.change, 'DESC');
    const bad = lowerIsBetter ? topnTies(ups, 3, (r) => r.change, 'DESC') : topnTies(downs, 3, (r) => r.change, 'ASC');
    IsTop3Positive = good.some((r) => r.year === CurrentYear);
    IsTop3Negative = bad.some((r) => r.year === CurrentYear);
  } else {
    // AllYearsYoY: CALCULATE(m, Year = Year) is the all-year average and Prev is BLANK, so every row
    // holds the same positive number and TOPN's ties return every year.
    const average = series.reduce((s, r) => s + r.value, 0) / series.length;
    IsTop3Positive = lowerIsBetter ? average < 0 : average > 0;
    IsTop3Negative = lowerIsBetter ? average > 0 : average < 0;
  }
  const state = !HasPrevious ? 'none' : IsTop3Positive ? 'good' : IsTop3Negative ? 'bad' : 'neutral';
  return {
    dimension: input.dimension, highlight, CurrentYear, CurrentValue, PrevValue: PrevValue ?? null, HasPrevious, Change,
    IsTop3Positive, IsTop3Negative, state,
    _BgColor: PILL_COLORS[state].bg, _TextColor: PILL_COLORS[state].text,
    FormattedValue: HasPrevious ? formatDax(Change, '+0.0;-0.0') : '—',
  };
}

/**
 * Width of the pill text in the measure's font (Segoe UI Semibold 14 px, letter-spacing -0.01em), in SVG units:
 * advances measured in Chromium. The measure has no width guard: its scores change by a few points.
 */
const PILL_ADVANCE = Object.freeze({ '+': 8.2, '-': 4.0, '.': 2.9, ',': 2.9, '—': 13.9 });
const pillTextWidth = (text) => [...text].reduce((w, ch) => w + (PILL_ADVANCE[ch] ?? 7.7), 0);

/**
 * Extra attributes for a text that would not fit the 90-unit pill (about 9 characters or more, a change of 100 000 or more):
 * a fixed text length of its Segoe UI width, at most 78 units, so that it stays inside the rounded ends in any font.
 * Shorter texts get nothing, so their markup is the measure's.
 */
function pillTextFit(text) {
  const width = pillTextWidth(text);
  return width > 60 ? ` textLength='${Math.min(Math.round(width), 78)}' lengthAdjust='spacingAndGlyphs'` : '';
}

/** The SVG document of SVGOutput (same elements, attributes and whitespace as the measure; a long change is squeezed to fit, D4). */
export function yoyPillSvg(input) {
  const m = computeYoyPillModel(input);
  return `<svg xmlns='http://www.w3.org/2000/svg' width='90' height='28'>
    <rect x='0' y='0' width='90' height='28' rx='14' fill='${escapeXml(m._BgColor)}'/>
    <text x='45' y='19' text-anchor='middle' font-family='Segoe UI,system-ui,sans-serif' font-size='14' font-weight='600' letter-spacing='-0.01em'${pillTextFit(m.FormattedValue)} fill='${escapeXml(m._TextColor)}'>${escapeXml(m.FormattedValue)}</text>
    </svg>`;
}

/** The measure's return value: an encoded SVG data URI (D1). */
export function renderYoyPill(input) {
  return svgDataUri(yoyPillSvg(input));
}

/** Text alternative: the value and what it means (the source image has none; D3). */
export function yoyPillLabel(input) {
  const m = computeYoyPillModel(input);
  if (!m.HasPrevious) return `${m.CurrentYear}: no previous year`;
  const tone = m.state === 'good' ? ', among the three best changes' : m.state === 'bad' ? ', among the three worst changes' : '';
  return `${m.CurrentYear}: ${m.FormattedValue} vs ${m.CurrentYear - 1}${m.highlight === 'top3' ? tone : ''}`;
}

/** <img> markup at the table image size (CSS: .cyp). */
export function renderYoyPillImage(input) {
  return `<img class="cyp" src="${escapeHtml(renderYoyPill(input))}" alt="${escapeHtml(yoyPillLabel(input))}" width="76" height="22" decoding="sync">`;
}

export function mountYoyPill(target, input) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const render = (data) => replaceWithHtml(target, renderYoyPillImage(data));
  render(input);
  return { update: render, destroy() { target.replaceChildren(); } };
}

// ------------------------------------------------------------------ kit addition (components/kit/charts)
/**
 * The pill of the measure for any text and state: the same SVG document as yoyPillSvg above, with the same guard for a
 * text that is too long for the pill.
 * @param {string} text  e.g. "+1.5", "-2.9" or the em dash of "no previous value"
 * @param {'none'|'good'|'bad'|'neutral'} [state='neutral']
 * @param {object} [colors=PILL_COLORS]  { [state]: { bg, text } }
 */
export function pillSvg(text, state = 'neutral', colors = PILL_COLORS) {
  const c = colors[state] ?? PILL_COLORS.neutral;
  return `<svg xmlns='http://www.w3.org/2000/svg' width='90' height='28'>
    <rect x='0' y='0' width='90' height='28' rx='14' fill='${escapeXml(c.bg)}'/>
    <text x='45' y='19' text-anchor='middle' font-family='Segoe UI,system-ui,sans-serif' font-size='14' font-weight='600' letter-spacing='-0.01em'${pillTextFit(String(text))} fill='${escapeXml(c.text)}'>${escapeXml(text)}</text>
    </svg>`;
}
