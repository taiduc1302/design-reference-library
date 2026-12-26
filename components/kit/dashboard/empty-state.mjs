/**
 * Dashboard kit — empty state: what a panel says when it has nothing to show, and the way on from there.
 *
 * Original code of this repository, icons included; nothing is taken from a port, and no third-party code was
 * copied or read for it. The idea is addition No. 6 of docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md (the empty
 * state of tabler/tabler). Styles: kit-blocks.css.
 *
 * Input (plain JSON):
 *   {
 *     title,
 *     text?:    what the reader can do about it,
 *     kind?:    'empty' (default: there is no data yet) | 'search' (nothing matches the filter) | 'error' (the data
 *               could not be loaded) — sets the icon; 'search' and 'error' are a status for screen readers,
 *     icon?:    name from EMPTY_STATE_ICONS, or { viewBox?, paths: ['M…'] } | false (no icon),
 *     actions?: 0–2 of { id, label, href? } — the first one is the main one; with `href` it is a link
 *   }
 * mountEmptyState(target, input, { onAction(id) }): the buttons report their id. In a report shell they report
 * through the shell's own onAction.
 * Options: { bare, width, height, contrast, headingLevel: 2–6 (default 3) }.
 */
import { object, text, oneOf, list, ident, icon, safeLinkUrl, KitInputError, isMissing, escapeHtml, host, mountItem } from './kit-core.mjs';
import { headingLevel, originalBlock } from './blocks.mjs';

export const DERIVED_FROM = originalBlock(['tabler/tabler']);

/** Stroke icons drawn for this kit (24 × 24): an open tray, a lens, a broken line in a frame. */
export const EMPTY_STATE_ICONS = Object.freeze({
  empty: "<path d='M3 13l3-8h12l3 8v6H3z'/><path d='M3 13h5l1.5 3h5L16 13h5'/>",
  search: "<path d='M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13z'/><path d='M15.5 15.5L21 21'/><path d='M8 10.5h5'/>",
  error: "<path d='M3 4h18v16H3z'/><path d='M3 14l5-4 3 3'/><path d='M14 15l3-4 4 3'/><path d='M12.5 8v3'/>",
});
const KINDS = ['empty', 'search', 'error'];

export function emptyStateBody(input, opts = {}) {
  object(input, 'emptyState');
  const e = escapeHtml;
  const kind = oneOf(input.kind, KINDS, 'emptyState.kind', 'empty');
  const level = headingLevel(opts);
  const art = input.icon === false ? null : icon(isMissing(input.icon) ? kind : input.icon, EMPTY_STATE_ICONS, 'emptyState.icon', { close: '/>' });
  const actions = list(input.actions, 'emptyState.actions', { max: 2, fallback: [] }).map((a, i) => {
    const p = `emptyState.actions[${i}]`;
    object(a, p);
    const id = ident(a.id, `${p}.id`);
    const cls = `class='kd-empty__btn${i === 0 ? ' kd-empty__btn--main' : ''}'`;
    const label = e(text(a.label, `${p}.label`));
    if (isMissing(a.href)) return `<button type='button' ${cls} data-action='${e(id)}' data-kd-focus='${e(id)}'>${label}</button>`;
    const href = safeLinkUrl(a.href);
    if (!href) throw new KitInputError(`${p}.href`, 'an https:, http:, mailto:, relative, "#fragment" or "?query" URL', a.href);
    return `<a ${cls} href='${e(href)}' data-kd-focus='${e(id)}'>${label}</a>`;
  });
  return `<div class='kd-block kd-empty' data-kind='${kind}'${kind === 'empty' ? '' : " role='status'"}>` +
    (art ? `<svg class='kd-empty__icon' viewBox='${art.viewBox}' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' focusable='false'>${art.body}</svg>` : '') +
    `<h${level} class='kd-block__title kd-empty__title'>${e(text(input.title, 'emptyState.title'))}</h${level}>` +
    (isMissing(input.text) ? '' : `<p class='kd-empty__text'>${e(text(input.text, 'emptyState.text'))}</p>`) +
    (actions.length ? `<div class='kd-empty__actions'>${actions.join('')}</div>` : '') + '</div>';
}

export function renderEmptyState(input, opts = {}) {
  return host(emptyStateBody(input, opts), { item: 'empty-state', boxClass: 'kd-box--block' }, opts);
}

export function mountEmptyState(target, input, opts = {}) {
  return mountItem(target, renderEmptyState, input, opts, (el) => {
    const onClick = (event) => {
      const button = event.target.closest?.('button[data-action]');
      if (button && el.contains(button)) opts.onAction?.(button.dataset.action);
    };
    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, { keepFocus: true });
}

/** Example input (fictional ferry network). */
export const EXAMPLE_EMPTY_STATE = Object.freeze({
  kind: 'search', title: 'No sailings match these filters', text: 'Choose another route or a longer period.',
  actions: [{ id: 'clear', label: 'Clear filters' }, { id: 'all', label: 'Show all routes' }],
});
