/**
 * Dashboard kit — notification panel: a dark side panel with a title, a count badge, toned alert cards and
 * a light closing card.
 *
 * Drawn from the three notification measures of "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia) as ported in components/fidelity/city-notifications-panel/
 * (`renderNotificationsPanel`: the shared shell of the measures). The port's function needs every part and
 * prints "undefined" for a missing text, so this module writes the same markup from plain JSON and leaves
 * out what is not given; the tests and scripts/qa_kit_dashboard.py hold the two identical for the report's
 * own panels. Icons and tone colours are the port's (`ICONS`, `TONES`).
 * Styles: city-notifications-panel.css + kit-panels.css.
 *
 * Input (plain JSON):
 *   {
 *     title,
 *     subtitle?,
 *     badge?:  text | { text, tone?: 'accent' (default) | 'critical' },
 *     items:   0–8 of { title, tone?: 'critical' | 'warning' | 'info' (default), label?, meta?,
 *                       icon?: name from NOTIFICATION_ICONS | { paths }, body?: inline },
 *     footer?: { title, label?, icon?, body?: inline }  (the light card at the bottom),
 *     empty?:  wording when there is no item and no footer (default 'No notifications')
 *   }
 * Inline content is text or an array of: text | { value, tone?: 'critical' | 'warning' | 'info' | 'accent' }
 * (a highlighted value; default: the card's tone) | { strong }.
 * Options: { bare, width (default 280), height (px, default 720; 'auto' = as tall as the content), contrast,
 *   idPrefix }.
 */
import { ICONS, TONES } from '../../fidelity/city-notifications-panel/city-notifications-panel.mjs';
import { PANEL_LAYOUT } from '../../fidelity/city-dashboard/city-report.mjs';
import { renderCloseButton } from '../../fidelity/city-dashboard/city-report-native.mjs';
import { derivedFrom, escapeHtml, object, text, number, oneOf, list, rich, icon, host, mountItem, isMissing, idPrefixOf } from './kit-core.mjs';

export const DERIVED_FROM = derivedFrom('city', {
  fidelityId: 'city-notifications-panel',
  module: 'components/fidelity/city-notifications-panel/city-notifications-panel.mjs',
  reuses: ['markup of renderNotificationsPanel', 'ICONS', 'TONES', 'PANEL_LAYOUT.notifications (city-report.mjs)', 'renderCloseButton (city-report-native.mjs)'],
  paths: [
    'dax/04-html-panels/Page-4---10-Year-Insights-Panel.dax',
    'dax/04-html-panels/Notifications-Panel---Complete.dax',
    'dax/04-html-panels/Page-2---Notifications-Panel.dax',
  ],
});

/** Reference box of the port (px). */
export const NOTIFICATION_PANEL_SIZE = Object.freeze({ width: 280, height: 720 });
/** The author's icons (13 px stroke icons): trend, star, warning, alert, check, doc, help. */
export const NOTIFICATION_ICONS = ICONS;
/** Neutral tone names → the author's alert colours. */
export const NOTIFICATION_TONES = Object.freeze({ critical: TONES.red, warning: TONES.amber, info: TONES.blue, accent: '#0066CC' });

const PORT_TONE = { critical: 'red', warning: 'amber', info: 'blue', accent: 'brand' };
const DEFAULT_ICON = { critical: 'alert', warning: 'warning', info: 'check', accent: 'help' };
const CARD_TONES = ['critical', 'warning', 'info'];

function iconSvg(spec, tone, path) {
  const hit = icon(isMissing(spec) ? DEFAULT_ICON[tone] : spec, NOTIFICATION_ICONS, path, { close: '/>' });
  return `<svg class="cnp-icon" width="13" height="13" viewBox="${hit.viewBox}" fill="none" stroke="${NOTIFICATION_TONES[tone]}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${hit.body}</svg>`;
}

function inline(value, path, tone) {
  return rich(value, path, {
    value: (seg, p) => `<span class="cnp-em" data-tone="${PORT_TONE[oneOf(seg.tone, Object.keys(PORT_TONE), `${p}.tone`, tone)]}">${escapeHtml(text(seg.value, `${p}.value`))}</span>`,
    strong: (seg, p) => `<span class="cnp-strong">${escapeHtml(text(seg.strong, `${p}.strong`))}</span>`,
  }, { fallback: null });
}

const optional = (value, path, wrap) => (isMissing(value) ? '' : wrap(escapeHtml(text(value, path))));

/** The panel's markup (what the port's renderNotificationsPanel returns for a complete view). */
export function notificationPanelBody(input, opts = {}) {
  object(input, 'notifications');
  const id = idPrefixOf(opts, 'kd-notes');
  const title = escapeHtml(text(input.title, 'notifications.title'));
  const items = list(input.items, 'notifications.items', { max: 8 });
  const cards = items.map((c, i) => {
    const p = `notifications.items[${i}]`;
    object(c, p);
    const tone = oneOf(c.tone, CARD_TONES, `${p}.tone`, 'info');
    const body = inline(c.body, `${p}.body`, tone);
    return `<li class="cnp-card" data-tone="${PORT_TONE[tone]}"><div class="cnp-card-top"><div class="cnp-tag">${iconSvg(c.icon, tone, `${p}.icon`)}${optional(c.label, `${p}.label`, (t) => `<span class="cnp-label">${t}</span>`)}</div>${optional(c.meta, `${p}.meta`, (t) => `<span class="cnp-meta">${t}</span>`)}</div>`
      + `<h3 class="cnp-title">${escapeHtml(text(c.title, `${p}.title`))}</h3>${body === null ? '' : `<p class="cnp-text">${body}</p>`}</li>`;
  }).join('');
  let footer = '';
  if (!isMissing(input.footer)) {
    const f = object(input.footer, 'notifications.footer');
    const body = inline(f.body, 'notifications.footer.body', 'accent');
    footer = `<li class="cnp-card cnp-card--light"><div class="cnp-tag cnp-tag--light">${iconSvg(f.icon, 'accent', 'notifications.footer.icon')}${optional(f.label, 'notifications.footer.label', (t) => `<span class="cnp-label">${t}</span>`)}</div>`
      + `<h3 class="cnp-title">${escapeHtml(text(f.title, 'notifications.footer.title'))}</h3>${body === null ? '' : `<p class="cnp-text">${body}</p>`}</li>`;
  }
  let badge = '';
  if (!isMissing(input.badge)) {
    const b = typeof input.badge === 'object' ? object(input.badge, 'notifications.badge') : { text: input.badge };
    badge = `<span class="cnp-badge" data-tone="${PORT_TONE[oneOf(b.tone, ['accent', 'critical'], 'notifications.badge.tone', 'accent')]}">${escapeHtml(text(b.text, 'notifications.badge.text'))}</span>`;
  }
  const context = optional(input.subtitle, 'notifications.subtitle', (t) => `<span class="cnp-context">${t}</span>`);
  const empty = cards || footer ? '' : `<li class="kd-notes__empty" role="status">${escapeHtml(text(input.empty, 'notifications.empty', { fallback: 'No notifications' }))}</li>`;
  const size = [
    opts.width === undefined || opts.width === null ? '' : `--cnp-width:${number(opts.width, 'opts.width', { min: 120, max: 4000 })}px`,
    opts.height === undefined || opts.height === null ? '' : `--cnp-height:${opts.height === 'auto' ? 'auto' : `${number(opts.height, 'opts.height', { min: 120, max: 4000 })}px`}`,
  ].filter(Boolean).join(';');
  // A list longer than the author's three cards scrolls inside the fixed panel: the keyboard needs a stop there.
  const scroll = items.length > 3 && opts.height !== 'auto' ? ` tabindex="0" aria-label="${title}"` : '';
  return `<section class="cnp" aria-labelledby="${id}-h"${size ? ` style="${size}"` : ''}><div class="cnp-panel">`
    + `<header class="cnp-head"><h2 class="cnp-h" id="${id}-h">${title}</h2>${context || badge ? `<div class="cnp-sub">${context}${badge}</div>` : ''}</header>`
    + `<ul class="cnp-cards" role="list"${scroll}>${cards}${empty}${footer}</ul></div></section>`;
}

export function renderNotificationPanel(input, opts = {}) {
  // The panel sizes itself (--cnp-width, --cnp-height); the host box only carries the kit's style scope.
  return host(notificationPanelBody(input, opts), { item: 'notification-panel', boxClass: 'kd-box--notes' }, { bare: opts.bare, contrast: opts.contrast });
}

export function mountNotificationPanel(target, input, opts = {}) {
  return mountItem(target, renderNotificationPanel, input, opts);
}

const box = (b) => `style='--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:0'`;
const visual = (key, b, html) => `<div class='cty-v' data-visual='${key}' ${box(b)}>${html}</div>`;

/**
 * The panel as the report's notification pane: a dialog laid over a report shell (`overlay` of the shell
 * input) with the dimmed page and a close button, at the author's canvas positions (right edge).
 * `opts.closeLabel` names the close button (default 'Close notifications').
 */
export function renderNotificationOverlay(input, opts = {}) {
  const P = PANEL_LAYOUT.notifications;
  const id = idPrefixOf(opts, 'kd-notes');
  return `<div class='cty-panel kd-panel' data-panel='notifications' role='dialog' aria-modal='true' aria-labelledby='${id}-h'>` +
    visual('dim', P.dim, "<div class='cty-panel__dim' data-action='close'></div>") +
    visual('panel', P.panel, notificationPanelBody(input, { ...opts, idPrefix: id })) +
    visual('close', P.close, renderCloseButton(text(opts.closeLabel, 'opts.closeLabel', { fallback: 'Close notifications' }))) +
    '</div>';
}

// ---------------------------------------------------------------- example (fictional ferry network)
export const EXAMPLE_NOTIFICATION_PANEL = Object.freeze({
  title: 'Service notices',
  subtitle: 'Harbourline • Summer 2026',
  badge: { text: '3 notices', tone: 'critical' },
  items: [
    { tone: 'critical', label: 'Disruption', meta: 'Today', title: 'North Skerries suspended', body: ['Swell above ', { value: '2.5 m' }, ' at the outer berth. Next review at 14:00.'] },
    { tone: 'warning', label: 'Punctuality', meta: 'June', title: 'Tidewater Loop is slipping', body: ['On-time departures fell ', { value: '2.4 pts' }, ' against last summer.'] },
    { tone: 'info', icon: 'trend', label: 'Ridership', meta: 'June', title: 'Lantern Bay Express up', body: ['Passengers rose ', { value: '12 %' }, ' after the evening sailings were added.'] },
  ],
  footer: { label: 'Tip', title: 'Reading these notices', body: ['Open ', { strong: 'Filters' }, ' to see the notices of one route. ', { value: 'Figures are fictional.' }] },
});
