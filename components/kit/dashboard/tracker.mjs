/**
 * Dashboard kit — tracker: one narrow mark per day (or trip, shift, delivery) in the order of time, each with its state.
 *
 * Original code of this repository; nothing is taken from a port, and no third-party code was copied or read
 * for it. The idea is addition No. 6 of docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md (the tracker of
 * tremorlabs/tremor-npm). Styles: kit-blocks.css.
 *
 * Input (plain JSON):
 *   {
 *     title,
 *     items:    1–400 of { label: the day in words, tone, detail?: what happened }, oldest first;
 *               tone: 'good' | 'warning' | 'bad' | 'accent' | 'neutral',
 *     words:    the name of every tone in use, for example { good: 'Open', bad: 'Closed' },
 *     display?: one figure beside the title, for example '96.7% open' (at most 40 characters),
 *     from?, to?: wording under the first and the last mark (default: their labels); of more than 31 marks, which may
 *               take several rows, one line "from – to",
 *     notes?:   heading of the list of the items with a `detail` (default '{count} with a note')
 *   }
 * Each tone has a mark of its own (whole, short, broken, hanging, hollow), and the legend says how many there are.
 * The details stand in a list that opens, because a tooltip reaches neither a finger nor the keyboard.
 * Options: { bare, width, contrast, idPrefix, headingLevel: 2–6 (default 3) }.
 */
import { object, text, oneOf, list, KitInputError, isMissing, escapeHtml, host, mountItem, idPrefixOf } from './kit-core.mjs';
import { BLOCK_TONES, blockHead, originalBlock } from './blocks.mjs';

export const DERIVED_FROM = originalBlock(['tremorlabs/tremor-npm']);

const ORDER = ['good', 'warning', 'bad', 'accent', 'neutral']; // of the legend

export function trackerBody(input, opts = {}) {
  object(input, 'tracker');
  const e = escapeHtml;
  const words = object(input.words, 'tracker.words');
  for (const key of Object.keys(words)) oneOf(key, BLOCK_TONES, 'tracker.words, a name');
  const items = list(input.items, 'tracker.items', { min: 1, max: 400 }).map((item, i) => {
    const p = `tracker.items[${i}]`;
    object(item, p);
    if (isMissing(item.tone)) throw new KitInputError(`${p}.tone`, `one of ${BLOCK_TONES.join(', ')}`, item.tone);
    const tone = oneOf(item.tone, BLOCK_TONES, `${p}.tone`);
    if (isMissing(words[tone])) throw new KitInputError(`tracker.words.${tone}`, `the name of this state, because ${p} has it`, words[tone]);
    return { tone, label: text(item.label, `${p}.label`), state: text(words[tone], `tracker.words.${tone}`), detail: text(item.detail, `${p}.detail`, { fallback: '' }) };
  });
  const stem = idPrefixOf(opts, 'kd-track');
  const say = (t) => `${t.label}: ${t.state}${t.detail ? `, ${t.detail}` : ''}`;
  const noted = items.filter((t) => t.detail);
  const from = text(input.from, 'tracker.from', { fallback: items[0].label }); const to = text(input.to, 'tracker.to', { fallback: items.at(-1).label });
  const long = items.length > 31; // may take several rows, and then no word can stand under the first and the last mark
  const legend = ORDER.map((tone) => [tone, items.filter((t) => t.tone === tone).length]).filter(([, n]) => n);
  return `<section class='kd-block kd-track' aria-labelledby='${stem}-h'>` +
    `<div class='kd-track__head'>${blockHead(input.title, 'tracker.title', stem, opts)}${isMissing(input.display) ? '' : `<span class='kd-track__figure'>${e(text(input.display, 'tracker.display', { max: 40 }))}</span>`}</div>` +
    `<ol class='kd-track__list' role='list' aria-labelledby='${stem}-h'>${items.map((t) => `<li class='kd-track__cell' data-tone='${t.tone}' title='${e(say(t))}'><span class='cty-sr'>${e(say(t))}</span></li>`).join('')}</ol>` +
    `<div class='kd-track__ends' aria-hidden='true'>${long ? `<span>${e(from)} – ${e(to)}</span>` : `<span>${e(from)}</span>${items.length > 1 ? `<span>${e(to)}</span>` : ''}`}</div>` +
    `<ul class='kd-track__legend' role='list'>${legend.map(([tone, n]) => `<li><span class='kd-track__cell' data-tone='${tone}' aria-hidden='true'></span>${e(words[tone])} <strong>${n}</strong></li>`).join('')}</ul>` +
    (noted.length ? `<details class='kd-track__notes'><summary>${e(text(input.notes, 'tracker.notes', { fallback: '{count} with a note' }).replace('{count}', String(noted.length)))}</summary>` +
      `<ul role='list'>${noted.map((t) => `<li><strong>${e(t.label)}</strong> ${e(t.state)}: ${e(t.detail)}</li>`).join('')}</ul></details>` : '') + '</section>';
}

export function renderTracker(input, opts = {}) {
  return host(trackerBody(input, opts), { item: 'tracker', boxClass: 'kd-box--block' }, opts);
}

export function mountTracker(target, input, opts = {}) {
  return mountItem(target, renderTracker, input, opts);
}

const JUNE = Object.freeze({ 4: ['warning', 'fog until 9:20'], 11: ['bad', 'east wind, 19 m/s'], 12: ['bad', 'east wind, 17 m/s'], 13: ['warning', 'one ramp in use'], 23: ['neutral'], 24: ['neutral'] });
/** Example input (fictional ferry network). */
export const EXAMPLE_TRACKER = Object.freeze({
  title: 'North Skerries quay, June 2026',
  display: '24 of 28 days without a delay',
  words: { good: 'Open', warning: 'Open with delays', bad: 'Closed', neutral: 'No service planned' },
  items: Array.from({ length: 30 }, (_, i) => ({ label: `${i + 1} June`, tone: JUNE[i + 1]?.[0] ?? 'good', ...(JUNE[i + 1]?.[1] ? { detail: JUNE[i + 1][1] } : {}) })),
});
