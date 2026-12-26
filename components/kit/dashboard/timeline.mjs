/**
 * Dashboard kit — timeline: events in the order you give them, each with its time, a mark and a short text.
 *
 * Original code of this repository; nothing is taken from a port, and no third-party code was copied or read
 * for it. The idea is addition No. 6 of docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md (the timelines of
 * ColorlibHQ/AdminLTE and tabler/tabler). Styles: kit-blocks.css.
 *
 * Input (plain JSON):
 *   {
 *     title,
 *     items: 0–100 of {
 *       time:      text as you want it read ('06:10', '29 June'),
 *       datetime?: the same moment for machines ('2026-06-29', '2026-06-29T06:10', with Z or an offset),
 *       title, body?: inline content, tone?: 'neutral' (default) | 'accent' | 'good' | 'warning' | 'bad', href?,
 *       current?:  true for the event that is happening now (at most one),
 *       group?:    text — a heading above the first event of every run with the same group (a day, a phase)
 *     },
 *     currentLabel?: wording of the "Now" tag, empty?: wording without items (default 'Nothing to show')
 *   }
 * Inline content is text or an array of: text | { strong }.
 * Options: { bare, width, contrast, idPrefix, headingLevel: 2–6 (default 3; group headings are one level below) }.
 */
import { object, text, oneOf, list, rich, strongSegment, safeLinkUrl, KitInputError, isMissing, escapeHtml, host, mountItem, idPrefixOf } from './kit-core.mjs';
import { BLOCK_TONES, blockHead, headingLevel, originalBlock } from './blocks.mjs';

export const DERIVED_FROM = originalBlock(['ColorlibHQ/AdminLTE', 'tabler/tabler']);

const DATETIME = /^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01])(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?)?$/;
/** The pattern, and a day that its month has: 31 February and 29 February 2026 are no dates. */
function isDatetime(value) {
  const m = typeof value === 'string' ? DATETIME.exec(value) : null;
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 1)];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return year > 0 && day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function timelineBody(input, opts = {}) {
  object(input, 'timeline');
  const e = escapeHtml;
  const stem = idPrefixOf(opts, 'kd-tl');
  const sub = Math.min(6, headingLevel(opts) + 1);
  const now = e(text(input.currentLabel, 'timeline.currentLabel', { fallback: 'Now', max: 24 }));
  let current = 0;
  const groups = [];
  const items = list(input.items, 'timeline.items', { max: 100 });
  items.forEach((it, i) => {
    const p = `timeline.items[${i}]`;
    object(it, p);
    const time = text(it.time, `${p}.time`, { max: 40 });
    if (!isMissing(it.datetime) && !isDatetime(it.datetime)) throw new KitInputError(`${p}.datetime`, 'a date that exists, such as "2026-06-29" or "2026-06-29T06:10"', it.datetime);
    let title = e(text(it.title, `${p}.title`));
    if (!isMissing(it.href)) {
      const href = safeLinkUrl(it.href);
      if (!href) throw new KitInputError(`${p}.href`, 'an https:, http:, mailto:, relative, "#fragment" or "?query" URL', it.href);
      title = `<a class='kd-block__link' href='${e(href)}'>${title}</a>`;
    }
    if (it.current === true && ++current > 1) throw new KitInputError(`${p}.current`, 'set on one event only', true);
    const group = text(it.group, `${p}.group`, { fallback: '' });
    if (!groups.length || groups[groups.length - 1].name !== group) groups.push({ name: group, html: [] });
    groups[groups.length - 1].html.push(`<li class='kd-tl__item' data-tone='${oneOf(it.tone, BLOCK_TONES, `${p}.tone`, 'neutral')}'${it.current === true ? " aria-current='true'" : ''}>` +
      `<time class='kd-tl__time'${isMissing(it.datetime) ? '' : ` datetime='${e(it.datetime)}'`}>${e(time)}</time><span class='kd-tl__mark' aria-hidden='true'></span>` +
      `<div class='kd-tl__body'><div class='kd-tl__title'>${title}${it.current === true ? ` <span class='kd-tl__now'>${now}</span>` : ''}</div>` +
      `${isMissing(it.body) ? '' : `<p class='kd-tl__text'>${rich(it.body, `${p}.body`, strongSegment)}</p>`}</div></li>`);
  });
  // The time column is as wide as the longest time, up to 12 characters; longer ones wrap.
  const chars = Math.min(12, Math.max(5, ...items.map((it) => String(it.time).length)));
  const list_ = (g, gi) => `<ol class='kd-tl__list' role='list' aria-labelledby='${stem}-${g.name ? `g${gi}` : 'h'}'>${g.html.join('')}</ol>`;
  return `<section class='kd-block kd-tl' aria-labelledby='${stem}-h' style='--kd-tl-time:${chars}ch'>${blockHead(input.title, 'timeline.title', stem, opts)}` +
    (groups.length ? groups.map((g, gi) => (g.name ? `<h${sub} class='kd-tl__group' id='${stem}-g${gi}'>${e(g.name)}</h${sub}>` : '') + list_(g, gi)).join('')
      : `<p class='kd-block__none'>${e(text(input.empty, 'timeline.empty', { fallback: 'Nothing to show' }))}</p>`) + '</section>';
}

export function renderTimeline(input, opts = {}) {
  return host(timelineBody(input, opts), { item: 'timeline', boxClass: 'kd-box--block' }, opts);
}

export function mountTimeline(target, input, opts = {}) {
  return mountItem(target, renderTimeline, input, opts);
}

/** Example input (fictional ferry network). */
export const EXAMPLE_TIMELINE = Object.freeze({
  title: 'North Skerries, 29 June',
  items: [
    { time: '05:40', datetime: '2026-06-29T05:40', title: 'Swell warning for the outer berth', tone: 'warning' },
    { time: '06:10', datetime: '2026-06-29T06:10', title: 'First sailing cancelled', body: ['Passengers were carried by the ', { strong: 'Harbour Circular' }, '.'], tone: 'bad' },
    { time: '14:00', datetime: '2026-06-29T14:00', title: 'Review of the berth', body: 'The crew measures the swell again.', tone: 'accent', current: true },
    { time: '18:30', datetime: '2026-06-29T18:30', title: 'Evening sailing, if the swell drops' },
  ],
});
