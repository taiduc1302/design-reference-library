// Shared by scripts/usage_docs_exports.mjs and components/tests/usage-docs.test.mjs.
import vm from 'node:vm';

/** Follow a dotted path such as "PILL_STATES.good" or "BASE_PEAK_CARDS.0" into a module namespace. */
export function pick(namespace, dotted) {
  return dotted.split('.').reduce((value, key) => (value == null ? undefined : value[key]), namespace);
}

/** Index just after the bracket that closes the one at `start`; skips strings, template literals and comments. */
export function matchBracket(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      for (i += 1; i < text.length && text[i] !== ch; i += 1) if (text[i] === '\\') i += 1;
    } else if (ch === '/' && text[i + 1] === '/') {
      i = text.indexOf('\n', i);
      if (i < 0) break;
    } else if (ch === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i) + 1;
      if (i < 1) break;
    } else if (ch === '{' || ch === '[' || ch === '(') {
      depth += 1;
    } else if (ch === '}' || ch === ']' || ch === ')') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  throw new Error('unbalanced bracket');
}

/**
 * The value of the `const <name> = { ... }` (or `[ ... ]`) literal in a usage example, as plain JSON data.
 * The literal is evaluated on its own in an empty context, so it must not refer to other bindings.
 */
export function extractLiteral(source, name = 'input') {
  const decl = new RegExp(`\\bconst ${name} = (?=[\\[{])`).exec(source);
  if (!decl) throw new Error(`no "const ${name} = {…}" literal found`);
  const start = decl.index + decl[0].length;
  const literal = source.slice(start, matchBracket(source, start));
  return JSON.parse(JSON.stringify(vm.runInNewContext(`(${literal})`, Object.create(null), { timeout: 1000 })));
}

/** Apply an RFC 6901 pointer mutation ("remove" or {set: value}) to a deep copy of `value`. */
export function mutate(value, pointer, mutation) {
  if (pointer === '') return mutation === 'remove' ? undefined : structuredClone(mutation.set);
  const copy = structuredClone(value);
  const keys = pointer.slice(1).split('/').map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
  let parent = copy;
  for (const key of keys.slice(0, -1)) {
    parent = parent?.[key];
    if (parent == null || typeof parent !== 'object') throw new Error(`pointer ${pointer} does not exist in the example`);
  }
  const last = keys.at(-1);
  if (mutation === 'remove') {
    if (!Object.hasOwn(parent, last)) throw new Error(`pointer ${pointer} does not exist in the example`);
    if (Array.isArray(parent)) parent.splice(Number(last), 1); else delete parent[last];
  } else {
    parent[last] = structuredClone(mutation.set);
  }
  return copy;
}

const listingText = (value) => {
  if (value == null || value === '') return '–';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (Array.isArray(value)) return value.length ? value.map(listingText).join(', ') : '–';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

/**
 * One cell of a listing. `path` is dotted; a segment ending in `[]` maps over an array; `$key`, `$index` and `$value`
 * name the outer entry, `^` its value when `each` is used; `|keys` and `|count` are applied last.
 */
export function listingValue(path, scope) {
  const [route, filter] = path.split('|');
  let values = [scope.row];
  let many = false;
  for (const raw of route.split('.')) {
    const flat = raw.endsWith('[]');
    const seg = flat ? raw.slice(0, -2) : raw;
    values = values.map((v) => (seg === '$key' ? scope.key : seg === '$index' ? scope.index : seg === '$value' ? scope.value : seg === '^' ? scope.value : v == null ? undefined : v[seg]));
    if (flat) { values = values.flatMap((v) => (Array.isArray(v) ? v : v == null ? [] : [v])); many = true; }
  }
  const out = many ? values : values[0];
  if (filter === 'keys') return out && typeof out === 'object' ? Object.keys(out) : [];
  if (filter === 'count') return Array.isArray(out) ? out.length : out && typeof out === 'object' ? Object.keys(out).length : 0;
  if (filter) throw new Error(`unknown listing filter |${filter}`);
  return out;
}

/**
 * Rows of a manifest `listings` entry: { module, from, each?, where?, columns: [[heading, path, "code"?]] }.
 * `from` is a dotted export path to an array or an object map; with `each`, one row per element of that member
 * of every entry; `where: [path, value]` keeps the rows whose cell is strictly equal to the value.
 * Returns { headings, rows } with every cell a string ("–" for a missing value).
 */
export function listingRows(namespace, spec) {
  const source = pick(namespace, spec.from);
  if (source == null || typeof source !== 'object') throw new Error(`listing source ${spec.from} is not an array or object`);
  const outer = Array.isArray(source) ? source.map((value, index) => ({ key: index, index, value })) : Object.entries(source).map(([key, value], index) => ({ key, index, value }));
  const scopes = outer.flatMap((o) => {
    if (!spec.each) return [{ ...o, row: o.value }];
    const list = pick(o.value, spec.each);
    if (!Array.isArray(list)) throw new Error(`listing ${spec.from}: ${spec.each} of ${o.key} is not an array`);
    return list.map((row) => ({ ...o, row }));
  }).filter((scope) => !spec.where || listingValue(spec.where[0], scope) === spec.where[1]);
  const rows = scopes.map((scope) => spec.columns.map(([, path, style]) => {
    const value = listingValue(path, scope);
    if (style === 'code') return (Array.isArray(value) ? value : value == null || value === '' ? [] : [value]).map((v) => `\`${listingText(v)}\``).join(', ') || '–';
    return listingText(value);
  }));
  return { headings: spec.columns.map(([heading]) => heading), rows };
}
