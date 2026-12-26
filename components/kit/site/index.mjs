/**
 * Site kit: a public page from plain JSON, for a product, a service, a project or a person.
 *   renderSite(site) → HTML string of the page's header, main part and footer
 *   renderSiteFile(site, { styles }) → a whole HTML file with title, description and preview data for links
 *   enlargePictures(host) → optional, in the browser: pictures with `enlarge` open in a dialog
 * No script: the page works without one. Texts take **bold** and [words](https://…). Original code.
 */
import { DocumentError, blocks, esc, fail, fields, list, maybe, plain, richText, table, text } from '../print/blocks.mjs';

export { DocumentError as SiteError };
export { EXAMPLE_ARTICLE, EXAMPLE_FERRY } from './examples.mjs';
export { enlargePictures } from './enlarge.mjs';
export const SECTION_TYPES = Object.freeze(['text', 'figures', 'rows', 'list', 'steps', 'quote', 'pictures', 'compare', 'questions', 'contents', 'notes', 'place', 'call']);
export const LIMITS = Object.freeze({ sections: 20, nav: 7, columns: 6 });
export const LABELS = Object.freeze({ skip: 'To the content', nav: 'Main', footer: 'Footer', yes: 'Yes', no: 'No', best: 'best', pick: 'Our choice', contents: 'Contents', notes: 'Notes', note: 'Note', back: 'Back to the text', table: 'Table' });
const TONES = ['plain', 'tint', 'strong']; const RATIOS = ['1/1', '4/3', '3/2', '16/9', '3/4', '2/3'];
const NO_HEADING = ['quote', 'figures', 'place', 'pictures', 'contents', 'notes'];

/** An address a page may hold: https, http, mailto, tel, a path or a place on this page. */
export function address(v, path) {
  const ok = typeof v === 'string' && !/[\s\\\u0000-\u001f]/.test(v) && !/^\/\//.test(v) && (/^(https?:\/\/[^/]|mailto:[^/]|tel:[+\d])/i.test(v) || /^[#/.?\w%]/.test(v) && !/^[a-z][a-z\d+.-]*:/i.test(v));
  return ok ? v : fail(path, 'must be an https, mailto or tel address, a path, or "#id" of a section');
}
const size = (v, path) => { for (const k of ['width', 'height']) if (!(Number.isInteger(v[k]) && v[k] > 0)) fail(`${path}.${k}`, 'must be the size in pixels, so that the page keeps its place while it loads'); return ` width="${v.width}" height="${v.height}"`; };
const picture = (v, path, { eager = false, enlarge = false } = {}) => {
  fields(v, path, ['src', 'alt', 'width', 'height', 'caption', 'href']); const data = /^data:image\/(png|jpeg|webp|avif|gif|svg\+xml)[;,]/.test(v.src ?? ''); if (!data) address(v.src, `${path}.src`); if (typeof v.alt !== 'string') fail(`${path}.alt`, 'must say what the picture shows ("" for decoration)');
  const img = `<img src="${esc(v.src)}" alt="${esc(v.alt)}"${size(v, path)}${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`; const caption = maybe(v.caption, `${path}.caption`); const to = v.href === undefined ? enlarge && !data ? v.src : undefined : address(v.href, `${path}.href`);
  if (to !== undefined && !v.alt.trim()) fail(`${path}.alt`, 'must say what the picture shows: it is the name of the link'); return `<figure>${to === undefined ? img : `<a href="${esc(to)}"${v.href === undefined ? ' class="ku-enlarge"' : ''}>${img}</a>`}${caption ? `<figcaption>${richText(caption)}</figcaption>` : ''}</figure>`;
};
const film = (v, path) => {
  fields(v, path, ['video', 'title', 'poster', 'captions', 'width', 'height', 'caption']); const caption = maybe(v.caption, `${path}.caption`); const part = (k) => (v[k] === undefined ? undefined : esc(address(v[k], `${path}.${k}`)));
  return `<figure><video controls playsinline preload="${v.poster === undefined ? 'metadata' : 'none'}" src="${part('video')}"${v.poster === undefined ? '' : ` poster="${part('poster')}"`}${size(v, path)} aria-label="${esc(text(v.title, `${path}.title`))}">${v.captions === undefined ? '' : `<track kind="captions" src="${part('captions')}" default>`}</video>${caption ? `<figcaption>${richText(caption)}</figcaption>` : ''}</figure>`;
};
const link = (v, path, cls = '') => { fields(v, path, ['label', 'href']); return `<a href="${esc(address(v.href, `${path}.href`))}"${cls ? ` class="${cls}"` : ''}>${esc(text(v.label, `${path}.label`))}</a>`; };
const actions = (v, path) => (v === undefined ? '' : `<p class="ku-actions">${list(v, path, 1).map((a, i) => link(a, `${path}[${i}]`, i ? 'ku-second' : 'ku-first')).join('')}</p>`);
const paragraphs = (v, path) => (v === undefined ? '' : (Array.isArray(v) ? list(v, path, 1) : [v]).map((t, i) => `<p>${richText(text(t, Array.isArray(v) ? `${path}[${i}]` : path))}</p>`).join(''));

const TEXT = ['heading', 'list', 'steps', 'table', 'figure', 'note', 'quote', 'code'];
const scroll = (o, name, html) => `<div class="ku-table" role="region" tabindex="0" aria-label="${esc(name)}">${html}</div>`;
const BODY = {
  // The blocks of the print kit, without raw markup: what a page says is text.
  text: [['body'], (s, at, o) => `<div class="ku-prose">${Array.isArray(s.body) ? blocks(list(s.body, `${at}.body`, 1), `${at}.body`, 3, { only: TEXT, drawFigure: picture, drawTable: (t, p) => scroll(o, t?.caption ?? o.labels.table, table(t, p)) }) : `<p>${richText(text(s.body, `${at}.body`))}</p>`}</div>`],
  // One figure needs its words beside it: a value alone says nothing.
  figures: [['items'], (s, at) => `<dl class="ku-figures">${list(s.items, `${at}.items`, 1).map((f, i) => { const p = `${at}.items[${i}]`; fields(f, p, ['value', 'label', 'note']); const note = maybe(f.note, `${p}.note`); return `<div><dt>${esc(text(f.label, `${p}.label`))}</dt><dd><strong>${esc(text(f.value, `${p}.value`))}</strong>${note ? `<span>${richText(note)}</span>` : ''}</dd></div>`; }).join('')}</dl>`],
  rows: [['items'], (s, at) => `<div class="ku-rows">${list(s.items, `${at}.items`, 1).map((r, i) => { const p = `${at}.items[${i}]`; fields(r, p, ['title', 'text', 'picture', 'link']); return `<div class="ku-row">${picture(r.picture, `${p}.picture`)}<div class="ku-prose"><h3>${esc(text(r.title, `${p}.title`))}</h3>${paragraphs(r.text, `${p}.text`)}${r.link === undefined ? '' : `<p>${link(r.link, `${p}.link`)}</p>`}</div></div>`; }).join('')}</div>`],
  list: [['items'], (s, at) => `<ul class="ku-list">${list(s.items, `${at}.items`, 1).map((r, i) => { const p = `${at}.items[${i}]`; fields(r, p, ['title', 'text', 'link']); return `<li><h3>${esc(text(r.title, `${p}.title`))}</h3>${paragraphs(r.text, `${p}.text`)}${r.link === undefined ? '' : `<p>${link(r.link, `${p}.link`)}</p>`}</li>`; }).join('')}</ul>`],
  steps: [['items'], (s, at) => `<ol class="ku-steps">${list(s.items, `${at}.items`, 2).map((r, i) => { const p = `${at}.items[${i}]`; fields(r, p, ['title', 'text']); return `<li><h3>${esc(text(r.title, `${p}.title`))}</h3>${paragraphs(r.text, `${p}.text`)}</li>`; }).join('')}</ol>`],
  quote: [['quote', 'by'], (s, at) => `<blockquote class="ku-quote"><p>${richText(text(s.quote, `${at}.quote`))}</p><footer>${richText(text(s.by, `${at}.by`))}</footer></blockquote>`],
  pictures: [['items', 'ratio', 'enlarge'], (s, at) => {
    if (s.ratio !== undefined && !RATIOS.includes(s.ratio)) fail(`${at}.ratio`, `must be one of ${RATIOS.join(', ')}`); if (s.enlarge !== undefined && typeof s.enlarge !== 'boolean') fail(`${at}.enlarge`, 'must be true or false');
    return `<div class="ku-pictures"${s.ratio ? ` style="--ku-ratio:${s.ratio}"` : ''}>${list(s.items, `${at}.items`, 1).map((v, i) => (plain(v) && v.video !== undefined ? film(v, `${at}.items[${i}]`) : picture(v, `${at}.items[${i}]`, { enlarge: s.enlarge }))).join('')}</div>`;
  }],
  compare: [['columns', 'rows', 'pick'], (s, at, o) => {
    const columns = list(s.columns, `${at}.columns`, 2).map((c, i) => text(c, `${at}.columns[${i}]`)); if (columns.length > LIMITS.columns) fail(`${at}.columns`, `has ${columns.length} entries; the limit is ${LIMITS.columns}`); const pick = s.pick === undefined ? -1 : columns.indexOf(s.pick); if (s.pick !== undefined && pick < 0) fail(`${at}.pick`, 'must be one of the columns');
    const words = (v, p) => (v === true ? `<span class="ku-yes">${esc(o.labels.yes)}</span>` : v === false ? `<span class="ku-no">${esc(o.labels.no)}</span>` : richText(text(v, p)));
    const cell = (v, p) => { if (!plain(v)) return `<td>${words(v, p)}</td>`; fields(v, p, ['value', 'best']); if (v.best !== undefined && typeof v.best !== 'boolean') fail(`${p}.best`, 'must be true or false'); return v.best ? `<td><strong>${words(v.value, `${p}.value`)}</strong> <span class="ku-tag">${esc(o.labels.best)}</span></td>` : `<td>${words(v.value, `${p}.value`)}</td>`; };
    return scroll(o, s.title, `<table class="ku-compare" style="--ku-columns:${columns.length}"><thead><tr><td></td>${columns.map((c, i) => `<th scope="col">${esc(c)}${i === pick ? ` <span class="ku-tag">${esc(o.labels.pick)}</span>` : ''}</th>`).join('')}</tr></thead><tbody>${list(s.rows, `${at}.rows`, 1).map((r, i) => { const p = `${at}.rows[${i}]`; if (list(r, p).length !== columns.length + 1) fail(p, `has ${r.length} cells; the name of the row and ${columns.length} columns make ${columns.length + 1}`); return `<tr><th scope="row">${richText(text(r[0], `${p}[0]`))}</th>${r.slice(1).map((v, j) => cell(v, `${p}[${j + 1}]`)).join('')}</tr>`; }).join('')}</tbody></table>`);
  }],
  questions: [['items'], (s, at) => `<div class="ku-questions">${list(s.items, `${at}.items`, 1).map((q, i) => { const p = `${at}.items[${i}]`; fields(q, p, ['question', 'answer']); return `<details><summary>${esc(text(q.question, `${p}.question`))}</summary><div class="ku-prose">${paragraphs(q.answer ?? fail(`${p}.answer`, 'must be a text or a list of texts'), `${p}.answer`)}</div></details>`; }).join('')}</div>`],
  contents: [[], (s, at, o) => `<nav class="ku-contents" aria-label="${esc(s.title ?? o.labels.contents)}">${s.title === undefined ? `<h2>${esc(o.labels.contents)}</h2>` : ''}<ol>${o.parts.map((p) => `<li><a href="#${p.id}">${esc(p.title)}</a></li>`).join('')}</ol></nav>`],
  notes: [['items'], (s, at, o) => `${s.title === undefined ? `<h2 class="ku-small">${esc(o.labels.notes)}</h2>` : ''}<ol class="ku-notes">${list(s.items, `${at}.items`, 1).map((t, i) => `<li id="note-${i + 1}">${richText(text(t, `${at}.items[${i}]`))}<!--back ${i + 1}--></li>`).join('')}</ol>`],
  // An empty place with an id, for a chart, a map or a form that a script of the page puts there.
  place: [['place'], (s, at) => { if (typeof s.place !== 'string' || !/^[A-Za-z][\w-]*$/.test(s.place)) fail(`${at}.place`, 'must be an id: a letter, then letters, digits, - and _'); return `<div class="ku-place" id="${s.place}"></div>`; }],
  call: [['actions'], (s, at) => actions(s.actions ?? fail(`${at}.actions`, 'must be a list with at least 1'), `${at}.actions`)],
};

function section(s, i, o) {
  const at = `sections[${i}]`; if (!s || !SECTION_TYPES.includes(s.type)) fail(`${at}.type`, `must be one of ${SECTION_TYPES.join(', ')}`); const [own, body] = BODY[s.type]; fields(s, at, ['type', 'id', 'title', 'text', 'tone', ...own]);
  if (s.id !== undefined && !/^[A-Za-z][\w-]*$/.test(s.id)) fail(`${at}.id`, 'must be a letter, then letters, digits, - and _'); const tone = s.tone ?? 'plain'; if (!TONES.includes(tone)) fail(`${at}.tone`, `must be one of ${TONES.join(', ')}`);
  // Headings of the parts stand under the section's own; without one the outline would skip a level.
  const title = NO_HEADING.includes(s.type) ? maybe(s.title, `${at}.title`) : text(s.title, `${at}.title`); const lead = paragraphs(s.text, `${at}.text`);
  return `<section class="ku-section ku-${s.type}-section" data-tone="${tone}"${o.ids[i] ? ` id="${o.ids[i]}"` : ''}><div class="ku-in">${title || lead ? `<div class="ku-lead">${title ? `<h2>${esc(title)}</h2>` : ''}${lead}</div>` : ''}${body(s, at, o)}</div></section>`;
}

function read(site) {
  fields(site, '', ['name', 'home', 'logo', 'nav', 'hero', 'sections', 'footer', 'theme', 'labels', 'lang', 'title', 'description', 'address', 'preview']); const theme = site.theme ?? 'light'; if (!['light', 'dark', 'auto'].includes(theme)) fail('theme', 'must be "light", "dark" or "auto"');
  const labels = { ...LABELS }; for (const [k, v] of Object.entries(site.labels ?? {})) { if (!Object.hasOwn(LABELS, k)) fail(`labels.${k}`, 'is not a label'); labels[k] = text(v, `labels.${k}`); }
  const nav = list(site.nav ?? [], 'nav'); if (nav.length > LIMITS.nav) fail('nav', `has ${nav.length} links; the limit is ${LIMITS.nav}`); const sections = list(site.sections, 'sections', 1); if (sections.length > LIMITS.sections) fail('sections', `has ${sections.length} entries; the limit is ${LIMITS.sections}`);
  for (const one of ['contents', 'notes']) if (sections.filter((s) => s?.type === one).length > 1) fail('sections', `can hold one section of the type "${one}"`);
  // With a list of contents every section that has a title gets an address.
  const own = sections.map((s, i) => s?.id ?? (s?.title && s.type !== 'contents' && sections.some((x) => x?.type === 'contents') ? `part-${i + 1}` : undefined)); const notes = sections.find((s) => s?.type === 'notes')?.items ?? [];
  const ids = [...own, ...sections.map((s) => s?.place), ...(Array.isArray(notes) ? notes.map((_, i) => `note-${i + 1}`) : [])].filter(Boolean); const twice = ids.find((id, i) => ids.indexOf(id) !== i || id === 'content'); if (twice) fail('sections', `use the id "${twice}" twice`);
  return { site, theme, labels, nav, sections, ids, own, notes };
}

export function renderSite(input) {
  const { site, theme, labels, nav, sections, ids, own, notes } = read(input); const o = { labels, ids: own, parts: sections.map((s, i) => ({ id: own[i], title: s?.title })).filter((p, i) => p.id && p.title && sections[i].type !== 'contents') }; const name = text(site.name, 'name'); const h = fields(site.hero, 'hero', ['title', 'text', 'meta', 'actions', 'picture', 'wide']); const meta = maybe(h.meta, 'hero.meta'); if (h.wide !== undefined && typeof h.wide !== 'boolean') fail('hero.wide', 'must be true or false'); if (h.wide && !h.picture) fail('hero.wide', 'needs a picture');
  const f = fields(site.footer ?? {}, 'footer', ['text', 'links']); if (site.logo?.caption !== undefined) fail('logo.caption', 'is not for a logo'); const logo = site.logo === undefined ? '' : picture(site.logo, 'logo', { eager: true }).replace(/^<figure>|<\/figure>$/g, '');
  const html = `<div class="ku" data-theme="${theme}"><a class="ku-skip" href="#content">${esc(labels.skip)}</a><header class="ku-top"><div class="ku-in"><a class="ku-name" href="${esc(address(site.home ?? '/', 'home'))}">${logo}<span>${esc(name)}</span></a>${nav.length ? `<nav aria-label="${esc(labels.nav)}"><ul>${nav.map((a, i) => `<li>${link(a, `nav[${i}]`)}</li>`).join('')}</ul></nav>` : ''}</div></header><main id="content" tabindex="-1"><div class="ku-hero${h.picture ? h.wide ? ' ku-wide' : ' ku-beside' : ''}"><div class="ku-in"><div class="ku-say"><h1>${esc(text(h.title, 'hero.title'))}</h1>${paragraphs(h.text, 'hero.text')}${meta ? `<p class="ku-meta">${richText(meta)}</p>` : ''}${actions(h.actions, 'hero.actions')}</div>${h.picture ? picture(h.picture, 'hero.picture', { eager: true }) : ''}</div></div>${sections.map((s, i) => section(s, i, o)).join('')}</main><footer class="ku-foot"><div class="ku-in">${paragraphs(f.text, 'footer.text')}${f.links === undefined ? '' : `<nav aria-label="${esc(labels.footer)}"><ul>${list(f.links, 'footer.links', 1).map((a, i) => `<li>${link(a, `footer.links[${i}]`)}</li>`).join('')}</ul></nav>`}</div></footer></div>`;
  // A link to a place on this page that is not there is a dead end nobody notices.
  for (const [, to] of html.matchAll(/ href="#([^"]*)"/g)) if (to !== 'content' && !ids.includes(to)) fail(`"#${to}"`, `leads nowhere; the sections have ${ids.length ? ids.map((x) => `"${x}"`).join(', ') : 'no ids'}`);
  // [^2] in a text becomes a link to the second note, and the note leads back to its first place.
  const used = new Set(); const linked = html.replace(/<pre[\s\S]*?<\/pre>|<[^>]*>|\[\^(\d{1,2})\]/g, (all, n) => { if (n === undefined) return all; if (!(+n >= 1 && +n <= notes.length)) fail(`"${all}"`, `has no note; the section of the type "notes" has ${notes.length}`); const first = !used.has(+n); used.add(+n); return `<sup><a${first ? ` id="note-${+n}-from"` : ''} href="#note-${+n}" aria-label="${esc(labels.note)} ${+n}">${+n}</a></sup>`; });
  return linked.replace(/<!--back (\d+)-->/g, (_, n) => (used.has(+n) ? ` <a href="#note-${n}-from" aria-label="${esc(labels.back)}">↩</a>` : ''));
}

/** A whole file. `styles` are stylesheet addresses, `scripts` module addresses; `lang` stands in the site. */
export function renderSiteFile(site, { styles = [], scripts = [], css = '' } = {}) {
  const body = renderSite(site); const lang = site.lang ?? 'en'; if (!/^[a-z]{2,3}(-[A-Za-z\d]+)*$/.test(lang)) fail('lang', 'must be a language like "en" or "fr-CA"'); const title = text(site.title ?? `${site.name}: ${site.hero.title}`, 'title'); const description = text(site.description, 'description'); if (/<\/style/i.test(css)) fail('options.css', 'must not end the style element');
  const page = site.address === undefined ? null : address(site.address, 'address'); const preview = site.preview === undefined ? null : address(site.preview, 'preview'); for (const [k, v] of Object.entries({ address: page, preview })) if (v && !/^https:\/\//.test(v)) fail(k, 'must be an https address: programs that show a link need the whole of it');
  const meta = [['og:title', title], ['og:description', description], ['og:type', 'website'], ...(page ? [['og:url', page]] : []), ...(preview ? [['og:image', preview]] : [])].map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n');
  return `<!DOCTYPE html>\n<html lang="${lang}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(title)}</title>\n<meta name="description" content="${esc(description)}">\n${meta}${page ? `\n<link rel="canonical" href="${esc(page)}">` : ''}\n${list(styles, 'options.styles').map((s, i) => `<link rel="stylesheet" href="${esc(address(s, `options.styles[${i}]`))}">`).join('\n')}\n<style>body{margin:0}${css}</style>\n</head>\n<body>\n${body}\n${list(scripts, 'options.scripts').map((s, i) => `<script type="module" src="${esc(address(s, `options.scripts[${i}]`))}"></script>\n`).join('')}</body>\n</html>\n`;
}
