/**
 * City Peak Card - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, measures "Page 4 - <Dimension> Peak
 * Card" (dax/14-helpers/Page-4---{Livability,Affordability,Transit,Emissions,
 * Green-Space}-Peak-Card.dax). The five measures share one markup; they differ
 * only in icon, labels, unit, action copy and the tooltip sentence, which are
 * the DIMENSIONS entries below. The Power BI model is replaced by a yearly series.
 */
import { CITY_SOURCE, idStem, escapeHtml, formatDax, requireText, requireYear, topYear, wireDisclosure, yearSeries, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze([
    'dax/14-helpers/Page-4---Livability-Peak-Card.dax',
    'dax/14-helpers/Page-4---Affordability-Peak-Card.dax',
    'dax/14-helpers/Page-4---Transit-Peak-Card.dax',
    'dax/14-helpers/Page-4---Emissions-Peak-Card.dax',
    'dax/14-helpers/Page-4---Green-Space-Peak-Card.dax',
  ]),
  /** Visual containers "1x000_<Dimension> Insight Card" on page "10 Year Overview". */
  referenceSize: Object.freeze({ width: 184, height: 213 }),
});

const SVG_OPEN = "<svg class='cpk-icon' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='#4A9B9B' stroke-width='2'";
const ROUND = " stroke-linecap='round' stroke-linejoin='round'";
const svg = (round, body) => `${SVG_OPEN}${round ? ROUND : ''} aria-hidden='true' focusable='false'>${body}</svg>`;

/**
 * Per-measure differences, copied from the five DAX files. `order` is the TOPN
 * order that defines the "peak" (best) year; Emissions is best when lowest.
 */
export const DIMENSIONS = Object.freeze({
  livability: Object.freeze({
    measure: 'Avg Livability Score', label: 'Livability', suffix: 'liv', order: 'DESC',
    icon: svg(false, "<path d='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2'></path><circle cx='9' cy='7' r='4'></circle>"),
    peakLabel: '⭐ Peak', lowLabel: '▼ Low', unit: '', rangeUnit: '',
    action: ['Maintain trajectory via community programs & infrastructure.', 'Reverse decline: review safety, healthcare, cultural funding.'],
    lead: 'Peaked in', peakUnit: ' pts', rangeNoun: ' pt range', rangeVerb: ' indicates ',
    threshold: 3, words: ['significant volatility', 'stability'], tail: ' over the decade.',
    statusLabel: 'Status:', status: ['Near peak performance', 'Below historical peak'],
  }),
  affordability: Object.freeze({
    measure: 'Avg Housing Affordability', label: 'Affordability', suffix: 'aff', order: 'DESC',
    icon: svg(false, "<path d='M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'></path><polyline points='9 22 9 12 15 12 15 22'></polyline>"),
    peakLabel: '⭐ Peak', lowLabel: '▼ Low', unit: '', rangeUnit: '',
    action: ['Support housing initiatives & monitor rent ratios.', 'Critical: rent control, subsidized housing, wage-gap fix.'],
    lead: 'Peaked in', peakUnit: ' pts', rangeNoun: ' pt range', rangeVerb: ' shows ',
    threshold: 5, words: ['high volatility', 'moderate variation'], tail: ' in housing costs.',
    statusLabel: 'Trend:', status: ['Stabilizing', 'Declining affordability'],
  }),
  transit: Object.freeze({
    measure: 'Avg Transit Score', label: 'Transit', suffix: 'tra', order: 'DESC',
    icon: svg(true, "<path d='M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2'></path><circle cx='7' cy='17' r='2'></circle><path d='M9 17h6'></path><circle cx='17' cy='17' r='2'></circle>"),
    peakLabel: '⭐ Peak', lowLabel: '▼ Low', unit: '', rangeUnit: '',
    action: ['Expand coverage & increase peak frequency.', 'Urgent: modernize infrastructure, add routes, improve reliability.'],
    lead: 'Peaked in', peakUnit: ' pts', rangeNoun: ' pt swing', rangeVerb: null,
    threshold: null, words: null, tail: ' reflects changes in network coverage and reliability.',
    statusLabel: 'Status:', status: ['Strong network', 'Network degradation'],
  }),
  emissions: Object.freeze({
    measure: 'Avg Emissions', label: 'Emissions', suffix: 'emi', order: 'ASC',
    icon: svg(true, "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'></path><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'></path>"),
    peakLabel: '⭐ Best (Low)', lowLabel: '▼ Worst (High)', unit: '', rangeUnit: '',
    action: ['Sustain: accelerate EV, renewables, industrial standards.', 'Prioritize: stricter vehicle standards, public transit, green energy.'],
    lead: 'Lowest emissions in', peakUnit: ' pts', rangeNoun: ' pt reduction', rangeVerb: ' shows ',
    threshold: 10, words: ['strong', 'moderate'], tail: ' climate progress.',
    statusLabel: 'Trend:', status: ['Meeting climate goals', 'Emissions rising'],
  }),
  greenSpace: Object.freeze({
    measure: 'Avg Green Space', label: 'Green Space', suffix: 'grn', order: 'DESC',
    icon: svg(true, "<path d='M12 19V5M5 11l7-7 7 7M8 15l4-4 4 4M12 19h-1m1 0h1'></path>"),
    peakLabel: '⭐ Peak', lowLabel: '▼ Low', unit: '%', rangeUnit: '%',
    action: ['Protect parks & create green corridors for biodiversity.', 'Act: prevent loss, urban reforestation, pocket parks.'],
    lead: 'Peaked in', peakUnit: '%', rangeNoun: '% range', rangeVerb: ' indicates ',
    threshold: 5, words: ['significant changes', 'stability'], tail: ' in urban greenery.',
    statusLabel: 'Status:', status: ['Green cover maintained', 'Urban expansion pressure'],
  }),
});

/**
 * Mirror of the measure VARs.
 *
 * @param {object} input
 * @param {'livability'|'affordability'|'transit'|'emissions'|'greenSpace'} input.dimension
 * @param {string|null} input.city  SELECTEDVALUE('City Lookup'[City]); null renders nothing (BLANK()). The name is not printed,
 *   but the member is required: leaving it out throws, so that an empty host is never an accident.
 * @param {{year:number, value:number}[]} input.series  the dimension measure per year for the city
 * @param {number} [input.currentYear=2024]  the source hard-codes 'City Metrics'[Year] = 2024
 * @returns {object} the measure VARs, the formatted strings, and `warnings`: sentences about input that is drawn as the source
 *   draws it but is probably not meant (a current year that was not given or has no row, a series that is not ten years). Never printed.
 */
export function computePeakCardModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const dim = Object.hasOwn(DIMENSIONS, input.dimension) ? DIMENSIONS[input.dimension] : null;
  if (!dim) throw new RangeError(`dimension must be one of ${Object.keys(DIMENSIONS).join(', ')}`);
  if (input.city === undefined) throw new TypeError('city is required: pass the name, or null when no city is selected (the card then renders nothing)');
  const CurrentCity = input.city === null ? null : requireText(input.city, 'city');
  const series = yearSeries(input.series, 'series');
  if (series.length === 0) throw new RangeError('series must contain at least one year');
  const currentYear = input.currentYear === undefined ? 2024 : requireYear(input.currentYear, 'currentYear');
  const lowOrder = dim.order === 'DESC' ? 'ASC' : 'DESC';
  const valueAt = (year) => series.find((r) => r.year === year)?.value;

  const PeakYear = topYear(series, dim.order);
  const PeakValue = valueAt(PeakYear);
  const LowYear = topYear(series, lowOrder);
  const LowValue = valueAt(LowYear);
  const Range = dim.order === 'DESC' ? PeakValue - LowValue : LowValue - PeakValue;
  // CALCULATE(..., Year = 2024) is BLANK when the year is missing; BLANK compares as 0.
  const CurrentValue = valueAt(currentYear) ?? 0;
  const IsImproving = dim.order === 'DESC' ? CurrentValue >= PeakValue * 0.95 : CurrentValue <= PeakValue * 1.05;
  const ActionPlan = IsImproving ? dim.action[0] : dim.action[1];
  // The measure judges the literal year 2024 and calls any history "10-Year" (N1, N2). Kept; the caller is told.
  const warnings = [];
  const lastYear = series.at(-1).year;
  if (CurrentCity !== null) {
    if (valueAt(currentYear) === undefined) {
      warnings.push(input.currentYear === undefined
        ? `series has no row for ${currentYear} (the default currentYear): its value counts as 0 in the comparison with the peak. Pass currentYear or add the row.`
        : `series has no row for currentYear ${currentYear}: its value counts as 0 in the comparison with the peak.`);
    } else if (input.currentYear === undefined && lastYear !== currentYear) {
      warnings.push(`currentYear was not given, so the year ${currentYear} of the source is compared with the peak, but the series ends in ${lastYear}. Pass currentYear: ${lastYear}.`);
    }
    if (series.length !== 10) warnings.push(`the heading "10-Year Analysis" is fixed copy, but the series has ${series.length} year${series.length === 1 ? '' : 's'}.`);
  }
  return {
    dimension: input.dimension,
    visible: CurrentCity !== null,
    CurrentCity, PeakYear, PeakValue, LowYear, LowValue, Range, CurrentValue, IsImproving, ActionPlan,
    peakText: `${PeakYear}: ${formatDax(PeakValue, '0.0')}${dim.unit}`,
    lowText: `${LowYear}: ${formatDax(LowValue, '0.0')}${dim.unit}`,
    rangeText: formatDax(Range, '0.0') + dim.rangeUnit,
    rangeWord: dim.threshold == null ? null : (Range > dim.threshold ? dim.words[0] : dim.words[1]),
    statusText: IsImproving ? dim.status[0] : dim.status[1],
    warnings,
  };
}

let counter = 0;

/** Returns escaped HTML; an empty string when no city is selected (source: BLANK()). */
export function renderPeakCard(input, options = {}) {
  const { idPrefix } = options ?? {};
  const m = computePeakCardModel(input);
  if (!m.visible) return '';
  const d = DIMENSIONS[m.dimension];
  const e = escapeHtml;
  const id = idStem(idPrefix, `cpk-${++counter}`);
  const range = `The <strong>${e(formatDax(m.Range, '0.0'))}${e(d.rangeNoun)}</strong>`;
  const sentence = d.rangeVerb == null ? range + e(d.tail) : range + e(d.rangeVerb) + e(m.rangeWord) + e(d.tail);
  return `<article class="cpk" data-dimension="${e(m.dimension)}" tabindex="0" aria-labelledby="${id}-t" aria-describedby="${id}-d">`
    + `<div class="cpk-box"><div class="cpk-content">`
    + `<div class="cpk-head">${d.icon}<h3 class="cpk-label" id="${id}-t">${e(d.label)}</h3></div>`
    + `<div class="cpk-block"><div class="cpk-small">${e(d.peakLabel)}</div><div class="cpk-peak">${e(m.peakText)}</div></div>`
    + `<div class="cpk-block"><div class="cpk-small">${e(d.lowLabel)}</div><div class="cpk-low">${e(m.lowText)}</div></div>`
    + `<div class="cpk-range"><div class="cpk-range-label">RANGE</div><div class="cpk-range-value">${e(m.rangeText)}</div></div>`
    + `<div class="cpk-action"><div class="cpk-action-title">Action</div><div class="cpk-action-text">${e(m.ActionPlan)}</div></div>`
    + `</div>`
    + `<div class="cpk-tip" id="${id}-d"><div class="cpk-tip-title">10-Year Analysis</div>`
    + `<p class="cpk-tip-text">${e(d.lead)} <strong>${e(String(m.PeakYear))}</strong> at <strong>${e(formatDax(m.PeakValue, '0.0'))}${e(d.peakUnit)}</strong>. ${sentence}</p>`
    + `<div class="cpk-tip-status"><strong>${e(d.statusLabel)}</strong> ${e(m.statusText)}</div></div>`
    + `</div></article>`;
}

/** Mount into a DOM element. Hover (as source), keyboard focus or touch tap reveal the analysis; Esc dismisses. */
export function mountPeakCard(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const render = (data) => replaceWithHtml(target, renderPeakCard(data, options));
  render(input);
  const unwire = wireDisclosure(target, '.cpk');
  return { update: render, destroy() { unwire(); target.replaceChildren(); } };
}
