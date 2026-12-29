/**
 * Print kit, shared parts: checked fields, escaped text with bold and links, and the blocks a document or a slide is made of.
 * Used by the print kit and the deck kit.
 */
export class DocumentError extends TypeError {
  constructor(message) { super(message); this.name = 'DocumentError'; }
}
export const fail = (path, message) => { throw new DocumentError(`${path} ${message}`); };
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

export const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export function fields(value, path, allowed) {
  if (!plain(value)) fail(path || 'input', 'must be an object');
  for (const k of Object.keys(value)) if (!allowed.includes(k)) fail(path ? `${path}.${k}` : k, `is not a field here; use ${allowed.join(', ')}`);
  return value;
}
export const text = (v, path) => (typeof v === 'string' && v.trim() ? v.trim() : fail(path, 'must be a text'));
export const maybe = (v, path) => (v === undefined ? null : text(v, path));
export const flag = (v, path) => (v === undefined || typeof v === 'boolean' ? v : fail(path, 'must be true or false'));
export const list = (v, path, min = 0) => (Array.isArray(v) && v.length >= min ? v : fail(path, `must be a list${min ? ` with at least ${min}` : ''}`));

const BOLD = /\*\*(\S(?:[^*]*\S)?)\*\*/g;
const LINK = /\[([^\][]+)\]\(((?:https?:\/\/|mailto:)(?:[^\s()]|\([^\s()]*\))+)\)/g;
/** Escaped text with **bold** and [words](https://…). Other addresses than https:, http: and mailto: stay plain text. */
export function richText(value) {
  const addresses = []; // they wait outside the text, so that a ** in an address is not read as bold
  return esc(value).replace(/(\d) %/g, '$1\u00A0%') // a number and its sign stay on one line
    .replace(LINK, (all, words, address) => `<a href="${addresses.push(address) - 1}">${words}</a>`)
    .replace(BOLD, '<strong>$1</strong>').replace(/<a href="(\d+)">/g, (all, i) => `<a href="${addresses[i]}">`);
}
/** The same text without its marks, for a place that takes no markup: the title of a page. */
export const plainText = (value) => String(value).replace(LINK, '$1').replace(BOLD, '$1');

/** A heading is one line of text, however it was typed: its spaces are kept as they are when it is printed. */
export const heading = (v, path) => richText(text(v, path).replace(/[ \t\r\n]+/g, ' '));

const cell = (v, path) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : v === null ? '' : typeof v === 'string' ? v : fail(path, 'must be a text, a number or null'));

export function table(t, path) {
  fields(t, path, ['caption', 'columns', 'rows', 'total']);
  const columns = list(t.columns, `${path}.columns`, 1).map((c, i) => {
    const col = typeof c === 'string' ? { label: c } : fields(c, `${path}.columns[${i}]`, ['label', 'align']);
    if (![undefined, 'left', 'right'].includes(col.align)) fail(`${path}.columns[${i}].align`, 'must be "left" or "right"');
    return { label: text(col.label, `${path}.columns[${i}].label`), right: col.align === 'right' };
  });
  const row = (r, at, tag = 'td') => {
    if (list(r, at).length !== columns.length) fail(at, `has ${r.length} cells, the table has ${columns.length} columns`);
    return `<tr>${r.map((v, i) => { const words = richText(cell(v, `${at}[${i}]`)); const cls = columns[i].right ? ' class="kp-right"' : ''; return i === 0 ? `<th scope="row"${cls}>${words}</th>` : `<${tag}${cls}>${words}</${tag}>`; }).join('')}</tr>`;
  };
  const caption = maybe(t.caption, `${path}.caption`);
  // The total is the last row of the body, not a <tfoot>: a browser repeats a <tfoot> on every page.
  return `<table class="kp-table">${caption ? `<caption>${richText(caption)}</caption>` : ''}<thead><tr>${columns.map((c) => `<th scope="col"${c.right ? ' class="kp-right"' : ''}>${richText(c.label)}</th>`).join('')}</tr></thead><tbody>${list(t.rows, `${path}.rows`).map((r, i) => row(r, `${path}.rows[${i}]`)).join('')}${t.total === undefined ? '' : row(t.total, `${path}.total`).replace('<tr>', '<tr class="kp-total">')}</tbody></table>`;
}

/** The numbers of a viewBox: between them stand spaces, commas or both, or nothing before a sign. */
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

export function figure(f, path) {
  fields(f, path, ['html', 'src', 'alt', 'caption']);
  if ((f.html === undefined) === (f.src === undefined)) fail(path, 'needs either html (trusted markup) or src with alt');
  const caption = maybe(f.caption, `${path}.caption`);
  let body; let own = '';
  if (f.html !== undefined) {
    body = typeof f.html === 'string' ? f.html : fail(`${path}.html`, 'must be a string of trusted markup');
    // The width that the drawing was made for: on a phone it is not made smaller than its words allow, and a small one is not blown up.
    const view = /<svg\b[^>]*?\sviewBox=["']([^"']*)/i.exec(body)?.[1].match(NUMBER); const size = Number(view?.[2] ?? /<svg\b[^>]*?\swidth=["']([\d.]+)(?:px)?["']/i.exec(body)?.[1]); if (size > 0) own = ` style="--kp-own:${Math.round(size)}px"`;
  }
  else {
    if (typeof f.src !== 'string' || !(/^(https?:\/\/|data:image\/(png|jpeg|webp|gif|svg\+xml)[;,])/.test(f.src) || !/^[a-z][a-z0-9+.-]*:|^[\\/]{2}/i.test(f.src))) fail(`${path}.src`, 'must be a relative path, an http(s) address or a data: image');
    if (typeof f.alt !== 'string') fail(`${path}.alt`, 'must say what the picture shows ("" for decoration)');
    body = `<img src="${esc(f.src)}" alt="${esc(f.alt)}">`;
  }
  return `<figure class="kp-figure"${own}>${body}${caption ? `<figcaption>${richText(caption)}</figcaption>` : ''}</figure>`;
}

/** Pictures side by side, each whole (nothing is cut off) in a frame of one shape: { columns?: 1–4 (2, on a wide sheet 3), ratio?: '4/3', items: [{ src, alt, caption? }] } */
export function photos(p, path) {
  fields(p, path, ['columns', 'ratio', 'items']); const { columns, ratio = '4/3' } = p;
  if (columns !== undefined && (!Number.isInteger(columns) || columns < 1 || columns > 4)) fail(`${path}.columns`, 'must be a whole number from 1 to 4');
  if (typeof ratio !== 'string' || !/^[1-9]\d?\/[1-9]\d?$/.test(ratio)) fail(`${path}.ratio`, 'must be width/height like "4/3"');
  const items = list(p.items, `${path}.items`, 1).map((f, i) => { fields(f, `${path}.items[${i}]`, ['src', 'alt', 'caption']); return figure(f, `${path}.items[${i}]`); });
  return `<div class="kp-photos" style="${columns === undefined ? '' : `--kp-photos:${columns};`}--kp-ratio:${ratio}">${items.join('')}</div>`;
}

const BLOCKS = ['heading', 'list', 'steps', 'table', 'figure', 'photos', 'note', 'quote', 'code', 'pageBreak', 'html'];
/**
 * Blocks: a text is a paragraph; an object has exactly one of heading, list, steps, table, figure, photos, note, quote, code, pageBreak, html.
 * Another kit can name fewer kinds (`only`) and draw figures and tables its own way.
 */
export function blocks(value, path, level, { only = BLOCKS, drawFigure = figure, drawTable = table } = {}) {
  return list(value, path).map((b, i) => {
    const at = `${path}[${i}]`;
    if (typeof b === 'string') return `<p>${richText(text(b, at))}</p>`;
    if (!plain(b)) fail(at, 'must be a text or an object');
    const keys = Object.keys(b).filter((k) => k !== 'by');
    if (keys.length !== 1 || !only.includes(keys[0]) || (b.by !== undefined && keys[0] !== 'quote')) fail(at, `must have exactly one of ${only.join(', ')}`);
    const [key] = keys; const v = b[key];
    if (key === 'heading') return `<h${level}>${heading(v, `${at}.heading`)}</h${level}>`;
    if (key === 'list' || key === 'steps') { const tag = key === 'list' ? 'ul' : 'ol'; return `<${tag}>${list(v, `${at}.${key}`, 1).map((t, j) => `<li>${richText(text(t, `${at}.${key}[${j}]`))}</li>`).join('')}</${tag}>`; }
    if (key === 'table') return drawTable(v, `${at}.table`);
    if (key === 'figure') return drawFigure(v, `${at}.figure`);
    if (key === 'photos') return photos(v, `${at}.photos`);
    if (key === 'code') return typeof v === 'string' && v.trim() ? `<pre class="kp-code" tabindex="0"><code>${esc(v.replace(/^\n+|\s+$/g, ''))}</code></pre>` : fail(`${at}.code`, 'must be a text');
    if (key === 'note') return `<aside class="kp-note">${richText(text(v, `${at}.note`))}</aside>`;
    if (key === 'quote') { const by = maybe(b.by, `${at}.by`); return `<blockquote><p>${richText(text(v, `${at}.quote`))}</p>${by ? `<footer>${richText(by)}</footer>` : ''}</blockquote>`; }
    if (key === 'pageBreak') return v === true ? '<div class="kp-break"></div>' : fail(`${at}.pageBreak`, 'must be true');
    return typeof v === 'string' ? v : fail(`${at}.html`, 'must be a string of trusted markup');
  }).join('');
}
