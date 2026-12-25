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
// Run: node --test components/tests/usage-docs.test.mjs   (needs `python` with jsonschema 4.x on PATH, or PYTHON=...)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pick, extractLiteral, mutate } from '../../scripts/usage_docs_lib.mjs';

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
  for (const file of new Set([...(entry.modules ?? []), ...(entry.inputs ?? []).flatMap((i) => [i.module, i.fixture?.module].filter(Boolean))])) {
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
    return { ...input, schemaName: input.schema, schemaFile, schema, key, examples, members, base };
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

function assertRenders(unit, input, value, label) {
  const html = call(unit, input, input.render, value);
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

    test(`${label}: documented fallbacks render as described`, () => {
      for (const [i, item] of (input.schema['x-fallbacks'] ?? []).entries()) {
        const where = `x-fallbacks[${i}] ${item.pointer} ${JSON.stringify(item.mutation)}`;
        const html = call(unit, input, input.render, mutate(input.base(item), item.pointer, item.mutation));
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
          assert.doesNotThrow(() => call(unit, input, input.render, mutate(input.examples[i], p, 'remove')), `${input.render} throws without optional ${p} (examples[${i}])`);
        }
      });
    });

    if (entry.exampleRenders?.[input.schemaName]) {
      test(`${label}: the second example prints the documented text`, () => {
        const html = call(unit, input, input.render, input.examples[1]);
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
    assert.deepEqual(Object.keys(entry.cssVars ?? {}).sort(), [...inCss].sort(), 'manifest cssVars');
  });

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
      assert.ok(refs.length >= 2, 'example must load a stylesheet and a module');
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
      const outputs = unit.inputs.flatMap((input) => input.examples.map((example) => call(unit, input, input.render, example)));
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
