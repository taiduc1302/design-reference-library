/**
 * Print kit: documents that are read on paper or as a PDF. Letter, report and one-pager from JSON.
 *   renderLetter(input), renderReport(input), renderOnePager(input) → HTML string of one <article class="kp">
 *   renderDocument({ kind, ...input }) → the same, chosen by kind
 *   renderStandalone(article, { title, lang, footer, pageNumbers, styles }) → a complete HTML page
 * No DOM needed. scripts/build_document_pdf.py makes the PDF. Original code.
 */
import { blocks, DocumentError, esc, fail, fields, flag, heading, list, maybe, plain, plainText, richText, table, text } from './blocks.mjs';
export { DocumentError, richText };

export const KINDS = Object.freeze(['letter', 'report', 'one-pager']);
export const SIZES = Object.freeze(['A4', 'Letter', 'A3', 'Tabloid']);

const size = (v) => (v === undefined ? 'A4' : SIZES.includes(v) ? v : fail('size', `must be one of ${SIZES.map((s) => `"${s}"`).join(', ')}`));
const article = (kind, input, body) => `<article class="kp kp--${kind}" data-size="${size(input.size)}"${flag(input.landscape, 'landscape') ? ' data-landscape' : ''}>${body}</article>`;
/** A table on a narrow screen scrolls in a box of its own; on paper the box does nothing. */
const body = (value, path, level) => blocks(value, path, level, { drawTable: (t, at) => `<div class="kp-scroll">${table(t, at)}</div>` });
const lines = (v, path) => list(v, path).map((l, i) => `<span>${esc(text(l, `${path}[${i}]`))}</span>`).join('');

/** { from: { name, lines }, to: { name?, lines }, date, subject, greeting, body: blocks, closing, signature: { name, role? }, enclosures?, size? } */
export function renderLetter(input) {
  fields(input, '', ['kind', 'size', 'from', 'to', 'date', 'subject', 'greeting', 'body', 'closing', 'signature', 'enclosures']);
  fields(input.from, 'from', ['name', 'lines']); fields(input.to, 'to', ['name', 'lines']); fields(input.signature, 'signature', ['name', 'role']);
  const toName = maybe(input.to.name, 'to.name'); const role = maybe(input.signature.role, 'signature.role');
  return article('letter', input, `<header class="kp-letterhead"><p class="kp-sender">${esc(text(input.from.name, 'from.name'))}</p><p class="kp-lines">${lines(input.from.lines ?? [], 'from.lines')}</p></header>`
    + `<div class="kp-address"><p class="kp-lines">${toName ? `<strong>${esc(toName)}</strong>` : ''}${lines(input.to.lines, 'to.lines')}</p><p class="kp-date">${esc(text(input.date, 'date'))}</p></div>`
    + `<h1 class="kp-subject">${heading(input.subject, 'subject')}</h1><p>${esc(text(input.greeting, 'greeting'))}</p><div class="kp-body">${body(list(input.body, 'body', 1), 'body', 2)}</div>`
    + `<div class="kp-sign"><p>${esc(text(input.closing, 'closing'))}</p><p class="kp-lines kp-signature"><strong>${esc(text(input.signature.name, 'signature.name'))}</strong>${role ? `<span>${esc(role)}</span>` : ''}</p></div>`
    + `${input.enclosures === undefined ? '' : `<div class="kp-enclosures"><p>Enclosures</p><ul>${list(input.enclosures, 'enclosures', 1).map((e, i) => `<li>${esc(text(e, `enclosures[${i}]`))}</li>`).join('')}</ul></div>`}`);
}

/** Part of the section ids: two reports on one page must not share them, or the contents of one lead into the other. */
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i += 1) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h.toString(36); };

/** { title, subtitle?, meta?: [texts], summary?: blocks, contents?: boolean, numbered?: boolean, sections: [{ title, body: blocks, newPage? }], size?, landscape? } */
export function renderReport(input) {
  fields(input, '', ['kind', 'size', 'landscape', 'title', 'subtitle', 'meta', 'summary', 'contents', 'contentsLabel', 'numbered', 'sections']);
  flag(input.contents, 'contents'); flag(input.numbered, 'numbered');
  const mark = hash(JSON.stringify([input.title, input.sections])); const label = esc(maybe(input.contentsLabel, 'contentsLabel') ?? 'Contents');
  const sections = list(input.sections, 'sections', 1).map((s, i) => {
    fields(s, `sections[${i}]`, ['title', 'body', 'newPage']);
    return { title: text(s.title, `sections[${i}].title`), id: `section-${i + 1}-${mark}`, no: input.numbered ? `${i + 1}` : '', html: body(s.body, `sections[${i}].body`, 3), newPage: flag(s.newPage, `sections[${i}].newPage`) };
  });
  const no = (s) => (s.no ? `<span class="kp-no">${s.no}</span> ` : '');
  const subtitle = maybe(input.subtitle, 'subtitle');
  return article('report', input, `<header class="kp-title"><h1>${heading(input.title, 'title')}</h1>${subtitle ? `<p class="kp-subtitle">${richText(subtitle)}</p>` : ''}${input.meta === undefined ? '' : `<p class="kp-meta">${lines(input.meta, 'meta')}</p>`}</header>`
    + `${input.summary === undefined ? '' : `<section class="kp-summary">${body(input.summary, 'summary', 3)}</section>`}`
    + `${input.contents ? `<nav class="kp-contents" aria-label="${label}"><p class="kp-contents__title">${label}</p><ol role="list">${sections.map((s) => `<li><a href="#${s.id}">${no(s)}${richText(s.title).replace(/<\/?a\b[^>]*>/g, '')}</a></li>`).join('')}</ol></nav>` : ''}`
    + sections.map((s) => `<section id="${s.id}"${s.newPage ? ' class="kp-newpage"' : ''}><h2>${no(s)}${heading(s.title)}</h2>${s.html}</section>`).join(''));
}

/** { title, lead?, figures?: [{ label, value, note? }], columns: [{ title, body: blocks }], footer?, size?, landscape? }. Made for one page: check that it is one. */
export function renderOnePager(input) {
  fields(input, '', ['kind', 'size', 'landscape', 'title', 'lead', 'figures', 'columns', 'footer']);
  const lead = maybe(input.lead, 'lead'); const footer = maybe(input.footer, 'footer');
  const figures = input.figures === undefined ? '' : `<dl class="kp-figures">${list(input.figures, 'figures', 1).map((f, i) => { fields(f, `figures[${i}]`, ['label', 'value', 'note']); const note = maybe(f.note, `figures[${i}].note`); return `<div><dt>${esc(text(f.label, `figures[${i}].label`))}</dt><dd>${esc(text(f.value, `figures[${i}].value`))}</dd>${note ? `<dd class="kp-figures__note">${esc(note)}</dd>` : ''}</div>`; }).join('')}</dl>`;
  return article('one-pager', input, `<header class="kp-title"><h1>${heading(input.title, 'title')}</h1>${lead ? `<p class="kp-subtitle">${richText(lead)}</p>` : ''}</header>${figures}`
    + `<div class="kp-columns">${list(input.columns, 'columns', 1).map((c, i) => { fields(c, `columns[${i}]`, ['title', 'body']); return `<section><h2>${heading(c.title, `columns[${i}].title`)}</h2>${body(c.body, `columns[${i}].body`, 3)}</section>`; }).join('')}</div>${footer ? `<footer class="kp-foot">${richText(footer)}</footer>` : ''}`);
}

export function renderDocument(input) {
  if (!plain(input) || !KINDS.includes(input.kind)) fail('kind', `must be one of ${KINDS.map((k) => `"${k}"`).join(', ')}`);
  return { letter: renderLetter, report: renderReport, 'one-pager': renderOnePager }[input.kind](input);
}

const cssText = (s) => `"${s.replace(/[\\"<]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `).replace(/[\r\n\f]+/g, ' ')}"`;

/**
 * Complete HTML page around one article. `styles` is a list of stylesheet addresses, or { css } for text put into the page.
 * `footer` stands at the bottom left of every printed page, the page number at the right (`pageNumbers: false` leaves it out).
 */
export function renderStandalone(html, options) {
  const { title, lang = 'en', footer, pageNumbers = true, styles = [] } = fields(options ?? {}, 'options', ['title', 'lang', 'footer', 'pageNumbers', 'styles']);
  text(title, 'options.title'); flag(pageNumbers, 'options.pageNumbers');
  if (typeof html !== 'string' || !html.startsWith('<article class="kp ')) fail('html', 'must come from renderLetter, renderReport or renderOnePager');
  if (typeof lang !== 'string' || !/^[A-Za-z]{2,3}(-[A-Za-z0-9]+)*$/.test(lang)) fail('options.lang', 'must be a language tag like "en"');
  const sheet = list(styles, 'options.styles').map((s, i) => (typeof s === 'string' ? `<link rel="stylesheet" href="${esc(s)}">` : typeof s?.css === 'string' ? `<style>${s.css.replace(/<\/(style)/gi, '<\\/$1')}</style>` : fail(`options.styles[${i}]`, 'must be an address or { css }'))).join('\n');
  const foot = `{ @bottom-left { content: ${footer === undefined ? '""' : cssText(text(footer, 'options.footer'))}; } @bottom-right { content: ${pageNumbers ? 'counter(page) " / " counter(pages)' : '""'}; } }`;
  const pages = `<style>${SIZES.flatMap((s) => [s, `${s}-wide`]).map((s) => `@page kp-${s.toLowerCase()} ${foot}`).join(' ')}</style>`;
  return `<!DOCTYPE html>\n<html lang="${lang}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(plainText(title))}</title>\n${sheet}\n${pages}\n</head>\n<body class="kp-desk">\n${html}\n</body>\n</html>\n`;
}

export { EXAMPLE_LETTER, EXAMPLE_REPORT, EXAMPLE_ONE_PAGER } from './examples.mjs';
