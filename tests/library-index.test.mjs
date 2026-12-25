import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, copyFileSync, rmSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, posix } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const index = JSON.parse(read('catalog/library-index.json'));
const meta = JSON.parse(read('catalog/library-index.meta.json'));
const patterns = JSON.parse(read('catalog/visual-fidelity/patterns.json'));
const items = index.items;
const byId = Object.fromEntries(items.map((i) => [i.id, i]));

const KINDS = ['component', 'kit', 'design-system', 'token-data', 'page', 'tool'];
const isPath = (v) => typeof v === 'string' && v.length > 0 && !v.startsWith('/') && !v.includes('..') && !v.includes('\\');
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);

/** Every repository path one item record names. */
function pathsOf(item) {
  return [
    item.entrypoint, item.script, ...item.css, ...item.fonts.stylesheets, ...item.fonts.files,
    ...item.dependencies.modules, ...item.dependencies.styles, ...item.dependencies.assets, ...item.dependencies.closure, ...item.dependencies.companions,
    item.fixtures, ...item.fixtures_closure, item.primary?.fixture_module, item.demo, item.source_doc, item.usage_doc, item.input_schema, item.design_doc,
    item.licence.file, ...item.notices.map((n) => n.file), ...item.evidence, ...item.export_files,
  ].filter((p) => p !== null && p !== undefined);
}

test('index header names its sources, guide, export tool and vocabulary', () => {
  assert.equal(index.schema_version, 1);
  assert.equal(index.generated_by, 'scripts/build_library_index.py');
  for (const path of [index.guide, index.export_tool, index.library.licence.file, index.library.third_party_notices, ...index.sources]) {
    assert.ok(existsSync(join(ROOT, path)), `missing ${path}`);
  }
  assert.deepEqual(index.vocabulary, meta.vocabulary);
  assert.equal(index.counts.items, items.length);
  assert.equal(index.counts.ssr_safe, items.filter((i) => i.ssr.safe === true).length);
  assert.equal(index.counts.approved, items.filter((i) => i.status.approved).length);
});

test('every item record has the required fields with the right types', () => {
  for (const item of items) {
    const at = (field) => `${item.id}.${field}`;
    assert.match(item.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, 'id is kebab-case');
    assert.ok(KINDS.includes(item.kind), at('kind'));
    for (const field of ['title', 'catalog_title', 'use_for']) assert.ok(typeof item[field] === 'string' && item[field].trim(), at(field));
    assert.ok(!item.use_for.includes('\n'), at('use_for is one line'));
    assert.ok(item.not_for === null || typeof item.not_for === 'string', at('not_for'));
    assert.equal(typeof item.curated, 'boolean', at('curated'));
    assert.equal(typeof item.exportable, 'boolean', at('exportable'));
    assert.ok(Array.isArray(item.tags) && item.tags.length > 0, at('tags'));
    for (const group of ['render', 'mount', 'compute', 'function', 'constant']) assert.ok(Array.isArray(item.exports[group]), at(`exports.${group}`));
    for (const list of ['css', 'fixtures_closure', 'notices', 'not_run', 'evidence', 'limits', 'export_files']) assert.ok(Array.isArray(item[list]), at(list));
    for (const list of ['families', 'stylesheets', 'files', 'system_fonts_named']) assert.ok(Array.isArray(item.fonts[list]), at(`fonts.${list}`));
    for (const list of ['modules', 'styles', 'assets', 'closure', 'companions', 'items', 'external']) assert.ok(Array.isArray(item.dependencies[list]), at(`dependencies.${list}`));
    for (const field of ['entrypoint', 'fixtures', 'demo', 'source_doc', 'usage_doc', 'input_schema', 'design_doc']) {
      assert.ok(item[field] === null || isPath(item[field]), at(field));
    }
    assert.ok(Number.isInteger(item.deviations.total) && Number.isInteger(item.deviations.material), at('deviations'));
    assert.equal(item.deviations.material_ids.length, item.deviations.material, at('deviations.material_ids'));
    assert.ok([true, false, null].includes(item.ssr.safe), at('ssr.safe'));
    assert.ok(['none', 'import', 'import+render'].includes(item.ssr.scope), at('ssr.scope'));
    assert.ok(typeof item.ssr.note === 'string' && item.ssr.note, at('ssr.note'));
    for (const outcome of Object.values(item.ssr.render_functions)) assert.ok(['RENDERED', 'DOM_ACCESS', 'NOT_PROBED'].includes(outcome), at('ssr.render_functions'));
    assert.ok(item.reference_size === null || (item.reference_size.width > 0 && item.reference_size.height > 0), at('reference_size'));
    assert.equal(typeof item.status.approved, 'boolean', at('status.approved'));
    for (const notice of item.notices) assert.ok(isPath(notice.file) && typeof notice.spdx === 'string', at('notices'));
    for (const flag of ['reduced_motion', 'forced_colors', 'focus_styles', 'aria_markup', 'print_styles']) assert.equal(typeof item.signals[flag], 'boolean', at(`signals.${flag}`));
    if (item.primary) {
      assert.ok(item.primary.render === null || item.exports.render.includes(item.primary.render), at('primary.render is exported'));
      assert.ok(item.primary.mount === null || item.exports.mount.includes(item.primary.mount), at('primary.mount is exported'));
      assert.ok(item.primary.fixture === null || /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[\d+\])*$/.test(item.primary.fixture), at('primary.fixture'));
    }
  }
});

test('every item that draws markup names a stylesheet', () => {
  for (const item of items) {
    if (!item.primary?.render && !item.primary?.mount) continue;
    assert.ok(item.css.length > 0, `${item.id}: draws markup but the index names no stylesheet, so an exported example is unstyled`);
  }
});

test('ids are unique and tags come from the vocabulary', () => {
  const ids = items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  const vocabulary = new Set(Object.keys(index.vocabulary));
  for (const item of items) for (const tag of item.tags) assert.ok(vocabulary.has(tag), `${item.id}: tag ${tag} not in vocabulary`);
  for (const [tag, count] of Object.entries(index.counts.by_tag)) assert.equal(count, items.filter((i) => i.tags.includes(tag)).length, tag);
});

test('every non-legacy catalog entry is indexed with its status, and nothing is marked approved without a review', () => {
  for (const entry of patterns.entries.filter((e) => e.fidelity_status !== 'LEGACY_GENERIC')) {
    const item = byId[entry.id];
    assert.ok(item, `${entry.id} missing from the index`);
    assert.equal(item.status.fidelity, entry.fidelity_status);
    assert.equal(item.status.qa, entry.qa_status);
    // Original concepts have no pinned upstream and no licence copy: the code is under the library's own licence.
    assert.equal(item.upstream?.commit ?? null, entry.source?.commit ?? null);
    assert.equal(item.licence.file, entry.source?.license_copy ?? 'LICENSE');
    assert.equal(item.deviations.material, entry.deviations.filter((d) => d.material).length);
    assert.equal(item.status.approved, entry.fidelity_status === 'SOURCE_FAITHFUL' && entry.reviewer_verdict === 'ACCEPTED');
    for (const name of entry.adaptation.exports ?? []) {
      assert.ok(Object.values(item.exports).flat().includes(name), `${entry.id}: catalog export ${name} is not a real export`);
    }
  }
  for (const entry of patterns.entries.filter((e) => e.fidelity_status === 'LEGACY_GENERIC')) assert.equal(byId[entry.id], undefined, `${entry.id} is legacy and must not be indexed`);
});

test('every path named by the index exists', () => {
  for (const item of items) for (const path of pathsOf(item)) {
    assert.ok(isPath(path), `${item.id}: not a repository-relative path: ${path}`);
    assert.ok(existsSync(join(ROOT, path)), `${item.id}: missing ${path}`);
  }
});

test('closure lists are consistent and contain no external reference', () => {
  for (const item of items.filter((i) => i.kind !== 'tool')) {
    const d = item.dependencies;
    assert.deepEqual([...new Set([...d.modules, ...d.styles, ...d.assets])].sort(), d.closure, `${item.id}: closure is the union of its parts`);
    if (item.entrypoint) assert.equal(d.modules[0], item.entrypoint, `${item.id}: entrypoint leads the module list`);
    for (const sheet of item.css) assert.ok(d.styles.includes(sheet), `${item.id}: ${sheet} not in styles`);
    for (const file of [...item.fonts.stylesheets, ...item.fonts.files]) assert.ok(d.closure.includes(file), `${item.id}: font file ${file} not in closure`);
    assert.deepEqual(d.external, [], `${item.id}: external references`);
    for (const file of [...d.closure, ...d.companions, ...item.fixtures_closure, ...item.notices.map((n) => n.file)]) assert.ok(item.export_files.includes(file), `${item.id}: ${file} not exported`);
    for (const file of d.companions) assert.ok(!d.closure.includes(file), `${item.id}: companion ${file} is already in the closure`);
    for (const doc of [item.source_doc, item.usage_doc, item.input_schema, item.design_doc].filter(Boolean)) assert.ok(item.export_files.includes(doc), `${item.id}: ${doc} not exported`);
    for (const id of d.items) assert.ok(byId[id] && d.modules.includes(byId[id].entrypoint), `${item.id}: dependency item ${id}`);
    if (item.fonts.families.length) assert.ok(item.notices.some((n) => n.spdx === 'OFL-1.1'), `${item.id}: fonts need their OFL notice`);
    assert.ok(item.notices.some((n) => n.file === 'LICENSE'), `${item.id}: library licence listed`);
    if (item.licence.file) assert.ok(item.notices.some((n) => n.file === item.licence.file), `${item.id}: upstream licence copy listed`);
  }
});

test('stylesheets in a closure reference only files of that closure', () => {
  // Independent of the Python parser: quoted url() first, so nested url(...) text inside a data URI is not a reference.
  const refs = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s][^)]*?))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/g)]
    .map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]).trim());
  for (const item of items) for (const sheet of item.dependencies.styles) {
    for (const ref of refs(read(sheet))) {
      if (/^(data:|#|[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref)) { assert.ok(/^(data:|#)/.test(ref), `${item.id}: ${sheet} references ${ref}`); continue; }
      const target = posix.normalize(posix.join(posix.dirname(sheet), ref.split(/[?#]/)[0]));
      assert.ok(item.dependencies.closure.includes(target), `${item.id}: ${sheet} -> ${target} outside the closure`);
    }
  }
});

test('the dependency closure is complete: entry modules import and render from a copy that holds only the closure', async () => {
  const resolvePath = (namespace, path) => path.match(/[A-Za-z_$][\w$]*|\[\d+\]/g).reduce((v, part) => v[part.startsWith('[') ? Number(part.slice(1, -1)) : part], namespace);
  const sandbox = mkdtempSync(join(tmpdir(), 'drl-index-'));
  try {
    let checked = 0;
    for (const item of items.filter((i) => i.entrypoint)) {
      const base = join(sandbox, item.id);
      for (const file of new Set([...item.dependencies.closure, ...item.dependencies.companions, ...item.fixtures_closure])) {
        mkdirSync(dirname(join(base, file)), { recursive: true });
        copyFileSync(join(ROOT, file), join(base, file));
      }
      const entry = await import(pathToFileURL(join(base, item.entrypoint)).href);
      for (const name of Object.values(item.exports).flat()) assert.ok(name in entry, `${item.id}: export ${name} missing`);
      assert.deepEqual(Object.keys(entry).filter((n) => !Object.values(item.exports).flat().includes(n)), [], `${item.id}: exports not in the index`);
      if (item.ssr.scope === 'import+render') {
        const fixtures = await import(pathToFileURL(join(base, item.primary.fixture_module)).href);
        const input = resolvePath(fixtures, item.primary.fixture);
        const html = entry[item.primary.render](...(item.primary.render_args ?? ['input']).map((arg) => (arg === 'input' ? input : arg.value)));
        assert.equal(item.ssr.safe, true, `${item.id}: index says not SSR-safe`);
        assert.ok(typeof html === 'string' && html.trim().length > 0, `${item.id}: ${item.primary.render} returned nothing`);
      } else {
        assert.equal(item.ssr.safe, true, `${item.id}: imports here but the index says otherwise`);
      }
      // Companion modules (optional glue the demo loads) must import from the same copy.
      for (const file of item.dependencies.companions) await import(pathToFileURL(join(base, file)).href);
      checked += 1;
    }
    assert.ok(checked >= 15, `only ${checked} entry modules checked`);
    assert.equal(typeof globalThis.document, 'undefined', 'the check ran without DOM globals');
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('curated metadata covers every indexed item', () => {
  // A meta entry may exist before its item is merged; an indexed item without a meta entry is a gap.
  for (const item of items) assert.ok(item.curated, `${item.id}: add an entry to catalog/library-index.meta.json`);
  for (const [id, entry] of Object.entries(meta.items)) {
    for (const tag of entry.tags) assert.ok(tag in meta.vocabulary, `${id}: ${tag}`);
    assert.ok(entry.use_for && !/[\r\n]/.test(entry.use_for), `${id}: use_for is one line`);
  }
});

test('optional usage docs and input schemas are picked up when a component folder has them', () => {
  for (const item of items.filter((i) => i.entrypoint)) {
    const folder = posix.dirname(item.entrypoint);
    const present = readdirSync(join(ROOT, folder));
    if (present.includes('USAGE.md') && items.filter((i) => i.entrypoint && posix.dirname(i.entrypoint) === folder).length === 1) {
      assert.equal(item.usage_doc, `${folder}/USAGE.md`, `${item.id}: USAGE.md not indexed`);
    }
    if (item.input_schema) JSON.parse(read(item.input_schema));
  }
});

test('build_library_index.py --check agrees with the committed index and rejects a stale one', { skip: python ? false : 'NOT_RUN: python not found on PATH' }, () => {
  const script = join(ROOT, 'scripts/build_library_index.py');
  const good = spawnSync(python, [script, '--check'], { encoding: 'utf8', cwd: ROOT });
  assert.equal(good.status, 0, `--check failed:\n${good.stdout}\n${good.stderr}`);
  assert.match(good.stdout, /^OK: catalog\/library-index\.json is current/m);
  // Known-bad control: the same check must fail for an index that lost one item.
  const folder = mkdtempSync(join(tmpdir(), 'drl-check-'));
  try {
    const stale = join(folder, 'stale-index.json');
    writeFileSync(stale, `${JSON.stringify({ ...index, items: items.slice(1) }, null, 2)}\n`);
    const bad = spawnSync(python, [script, '--check', '--index', stale], { encoding: 'utf8', cwd: ROOT });
    assert.equal(bad.status, 1, 'a stale index must fail --check');
    assert.match(bad.stderr, /^STALE: /m);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('a flattened export keeps its folder layout: an item that would move the files is refused', { skip: python ? false : 'NOT_RUN: python not found on PATH' }, () => {
  const out = mkdtempSync(join(tmpdir(), 'drl-flat-'));
  const run = (...args) => spawnSync(python, [join(ROOT, 'scripts/export_component.py'), ...args], { encoding: 'utf8', cwd: ROOT });
  try {
    const first = run('--id', 'city-radar', '--out', out, '--flatten');
    assert.equal(first.status, 0, first.stderr);
    const manifest = join(out, 'design-reference-library', 'MANIFEST.json');
    const before = readFileSync(manifest, 'utf8');
    const second = run('--id', 'kit-charts', '--out', out, '--flatten');
    assert.notEqual(second.status, 0, 'the export would move files that the project already imports');
    assert.match(second.stdout + second.stderr, /would move the files.*empty folder/s);
    assert.equal(readFileSync(manifest, 'utf8'), before, 'nothing was written');
    const again = run('--id', 'city-radar', '--out', out, '--flatten');
    assert.equal(again.status, 0, again.stderr);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
