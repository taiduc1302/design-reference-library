/**
 * Dashboard kit — skeleton: the shape of a kit item while its data is loading, so that nothing on the page moves
 * when the item arrives.
 *
 * Original code of this repository; no third-party code was copied or read for it. The idea is addition No. 11 of
 * docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md (danilowoz/react-content-loader). Styles: kit-blocks.css.
 *
 * There is no second drawing of any item. The item's own render function draws it, then every word becomes a bar of
 * the same length and every icon a plain shape. So the skeleton has the item's real geometry, also after the item
 * changes, and it works for every item of the kit.
 *
 * Input (plain JSON):
 *   {
 *     item:   a kit item ('stat-card', 'data-table', 'bar-list', …) or 'block' (a plain box, for a chart or your own part),
 *     input?: an input of that item with the shape you expect: the same number of rows, words of about the same length.
 *             Default: SKELETON_INPUTS[item]. None of its wording gets into the page,
 *     itemOpts?: options for the item (width, height, size, …),
 *     height?: px, for 'block' (default 160),
 *     label?:  what a screen reader says (default 'Loading')
 *   }
 * Options: { bare, width, contrast }. Replace it by mounting the item on the same element.
 */
import { object, text, number, ident, KitInputError, isMissing, escapeHtml, host, mountItem } from './kit-core.mjs';
import { originalBlock } from './blocks.mjs';
import { KIT_RENDERERS, renderKitItem } from './items.mjs';

export const DERIVED_FROM = originalBlock(['danilowoz/react-content-loader']);

const FIG = '\u2007'; // figure space: as wide as a digit, no line break, nothing to read. JavaScript's \s matches it, so the patterns below name the plain spaces
const w = (n) => 'x'.repeat(n);
const words = (...n) => n.map(w).join(' ');
/** The shape of each item when the caller names none. Only the lengths of the words matter. */
export const SKELETON_INPUTS = Object.freeze({
  'stat-card': { icon: 'users', value: w(5), label: words(7, 6), rows: [{ label: w(9), value: w(5) }, { label: w(5), value: w(7) }] },
  'page-header': { title: words(7, 8), context: [{ label: w(5), value: words(7, 5) }, { label: w(6), value: w(9) }] },
  'chart-header': { pill: { text: words(7, 5) }, title: words(9, 2, 9), headline: words(6, 9), sub: words(4, 6, 5, 7, 6), animate: false },
  toggle: { options: [{ id: 'a', label: w(5) }, { id: 'b', label: w(6) }, { id: 'c', label: w(5) }] },
  'tile-slicer': { title: words(6, 1, 6), subtitle: words(6, 1, 7, 2, 7), tiles: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: w(9), colors: ['#8A97A6', '#8A97A6'] })) },
  'filter-panel': { title: w(7), groups: [{ id: 'a', label: w(6), options: [{ id: 'x', label: w(9) }] }, { id: 'b', label: w(6), type: 'multiple', options: [1, 2, 3, 4].map((i) => ({ id: `o${i}`, label: w(9 + i) })) }] },
  'notification-panel': { title: words(7, 7), subtitle: words(8, 6), items: [1, 2, 3].map(() => ({ label: w(9), meta: w(4), title: words(8, 9), body: words(5, 7, 4, 6, 5, 7) })) },
  'insight-panel': { title: words(7, 5, 5, 7), body: words(7, 5, 8, 4, 7, 3, 8, 6, 5, 7, 6, 4, 8) },
  'data-table': { caption: words(6, 6), columns: [{ key: 'a', label: w(5) }, { key: 'b', label: w(7), align: 'end' }, { key: 'c', label: w(6), align: 'end' }], rows: [1, 2, 3, 4, 5].map((i) => ({ a: words(7, 3 + i), b: w(5), c: w(6) })) },
  'bar-list': { title: words(10, 2, 5), items: [100, 78, 55, 34, 20].map((value, i) => ({ label: words(7, 7 - i), value })) },
  'status-dot': { label: words(7, 5) },
  tracker: { title: words(5, 8), words: { good: w(6) }, items: Array.from({ length: 30 }, () => ({ label: words(2, 4), tone: 'good' })) },
  'progress-ring': { label: words(7, 6), value: null, display: w(3) },
  timeline: { title: words(8, 6), items: [1, 2, 3].map(() => ({ time: w(5), title: words(6, 7, 4), body: words(5, 7, 6, 5) })) },
  'empty-state': { title: words(6, 8), text: words(6, 7, 5, 6) },
});

// Attributes that carry the caller's words, ids and links, or a role that nothing behind `aria-hidden` should have.
const CALLERS = / (?:aria-label|aria-live|role|placeholder|title|href|src|value|datetime|data-(?:label|card|row|view|order|page|action|none|many|kd-focus|filter[a-z-]*|table-[a-z-]*))(?:=(?:'[^']*'|"[^"]*"))/g;
/** Every run of text becomes a bar: same number of characters, line breaks only where the text had them. */
function toBones(html) {
  let raw = 0; // inside <option>, <title> or SVG <text> an element would be wrong: there the characters go, no bar
  return html.replace(/<[^>]*>|[^<]+/g, (part) => {
    if (part[0] === '<') {
      if (/^<(option|title|text)\b/i.test(part)) raw += 1;
      else if (/^<\/(option|title|text)\b/i.test(part)) raw -= 1;
      return part.replace(CALLERS, '');
    }
    if (!part.trim()) return part;
    const bare = part.replace(/&(?:#\d+|\w+);/g, 'x').replace(/[^ \t\r\n\f]/g, FIG);
    return raw ? bare : bare.replace(/^([ \t\r\n\f]*)([\s\S]*?)([ \t\r\n\f]*)$/, (m, a, b, c) => `${a}<span class='kd-bone'>${b}</span>${c}`);
  });
}

export function skeletonBody(input, opts = {}) {
  object(input, 'skeleton');
  const type = ident(input.item, 'skeleton.item');
  const label = escapeHtml(text(input.label, 'skeleton.label', { fallback: 'Loading', max: 120 }));
  let shape;
  if (type === 'block') shape = `<div class='kd-skel__block' style='height:${number(input.height, 'skeleton.height', { min: 8, max: 4000, fallback: 160 })}px'></div>`;
  else {
    if (type === 'skeleton' || !Object.hasOwn(KIT_RENDERERS, type)) throw new KitInputError('skeleton.item', `one of block, ${Object.keys(KIT_RENDERERS).filter((k) => k !== 'skeleton').join(', ')}`, input.item);
    const itemOpts = isMissing(input.itemOpts) ? {} : object(input.itemOpts, 'skeleton.itemOpts');
    // In a frame of the report shell (`bare`) the item is bare as well; elsewhere it brings its own box and size.
    shape = toBones(renderKitItem(type, input.input ?? SKELETON_INPUTS[type], { placeholder: 'xx', ...itemOpts, bare: opts.bare === true, contrast: undefined, ...(isMissing(opts.idPrefix) ? {} : { idPrefix: opts.idPrefix }) }));
  }
  return `<div class='kd-skel'${opts.bare === true ? " data-bare=''" : ''}><span class='cty-sr' role='status'>${label}</span><div class='kd-skel__shape' aria-hidden='true' inert>${shape}</div></div>`;
}

export function renderSkeleton(input, opts = {}) {
  return host(skeletonBody(input, opts), { item: 'skeleton', boxClass: 'kd-box--skel' }, opts);
}

export function mountSkeleton(target, input, opts = {}) {
  return mountItem(target, renderSkeleton, input, opts);
}

/** Example input. */
export const EXAMPLE_SKELETON = Object.freeze({ item: 'stat-card', label: 'Loading on-time departures' });
