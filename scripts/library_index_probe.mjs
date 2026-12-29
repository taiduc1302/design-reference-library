#!/usr/bin/env node
/**
 * Node probe used by scripts/build_library_index.py (not a public tool).
 *
 * Reads a JSON spec on stdin: { root, items: [{ id, entrypoint, fixtures, kit, primary: { render, mount, fixture } }] }.
 * For every item it imports the entry module and the fixture module in plain Node (no DOM globals, no shims)
 * and reports
 *   - the real export names of the entry module, by kind,
 *   - whether the import succeeded (import-time DOM access fails here),
 *   - for every exported render* function: whether calling it with a fixture returns a non-empty string,
 *   - for a kit: its parts (mount and render function, arguments, example input, name in the kit's registry).
 * The primary render function uses the curated fixture path when one is given; otherwise, and for every other
 * render* function, candidates from the fixture module are tried in a fixed order and the first that renders wins.
 * Nothing is written and no network is used.
 */
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const FIXTURE_PATH = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[\d+\])*$/;

/** Walk "NAME.key[0]" inside a module namespace without evaluating code. */
export function resolvePath(namespace, path) {
  if (!FIXTURE_PATH.test(path)) throw new TypeError(`unsupported fixture path: ${path}`);
  let value = namespace;
  for (const part of path.match(/[A-Za-z_$][\w$]*|\[\d+\]/g)) {
    const key = part.startsWith('[') ? Number(part.slice(1, -1)) : part;
    if (value == null || !(key in Object(value))) throw new ReferenceError(`fixture path ${path}: ${part} not found`);
    value = value[key];
  }
  return value;
}

const isPlainData = (v) => v !== null && typeof v === 'object';

/** Fixture candidates in a deterministic order: BASE-like exports first, then the rest, one level deep. */
export function fixtureCandidates(namespace) {
  const names = Object.keys(namespace).filter((n) => n !== 'default');
  const rank = (n) => (/^BASE(_|$)|_BASE$|^REPORT$|^DEFAULT/.test(n) ? 0 : 1);
  names.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
  const out = [];
  for (const name of names) {
    const value = namespace[name];
    if (!isPlainData(value)) continue;
    if (Array.isArray(value)) {
      if (isPlainData(value[0])) out.push(`${name}[0]`);
      continue;
    }
    out.push(name);
    for (const key of Object.keys(value)) {
      if (!/^[A-Za-z_$][\w$]*$/.test(key)) continue;
      const inner = value[key];
      if (Array.isArray(inner)) { if (isPlainData(inner[0])) out.push(`${name}.${key}[0]`); } else if (isPlainData(inner)) out.push(`${name}.${key}`);
    }
  }
  return out;
}

/** Argument list for a call: "input" is the fixture value, { value } is a literal (default: just the input). */
export function buildArgs(spec, input) {
  return (spec ?? ['input']).map((arg) => (arg === 'input' ? input : arg.value));
}

function tryRender(fn, input, argSpec) {
  try {
    const html = fn(...buildArgs(argSpec, input));
    if (typeof html !== 'string') return { ok: false, error: `returned ${html === null ? 'null' : typeof html}, not a string` };
    if (!html.trim()) return { ok: false, error: 'returned an empty string' };
    return { ok: true, length: html.length };
  } catch (error) {
    return { ok: false, error: `${error?.name ?? 'Error'}: ${String(error?.message ?? error).slice(0, 200)}` };
  }
}

const kindOf = (name, value) => {
  if (typeof value !== 'function') return 'constant';
  if (/^render([A-Z]|$)/.test(name)) return 'render';
  if (/^mount([A-Z]|$)/.test(name)) return 'mount';
  if (/^compute([A-Z]|$)/.test(name)) return 'compute';
  return 'function';
};

/** Names of the parameters of a function declaration, without defaults: (target, input, opts = {}) -> [target, input, opts]. One that is taken apart, ({ styles = [] } = {}), is called options. */
export function parameterNames(fn) {
  const text = Function.prototype.toString.call(fn);
  const names = [];
  let depth = 0;
  let current = '';
  for (const char of text.slice(text.indexOf('(') + 1)) {
    if (depth === 0 && (char === ',' || char === ')')) {
      const name = /^\s*[{[]/.test(current) ? 'options' : current.split('=')[0].trim();
      if (name) names.push(name);
      current = '';
      if (char === ')') break;
      continue;
    }
    if ('([{'.includes(char)) depth += 1;
    if (')]}'.includes(char)) depth -= 1;
    current += char;
  }
  return names;
}

const kebab = (stem) => stem.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** Every part of a kit: one per mount... function, and one per render... function that has no mount. */
export function kitParts(entry, fixtures) {
  const typeOf = new Map(Object.entries(entry.KIT_RENDERERS ?? {}).map(([type, fn]) => [fn, type]));
  const names = Object.keys(entry).filter((n) => typeof entry[n] === 'function');
  const stems = [...new Set(names.map((n) => /^(?:mount|render)([A-Z]\w*)$/.exec(n)?.[1]).filter(Boolean))].sort();
  return stems.map((stem) => {
    const mount = names.includes(`mount${stem}`) ? `mount${stem}` : null;
    const render = names.includes(`render${stem}`) ? `render${stem}` : null;
    const args = mount ? parameterNames(entry[mount]).slice(1) : parameterNames(entry[render]);
    const constant = `EXAMPLE_${kebab(stem).replaceAll('-', '_').toUpperCase()}`;
    const example = [constant, constant.replace(/_CHART$/, '')].find((n) => n in (fixtures ?? {})) ?? null;
    let outcome = { ok: null, error: null };
    if (example && render) {
      const value = fixtures[example];
      outcome = tryRender(entry[render], args[0] === 'data' && 'data' in value ? value.data : value, args[0] === 'data' && 'options' in value ? ['input', { value: value.options }] : null);
    }
    return { name: typeOf.get(entry[render]) ?? kebab(stem), mount, render, args, example, example_ok: outcome.ok, example_error: outcome.error ?? null };
  });
}

async function probeItem(root, item) {
  const result = { id: item.id, import_ok: null, import_error: null, exports: [], fixtures_ok: null, fixtures_error: null, fixture_exports: [], renders: [], primary: null };
  let entry = null;
  let fixtures = null;
  if (item.entrypoint) {
    try {
      entry = await import(pathToFileURL(join(root, item.entrypoint)).href);
      result.import_ok = true;
      result.exports = Object.keys(entry).filter((n) => n !== 'default').map((name) => ({ name, kind: kindOf(name, entry[name]) }));
      if ('default' in entry) result.exports.push({ name: 'default', kind: typeof entry.default === 'function' ? 'function' : 'constant' });
    } catch (error) {
      result.import_ok = false;
      result.import_error = `${error?.name ?? 'Error'}: ${String(error?.message ?? error).slice(0, 300)}`;
    }
  }
  if (item.fixtures) {
    try {
      fixtures = await import(pathToFileURL(join(root, item.fixtures)).href);
      result.fixtures_ok = true;
      result.fixture_exports = Object.keys(fixtures);
    } catch (error) {
      result.fixtures_ok = false;
      result.fixtures_error = `${error?.name ?? 'Error'}: ${String(error?.message ?? error).slice(0, 300)}`;
    }
  }
  if (!entry) return result;

  if (item.kit) result.parts = kitParts(entry, fixtures);

  const renderNames = result.exports.filter((e) => e.kind === 'render').map((e) => e.name);
  const mountNames = result.exports.filter((e) => e.kind === 'mount').map((e) => e.name);
  const wanted = item.primary ?? {};
  const candidates = fixtures ? fixtureCandidates(fixtures) : [];

  const probeRender = (name, curatedFixture) => {
    if (curatedFixture) {
      try {
        const outcome = tryRender(entry[name], resolvePath(fixtures ?? {}, curatedFixture), wanted.render_args);
        return { name, fixture: curatedFixture, fixture_source: 'curated', ...outcome };
      } catch (error) {
        return { name, fixture: curatedFixture, fixture_source: 'curated', ok: false, error: String(error?.message ?? error) };
      }
    }
    let first = null;
    for (const path of candidates) {
      const outcome = tryRender(entry[name], resolvePath(fixtures, path));
      if (outcome.ok) return { name, fixture: path, fixture_source: 'detected', ...outcome };
      first ??= { path, outcome };
    }
    return { name, fixture: first?.path ?? null, fixture_source: 'detected', ok: false, error: first ? first.outcome.error : 'no fixture candidate' };
  };

  const primaryRender = wanted.render && renderNames.includes(wanted.render) ? wanted.render : renderNames[0] ?? null;
  for (const name of renderNames) result.renders.push(probeRender(name, name === primaryRender ? wanted.fixture ?? null : null));
  const primaryOutcome = result.renders.find((r) => r.name === primaryRender) ?? null;
  result.primary = {
    render: primaryRender,
    render_declared_missing: Boolean(wanted.render && !renderNames.includes(wanted.render)),
    mount: wanted.mount && mountNames.includes(wanted.mount) ? wanted.mount : mountNames[0] ?? null,
    mount_declared_missing: Boolean(wanted.mount && !mountNames.includes(wanted.mount)),
    fixture: wanted.fixture ?? primaryOutcome?.fixture ?? (candidates[0] ?? null),
    fixture_source: wanted.fixture ? 'curated' : 'detected',
    fixture_resolves: null,
  };
  if (result.primary.fixture && fixtures) {
    try { resolvePath(fixtures, result.primary.fixture); result.primary.fixture_resolves = true; } catch { result.primary.fixture_resolves = false; }
  }
  return result;
}

async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const spec = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const dom = ['document', 'window', 'HTMLElement'].filter((name) => typeof globalThis[name] !== 'undefined');
  const items = [];
  for (const item of spec.items) items.push(await probeItem(spec.root, item));
  process.stdout.write(JSON.stringify({ node: process.version, dom_globals_present: dom, items }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error); process.exit(1); });
}
