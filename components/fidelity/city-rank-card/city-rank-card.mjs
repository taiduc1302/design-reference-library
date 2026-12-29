/**
 * City Rank Card - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, measures "Card Rank - <Dimension>
 * HTML" (dax/05-html-cards/Card-Rank---{Livability,Housing,Transit,Emissions,
 * Green-Space}-HTML.dax) and the rank measures they read (dax/09-ranking/Rank---*.dax).
 *
 * The measures embed an inline <script> that counts the rank number up from 0 to
 * its value in 60 steps over 1.2 s (setInterval, Math.ceil(target / 60 * step)).
 * It makes no requests and evaluates no strings; here that behaviour is module
 * code (countUp below) started by mountRankCard - no inline script, no eval.
 */
import { CITY_SOURCE, idStem, escapeHtml, formatDax, requireInput, requireNumber, requireText, requireYear, wireDisclosure, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze([
    'dax/05-html-cards/Card-Rank---Livability-HTML.dax',
    'dax/05-html-cards/Card-Rank---Housing-HTML.dax',
    'dax/05-html-cards/Card-Rank---Transit-HTML.dax',
    'dax/05-html-cards/Card-Rank---Emissions-HTML.dax',
    'dax/05-html-cards/Card-Rank---Green-Space-HTML.dax',
    'dax/09-ranking/Rank---Livability.dax', 'dax/09-ranking/Rank---Housing.dax', 'dax/09-ranking/Rank---Transit.dax',
    'dax/09-ranking/Rank---Emissions.dax', 'dax/09-ranking/Rank---Green-Space.dax',
  ]),
  /** Visual containers "*_* Card Rank" on page "Ranking" (180 x 184; Livability 180 x 186). */
  referenceSize: Object.freeze({ width: 180, height: 184 }),
});

/** Per-measure strings; `order` is the RANKX order of the rank measure (ASC: lower value ranks first). */
export const RANK_DIMENSIONS = Object.freeze({
  livability: Object.freeze({ suffix: 'livab', title: 'Livability Rank', order: 'DESC', tip: 'Shows city position in Livability. Lower rank = better performance. Upward arrows indicate improved ranking.' }),
  affordability: Object.freeze({ suffix: 'housing', title: 'Housing Rank', order: 'ASC', tip: 'Shows city position in Housing Affordability. Lower rank = better (lower cost). Upward arrows indicate improved ranking.' }),
  transit: Object.freeze({ suffix: 'transit', title: 'Transit Rank', order: 'DESC', tip: 'Shows city position in Transit Quality. Lower rank = better performance. Upward arrows indicate improved ranking.' }),
  emissions: Object.freeze({ suffix: 'emissions', title: 'Emissions Rank', order: 'ASC', tip: 'Shows city position in Emissions. Lower rank = better (lower emissions). Upward arrows indicate improved ranking.' }),
  greenSpace: Object.freeze({ suffix: 'green', title: 'Green Space Rank', order: 'DESC', tip: 'Shows city position in Green Space. Lower rank = better performance. Upward arrows indicate improved ranking.' }),
});

/** RANKX(ALL(City), value, , order, DENSE) for the city; null when the city has no value (BLANK). */
export function denseRank(values, city, order) {
  const own = values.get(city);
  if (own == null) return null;
  const distinct = [...new Set([...values.values()].filter((v) => v != null))];
  return 1 + distinct.filter((v) => (order === 'DESC' ? v > own : v < own)).length;
}

/** FORMAT(x, "+0.0%;-0.0%;0%"): three sections, zero prints "0%". */
export function formatSignedPercent(ratio) {
  if (ratio === 0) return '0%';
  return formatDax(ratio * 100, '+0.0;-0.0') + '%';
}

/**
 * @param {object} input
 * @param {keyof RANK_DIMENSIONS} input.dimension
 * @param {string} input.city  the selected city
 * @param {number|null} [input.year]  the selected year. The measure uses it to find the year before; here both years are given in
 *   `cities`, so it is only checked and returned as CurrentYear
 * @param {{name:string, current?:object|null, previous?:object|null}[]} input.cities  every city with its dimension values for the year and the year before
 * @returns {object} the measure VARs, the formatted strings, and `warnings`: sentences about input that is drawn as the source draws it
 *   but is probably not meant (no value for the selected city, a value below zero). Never printed.
 */
export function computeRankCardModel(input) {
  requireInput(input);
  const dim = Object.hasOwn(RANK_DIMENSIONS, input.dimension) ? RANK_DIMENSIONS[input.dimension] : null; // not an inherited key such as "constructor"
  if (!dim) throw new RangeError(`dimension must be one of ${Object.keys(RANK_DIMENSIONS).join(', ')}`);
  const city = requireText(input.city, 'city');
  const CurrentYear = input.year == null ? null : requireYear(input.year, 'year');
  if (!Array.isArray(input.cities)) throw new TypeError('cities must be an array');
  const pick = (obj, path) => {
    if (obj == null) return null;
    if (typeof obj !== 'object' || Array.isArray(obj)) throw new TypeError(`${path} must be an object of values by dimension, or null`);
    return obj[input.dimension] == null ? null : requireNumber(obj[input.dimension], `${path}.${input.dimension}`);
  };
  const cur = new Map();
  const prev = new Map();
  input.cities.forEach((c, i) => {
    const name = requireText(c?.name, `cities[${i}].name`);
    if (cur.has(name)) throw new RangeError(`cities has two rows for ${name}`);
    cur.set(name, pick(c.current, `cities[${i}].current`));
    prev.set(name, pick(c.previous, `cities[${i}].previous`));
  });
  if (!cur.has(city)) throw new RangeError(`cities has no row for ${city}`);
  const CurrentRank = denseRank(cur, city, dim.order);
  const PreviousYearRank = denseRank(prev, city, dim.order);
  const RankChange = PreviousYearRank != null && CurrentRank != null ? PreviousYearRank - CurrentRank : null;
  const value = cur.get(city);
  const before = prev.get(city);
  // [YoY - X] is BLANK unless both years have a value; the percentage needs [Avg X] <> 0.
  const yoy = value != null && before != null ? value - before : null;
  const yoyText = yoy != null && value !== 0 ? formatSignedPercent(yoy / value) : null;
  const tone = RankChange == null || RankChange === 0 ? 'flat' : RankChange > 0 ? 'up' : 'down';
  const warnings = [];
  if (value == null) warnings.push(`cities has no current ${input.dimension} value for ${city}: the card shows "#" without a number, and "N/A" for the change.`);
  else if (value < 0 && yoy) warnings.push(`the current ${input.dimension} value of ${city} is ${value}: the percentage divides by it, so a value below zero turns its sign.`);
  return {
    dimension: input.dimension, city, CurrentYear, CurrentRank, PreviousYearRank, RankChange, yoy, yoyText, tone, warnings,
    rankText: CurrentRank == null ? '' : formatDax(CurrentRank, '0'),
    lastText: PreviousYearRank == null ? 'N/A' : '#' + formatDax(PreviousYearRank, '0'),
    changeText: RankChange == null ? 'N/A' : RankChange > 0 ? '↑' + formatDax(RankChange, '0') : RankChange < 0 ? '↓' + formatDax(Math.abs(RankChange), '0') : '—',
  };
}

let counter = 0;

/** Static markup shows the final rank (the source shows 0 until its script runs; D2). `options` may be null or left out. */
export function renderRankCard(input, options = {}) {
  const { idPrefix } = options ?? {};
  const m = computeRankCardModel(input);
  const d = RANK_DIMENSIONS[m.dimension];
  const e = escapeHtml;
  const id = idStem(idPrefix, `crk-${++counter}`);
  // Without a value the card shows a bare "#" (as the source would); the accessible name says what that means.
  const name = m.CurrentRank == null ? `aria-label="${e(d.title)}: no value"` : `aria-labelledby="${id}-t ${id}-n"`;
  return `<article class="crk" data-dimension="${e(m.dimension)}" tabindex="0" ${name} aria-describedby="${id}-d">`
    + '<div class="crk-box"><div class="crk-content">'
    + `<div class="crk-rank" id="${id}-n">#<span class="crk-number" data-target="${e(m.rankText)}">${e(m.rankText)}</span></div>`
    + `<div class="crk-title" id="${id}-t">${e(d.title)}</div>`
    + '<div class="crk-rows">'
    + `<div class="crk-row crk-row--last"><div class="crk-label">Last Year Rank</div><div class="crk-last">${e(m.lastText)}</div></div>`
    + '<div class="crk-row crk-row--yoy"><div class="crk-label crk-label--nowrap">YoY</div><div class="crk-yoy">'
    + `<div class="crk-pill" data-tone="${m.tone}">${e(m.changeText)}</div>`
    + (m.yoyText == null ? '' : `<span class="crk-pct">${e(m.yoyText)}</span>`)
    + '</div></div></div></div>'
    + `<div class="crk-tip" id="${id}-d"><div class="crk-tip-title">Rank Insights</div><p class="crk-tip-text">${e(d.tip)}</p>`
    + '<div class="crk-tip-note">YoY tracks year-over-year change in the score value.</div></div>'
    + '</div></article>';
}

/**
 * The source script's count-up: 60 steps over 1.2 s, value = min(ceil(target / 60 * step), target).
 * Returns a cancel function. `schedule` is injectable for tests.
 */
export function countUp(el, target, { steps = 60, duration = 1200, schedule = (fn, ms) => setInterval(fn, ms), cancel = (t) => clearInterval(t) } = {}) {
  if (!Number.isFinite(target) || target <= 0) return () => {};
  const increment = target / steps;
  let step = 0;
  el.textContent = '0';
  const timer = schedule(() => {
    step += 1;
    const current = Math.min(Math.ceil(increment * step), target);
    el.textContent = String(current);
    if (current >= target) cancel(timer);
  }, duration / steps);
  return () => cancel(timer);
}

/** Hover (as source), focus or touch tap reveal the insights; Esc dismisses; the rank counts up unless reduced motion. */
export function mountRankCard(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const media = target.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  let stop = () => {};
  const render = (data) => {
    stop();
    replaceWithHtml(target, renderRankCard(data, options));
    const el = target.querySelector('.crk-number');
    const animate = options?.animate ?? !media?.matches;
    if (el && animate) stop = countUp(el, Number.parseInt(el.getAttribute('data-target'), 10));
  };
  render(input);
  const unwire = wireDisclosure(target, '.crk');
  return { update: render, destroy() { stop(); unwire(); target.replaceChildren(); } };
}
