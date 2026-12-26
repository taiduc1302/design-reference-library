/** The workbench without a page: which examples an item has, how each is called, and the code to copy. */

export const WIDTHS = Object.freeze([['full', 'Full'], ['1440', '1440'], ['768', '768'], ['390', '390'], ['320', '320']]);
const FIXTURE = /^([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*|\[\d+\])*)$/;
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The value at "NAME.key[0]" in the exports of a fixture module. */
export function valueAt(fixtures, path) {
  const m = FIXTURE.exec(path ?? ''); if (!m) throw new Error(`not a fixture path: ${path}`);
  let v = fixtures[m[1]];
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
  const add = (id, label, more) => { if (!out.some((e) => e.id === id || e.input === more.input) && out.length < 24) out.push({ id, label: label[0].toUpperCase() + label.slice(1), ...more }); };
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
  const s = JSON.stringify(value, null, 2); if (s === undefined || s.length > limit) return null;
  const same = (a, b) => (Object.is(a, b) ? true : Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i])) : plain(a) && plain(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k])));
  return same(value, JSON.parse(s)) ? s : null;
}

/** JSON from an editor. Throws an Error with a sentence for the reader. */
export function readJson(source, what) {
  if (!source.trim()) return undefined;
  try { return JSON.parse(source); } catch (e) { throw new Error(`${what} is not valid JSON: ${e.message}`); }
}

const literal = (v) => JSON.stringify(v, null, 2).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');

/** A page part to copy: stylesheets, host and module script. `base` is the way from the page to the library. */
export function snippetOf(item, example, { input, options } = example, base = './') {
  const call = example.mount ?? example.render; const args = [...example.before.map(literal), 'input', ...(options === undefined ? [] : ['options'])];
  return [
    ...item.css.map((c) => `<link rel="stylesheet" href="${base}${c}">`), `<div id="${item.id}"></div>`, '<script type="module">', `import { ${call} } from '${base}${item.entrypoint}';`,
    `const input = ${literal(input)};`, ...(options === undefined ? [] : [`const options = ${literal(options)};`]),
    `const host = document.querySelector('#${item.id}');`, example.mount ? `${call}(${['host', ...args].join(', ')});` : `host.innerHTML = ${call}(${args.join(', ')});`, '</script>', '',
  ].join('\n');
}

export const commandOf = (item) => `python scripts/export_component.py --id ${item.id} --out <your project>`;

/** Items that match every word of the query, in catalogue order. */
export function findItems(items, query = '', kind = '') {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => (!kind || i.kind === kind) && words.every((w) => [i.id, i.title, i.use_for, ...i.tags].join(' ').toLowerCase().includes(w)));
}

/** The files an item asks for, checked: only paths inside the library's components. */
export function filesOf(item) {
  const files = { entry: item.entrypoint, css: item.css, fixtures: item.primary?.fixture_module };
  for (const f of [files.entry, ...files.css, files.fixtures]) if (f !== undefined && f !== null && (!/^components\/[\w./-]+$/.test(f) || f.split('/').some((p) => ['', '.', '..'].includes(p)))) throw new Error(`not a library file: ${f}`);
  return files;
}
