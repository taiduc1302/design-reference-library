// Consumer docs (USAGE*.md, input*.schema.json, usage-example*.html) are checked against the code they describe.
// For every entry of components/fidelity/usage-manifest.json:
//   - each schema is valid JSON Schema 2020-12 and accepts its own examples (Python jsonschema, one batch call);
//   - examples[0] is the fixture, the usage example's `const input` literal is the second-domain example;
//   - every example renders in Node without a DOM; rendered text has no "undefined", "NaN" or "[object Object]";
//   - every `x-throws` entry throws that error class and message, every `x-fallbacks` entry renders what it says;
//   - every required field has a documented throw or fallback, and the schema rejects its absence;
//   - every optional field can be left out (code renders, schema accepts);
//   - the API table names real exports with their real Function.length, and covers every render*/mount*/compute*;
//   - every custom property in the doc exists in a stylesheet and every one in the stylesheets is in the doc;
//   - the embedded HTML example is the tested file, its imports and stylesheets exist, it requests nothing external;
//   - relative links resolve and the generated blocks are current (scripts/build_usage_docs.py --check).
// Pages, tutorials and design systems add:
//   - `accepts`: demo fixtures too large to keep in a schema are still accepted by it and rendered;
//   - `returns: "json"`: a documented function that returns data is checked through its JSON text;
//   - `cssGroups`: every custom property of the stylesheets falls into exactly one documented group;
//   - `classes`: every class name and data attribute the stylesheets select on is documented, and nothing else;
//   - `listings`: tables read from exported constants (steps of a tutorial, visuals of a page) have rows;
//   - `tryMembers`: every member of the second example is removed and set to wrong values, and code and schema agree.
// Run: node --test components/tests/usage-docs.test.mjs   (needs `python` with jsonschema 4.x on PATH, or PYTHON=...)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pick, extractLiteral, mutate, listingRows, listingValue } from '../../scripts/usage_docs_lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIDELITY = path.join(ROOT, 'components', 'fidelity');
const text = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const json = (file) => JSON.parse(text(file));
const rel = (file) => path.relative(ROOT, file).replaceAll('\\', '/');
const manifest = json(path.join(FIDELITY, 'usage-manifest.json'));

const REQUIRED_SECTIONS = ['When to use it, when not', 'Files to load', 'API', 'Input', 'Hard-wired copy', 'Theming',
  'Sizing and responsive behaviour', 'Interaction and accessibility', 'Server-side and string rendering',
  'Limits and deviations worth knowing', 'Links'];

// ------------------------------------------------------------------ schema helpers
function resolveRef(schema, root) {
  let s = schema;
  for (let i = 0; s && s.$ref && i < 20; i += 1) {
    const target = s.$ref.slice(2).split('/').reduce((v, k) => v[k.replaceAll('~1', '/').replaceAll('~0', '~')], root);
    const { $ref, ...rest } = s;
    s = { ...target, ...rest };
  }
  return s;
}

/** Pointers of the members present in `instance`, split by whether the schema requires them. */
function memberPointers(schema, root, instance, pointer = '', out = { required: [], optional: [] }) {
  const s = resolveRef(schema, root);
  if (!s || instance === null || typeof instance !== 'object') return out;
  if (Array.isArray(instance)) {
    if (s.items && instance.length) memberPointers(s.items, root, instance[0], `${pointer}/0`, out);
    return out;
  }
  // An anyOf/oneOf branch applies when the instance has every member it requires (enough for these schemas).
  const branches = [...(s.anyOf ?? []), ...(s.oneOf ?? [])].map((b) => resolveRef(b, root))
    .filter((b) => (b.required ?? []).every((name) => Object.hasOwn(instance, name)) && (b.type === undefined || b.type === 'object'));
  const required = new Set([s, ...branches].flatMap((b) => b.required ?? []));
  const properties = Object.assign({}, ...[...branches].reverse().map((b) => b.properties ?? {}), s.properties ?? {});
  for (const [name, sub] of Object.entries(properties)) {
    if (!Object.hasOwn(instance, name)) continue;
    const p = `${pointer}/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;
    const bucket = required.has(name) ? out.required : out.optional;
    if (!bucket.includes(p)) bucket.push(p);
    memberPointers(sub, root, instance[name], p, out);
  }
  return out;
}

/** Pointers of every member of `value`, with the first item of each array. */
function everyPointer(value, pointer = '', out = []) {
  if (pointer) out.push(pointer);
  if (Array.isArray(value)) { if (value.length) everyPointer(value[0], `${pointer}/0`, out); } else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) everyPointer(value[key], `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`, out);
  }
  return out;
}
const WRONG_VALUES = [null, true, -1, 5, '', 'text', [], [null], {}, { a: 1 }];

const visibleText = (html) => String(html)
  .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&[a-z#0-9]+;/g, ' ');

// ------------------------------------------------------------------ load everything, build the validation batch
const loaded = [];
const jobs = [];
for (const entry of manifest.entries) {
  const dir = path.join(FIDELITY, entry.folder);
  const modules = {};
  for (const file of new Set([...(entry.modules ?? []), ...(entry.inputs ?? []).flatMap((i) => [i.module, i.fixture?.module, ...(i.accepts ?? []).map((a) => a.module)].filter(Boolean)), ...Object.values(entry.listings ?? {}).map((l) => l.module)])) {
    modules[file] = await import(pathToFileURL(path.join(dir, file)));
  }
  const inputs = (entry.inputs ?? []).map((input) => {
    const schemaFile = path.join(dir, input.schema);
    const schema = json(schemaFile);
    const key = `${entry.id}/${input.schema}`;
    const examples = schema.examples ?? [];
    const base = (item) => examples[item.example ?? Math.min(1, examples.length - 1)];
    examples.forEach((instance, i) => jobs.push({ id: `${key}#example${i}`, schema: rel(schemaFile), instance }));
    const members = examples.map((instance) => memberPointers(schema, schema, instance));
    members.forEach((m, i) => {
      for (const p of m.required) jobs.push({ id: `${key}#example${i}-without${p}`, schema: rel(schemaFile), instance: mutate(examples[i], p, 'remove') });
      for (const p of m.optional) jobs.push({ id: `${key}#example${i}-without${p}`, schema: rel(schemaFile), instance: mutate(examples[i], p, 'remove') });
    });
    for (const kind of ['x-throws', 'x-fallbacks']) {
      (schema[kind] ?? []).forEach((item, i) => {
        const instance = mutate(base(item), item.pointer, item.mutation);
        if (instance !== undefined) jobs.push({ id: `${key}#${kind}${i}`, schema: rel(schemaFile), instance });
      });
    }
    const accepted = (input.accepts ?? []).map((a) => {
      const value = pick(modules[a.module], a.path);
      const instance = value === undefined ? undefined : JSON.parse(JSON.stringify(value));
      if (instance !== undefined) jobs.push({ id: `${key}#accepts-${a.module}#${a.path}`, schema: rel(schemaFile), instance });
      return { ...a, instance };
    });
    const tried = !input.tryMembers ? [] : everyPointer(examples[1]).flatMap((p) => ['remove', ...WRONG_VALUES.map((set) => ({ set }))].map((mutation) => ({ pointer: p, mutation, instance: mutate(examples[1], p, mutation) })));
    tried.forEach((item, i) => jobs.push({ id: `${key}#try${i}`, schema: rel(schemaFile), instance: item.instance }));
    return { ...input, schemaName: input.schema, schemaFile, schema, key, examples, members, base, accepted, tried };
  });
  loaded.push({ entry, dir, modules, inputs, doc: text(path.join(dir, entry.doc)) });
}

function runPython(args, input) {
  for (const exe of [process.env.PYTHON, 'python', 'python3'].filter(Boolean)) {
    const proc = spawnSync(exe, args, { cwd: ROOT, input, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (!proc.error) return proc;
  }
  throw new Error('python was not found (set PYTHON to the interpreter that has jsonschema 4.x)');
}

const batch = runPython([path.join('scripts', 'validate_usage_schemas.py')], JSON.stringify({ jobs }));
assert.equal(batch.status, 0, `validate_usage_schemas.py failed: ${batch.stderr}`);
const verdicts = JSON.parse(batch.stdout);
const verdict = (id) => verdicts.results[id] ?? assert.fail(`no verdict for ${id}`);

// ------------------------------------------------------------------ shared assertions
// `args` (manifest): the function takes positional arguments; the schema describes an object whose members are passed in that order.
const call = (unit, input, name, value) => unit.modules[input.module][name](...(input.args ? input.args.map((key) => value?.[key]) : [value]), ...(input.renderArgs ?? []));
// `returns: "json"`: the documented function returns data, not markup (a palette generator); its JSON text is checked instead.
const out = (unit, input, value) => {
  const result = call(unit, input, input.render, value);
  if (input.returns !== 'json') return result;
  assert.equal(typeof result, 'object', `${input.render} must return an object`);
  return JSON.stringify(result);
};

function assertRenders(unit, input, value, label) {
  const html = out(unit, input, value);
  if (html === null && input.nullable) return html; // `nullable` (manifest): the function answers null where it has nothing to return
  assert.equal(typeof html, 'string', `${label}: ${input.render} must return a string`);
  const seen = visibleText(html);
  for (const bad of ['undefined', 'NaN', '[object Object]']) {
    assert.ok(!seen.includes(bad), `${label}: rendered text contains "${bad}"`);
  }
  return html;
}

function generatedBlock(doc, kind, arg) {
  const head = `<!-- usage:begin ${kind}${arg ? ` ${arg}` : ''} -->\n`;
  const start = doc.indexOf(head);
  if (start < 0) return null;
  const end = doc.indexOf(`<!-- usage:end ${kind} -->`, start);
  assert.ok(end > start, `unterminated ${kind} block`);
  return doc.slice(start + head.length, end);
}

/** Class names and data attributes the style rules select on (mirrors css_hooks in scripts/build_usage_docs.py). */
function cssHooks(css) {
  const hooks = [];
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let last = 0;
  for (const m of plain.matchAll(/[{};]/g)) {
    if (m[0] === '{') {
      const prelude = plain.slice(last, m.index).trim();
      if (!prelude.startsWith('@')) {
        for (const hit of prelude.replace(/"[^"]*"|'[^']*'/g, (q) => q.replaceAll('.', '\u0000')).matchAll(/\.(-?[A-Za-z_][\w-]*)|\[(data-[\w-]+)(?:=("[^"]*"|'[^']*'))?\]/g)) {
          hooks.push((hit[1] ? `.${hit[1]}` : `[${hit[2]}${hit[3] ? `="${hit[3].slice(1, -1)}"]` : ']'}`).replaceAll('\u0000', '.'));
        }
      }
    }
    last = m.index + 1;
  }
  return [...new Set(hooks)];
}

const withoutGenerated = (doc) => doc.replace(/<!-- usage:begin [\s\S]*?<!-- usage:end [a-z-]+ -->/g, '');
const slug = (heading) => heading.trim().toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s/g, '-');

// ------------------------------------------------------------------ tests
test('usage manifest covers every source-based catalog entry', () => {
  const catalog = json(path.join(ROOT, 'catalog', 'visual-fidelity', 'patterns.json'));
  const sourceBased = catalog.entries.filter((e) => e.fidelity_status !== 'LEGACY_GENERIC').map((e) => e.id);
  const documented = new Set(manifest.entries.flatMap((e) => e.catalogIds));
  const pending = new Set(manifest.notStarted ?? []);
  for (const id of sourceBased) assert.ok(documented.has(id) || pending.has(id), `catalog entry ${id} has no usage doc and is not listed under notStarted`);
  for (const id of [...documented, ...pending]) assert.ok(sourceBased.includes(id), `${id} is not a source-based catalog entry`);
  for (const id of pending) assert.ok(!documented.has(id), `${id} is documented; remove it from notStarted`);
});

test('generated blocks are current (python scripts/build_usage_docs.py --check)', () => {
  const proc = runPython([path.join('scripts', 'build_usage_docs.py'), '--check']);
  assert.equal(proc.status, 0, `${proc.stdout}\n${proc.stderr}\nRun: python scripts/build_usage_docs.py --sync-examples`);
});

for (const unit of loaded) {
  const { entry, dir, doc } = unit;
  const name = `${entry.folder}/${entry.doc}`;

  for (const input of unit.inputs) {
    const label = `${entry.folder}/${input.schemaName}`;

    test(`${label}: schema is valid 2020-12 and accepts its examples`, () => {
      const status = verdicts.schemas[rel(input.schemaFile)];
      assert.ok(status?.ok, `schema invalid: ${status?.error}`);
      assert.ok(input.examples.length >= 2, 'schema needs the fixture example and a second-domain example');
      input.examples.forEach((_, i) => {
        const v = verdict(`${input.key}#example${i}`);
        assert.ok(v.valid, `examples[${i}] rejected: ${v.errors.join('; ')}`);
      });
      assert.notDeepEqual(input.examples[0], input.examples[1], 'the second example must differ from the fixture');
    });

    if (input.fixture) {
      test(`${label}: examples[0] is the fixture ${input.fixture.module}#${input.fixture.path}${input.fixture.through ? ` through ${input.fixture.through}` : ''}`, () => {
        let fixture = pick(unit.modules[input.fixture.module], input.fixture.path);
        assert.notEqual(fixture, undefined, 'fixture export not found');
        if (input.fixture.through) fixture = unit.modules[input.module][input.fixture.through](fixture);
        assert.deepEqual(input.examples[0], JSON.parse(JSON.stringify(fixture)));
      });
    }

    test(`${label}: every example renders without a DOM`, () => {
      assert.equal(typeof globalThis.document, 'undefined', 'this suite must run without a DOM');
      input.examples.forEach((example, i) => {
        const html = assertRenders(unit, input, example, `examples[${i}]`);
        if (input.rootMarker) assert.ok(html.includes(input.rootMarker), `examples[${i}]: output lacks ${input.rootMarker}`);
        if (input.compute) assert.equal(typeof call(unit, input, input.compute, example), 'object', `${input.compute} must return an object`);
      });
    });

    if (input.accepted.length) {
      test(`${label}: the schema accepts the demo fixtures and they render`, () => {
        for (const a of input.accepted) {
          const where = `${a.module}#${a.path}`;
          assert.notEqual(a.instance, undefined, `${where}: fixture export not found`);
          const v = verdict(`${input.key}#accepts-${a.module}#${a.path}`);
          assert.ok(v.valid, `${where} rejected by the schema: ${v.errors.join('; ')}`);
          assertRenders(unit, input, a.instance, where);
        }
      });
    }

    test(`${label}: documented errors are thrown with the documented message`, () => {
      for (const [i, item] of (input.schema['x-throws'] ?? []).entries()) {
        const where = `x-throws[${i}] ${item.pointer || '(root)'} ${JSON.stringify(item.mutation)}`;
        const value = mutate(input.base(item), item.pointer, item.mutation);
        for (const fn of [input.render, item.compute === false ? null : input.compute].filter(Boolean)) {
          assert.throws(() => call(unit, input, fn, value), (error) => {
            assert.equal(error.constructor.name, item.error, `${where}: ${fn} threw ${error.constructor.name}: ${error.message}`);
            assert.equal(error.message, item.message, `${where}: ${fn} message`);
            return true;
          }, `${where}: ${fn} did not throw`);
        }
        if (value !== undefined) {
          const expected = item.schemaValid === true;
          assert.equal(verdict(`${input.key}#x-throws${i}`).valid, expected, `${where}: schema ${expected ? 'should accept' : 'should reject'} this input (set "schemaValid": true when the rule cannot be expressed)`);
        }
      }
    });

    if (input.tryMembers) {
      // `tryMembers.rules` (manifest): patterns of the messages about two members at once, which JSON Schema cannot express.
      test(`${label}: code and schema agree on every member, missing or of a wrong type`, () => {
        const rules = input.tryMembers.rules.map((pattern) => ({ pattern: new RegExp(pattern), used: 0 }));
        const faults = [];
        for (const [i, item] of input.tried.entries()) {
          const { valid } = verdict(`${input.key}#try${i}`);
          let error = null;
          try { assertRenders(unit, input, item.instance, `${item.pointer} ${JSON.stringify(item.mutation)}`); } catch (e) { error = e; }
          if (valid === !error) continue;
          const rule = valid && error.constructor === TypeError && rules.find((r) => r.pattern.test(error.message));
          if (rule) rule.used += 1; else faults.push(`${item.pointer} ${JSON.stringify(item.mutation)}: schema ${valid ? 'accepts' : 'rejects'}, ${input.render} ${error ? `throws ${error.message}` : 'renders'}`);
        }
        assert.ok(input.tried.length > 1000, `${input.tried.length} inputs tried`);
        assert.deepEqual(faults, []);
        assert.deepEqual(rules.filter((r) => !r.used).map((r) => String(r.pattern)), [], 'rules that no input needed');
      });
    }

    test(`${label}: documented fallbacks render as described`, () => {
      for (const [i, item] of (input.schema['x-fallbacks'] ?? []).entries()) {
        const where = `x-fallbacks[${i}] ${item.pointer} ${JSON.stringify(item.mutation)}`;
        const html = out(unit, input, mutate(input.base(item), item.pointer, item.mutation));
        if (!(input.nullable && html === null)) assert.equal(typeof html, 'string', where);
        if (item.equals !== undefined) assert.equal(html, item.equals, where);
        for (const part of item.contains ?? []) assert.ok(html?.includes(part), `${where}: output lacks ${JSON.stringify(part)}`);
        for (const part of item.notContains ?? []) assert.ok(!html?.includes(part), `${where}: output contains ${JSON.stringify(part)}`);
        assert.ok(item.equals !== undefined || item.contains?.length || item.notContains?.length, `${where}: nothing to check`);
        assert.equal(verdict(`${input.key}#x-fallbacks${i}`).valid, item.schemaValid !== false, `${where}: schema verdict`);
      }
    });

    test(`${label}: required fields throw or fall back as documented; optional fields can be omitted`, () => {
      const documented = (kind, pointer) => (input.schema[kind] ?? []).some((item) => item.pointer === pointer && item.mutation === 'remove');
      input.members.forEach((m, i) => {
        for (const p of m.required) {
          assert.ok(!verdict(`${input.key}#example${i}-without${p}`).valid, `schema accepts examples[${i}] without required ${p}`);
          assert.ok(documented('x-throws', p) || documented('x-fallbacks', p), `required ${p} has no x-throws or x-fallbacks entry for its absence`);
        }
        for (const p of m.optional) {
          if (documented('x-throws', p)) continue; // conditionally required: covered by the x-throws test
          const v = verdict(`${input.key}#example${i}-without${p}`);
          assert.ok(v.valid, `schema rejects examples[${i}] without optional ${p}: ${v.errors.join('; ')}`);
          assert.doesNotThrow(() => out(unit, input, mutate(input.examples[i], p, 'remove')), `${input.render} throws without optional ${p} (examples[${i}])`);
        }
      });
    });

    if (entry.exampleRenders?.[input.schemaName]) {
      test(`${label}: the second example prints the documented text`, () => {
        const html = out(unit, input, input.examples[1]);
        const seen = visibleText(html).replace(/\s+/g, ' ');
        for (const part of entry.exampleRenders[input.schemaName]) {
          assert.ok(seen.includes(part) || html.includes(`"${part}"`), `rendered text (or a quoted attribute value) lacks ${JSON.stringify(part)}`);
        }
      });
    }
  }

  test(`${name}: documented exports exist with the documented arity`, () => {
    const documented = new Map();
    const tables = [...doc.matchAll(/<!-- usage:begin api(?: ([^ ]+))? -->\n([\s\S]*?)<!-- usage:end api -->/g)];
    assert.ok(tables.length, 'no api block');
    for (const [, arg, body] of tables) {
      let file = arg ?? (entry.modules.length === 1 ? entry.modules[0] : null);
      for (const line of body.split('\n')) {
        const heading = /^`([^`]+\.mjs)`$/.exec(line.trim());
        if (heading) { file = heading[1]; continue; }
        const row = /^\| `(\w+)` \| (.+?) \| (\d+|–) \|/.exec(line);
        if (!row) continue;
        assert.ok(file, 'api row before a module heading');
        documented.set(`${file}#${row[1]}`, { file, name: row[1], arity: row[3], signature: row[2] });
      }
    }
    assert.ok(documented.size, 'api table has no rows');
    for (const { file, name: exportName, arity, signature } of documented.values()) {
      const value = unit.modules[file]?.[exportName];
      assert.notEqual(value, undefined, `${file} does not export ${exportName}`);
      if (arity === '–') {
        assert.notEqual(typeof value, 'function', `${exportName} is a function but is documented as a constant`);
      } else {
        assert.equal(typeof value, 'function', `${exportName} is documented as a function`);
        assert.equal(value.length, Number(arity), `${exportName}.length`);
        assert.ok(signature.includes(`${exportName}(`), `${exportName} signature cell`);
      }
    }
    const prose = withoutGenerated(doc);
    for (const file of entry.modules) {
      for (const [exportName, value] of Object.entries(unit.modules[file])) {
        assert.ok(documented.has(`${file}#${exportName}`), `${file} export ${exportName} is missing from the api table`);
        if (typeof value === 'function' && /^(render|mount|compute)/.test(exportName) && !(entry.apiProseExempt ?? []).includes(exportName)) {
          assert.ok(prose.includes(exportName), `${exportName} is not described in the hand-written API text`);
        }
      }
    }
  });

  test(`${name}: custom properties in the doc and in the stylesheets match`, () => {
    const css = (entry.stylesheets ?? []).map((sheet) => text(path.join(dir, sheet)).replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
    const inCss = new Set([...css.matchAll(/(?<![\w-])(--[A-Za-z0-9_-]+)\s*:/g), ...css.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)].map((m) => m[1]));
    const foreign = (entry.tokenSheets ?? []).map((sheet) => text(path.join(dir, sheet))).join('\n');
    const inDoc = new Set(doc.replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, '').match(/(?<![\w-])--[a-z][A-Za-z0-9_-]*/g) ?? []);
    for (const prop of inDoc) {
      if (prop.endsWith('-')) { // a family written as `--peach-*`
        assert.ok([...inCss].some((p) => p.startsWith(prop)) || new RegExp(`${prop}[a-z0-9-]+\\s*:`).test(foreign), `no property starts with ${prop}`);
        continue;
      }
      assert.ok(inCss.has(prop) || new RegExp(`${prop}\\s*:`).test(foreign), `${prop} is documented but occurs in no stylesheet of this entry`);
    }
    for (const prop of inCss) assert.ok(inDoc.has(prop), `${prop} occurs in the stylesheet but not in the doc`);
    for (const sheet of entry.tokenSheets ?? []) assert.ok(existsSync(path.join(dir, sheet)), `${sheet} does not exist`);
    if (entry.cssGroups) {
      assert.equal(entry.cssVars, undefined, 'use cssVars or cssGroups, not both');
      const used = new Set();
      for (const prop of inCss) {
        const hits = entry.cssGroups.filter((g) => new RegExp(g.pattern).test(prop));
        assert.equal(hits.length, 1, `${prop} must match exactly one cssGroups pattern, matches ${JSON.stringify(hits.map((g) => g.title))}`);
        used.add(hits[0]);
      }
      for (const g of entry.cssGroups) {
        assert.ok(used.has(g), `cssGroups "${g.title}" matches no property of the stylesheets`);
        assert.ok(g.title && g.effect && g.override, `cssGroups "${g.title}" needs title, effect and override`);
        assert.ok(doc.includes(`| ${g.title} (`), `the css-groups table lacks the group "${g.title}"`);
      }
    } else {
      assert.deepEqual(Object.keys(entry.cssVars ?? {}).sort(), [...inCss].sort(), 'manifest cssVars');
    }
  });

  if (entry.classes) {
    test(`${name}: class names and data attributes in the doc and in the stylesheets match`, () => {
      const hooks = new Set((entry.stylesheets ?? []).flatMap((sheet) => cssHooks(text(path.join(dir, sheet)))));
      assert.ok(hooks.size, 'the stylesheets select on no class or data attribute; remove `classes`');
      const keys = Object.keys(entry.classes);
      const table = generatedBlock(doc, 'classes');
      assert.ok(table, 'no classes block');
      const used = new Set();
      for (const hook of hooks) {
        const key = keys.includes(hook) ? hook : keys.filter((k) => k.endsWith('*') && hook.startsWith(k.slice(0, -1)));
        assert.ok(typeof key === 'string' || key.length === 1, `${hook} occurs in the stylesheet but is not documented (or matches several families)`);
        used.add(typeof key === 'string' ? key : key[0]);
        assert.ok(table.includes(`\`${hook}\``), `the classes table lacks ${hook}`);
      }
      for (const key of keys) assert.ok(used.has(key), `${key} is documented but occurs in no stylesheet of this entry`);
    });
  }

  for (const [listing, spec] of Object.entries(entry.listings ?? {})) {
    test(`${name}: listing ${listing} is read from ${spec.module}#${spec.from}`, () => {
      const { headings, rows } = listingRows(unit.modules[spec.module], spec);
      assert.ok(rows.length, 'listing has no rows');
      const table = generatedBlock(doc, 'listing', listing);
      assert.ok(table, `${entry.doc} has no listing ${listing} block`);
      assert.equal(table.trim().split('\n').length, rows.length + 2, 'rows in the doc');
      assert.ok(headings.every((h) => table.includes(h)), 'headings in the doc');
      for (const row of rows) assert.ok(!row.every((value) => value === '–'), 'a listing row has no value at all: check the column paths');
    });
  }

  test(`${name}: sections, links and embedded examples`, () => {
    const headings = [...doc.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1]);
    for (const section of entry.sections ?? REQUIRED_SECTIONS) assert.ok(headings.includes(section), `missing section "## ${section}"`);
    const anchors = new Set(headings.map(slug));
    for (const [, target] of doc.replace(/```[\s\S]*?```/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:\/\//.test(target)) continue;
      if (target.startsWith('#')) { assert.ok(anchors.has(target.slice(1)), `anchor ${target} has no heading`); continue; }
      assert.ok(existsSync(path.resolve(dir, target.split('#')[0])), `link target ${target} does not exist`);
    }
    for (const kind of entry.requiredBlocks ?? ['api', 'input', 'throws', 'css-vars', 'example', 'hard-wired']) {
      assert.ok(doc.includes(`<!-- usage:begin ${kind}`), `missing generated block ${kind}`);
    }
    assert.ok(!/TODO|TBD|FIXME/.test(doc), 'unfinished marker in the doc');
  });

  for (const example of entry.examples ?? []) {
    test(`${entry.folder}/${example.file}: embedded verbatim, self-contained, equals the schema example`, () => {
      const file = path.join(dir, example.file);
      const html = text(file);
      const block = generatedBlock(doc, 'example', example.file);
      assert.ok(block, `${entry.doc} does not embed ${example.file}`);
      const fence = /^```[a-z]*\n([\s\S]*)```\n$/.exec(block);
      assert.ok(fence, 'example block is not one fenced block');
      assert.equal(fence[1], html, `${entry.doc} embeds a different text than ${example.file}`);

      const refs = [...html.matchAll(/<link[^>]+href="([^"]+)"/g), ...html.matchAll(/<script[^>]+src="([^"]+)"/g),
        ...html.matchAll(/\bfrom\s+'([^']+)'/g), ...html.matchAll(/\bimport\s+'([^']+)'/g)].map((m) => m[1]);
      // `module: false` marks a stylesheet-only example (a design system's tokens need no script).
      assert.ok(refs.length >= (example.module === false ? 1 : 2), 'example must load a stylesheet and a module');
      for (const ref of refs) {
        assert.ok(/^\.{1,2}\//.test(ref), `${ref}: use a relative path so the folder can be served anywhere`);
        assert.ok(existsSync(path.resolve(dir, ref)), `${ref} does not exist`);
      }
      const external = (html.replace(/http:\/\/www\.w3\.org\/[\w/]+/g, '').match(/\b(?:https?:)?\/\/[\w.-]+\.[a-z]{2,}/gi) ?? []);
      assert.deepEqual(external, [], 'example refers to an external host');
      for (const sheet of entry.requiredStylesheets ?? entry.stylesheets ?? []) {
        assert.ok(refs.some((ref) => path.resolve(dir, ref) === path.resolve(dir, sheet)), `example does not load ${sheet}`);
      }

      if (example.input) {
        const input = unit.inputs.find((i) => i.schemaName === example.input.schema);
        assert.ok(input, `manifest example refers to unknown schema ${example.input.schema}`);
        const literal = extractLiteral(html, example.input.name ?? 'input');
        assert.deepEqual(literal, input.examples[example.input.index ?? 1], 'the literal in the example differs from the schema example');
        assertRenders(unit, input, literal, example.file);
        for (const fn of [input.mount, ...(example.uses ?? [])].filter(Boolean)) assert.ok(html.includes(fn), `example does not call ${fn}`);
      }
    });
  }

  if (entry.hardWiredProbes) {
    test(`${name}: listed hard-wired copy is printed and is not part of the input`, () => {
      const outputs = unit.inputs.flatMap((input) => input.examples.map((example) => out(unit, input, example)));
      const all = outputs.join('\n');
      for (const probe of entry.hardWiredProbes) {
        assert.ok(all.includes(probe), `no example prints ${JSON.stringify(probe)}`);
        for (const input of unit.inputs) {
          for (const example of input.examples) assert.ok(!JSON.stringify(example).includes(JSON.stringify(probe).slice(1, -1)), `${JSON.stringify(probe)} occurs in an example input`);
        }
      }
      assert.ok((entry.hardWired ?? []).length > 0, 'hardWiredProbes without a hardWired list');
    });
  }
}

// ------------------------------------------------------------------ the format itself (pages, tutorials, design systems)
test('listingRows reads a table from an exported constant', () => {
  const ns = {
    TOURS: {
      harbour: { title: 'Harbour', open: true, steps: [{ n: 1, title: 'Quay', buttons: [{ text: 'NEXT' }, { text: 'CLOSE' }], target: { label: 'Berth map' } }, { n: 2, title: 'Gate', buttons: [], target: null }] },
      depot: { title: 'Depot', open: false, steps: [{ n: 1, title: 'Yard', buttons: [{ text: 'CLOSE' }] }] },
    },
    LIST: [{ id: 'a', box: { x: 1, y: 2 } }, { id: 'b', box: {} }],
  };
  const steps = listingRows(ns, { from: 'TOURS', each: 'steps', columns: [['Tour', '$key', 'code'], ['Open', '^.open'], ['Step', 'n'], ['Title', 'title'], ['Buttons', 'buttons[].text'], ['Points at', 'target.label']] });
  assert.deepEqual(steps.headings, ['Tour', 'Open', 'Step', 'Title', 'Buttons', 'Points at']);
  assert.deepEqual(steps.rows, [
    ['`harbour`', 'yes', '1', 'Quay', 'NEXT, CLOSE', 'Berth map'],
    ['`harbour`', 'yes', '2', 'Gate', '–', '–'],
    ['`depot`', 'no', '1', 'Yard', 'CLOSE', '–'],
  ]);
  const tours = listingRows(ns, { from: 'TOURS', columns: [['Tour', '$key'], ['Steps', 'steps|count'], ['Titles', 'steps[].title', 'code']] });
  assert.deepEqual(tours.rows, [['harbour', '2', '`Quay`, `Gate`'], ['depot', '1', '`Yard`']]);
  const list = listingRows(ns, { from: 'LIST', columns: [['#', '$index'], ['Id', 'id'], ['Box members', 'box|keys', 'code']] });
  assert.deepEqual(list.rows, [['0', 'a', '`x`, `y`'], ['1', 'b', '–']]);
  const open = listingRows(ns, { from: 'TOURS', where: ['open', true], columns: [['Tour', '$key']] });
  assert.deepEqual(open.rows, [['harbour']]);
  const lastSteps = listingRows(ns, { from: 'TOURS', each: 'steps', where: ['target', null], columns: [['Tour', '$key'], ['Step', 'title']] });
  assert.deepEqual(lastSteps.rows, [['harbour', 'Gate']]);
  assert.equal(listingValue('$value.title', { key: 'k', index: 0, value: { title: 'T' }, row: {} }), 'T');
  assert.throws(() => listingRows(ns, { from: 'MISSING', columns: [] }), /is not an array or object/);
  assert.throws(() => listingRows(ns, { from: 'TOURS', each: 'title', columns: [] }), /is not an array/);
  assert.throws(() => listingValue('steps|size', { row: {} }), /unknown listing filter/);
});

test('source comments in the api tables are whole sentences (USG-1)', () => {
  const cases = [
    ['accessibility.md: change lightness only (hue kept) until every background passes. The rest is not shown.', 'accessibility.md: change lightness only (hue kept) until every background passes.'],
    ['Hidden unless `open: true`. It covers its container.', 'Hidden unless `open: true`.'],
    ['Mount one image into `target` (e.g. a <td>). Second sentence.', 'Mount one image into `target` (e.g. a <td>).'],
    ['The change, e.g. "+53 pts. vs without". Second.', 'The change, e.g. "+53 pts. vs without".'],
    ['Exported for tests (see SOURCE.md. D2) and tools. Second.', 'Exported for tests (see SOURCE.md. D2) and tools.'],
    ['Scale by 0.5 at 1.25 width', 'Scale by 0.5 at 1.25 width'],
    ['A lone " or ` or ( does not hide the end', 'A lone " or ` or ( does not hide the end'],
    ['', ''],
  ];
  const proc = runPython(['-c', `
import json, sys
sys.path.insert(0, 'scripts')
import build_usage_docs as b
source = '// module\\n/**\\n * Two\\n * lines: joined. Not shown.\\n * @param {object} y\\n */\\nexport function f(y) {}\\n'
print(json.dumps({'cases': [b.first_sentence(c[0]) for c in json.loads(sys.argv[1])], 'f': b.source_signatures(source)['f'][2]}))
`, JSON.stringify(cases)]);
  assert.equal(proc.status, 0, proc.stderr);
  const out = JSON.parse(proc.stdout);
  assert.deepEqual(out.cases, cases.map(([, expected]) => expected));
  assert.equal(out.f, 'Two lines: joined.');
  // No api table of a usage page shows a comment that breaks off at a colon.
  for (const { entry, doc } of loaded) {
    const cut = [...doc.matchAll(/<!-- usage:begin api[^>]*-->([\s\S]*?)<!-- usage:end api -->/g)].flatMap((m) => m[1].split('\n')).filter((row) => /: \|$/.test(row));
    assert.deepEqual(cut, [], entry.doc);
  }
});

test('css-groups, classes and listing blocks of the generator: coverage rules', () => {
  const script = `
import json, sys
sys.path.insert(0, 'scripts')
import build_usage_docs as b
css = '''
/* .not-a-class { } */
:root, .sys { --sys-ink: #111; --sys-paper: #fff; --sys-radius: 4px; }
.sys[data-mode="dark"] { --sys-ink: #eee; }
@media (min-width: 600px) { .sys-card--wide, .sys-card--tall:hover { margin: 0 0.5rem; } }
.sys-card:where(:not([class*="sys-card--"])) { color: var(--sys-ink); border-radius: var(--sys-radius, 2px); }
[data-sys-contrast="aa.1"] { --sys-ink: #000; }
'''
out = {'hooks': b.css_hooks(css)}
props = b.css_custom_properties(css)
entry = {'id': 't', 'cssGroups': [{'title': 'Colour', 'pattern': '^--sys-(ink|paper)$', 'effect': 'e', 'override': 'o'}, {'title': 'Shape', 'pattern': '^--sys-radius$', 'effect': 'e', 'override': 'o'}],
         'classes': {'.sys': 'root', '.sys-card': 'card', '.sys-card--*': 'variants', '[data-mode="dark"]': 'dark', '[data-sys-contrast="aa.1"]': 'contrast'}}
out['groups'] = [[g['title'], names] for g, names in b.group_custom_properties(entry, props)]
out['classes'] = b.match_hooks(entry, out['hooks'])
def error(fn):
    try:
        fn()
    except b.DocError as exc:
        return str(exc)
    return None
out['ungrouped'] = error(lambda: b.group_custom_properties({'id': 't', 'cssGroups': entry['cssGroups'][:1]}, props))
out['twice'] = error(lambda: b.group_custom_properties({'id': 't', 'cssGroups': entry['cssGroups'] + [{'title': 'All', 'pattern': '^--sys-', 'effect': 'e', 'override': 'o'}]}, props))
out['emptyGroup'] = error(lambda: b.group_custom_properties({'id': 't', 'cssGroups': entry['cssGroups'] + [{'title': 'Motion', 'pattern': '^--sys-ease$', 'effect': 'e', 'override': 'o'}]}, props))
out['undocumented'] = error(lambda: b.match_hooks({'id': 't', 'classes': {'.sys': 'root'}}, out['hooks']))
out['unused'] = error(lambda: b.match_hooks({'id': 't', 'classes': {**entry['classes'], '.sys-gone': 'x'}}, out['hooks']))
out['noListing'] = error(lambda: b.listing_block({'id': 't'}, 'steps', {'listings': {}}))
out['listing'] = b.listing_block({'id': 't'}, 'steps', {'listings': {'steps': {'headings': ['A', 'B'], 'rows': [['1', 'x|y']]}}})
print(json.dumps(out))
`;
  const proc = runPython(['-c', script]);
  assert.equal(proc.status, 0, proc.stderr);
  const out = JSON.parse(proc.stdout);
  assert.deepEqual(out.hooks, ['.sys', '[data-mode="dark"]', '.sys-card--wide', '.sys-card--tall', '.sys-card', '[data-sys-contrast="aa.1"]']);
  assert.deepEqual(out.groups, [['Colour', ['--sys-ink', '--sys-paper']], ['Shape', ['--sys-radius']]]);
  assert.deepEqual(out.classes, [['.sys', ['.sys']], ['.sys-card', ['.sys-card']], ['.sys-card--*', ['.sys-card--wide', '.sys-card--tall']], ['[data-mode="dark"]', ['[data-mode="dark"]']], ['[data-sys-contrast="aa.1"]', ['[data-sys-contrast="aa.1"]']]]);
  assert.match(out.ungrouped, /--sys-radius must match exactly one cssGroups pattern, matches none/);
  assert.match(out.twice, /--sys-ink must match exactly one cssGroups pattern, matches \['Colour', 'All'\]/);
  assert.match(out.emptyGroup, /cssGroups without a property in the stylesheets: \['Motion'\]/);
  assert.match(out.undocumented, /\[data-mode="dark"\] must be a key of the manifest .classes. or match exactly one family/);
  assert.match(out.unused, /keys that occur in no stylesheet: \['\.sys-gone'\]/);
  assert.match(out.noListing, /no manifest .listings. entry named steps/);
  assert.equal(out.listing, '| A | B |\n|---|---|\n| 1 | x\\|y |\n');
  // The Node mirror used by the per-entry test agrees with the generator.
  assert.deepEqual(cssHooks(`:root, .sys { --a: 1; }\n.sys[data-mode="dark"] { --a: 2; }\n@media (min-width: 600px) { .sys-card--wide, .sys-card--tall:hover { margin: 0 0.5rem; } }\n.sys-card:where(:not([class*="sys-card--"])) { color: red; }\n[data-sys-contrast="aa.1"] { --a: 3; }`),
    out.hooks);
});

// "\S" depends on the engine: JavaScript counts a byte order mark (U+FEFF) as white space, as String.trim does in the code, Python does not.
test('a text that must not be blank is refused by every validator when it is a lone byte order mark', () => {
  const patterns = new Set();
  const walk = (node) => {
    if (node === null || typeof node !== 'object') return;
    if (typeof node.pattern === 'string' && !new RegExp(node.pattern).test(' ') && new RegExp(node.pattern).test('a b')) patterns.add(node.pattern);
    Object.values(node).forEach(walk);
  };
  for (const { inputs } of loaded) for (const { schema } of inputs) walk(schema);
  assert.ok(patterns.size > 0, 'the schemas were read');
  const code = "import json, re, sys\nprint(json.dumps([p for p in json.load(sys.stdin) if re.search(p, '\\ufeff')]))";
  const run = runPython(['-c', code], JSON.stringify([...patterns]));
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), []);
  for (const p of patterns) assert.equal(new RegExp(p).test('\ufeff'), false, p);
});
