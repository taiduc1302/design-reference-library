/**
 * Dashboard kit — bar list: names with their value, and behind each name a bar as long as the value.
 *
 * Original code of this repository; nothing is taken from a port, and no third-party code was copied or read
 * for it. Ideas only, as docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md (addition No. 6) names them: the block "bar
 * list" of tremorlabs/tremor-npm and the ranked lists of umami-software/umami. Styles: kit-blocks.css.
 *
 * Input (plain JSON):
 *   {
 *     title,
 *     items:       0–50 of { label, value: a number from 0 up | null, display?: text (instead of the formatted
 *                  value), note?: text under the name, href?, tone? },
 *     nameLabel?, valueLabel?: headings over the names and the values,
 *     format?:     number format of the values, as in the data table ({ decimals, prefix, suffix, group, decimal }),
 *     max?:        the value of a full bar (default: the largest value; it cannot be smaller than that),
 *     sort?:       'desc' (default) | 'asc' | 'none' — missing values are always last,
 *     limit?:      1–50 — show the first ones after sorting; a line says how many are left out,
 *     tone?:       'accent' (default) | 'good' | 'warning' | 'bad' | 'neutral' for all bars; an item can have its own,
 *     empty?:      wording for a list without items (default 'Nothing to show'),
 *     more?:       wording for the ones left out (default '{count} more not shown')
 *   }
 * The bars start at zero and are never cut: a list with negative values is refused (use a table or a bar chart).
 * Options: { bare, width, contrast, idPrefix, headingLevel: 2–6 (default 3), placeholder }.
 */
import { object, text, number, oneOf, list, safeLinkUrl, KitInputError, isMissing, escapeHtml, host, mountItem, idPrefixOf } from './kit-core.mjs';
import { formatNumber, numberFormat } from './data-table.mjs';
import { BLOCK_TONES, blockHead, originalBlock } from './blocks.mjs';

export const DERIVED_FROM = originalBlock(['tremorlabs/tremor-npm', 'umami-software/umami']);

/** The rows a bar list draws, in order: `{ label, value, shown, share (0–1 | null), … }`, and how many are left out. Pure. */
export function barListRows(input, opts = {}) {
  object(input, 'barList');
  const format = numberFormat(input.format, 'barList.format') ?? {};
  const tone = oneOf(input.tone, BLOCK_TONES, 'barList.tone', 'accent');
  const rows = list(input.items, 'barList.items', { max: 50 }).map((item, index) => {
    const p = `barList.items[${index}]`;
    object(item, p);
    const value = isMissing(item.value) ? null : number(item.value, `${p}.value`);
    if (value !== null && value < 0) throw new KitInputError(`${p}.value`, 'zero or more: a bar here has one direction. Show signed values in a data table or a bar chart', value);
    let href = null;
    if (!isMissing(item.href)) {
      href = safeLinkUrl(item.href);
      if (!href) throw new KitInputError(`${p}.href`, 'an https:, http:, mailto:, relative, "#fragment" or "?query" URL', item.href);
    }
    return {
      index, value, href, label: text(item.label, `${p}.label`), note: text(item.note, `${p}.note`, { fallback: '' }), tone: oneOf(item.tone, BLOCK_TONES, `${p}.tone`, tone),
      shown: value === null ? opts.placeholder ?? '–' : text(item.display, `${p}.display`, { fallback: formatNumber(value, format), max: 60 }),
    };
  });
  const largest = rows.reduce((m, r) => Math.max(m, r.value ?? 0), 0);
  const max = number(input.max, 'barList.max', { min: 0, fallback: largest });
  if (max < largest) throw new KitInputError('barList.max', `at least the largest value, ${largest}`, max);
  const sort = oneOf(input.sort, ['desc', 'asc', 'none'], 'barList.sort', 'desc');
  if (sort !== 'none') {
    rows.sort((a, b) => (a.value === null || b.value === null ? (a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1)
      : (sort === 'desc' ? b.value - a.value : a.value - b.value) || a.index - b.index));
  }
  const limit = number(input.limit, 'barList.limit', { min: 1, max: 50, fallback: 50 });
  if (!Number.isInteger(limit)) throw new KitInputError('barList.limit', 'a whole number from 1 to 50', limit);
  return { rows: rows.slice(0, limit).map((r) => ({ ...r, share: r.value === null ? null : max === 0 ? 0 : r.value / max })), more: Math.max(0, rows.length - limit), ranked: sort !== 'none', max };
}

export function barListBody(input, opts = {}) {
  const { rows, more, ranked } = barListRows(input, opts);
  const stem = idPrefixOf(opts, 'kd-bars');
  const e = escapeHtml;
  const heading = (v, path, cls) => (isMissing(v) ? '' : `<span class='${cls}'>${e(text(v, path))}</span>`);
  const headings = isMissing(input.nameLabel) && isMissing(input.valueLabel) ? '' : `<div class='kd-bars__heads'>${heading(input.nameLabel, 'barList.nameLabel', 'kd-bars__namehead')}${heading(input.valueLabel, 'barList.valueLabel', 'kd-bars__valuehead')}</div>`;
  const row = (r) => `<li class='kd-bars__row' data-tone='${r.tone}'>` +
    `<div class='kd-bars__cell'>${r.share ? `<span class='kd-bars__bar' style='width:${Math.round(r.share * 1e4) / 100}%' aria-hidden='true'></span>` : ''}` +
      `<span class='kd-bars__name'>${r.href ? `<a class='kd-block__link' href='${e(r.href)}'>${e(r.label)}</a>` : e(r.label)}${r.note ? `<span class='kd-bars__note'>${e(r.note)}</span>` : ''}</span></div>` +
    `<span class='kd-bars__value'>${e(r.shown)}</span></li>`;
  const tag = ranked ? 'ol' : 'ul';
  return `<section class='kd-block kd-bars' aria-labelledby='${stem}-h'>${blockHead(input.title, 'barList.title', stem, opts)}` +
    (rows.length ? `${headings}<${tag} class='kd-bars__list' role='list' aria-labelledby='${stem}-h'>${rows.map(row).join('')}</${tag}>`
      : `<p class='kd-block__none'>${e(text(input.empty, 'barList.empty', { fallback: 'Nothing to show' }))}</p>`) +
    (more ? `<p class='kd-block__more'>${e(text(input.more, 'barList.more', { fallback: '{count} more not shown' }).replace('{count}', String(more)))}</p>` : '') + '</section>';
}

export function renderBarList(input, opts = {}) {
  return host(barListBody(input, opts), { item: 'bar-list', boxClass: 'kd-box--block' }, opts);
}

export function mountBarList(target, input, opts = {}) {
  return mountItem(target, renderBarList, input, opts);
}

/** Example input (fictional ferry network). */
export const EXAMPLE_BAR_LIST = Object.freeze({
  title: 'Passengers by route', nameLabel: 'Route', valueLabel: 'June 2026',
  items: [
    { label: 'Kestrel Sound', value: 184200 }, { label: 'Tidewater Loop', value: 141900 }, { label: 'Marrow Point – Old Quay', value: 96700 },
    { label: 'North Skerries', value: 38400, note: 'Two weeks without service' }, { label: 'Gull Rock', value: null },
  ],
});
