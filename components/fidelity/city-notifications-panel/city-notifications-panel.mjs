/**
 * City notification panels - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780. Three measures share one 280 x 720
 * side panel (header with count badge, up to three dark alert cards, one light
 * summary card, staggered slide-in):
 *   - "Page 4 - 10-Year Insights Panel"  (dax/04-html-panels/Page-4---10-Year-Insights-Panel.dax)
 *   - "Notifications Panel - Complete"    (dax/04-html-panels/Notifications-Panel---Complete.dax)
 *   - "Page 2 - Notifications Panel"      (dax/04-html-panels/Page-2---Notifications-Panel.dax)
 * renderNotificationsPanel draws the shared shell from a view; one compute*Model
 * per measure mirrors its VARs and returns that view.
 */
import { CITY_SOURCE, idStem, CITY_DIMENSIONS, escapeHtml, formatDax, requireNumber, requireText, requireYear, yearSeries, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze([
    'dax/04-html-panels/Page-4---10-Year-Insights-Panel.dax',
    'dax/04-html-panels/Notifications-Panel---Complete.dax',
    'dax/04-html-panels/Page-2---Notifications-Panel.dax',
  ]),
  /** The measures draw a fixed 280 x 720 panel; the report's containers are 273.8-278.9 x 720 (it is clipped by 1-6 px). */
  referenceSize: Object.freeze({ width: 280, height: 720 }),
});

/** Card tones: the three alert colours of the measures (and the matching 15 % border). */
export const TONES = Object.freeze({ red: '#FF6B6B', amber: '#FFB74D', blue: '#66B2FF' });

/** Icon bodies copied from the measures (13 px, stroke 2.5). */
export const ICONS = Object.freeze({
  trend: "<polyline points='23 6 13.5 15.5 8.5 10.5 1 18'/><polyline points='17 6 23 6 23 12'/>",
  star: "<polygon points='12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2'></polygon>",
  warning: "<path d='M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z'/><line x1='12' y1='9' x2='12' y2='13'/><line x1='12' y1='17' x2='12.01' y2='17'/>",
  alert: "<circle cx='12' cy='12' r='10'/><line x1='12' y1='8' x2='12' y2='12'/><line x1='12' y1='16' x2='12.01' y2='16'/>",
  check: "<path d='M22 11.08V12a10 10 0 1 1-5.93-9.14'/><polyline points='22 4 12 14.01 9 11.01'/>",
  doc: "<path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/><polyline points='10 9 9 9 8 9'/>",
  help: "<circle cx='12' cy='12' r='10'/><path d='M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3'/><line x1='12' y1='17' x2='12.01' y2='17'/>",
});

const NAMES = Object.freeze({ livability: 'Livability', affordability: 'Housing', transit: 'Transit', greenSpace: 'Green Space', emissions: 'Emissions' });
/** SWITCH(TRUE(), ...) order of the measures: Livability, Housing, Transit, Green Space, Emissions. */
const SWITCH_ORDER = Object.freeze(['livability', 'affordability', 'transit', 'greenSpace', 'emissions']);
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

function dims(obj, path) {
  if (!obj || typeof obj !== 'object') throw new TypeError(`${path} must be an object`);
  return Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, requireNumber(obj[d], `${path}.${d}`)]));
}

/** Housing/Emissions: lower is good in these measures; others: higher is good (IsGoodChange). */
const isGood = (dim, value) => (dim === 'affordability' || dim === 'emissions' ? value < 0 : value >= 0);

/** SWITCH(TRUE(), ABS(x) = MaxChange, ...) in source order. */
function biggestMover(change) {
  const max = Math.max(...SWITCH_ORDER.map((d) => Math.abs(change[d])));
  const dim = SWITCH_ORDER.find((d) => Math.abs(change[d]) === max);
  return { dim, value: change[dim], max };
}

// ---------------------------------------------------------------- Page 4 - 10-Year Insights Panel

/**
 * @param {object} input
 * @param {string|null} [input.city]  SELECTEDVALUE(City, "All Cities")
 * @param {{livability, affordability, transit, emissions, greenSpace}} input.series  yearly series per dimension
 * @param {number} [input.startYear=2015] @param {number} [input.endYear=2024]  hard-coded in the source
 */
export function computeInsightsPanelModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const CurrentCity = input.city == null ? 'All Cities' : requireText(input.city, 'city');
  const StartYear = input.startYear === undefined ? 2015 : requireYear(input.startYear, 'startYear');
  const EndYear = input.endYear === undefined ? 2024 : requireYear(input.endYear, 'endYear');
  const series = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, yearSeries(input.series?.[d], `series.${d}`)]));
  const at = (d, y) => {
    const row = series[d].find((r) => r.year === y);
    if (!row) throw new RangeError(`series.${d} has no row for ${y}`);
    return row.value;
  };
  const start = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, at(d, StartYear)]));
  const end = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, at(d, EndYear)]));
  const change = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, end[d] - start[d]]));
  const mover = biggestMover(change);
  const IsGoodChange = isGood(mover.dim, mover.value);
  const avg = (o) => (o.livability + o.affordability + o.transit + o.greenSpace + o.emissions) / 5;
  const BaselineChange = avg(end) - avg(start);
  const range = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, Math.max(...series[d].map((r) => r.value)) - Math.min(...series[d].map((r) => r.value))]));
  const MaxRange = Math.max(...SWITCH_ORDER.map((d) => range[d]));
  const MostVolatile = NAMES[SWITCH_ORDER.find((d) => range[d] === MaxRange)];
  const HasAlert1 = Math.abs(mover.value) > 5;
  const HasAlert2 = Math.abs(BaselineChange) > 2;
  const HasAlert3 = MaxRange > 8;
  const TotalAlerts = Number(HasAlert1) + Number(HasAlert2) + Number(HasAlert3);
  const vars = {
    CurrentCity, StartYear, EndYear, change, BiggestTransformer: NAMES[mover.dim], BiggestTransformerValue: mover.value, IsGoodChange, BaselineChange, MaxRange, MostVolatile, HasAlert1, HasAlert2, HasAlert3, TotalAlerts,
    AlertColor: IsGoodChange ? TONES.blue : TONES.amber, AlertLabel: IsGoodChange ? 'Progress' : 'Concern',
    fmt: { moverAbs: formatDax(Math.abs(mover.value), '0.0'), baselineAbs: formatDax(Math.abs(BaselineChange), '0.0'), maxRange: formatDax(MaxRange, '0.0'), baselineSigned: formatDax(BaselineChange, '+0.0;-0.0') },
  };
  if (TotalAlerts === 0) return { vars, empty: 'No long-term insights available' };
  const tone = IsGoodChange ? 'blue' : 'amber';
  const base = BaselineChange >= 0 ? 'blue' : 'red';
  const lowerGood = mover.dim === 'affordability' || mover.dim === 'emissions';
  const cards = [];
  if (HasAlert1) cards.push({
    tone, icon: 'trend', label: vars.AlertLabel, meta: 'Decade', title: `${NAMES[mover.dim]} Transformed`,
    body: [lowerGood ? (mover.value < 0 ? 'Improved ' : 'Worsened ') : (mover.value >= 0 ? 'Improved ' : 'Declined '),
      { em: `${formatDax(Math.abs(mover.value), '0.0')} pts`, tone }, ` from ${StartYear} to ${EndYear}.`],
  });
  if (HasAlert2) cards.push({
    tone: base, icon: 'star', label: 'Baseline', meta: '10-Yr', title: `Long-Term ${BaselineChange >= 0 ? 'Growth' : 'Decline'}`,
    body: [`Overall baseline ${BaselineChange >= 0 ? 'rose' : 'fell'} `, { em: `${formatDax(Math.abs(BaselineChange), '0.0')} pts`, tone: base }, ' over the decade.'],
  });
  if (HasAlert3) cards.push({
    tone: 'amber', icon: 'warning', label: 'Volatility', meta: 'Range', title: `${MostVolatile} Fluctuated`,
    body: ['Highest variance with ', { em: `${formatDax(MaxRange, '0.0')} pt range`, tone: 'amber' }, '. Requires stability interventions.'],
  });
  return {
    vars,
    title: 'Notifications', subtitle: `${CurrentCity} • ${StartYear}-${EndYear}`, badge: { text: plural(TotalAlerts, 'trend'), tone: 'brand' },
    cards,
    footer: { icon: 'doc', label: 'Summary', title: 'Decade Performance',
      body: ['Overall baseline shifted ', { em: `${formatDax(BaselineChange, '+0.0;-0.0')} pts`, tone: 'brand' }, `. Track volatility in ${MostVolatile} for strategic planning.`] },
  };
}

// ---------------------------------------------------------------- Notifications Panel - Complete (Page 1)

/**
 * @param {object} input
 * @param {number} input.year  MAX('City Metrics'[Year])
 * @param {{name:string, current:{emissions,affordability,livability,transit}, previous?:{...}}[]} input.cities  ALL('City Lookup'[City])
 */
export function computeNotificationsModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const CurrentYear = requireYear(input.year, 'year');
  if (!Array.isArray(input.cities)) throw new TypeError('cities must be an array');
  const metric = (o, d, path) => (o == null || o[d] == null ? null : requireNumber(o[d], `${path}.${d}`));
  const rows = input.cities.map((c, i) => {
    const name = requireText(c?.name, `cities[${i}].name`);
    const row = { name };
    for (const d of ['emissions', 'affordability', 'livability', 'transit']) {
      const cur = metric(c.current, d, `cities[${i}].current`);
      const prev = metric(c.previous, d, `cities[${i}].previous`);
      // [@Change] = current - previous; BLANK operands count as 0 in DAX arithmetic.
      row[d] = { current: cur, change: cur == null && prev == null ? null : (cur ?? 0) - (prev ?? 0) };
    }
    return row;
  });
  /** TOPN(1, FILTER(rows, pred), key, order) then MAXX(city) / MAXX(change) / MAXX(current) over the tied rows. */
  const top1 = (dim, key, pred, order) => {
    const cand = rows.filter((r) => r[dim][key] != null && pred(r[dim][key]));
    if (!cand.length) return null;
    const best = order === 'DESC' ? Math.max(...cand.map((r) => r[dim][key])) : Math.min(...cand.map((r) => r[dim][key]));
    const tied = cand.filter((r) => r[dim][key] === best);
    return {
      city: tied.map((r) => r.name).sort().at(-1),
      change: Math.max(...tied.map((r) => r[dim].change ?? -Infinity)),
      current: Math.max(...tied.map((r) => r[dim].current ?? -Infinity)),
    };
  };
  const Alert1 = top1('emissions', 'change', (v) => v > 0, 'DESC');
  const Alert2 = top1('affordability', 'change', (v) => v < 0, 'ASC');
  const Alert3 = top1('livability', 'current', () => true, 'DESC');
  const TotalAlerts = Number(!!Alert1) + Number(!!Alert2) + Number(!!Alert3);
  const f1 = (v) => (v == null ? '' : formatDax(v, '0.0'));
  const vars = { CurrentYear, Alert1, Alert2, Alert3, TotalAlerts, fmt: { a1Value: f1(Alert1?.change), a1Current: f1(Alert1?.current), a2Value: f1(Alert2?.change), a3Current: f1(Alert3?.current) } };
  if (TotalAlerts === 0) return { vars, empty: 'No notifications available' };
  const cards = [];
  const meta = String(CurrentYear);
  if (Alert1) cards.push({ tone: 'red', icon: 'alert', label: 'Critical', meta, title: `${Alert1.city} Emissions Alert`,
    body: ['Emissions rose by ', { em: `+${formatDax(Alert1.change, '0.0')} pts`, tone: 'red' }, ` to ${formatDax(Alert1.current, '0.0')} pts.`] });
  if (Alert2) cards.push({ tone: 'amber', icon: 'warning', label: 'Warning', meta, title: `${Alert2.city} Housing Crisis`,
    body: ['Affordability dropped ', { em: `${formatDax(Alert2.change, '0.0')} pts`, tone: 'amber' }, '.'] });
  if (Alert3) cards.push({ tone: 'blue', icon: 'check', label: 'Top Performer', meta, title: `${Alert3.city} Leads Overall`,
    body: ['Top Livability with ', { em: `${formatDax(Alert3.current, '0.0')} pts`, tone: 'blue' }, '.'] });
  return {
    vars,
    title: 'Notifications', subtitle: `Page insights for ${CurrentYear}`, badge: { text: plural(TotalAlerts, 'alert'), tone: 'red' },
    cards,
    footer: { icon: 'help', label: 'Quick Tips', title: 'Need help exploring?',
      body: ['Try our ', { em: 'intuitive tutorial', tone: 'brand' }, ' to master the data. Use the ', { strong: 'Filter icon' }, ' in the top menu to select a specific city or analysis year.'] },
  };
}

// ---------------------------------------------------------------- Page 2 - Notifications Panel

/**
 * @param {object} input
 * @param {string|null} [input.city]  SELECTEDVALUE(City, "All Cities")
 * @param {number} input.year  MAX('City Metrics'[Year]); the previous year is year - 1
 * @param {{livability, affordability, transit, emissions, greenSpace}} input.current
 * @param {{livability, affordability, transit, emissions, greenSpace}} input.previous
 */
export function computePage2NotificationsModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const CurrentCity = input.city == null ? 'All Cities' : requireText(input.city, 'city');
  const CurrentYear = requireYear(input.year, 'year');
  const PrevYear = CurrentYear - 1;
  const cur = dims(input.current, 'current');
  const prev = dims(input.previous, 'previous');
  const change = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, cur[d] - prev[d]]));
  const avg = (o) => (o.livability + o.affordability + o.transit + o.greenSpace + o.emissions) / 5;
  const BaselineScore = avg(cur);
  const BaselineChange = BaselineScore - avg(prev);
  const MaxScore = Math.max(...SWITCH_ORDER.map((d) => cur[d]));
  const StrongestDimension = NAMES[SWITCH_ORDER.find((d) => cur[d] === MaxScore)];
  const MinScore = Math.min(...SWITCH_ORDER.map((d) => cur[d]));
  const WeakestDimension = NAMES[SWITCH_ORDER.find((d) => cur[d] === MinScore)];
  const mover = biggestMover(change);
  const IsGoodChange = isGood(mover.dim, mover.value);
  const HasAlert1 = Math.abs(mover.value) > 2;
  const HasAlert2 = BaselineChange !== 0;
  const HasAlert3 = MaxScore >= 70;
  const TotalAlerts = Number(HasAlert1) + Number(HasAlert2) + Number(HasAlert3);
  const vars = {
    CurrentCity, CurrentYear, PrevYear, change, BiggestMover: NAMES[mover.dim], BiggestMoverValue: mover.value, IsGoodChange, BaselineScore, BaselineChange, MaxScore, StrongestDimension, MinScore, WeakestDimension, HasAlert1, HasAlert2, HasAlert3, TotalAlerts,
    AlertColor: IsGoodChange ? TONES.blue : TONES.amber, AlertLabel: mover.value >= 0 ? 'Growth' : 'Decline', AlertVerb: IsGoodChange ? 'Improved' : 'Declined',
    fmt: { moverAbs: formatDax(Math.abs(mover.value), '0.0'), baselineAbs: formatDax(Math.abs(BaselineChange), '0.0'), baselineScore: formatDax(BaselineScore, '0.0'), maxScore: formatDax(MaxScore, '0.0'), minScore: formatDax(MinScore, '0.0') },
  };
  if (TotalAlerts === 0) return { vars, empty: 'No notifications available' };
  const tone = IsGoodChange ? 'blue' : 'amber';
  const base = BaselineChange >= 0 ? 'blue' : 'red';
  const lowerGood = mover.dim === 'affordability' || mover.dim === 'emissions';
  const cards = [];
  if (HasAlert1) cards.push({
    tone, icon: 'trend', label: vars.AlertLabel, meta: 'YoY', title: `${NAMES[mover.dim]} ${vars.AlertVerb}`,
    body: [lowerGood ? (mover.value < 0 ? 'Down ' : 'Up ') : (mover.value >= 0 ? 'Up ' : 'Down '),
      { em: `${formatDax(Math.abs(mover.value), '0.0')} pts`, tone }, ` from ${PrevYear} to ${CurrentYear}.`],
  });
  if (HasAlert2) cards.push({
    tone: base, icon: 'star', label: 'Baseline', meta: String(CurrentYear), title: `Overall Performance ${BaselineChange >= 0 ? 'Up' : 'Down'}`,
    body: [`Baseline ${BaselineChange >= 0 ? 'rose' : 'fell'} `, { em: `${formatDax(Math.abs(BaselineChange), '0.0')} pts`, tone: base }, ` to ${formatDax(BaselineScore, '0.0')} pts.`],
  });
  if (HasAlert3) cards.push({
    tone: 'blue', icon: 'check', label: 'Strength', meta: String(CurrentYear), title: `${StrongestDimension} Leads`,
    body: ['Top dimension with ', { em: `${formatDax(MaxScore, '0.0')} pts`, tone: 'blue' }, '. Focus area: maintain excellence.'],
  });
  return {
    vars,
    title: 'City Insights', subtitle: `${CurrentCity} • ${CurrentYear}`, badge: { text: plural(TotalAlerts, 'insight'), tone: 'brand' },
    cards,
    footer: { icon: 'help', label: 'Priority', title: `Focus Area: ${WeakestDimension}`,
      body: ['Lowest dimension at ', { em: `${formatDax(MinScore, '0.0')} pts`, tone: 'brand' }, '. Strategic intervention here could yield significant improvements.'] },
  };
}

// ---------------------------------------------------------------- shared shell

const TONE_HEX = { ...TONES, brand: '#0066CC' };
const icon = (name, tone) => {
  if (!Object.hasOwn(ICONS, name) || !Object.hasOwn(TONE_HEX, tone)) throw new RangeError('unknown icon or tone');
  return `<svg class="cnp-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${TONE_HEX[tone]}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
};
const tone = (t) => {
  if (!Object.hasOwn(TONE_HEX, t)) throw new RangeError(`unknown tone ${t}`);
  return t;
};
const segments = (body) => body.map((s) => (typeof s === 'string' ? escapeHtml(s)
  : s.strong !== undefined ? `<span class="cnp-strong">${escapeHtml(s.strong)}</span>`
    : `<span class="cnp-em" data-tone="${tone(s.tone)}">${escapeHtml(s.em)}</span>`)).join('');

// A view is free text from the caller. A missing part used to print "undefined" or end in the engine's own TypeError.
const str = (value, path) => {
  if (typeof value !== 'string') throw new TypeError(`${path} must be a string`);
};
const obj = (value, path) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${path} must be an object`);
};
function checkBody(body, path) {
  if (!Array.isArray(body)) throw new TypeError(`${path} must be an array`);
  body.forEach((s, i) => {
    if (typeof s === 'string') return;
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw new TypeError(`${path}[${i}] must be a string, { em, tone } or { strong }`);
    if (s.strong !== undefined) str(s.strong, `${path}[${i}].strong`); else str(s.em, `${path}[${i}].em`);
  });
}
function checkView(view) {
  str(view.title, 'title');
  str(view.subtitle, 'subtitle');
  obj(view.badge, 'badge');
  str(view.badge.text, 'badge.text');
  if (!Array.isArray(view.cards)) throw new TypeError('cards must be an array');
  view.cards.forEach((c, i) => {
    obj(c, `cards[${i}]`);
    for (const key of ['label', 'meta', 'title']) str(c[key], `cards[${i}].${key}`);
    checkBody(c.body, `cards[${i}].body`);
  });
  obj(view.footer, 'footer');
  str(view.footer.label, 'footer.label');
  str(view.footer.title, 'footer.title');
  checkBody(view.footer.body, 'footer.body');
}

let counter = 0;

/**
 * Render a panel view ({title, subtitle, badge, cards, footer} or {empty}).
 * The measures return plain text when there is nothing to report; that text is
 * rendered in the panel's place (D6). Every text of the view must be a string and
 * every part present: a TypeError names the first one that is not.
 *
 * `label` (option) is the accessible name of the section in place of its heading, for a page that
 * shows several panels with the same heading. Without it the section is named by its <h2>.
 */
export function renderNotificationsPanel(view, options = {}) {
  const { idPrefix, label } = options ?? {};
  if (!view || typeof view !== 'object') throw new TypeError('view must be an object');
  const e = escapeHtml;
  if (view.empty !== undefined) {
    str(view.empty, 'empty');
    return `<p class="cnp-empty">${e(view.empty)}</p>`;
  }
  checkView(view);
  if (label != null && typeof label !== 'string') throw new TypeError('label must be a string');
  const id = idStem(idPrefix, `cnp-${++counter}`);
  // aria-labelledby wins over aria-label: with both, the label would never be read.
  const name = label ? `aria-label="${e(label)}"` : `aria-labelledby="${id}-h"`;
  const cards = view.cards.map((c) => `<li class="cnp-card" data-tone="${tone(c.tone)}"><div class="cnp-card-top"><div class="cnp-tag">${icon(c.icon, c.tone)}<span class="cnp-label">${e(c.label)}</span></div><span class="cnp-meta">${e(c.meta)}</span></div>`
    + `<h3 class="cnp-title">${e(c.title)}</h3><p class="cnp-text">${segments(c.body)}</p></li>`).join('');
  const f = view.footer;
  const footer = `<li class="cnp-card cnp-card--light"><div class="cnp-tag cnp-tag--light">${icon(f.icon, 'brand')}<span class="cnp-label">${e(f.label)}</span></div>`
    + `<h3 class="cnp-title">${e(f.title)}</h3><p class="cnp-text">${segments(f.body)}</p></li>`;
  return `<section class="cnp" ${name}><div class="cnp-panel">`
    + `<header class="cnp-head"><h2 class="cnp-h" id="${id}-h">${e(view.title)}</h2><div class="cnp-sub"><span class="cnp-context">${e(view.subtitle)}</span><span class="cnp-badge" data-tone="${tone(view.badge.tone)}">${e(view.badge.text)}</span></div></header>`
    + `<ul class="cnp-cards" role="list">${cards}${footer}</ul></div></section>`;
}

export const renderInsightsPanel = (input, options) => renderNotificationsPanel(computeInsightsPanelModel(input), options);
export const renderNotificationsComplete = (input, options) => renderNotificationsPanel(computeNotificationsModel(input), options);
export const renderPage2Notifications = (input, options) => renderNotificationsPanel(computePage2NotificationsModel(input), options);

const mounter = (render) => (target, input, options = {}) => {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const draw = (data) => replaceWithHtml(target, render(data, options));
  draw(input);
  return { update: draw, destroy() { target.replaceChildren(); } };
};

export const mountInsightsPanel = mounter(renderInsightsPanel);
export const mountNotificationsComplete = mounter(renderNotificationsComplete);
export const mountPage2Notifications = mounter(renderPage2Notifications);
