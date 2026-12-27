/** The workbench without a page: which examples an item has, how each is called, and the code to copy. */

export const WIDTHS = Object.freeze([['full', 'Full'], ['1440', '1440'], ['768', '768'], ['390', '390'], ['320', '320']]);
const FIXTURE = /^([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*|\[\d+\])*)$/;
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The value at "NAME.key[0]" in the exports of a fixture module. */
export function valueAt(fixtures, path) {
  const m = FIXTURE.exec(path ?? ''); if (!m) throw new Error(`not a fixture path: ${path}`);
  let v = fixtures !== null && typeof fixtures === 'object' && Object.hasOwn(fixtures, m[1]) ? fixtures[m[1]] : undefined;
  for (const [, key, index] of m[2].matchAll(/\.([A-Za-z_$][\w$]*)|\[(\d+)\]/g)) { const k = key ?? Number(index); if (v === null || typeof v !== 'object' || !Object.hasOwn(v, k)) throw new Error(`no fixture at ${path}`); v = v[k]; }
  if (v === undefined) throw new Error(`no fixture at ${path}`);
  return v;
}

/** "EXAMPLE_ONE_PAGER" and "firstYear" → "one pager", "first year". */
export const wordsOf = (name) => name.replace(/^(EXAMPLE|BASE)_/, '').replace(/([a-z\d])([A-Z])/g, '$1 $2').replaceAll('_', ' ').toLowerCase();
const alike = (a, b) => { if (!plain(a) || !plain(b)) return typeof a === typeof b && Array.isArray(a) === Array.isArray(b); const [p, q] = [Object.keys(a), Object.keys(b)]; return p.filter((k) => Object.hasOwn(b, k)).length * 2 >= Math.max(p.length, q.length); };
const pair = (v) => plain(v) && Object.hasOwn(v, 'data') && Object.keys(v).every((k) => ['data', 'options'].includes(k));

/**
 * The examples of one index item: [{ id, label, render, mount, before, input, options }].
 * A call is fn([host,] ...before, input[, options]); `before` holds fixed arguments that stand in front of the input.
 * With `mod`, the item's module, an example that its function refuses or draws as nothing is left out: some fixtures exist to show that.
 */
export function examplesOf(item, fixtures, mod) {
  const p = item.primary; if (!p?.render || !p.fixture) return [];
  const args = p.mount_args ?? p.render_args ?? ['input']; const at = args.indexOf('input'); const values = (list) => list.map((a) => a.value);
  const main = { render: p.render, mount: p.mount ?? null, before: p.mount ? values(args.slice(0, at)) : [], options: values(args.slice(at + 1))[0] };
  const first = valueAt(fixtures, p.fixture); const root = FIXTURE.exec(p.fixture)[1]; const out = [{ id: 'default', label: 'Default', ...main, input: first }];
  const add = (id, label, more) => { if (!out.some((e) => e.id === id || e.input === more.input)) out.push({ id, label: label[0].toUpperCase() + label.slice(1), ...more }); };
  for (const [name, value] of Object.entries(fixtures)) {
    if (name.startsWith('EXAMPLE_') && name !== p.fixture) {
      // A kit: EXAMPLE_STAT_CARD belongs to renderStatCard when there is one, otherwise to the kit's main function.
      const camel = name.slice(8).toLowerCase().replace(/(^|_)([a-z\d])/g, (_, __, c) => c.toUpperCase()); const stem = [camel, `${camel}Chart`].find((s) => item.exports.render.includes(`render${s}`)); const known = stem && !(plain(value) && 'kind' in value && plain(first) && 'kind' in first);
      const call = known ? { render: `render${stem}`, mount: item.exports.mount.includes(`mount${stem}`) ? `mount${stem}` : null, before: [], options: undefined } : { ...main };
      if (name === root) continue;
      add(name.slice(8).toLowerCase().replaceAll('_', '-'), wordsOf(name), { ...call, input: pair(value) ? value.data : value, options: pair(value) ? value.options : call.options });
    } else if (name === root && Array.isArray(value)) value.forEach((v, i) => add(`${i + 1}`, `${wordsOf(name)} ${i + 1}`, { ...main, input: v }));
    // The states of the main function. Where the default is itself one of a group of states, only that group is meant.
    else if (/_?(STATES|INPUTS)$/.test(name) && plain(value) && (name === root || !/STATES$/.test(root))) for (const [k, v] of Object.entries(value)) if (alike(first, v)) add(k, wordsOf(k), { ...main, input: v });
  }
  return mod ? out.filter((e, i) => { if (!i) return true; try { const html = mod[e.render](e.input, e.options); return typeof html === 'string' && html !== ''; } catch { return false; } }) : out;
}

/** Text for the editor, or null when the input is too long to edit in a page or does not survive JSON. */
export function editable(value, limit = 60000) {
  if (value === undefined) return '';
  let s; try { s = JSON.stringify(value, null, 2); } catch { return null; } if (s === undefined || s.length > limit) return null;
  const same = (a, b) => (Object.is(a, b) ? true : Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i])) : plain(a) && plain(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k])));
  return same(value, JSON.parse(s)) ? s : null;
}

/** JSON from an editor. Throws an Error with a sentence for the reader. */
export function readJson(source, what) {
  if (!source?.trim()) return undefined;
  try { return JSON.parse(source); } catch (e) { throw new Error(`${what} is not valid JSON: ${e.message}`); }
}

/** The options from their editor: an object or nothing. */
export function readOptions(source) {
  const v = readJson(source, 'Options'); if (v !== undefined && !plain(v)) throw new Error('Options must be an object in braces, for example { "theme": "dark" }'); return v;
}

/** What a component says about wrong input. An accident inside it becomes a sentence, with the browser's words in brackets. */
export function sentenceOf(error) {
  const text = String(error?.message ?? error); const accident = /^(Cannot (read|destructure|convert|set|use|mix)|can't (access|convert)|Invalid (array length|time value))|is not (a function|iterable|an object)|(is|of) (undefined|null)$/;
  return accident.test(text) ? `The component cannot read this data: a part is missing or of another kind than in the example (${text}).` : text;
}

/** The box that an item expects around it, as on the example pages of the export. `position`: a part laid over a page stays in the box in the drawn HTML too, where no script gives the box a position. */
export function boxOf(item) {
  const s = item.reference_size; const kind = item.primary?.host; if (kind === 'inline') return 'display:inline-block;vertical-align:middle'; if (!s) return '';
  return { box: `width:${s.width}px;max-width:100%;height:${s.height}px;overflow:hidden`, aspect: `position:relative;width:min(100%,${s.width}px);aspect-ratio:${s.width}/${s.height}`, width: `width:min(100%,${s.width}px)` }[kind] ?? '';
}

// "__proto__": as a plain key would set the prototype. At the start of a line it is a key: a text has no line breaks here.
const literal = (v) => JSON.stringify(v, null, 2).replace(/^( *)("__proto__"):/gm, '$1[$2]:').replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');

/** The way from a page to the library's folder, ready for an address: 'vendor/lib' → './vendor/lib/'. */
export function baseOf(text) {
  const t = encodeURI(text.trim().replaceAll('\\', '/')).replaceAll('%25', '%').replace(/['&?#]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return `${/^(\.{0,2}\/|https?:\/\/)/.test(t) ? '' : './'}${t}${!t || t.endsWith('/') ? '' : '/'}`;
}
export const FOLDER = './design-reference-library/';
const links = (item, base) => item.css.map((c) => `<link rel="stylesheet" href="${base}${c}">`); const styled = (item) => (boxOf(item) ? ` style="${boxOf(item)}"` : '');

// What a drawing with this theme needs around it; workbench-frame.html gives it the same.
const NIGHT = 'body { background: #1A2029; color: #E8ECF2; }'; const GROUND = { dark: `a dark ground, for example ${NIGHT}`, auto: `a ground that is dark when the system is, for example @media (prefers-color-scheme: dark) { ${NIGHT} }` };

/** A page part to copy: stylesheets, host and module script. `base` is the way from the page to the library. The name of the host comes from the content, so that two parts of one kit can stand on one page. `unread`: the options that the drawing did not ask for. */
export function snippetOf(item, example, { input, options, unread = [] } = example, base = FOLDER) {
  const call = example.mount ?? example.render; const args = [...example.before.map(literal), 'input', ...(options === undefined ? [] : ['options'])]; const data = [`const input = ${literal(input)};`, ...(options === undefined ? [] : [`const options = ${literal(options)};`])];
  let h = 0x811c9dc5; for (const c of `${call}(${args})${data}`) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; const id = `${item.id}-${h.toString(36)}`;
  return [
    ...(Object.hasOwn(GROUND, options?.theme) && !unread.includes('theme') ? [`<!-- theme "${options.theme}": the page around it needs ${GROUND[options.theme]} -->`] : []), ...links(item, base), `<div id="${id}"${styled(item)}></div>`, '<script type="module">', `import { ${call} } from '${base}${item.entrypoint}';`, ...data,
    `const host = document.querySelector('#${id}');`, example.mount ? `${call}(${['host', ...args].join(', ')});` : `host.innerHTML = ${call}(${args.join(', ')});`, '</script>', '',
  ].join('\n');
}

/** The drawn picture as a page part: stylesheets and markup, no script. */
export const stillOf = (item, html, base = FOLDER) => [...links(item, base), `<div${styled(item)}>${html}</div>`, ''].join('\n');

/** The export into a project, or the command that the item itself is. */
export const commandOf = (item) => (item.exportable === false ? item.command : `python scripts/export_component.py --id ${item.id} --out <your project>`);

/** Items that match every word of the query, in catalogue order. */
export function findItems(items, query = '', kind = '') {
  const words = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => (!kind || i.kind === kind) && words.every((w) => [i.id, i.title, i.use_for, ...(i.tags ?? [])].join(' ').toLowerCase().includes(w)));
}

/** The files an item asks for, checked: only paths inside the library's components. */
export function filesOf(item) {
  const files = { entry: item.entrypoint, css: item.css ?? [], fixtures: item.primary?.fixture_module };
  for (const f of [files.entry, ...files.css, ...(files.fixtures ? [files.fixtures] : [])]) if (typeof f !== 'string' || (!/^components\/[\w./-]+$/.test(f) || f.split('/').some((p) => ['', '.', '..'].includes(p)))) throw new Error(`not a library file: ${f}`);
  return files;
}

/** An item that the preview can draw. The others are styles, tokens, helpers and commands. */
export const drawable = (item) => Boolean(item.primary?.render && item.primary.fixture);

const OWN_PAGES = { 'kit-charts': ['gallery'], 'kit-dashboard': ['items', 'ferry-dashboard'], 'kit-deck': ['deck'], 'kit-diagram': ['gallery'], 'kit-forms': ['form'], 'kit-icons': ['gallery'], 'kit-map': ['map'], 'kit-motion': ['motion'], 'kit-site': ['site'], 'kit-overlays': ['overlays'], 'kit-print': ['documents'], 'kit-schedule': ['schedule'], 'kit-skeleton': ['skeleton'], 'kit-tour': ['tour'], 'kit-type': ['specimen'] };

/** The files to read about an item: [[path, name]], each file once. */
export function linksOf(item) {
  const folder = item.entrypoint?.slice(0, item.entrypoint.lastIndexOf('/')); const pages = (OWN_PAGES[item.id] ?? []).map((n, i) => [`${folder}/examples/${n}.html`, i ? `Another page: ${n.replaceAll('-', ' ')}` : 'Its own page']);
  const all = [[item.usage_doc, 'How to use it'], [item.kind === 'kit' && `${folder}/README.md`, 'Read me'], [item.input_schema, 'Fields of the data'], [item.demo, 'Its own page'], ...pages, [item.design_doc, 'The look in words'], [item.source_doc, 'Source and differences'], [item.script, 'The file']];
  return all.filter(([f], i) => f && all.findIndex(([g]) => g === f) === i);
}

/** Functions of the item that put something on a page and that no example here draws. */
export function notDrawn(item, examples) {
  const drawn = new Set(examples.flatMap((e) => [e.render, e.mount])); const { render, mount, function: rest } = item.exports; const twin = (n) => n.replace(/^mount/, 'render');
  return [...render, ...mount.filter((n) => !render.includes(twin(n))), ...rest.filter((n) => /^(attach|open|create|start|show|reveal|move)[A-Z]?/.test(n))].filter((n) => !/^(render|mount)$/.test(n) && !drawn.has(n));
}
