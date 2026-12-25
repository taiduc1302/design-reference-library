/**
 * Dashboard kit — stat card with a flip-up explanation.
 *
 * Generalised from the four Page-1 cards of "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia), as ported in components/fidelity/city-dashboard/city-page-html.mjs. The
 * markup, inline styles, icon set and the 0.4 s flip are the port's (`flipCard`); this module only maps
 * plain JSON onto it. Styles: components/fidelity/city-dashboard/city-dashboard.css + kit-dashboard.css.
 *
 * Input (plain JSON):
 *   {
 *     id?:        identifier written to data-card (default 'stat'),
 *     ariaLabel?: accessible name of the card (default: the label),
 *     icon:       name from STAT_CARD_ICONS, or { viewBox?, paths: ['M…'] },
 *     tone?:      'good' | 'bad' | 'accent' | { delta, goodWhen: 'up'|'down' } — colours the icon and the
 *                 explanation panel (default 'accent'),
 *     value:      text or number (missing → opts.placeholder),
 *     valueKind?: 'number' (25 px, default) | 'text' (16 px, for a name),
 *     label:      text,
 *     rows?:      0–4 of { label, value, emphasis?: boolean, tone?: role | { delta, goodWhen } },
 *     explanation?: { title?, body: text | [text | { strong }], notes?: [{ term, text }], footnote?: text }
 *                 (without it the card is its face: nothing flips, and it is no Tab stop)
 *   }
 * Options: { bare, width, height, contrast, palette: { good, bad, accent }, placeholder }.
 */
import { flipCard, CARD_ICONS, TIP_HEAD, TIP_P } from '../../fidelity/city-dashboard/city-page-html.mjs';
import { derivedFrom, escapeHtml, object, text, oneOf, list, ident, rich, strongSegment, icon, palette, resolveTone, host, mountItem, wireDisclosures, isMissing } from './kit-core.mjs';

export const DERIVED_FROM = derivedFrom('city', {
  fidelityId: 'city-dashboard',
  module: 'components/fidelity/city-dashboard/city-page-html.mjs',
  reuses: ['flipCard', 'statRows', 'CARD_ICONS', 'TIP_HEAD', 'TIP_P'],
  paths: [
    'dax/05-html-cards/Page-1---Card---Livability-HTML.dax',
    'dax/05-html-cards/Page-1---Card---Rank-HTML.dax',
    'dax/05-html-cards/Page-1---Card---Strongest-Dimension-HTML.dax',
    'dax/05-html-cards/Page-1---Card---Weakest-Dimension-HTML.dax',
  ],
});

/** The author's card icons (stroke icons on a 24 × 24 grid). */
export const STAT_CARD_ICONS = CARD_ICONS;
/** The author's colour rule: blue for good and for neutral accents, muted red for bad. */
export const STAT_CARD_PALETTE = Object.freeze({ accent: '#0066CC', good: '#0066CC', bad: '#C75B5B' });
/** Reference box of the port (canvas px). Rows beyond two add 25.5 px each. */
export const STAT_CARD_SIZE = Object.freeze({ width: 222, height: 173, rowHeight: 25.5 });

const ROLES = ['accent', 'good', 'bad'];
const VALUE_STYLE = {
  number: 'font-size:25px;font-weight:700;color:#1a1a1a;line-height:1;margin-bottom:3px',
  text: 'font-size:16px;font-weight:700;color:#1a1a1a;line-height:1.2;margin-bottom:8px',
};

function explanationHtml(x, path) {
  object(x, path);
  let html = `${TIP_HEAD}${escapeHtml(text(x.title, `${path}.title`, { fallback: '' }))}</div>${TIP_P}${rich(x.body, `${path}.body`, strongSegment)}</p>`;
  const notes = list(x.notes, `${path}.notes`, { max: 3, fallback: [] });
  if (notes.length) {
    html += "<div style='margin-top:10px;'>" + notes.map((n, i) => {
      object(n, `${path}.notes[${i}]`);
      return `<div style='font-size:9px;opacity:0.9;${i ? 'margin-top:4px;' : ''}'><strong>${escapeHtml(text(n.term, `${path}.notes[${i}].term`))}:</strong> ${rich(n.text, `${path}.notes[${i}].text`, strongSegment)}</div>`;
    }).join('') + '</div>';
  }
  if (!isMissing(x.footnote)) html += `<div style='margin-top:10px; font-size:9px; opacity:0.85;'>${escapeHtml(text(x.footnote, `${path}.footnote`))}</div>`;
  return html;
}

/** The flip markup without its focusable wrapper (what the port's measure functions return). */
export function statCardBody(input, opts = {}) {
  // The port's cards always have their explanation. Without one the card is the same face, and the empty panel goes.
  const plain = isMissing(object(input, 'statCard').explanation);
  const colors = palette(STAT_CARD_PALETTE, opts.palette, 'opts.palette', opts);
  const placeholder = opts.placeholder ?? '–';
  const tone = resolveTone(input.tone, ROLES, 'statCard.tone', 'accent');
  const main = colors[tone];
  const rows = list(input.rows, 'statCard.rows', { max: 4, fallback: [] }).map((row, i) => {
    const p = `statCard.rows[${i}]`;
    object(row, p);
    const rowTone = resolveTone(row.tone, ROLES, `${p}.tone`, row.emphasis ? 'accent' : null);
    const style = row.emphasis || rowTone ? `font-size:13px;font-weight:700;color:${colors[rowTone ?? 'accent']}` : 'font-size:13px;font-weight:600;color:#333333';
    return [escapeHtml(text(row.label, `${p}.label`)), escapeHtml(text(row.value, `${p}.value`, { fallback: placeholder })), style];
  });
  const html = flipCard({
    kind: escapeHtml(ident(input.id, 'statCard.id', { fallback: 'stat' })),
    icon: icon(input.icon, STAT_CARD_ICONS, 'statCard.icon').body,
    iconStroke: main,
    value: escapeHtml(text(input.value, 'statCard.value', { fallback: placeholder })),
    valueStyle: VALUE_STYLE[oneOf(input.valueKind, ['number', 'text'], 'statCard.valueKind', 'number')],
    label: escapeHtml(text(input.label, 'statCard.label')),
    rows,
    tip: { color: main, html: plain ? '' : explanationHtml(input.explanation, 'statCard.explanation') },
  });
  return plain ? html.replace(`<div class='cty-flip__tip' data-tip-color='${main}' style='background:${main}'></div>`, '') : html;
}

/** The card as HTML. `opts.bare` returns the card alone for a shell frame; otherwise a standalone box. */
export function renderStatCard(input, opts = {}) {
  const body = statCardBody(input, opts);
  const label = text(input.ariaLabel, 'statCard.ariaLabel', { fallback: String(input.label) });
  const rows = input.rows?.length ?? 0;
  const height = STAT_CARD_SIZE.height + Math.max(0, rows - 2) * STAT_CARD_SIZE.rowHeight;
  const card = isMissing(input.explanation) ? "class='kd-card'" : "class='cty-card' tabindex='0'";
  return host(`<div ${card} role='group' aria-label='${escapeHtml(label)}'>${body}</div>`, { item: 'stat-card', height }, opts);
}

/** Mount with touch-tap and Esc handling for the explanation. Returns { update(nextInput), destroy() }. */
export function mountStatCard(target, input, opts = {}) {
  return mountItem(target, renderStatCard, input, opts, (el) => wireDisclosures(el, '.cty-card'));
}

/** Example inputs: a fictional ferry network (Harbourline). */
export const EXAMPLE_STAT_CARD = Object.freeze({
  id: 'punctuality',
  icon: { paths: ['M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20z', 'M12 6v6l4 2'] },
  tone: { delta: 3.3, goodWhen: 'up' },
  value: '92.4%',
  label: 'On-time departures',
  rows: [
    { label: 'Network avg', value: '89.1%' },
    { label: 'Gap', value: '+3.3 pts', emphasis: true, tone: { delta: 3.3, goodWhen: 'up' } },
  ],
  explanation: {
    title: 'Quick Guide',
    body: ['Share of sailings that left the berth ', { strong: 'within five minutes' }, ' of the timetable.'],
    notes: [
      { term: 'Network avg', text: 'All nine routes, same period.' },
      { term: 'Gap', text: 'This route minus the network average.' },
    ],
  },
});
