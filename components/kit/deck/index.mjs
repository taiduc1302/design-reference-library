/**
 * Deck kit: a presentation from JSON as one page. Each slide is a fixed 16:9 canvas that scales as a whole, so what fits
 * once fits on every screen; on a phone the same slides become a page to read.
 *   renderDeck(input) → HTML string, no DOM needed: readable and printable without a script
 *   mountDeck(target, input, options) → adds the player (player.mjs)
 *   renderDeckPage(input, { styles, player }) → a complete HTML page; scripts/build_deck.py makes one file or a PDF
 * Original code.
 */
import { renderIcon } from '../icons/index.mjs';
import { DocumentError, esc, fail, fields, figure, list, maybe, plain, richText, table, text } from '../print/blocks.mjs';
import { startPlayer } from './player.mjs';

export { DocumentError };
export { startPlayer, findOverflow } from './player.mjs';

export const LABELS = Object.freeze({ slide: 'Slide {n} of {all}', previous: 'Previous slide', next: 'Next slide', overview: 'All slides', notes: 'Speaker notes', fullscreen: 'Full screen', source: 'Source: {source}' });
const fill = (label, values) => label.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);

const points = (v, path, tag = 'ul') => `<${tag} class="kk-points">${list(v, path, 1).map((p, i) => `<li>${richText(text(p, `${path}[${i}]`))}</li>`).join('')}</${tag}>`;
const paragraph = (v, path, cls) => (v === undefined ? '' : `<p class="${cls}">${richText(text(v, path))}</p>`);
const side = (v, path) => { fields(v, path, ['title', 'points', 'text']); return `<section><h3>${richText(text(v.title, `${path}.title`))}</h3>${paragraph(v.text, `${path}.text`, 'kk-text')}${v.points === undefined ? '' : points(v.points, `${path}.points`)}</section>`; };

/** layout: [allowed fields, (slide, path, labels) → markup under the title] */
const LAYOUTS = {
  title: [['subtitle', 'meta'], (s, at) => `${paragraph(s.subtitle, `${at}.subtitle`, 'kk-subtitle')}${paragraph(s.meta, `${at}.meta`, 'kk-meta')}`],
  section: [['text'], (s, at) => paragraph(s.text, `${at}.text`, 'kk-subtitle')],
  statement: [['by'], (s, at) => paragraph(s.by, `${at}.by`, 'kk-meta')],
  points: [['points', 'text'], (s, at) => paragraph(s.text, `${at}.text`, 'kk-text') + points(s.points, `${at}.points`)],
  steps: [['steps'], (s, at) => `<ol class="kk-steps">${list(s.steps, `${at}.steps`, 2).map((p, i) => { const here = `${at}.steps[${i}]`; fields(p, here, ['title', 'text']); return `<li><h3>${richText(text(p.title, `${here}.title`))}</h3>${paragraph(p.text, `${here}.text`, 'kk-text')}</li>`; }).join('')}</ol>`],
  number: [['value', 'label', 'text'], (s, at) => `<div class="kk-number"><p class="kk-value">${esc(text(s.value, `${at}.value`))}</p><p class="kk-value__label">${richText(text(s.label, `${at}.label`))}</p></div>${paragraph(s.text, `${at}.text`, 'kk-text')}`],
  compare: [['left', 'right'], (s, at) => `<div class="kk-compare">${side(s.left, `${at}.left`)}${side(s.right, `${at}.right`)}</div>`],
  figure: [['figure', 'source', 'text'], (s, at, labels) => `${paragraph(s.text, `${at}.text`, 'kk-text')}${figure(s.figure, `${at}.figure`)}${s.source === undefined ? '' : `<p class="kk-source">${richText(fill(labels.source, { source: text(s.source, `${at}.source`) }))}</p>`}`],
  table: [['table', 'text', 'source'], (s, at, labels) => `${paragraph(s.text, `${at}.text`, 'kk-text')}${table(s.table, `${at}.table`)}${s.source === undefined ? '' : `<p class="kk-source">${richText(fill(labels.source, { source: text(s.source, `${at}.source`) }))}</p>`}`],
};
export const LAYOUT_NAMES = Object.freeze(Object.keys(LAYOUTS));

function read(input) {
  fields(input, '', ['title', 'theme', 'labels', 'slides']);
  const theme = input.theme ?? 'light';
  if (!['light', 'dark'].includes(theme)) fail('theme', 'must be "light" or "dark"');
  const labels = { ...LABELS };
  for (const [k, v] of Object.entries(input.labels ?? {})) { if (!Object.hasOwn(LABELS, k)) fail(`labels.${k}`, `is not a label; use ${Object.keys(LABELS).join(', ')}`); labels[k] = text(v, `labels.${k}`); }
  return { title: text(input.title, 'title'), theme, labels, slides: list(input.slides, 'slides', 1) };
}

/** Input: { title, theme?, labels?, slides: [{ layout, title, id?, notes?, …fields of the layout }] }, see README.md. */
export function renderDeck(input) {
  const deck = read(input); const ids = new Set();
  const slides = deck.slides.map((s, i) => {
    const at = `slides[${i}]`;
    if (!plain(s)) fail(at, 'must be an object');
    if (typeof s.layout !== 'string' || !Object.hasOwn(LAYOUTS, s.layout)) fail(`${at}.layout`, `must be one of ${LAYOUT_NAMES.map((n) => `"${n}"`).join(', ')}`);
    const [own, body] = LAYOUTS[s.layout];
    fields(s, at, ['layout', 'id', 'title', 'notes', ...own]);
    const id = s.id ?? `slide-${i + 1}`;
    if (typeof id !== 'string' || !/^[A-Za-z][\w-]*$/.test(id)) fail(`${at}.id`, 'must start with a letter and hold only letters, digits, "-" and "_"');
    if (ids.has(id)) fail(`${at}.id`, `"${id}" is used twice`);
    ids.add(id);
    const title = richText(text(s.title, `${at}.title`)); const notes = maybe(s.notes, `${at}.notes`);
    const h = i === 0 ? 'h1' : 'h2'; const quote = s.layout === 'statement';
    return `<section class="kk-slide kk-slide--${s.layout}" id="${id}" aria-roledescription="slide" aria-label="${esc(fill(deck.labels.slide, { n: i + 1, all: deck.slides.length }))}"><div class="kk-canvas"><div class="kk-in"><${h} class="kk-title${quote ? ' kk-title--statement' : ''}">${title}</${h}>${body(s, at, deck.labels)}</div><p class="kk-page" aria-hidden="true">${i + 1}</p></div>${notes ? `<aside class="kk-notes" aria-label="${esc(deck.labels.notes)}"><p>${richText(notes)}</p></aside>` : ''}</section>`;
  }).join('');
  const button = (what, icon) => `<button type="button" data-do="${what}" aria-label="${esc(deck.labels[what])}" title="${esc(deck.labels[what])}">${renderIcon(icon, { size: 20 })}</button>`;
  const bar = `<div class="kk-bar" hidden>${button('previous', 'chevron-left')}<span class="kk-count" role="status"></span>${button('next', 'chevron-right')}${button('overview', 'layers')}${button('notes', 'file-text')}${button('fullscreen', 'maximize')}</div>`;
  return `<div class="kk" data-theme="${deck.theme}" data-mode="read" data-count-label="${esc(deck.labels.slide)}">${slides}${bar}</div>`;
}

/** options: see startPlayer. Returns the player with `update(input)` added. */
export function mountDeck(target, input, options) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  let player;
  const start = (next, opts) => { target.innerHTML = renderDeck(next); player = startPlayer(target.firstElementChild, opts); };
  start(input, options);
  return {
    get player() { return player; },
    update(next) { const { index, mode } = player; player.destroy(); start(next, { ...options, start: Math.min(index, next.slides.length - 1), mode }); },
    destroy() { player.destroy(); target.replaceChildren(); },
  };
}

/** Complete page. `styles`: stylesheet addresses or { css }; `player`: the address of player.mjs or { js } with its text; without it the page is read and printed only. */
export function renderDeckPage(input, options) {
  const { lang = 'en', styles = [], player } = options ?? {};
  const deck = read(input);
  if (typeof lang !== 'string' || !/^[A-Za-z]{2,3}(-[A-Za-z0-9]+)*$/.test(lang)) fail('options.lang', 'must be a language tag like "en"');
  const sheet = list(styles, 'options.styles').map((s) => (typeof s === 'string' ? `<link rel="stylesheet" href="${esc(s)}">` : `<style>${text(s?.css, 'options.styles[].css').replace(/<\/(style)/gi, '<\\/$1')}</style>`)).join('\n');
  const start = "startPlayer(document.querySelector('.kk'), { keys: 'page', address: true });";
  const script = player === undefined ? '' : `<script type="module">\n${typeof player === 'string' ? `import { startPlayer } from ${JSON.stringify(player).replace(/</g, '\\u003c')};` : text(player?.js, 'options.player.js').replace(/<\/(script)/gi, '<\\/$1')}\n${start}\n</script>`;
  return `<!DOCTYPE html>\n<html lang="${lang}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(deck.title)}</title>\n${sheet}\n</head>\n<body class="kk-stage" data-theme="${deck.theme}">\n<main>${renderDeck(input)}</main>\n${script}\n</body>\n</html>\n`;
}

export { EXAMPLE_DECK } from './examples.mjs';
