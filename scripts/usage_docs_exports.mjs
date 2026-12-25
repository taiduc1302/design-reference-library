// Helper for scripts/build_usage_docs.py: imports every module named in
// components/fidelity/usage-manifest.json and prints, as JSON on stdout,
//   { entries: { <id>: { modules: { <file>: [{ name, type, length }] }, fixtures: { <schema>: <json value> },
//                        exampleInputs: { "<schema>#<index>": <json value> },
//                        listings: { <name>: { headings: [..], rows: [[..]] } } } } }
// `length` is Function.prototype.length (parameters before the first default or rest parameter).
// Fixture values are JSON round-tripped (undefined members are dropped, frozen objects become plain).
// exampleInputs holds the `const input = {…}` literal of each usage example file, keyed by schema and examples index
// (an entry may have several example files for one schema).
// listings holds the rows of the entry's `listings` (a table read from an exported constant, see listingRows).
//
//   node scripts/usage_docs_exports.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { pick, extractLiteral, listingRows } from './usage_docs_lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIDELITY = path.join(ROOT, 'components', 'fidelity');
const manifest = JSON.parse(readFileSync(path.join(FIDELITY, 'usage-manifest.json'), 'utf8'));

const kind = (value) => (typeof value === 'function' ? 'function' : Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value);

const out = { entries: {} };
for (const entry of manifest.entries) {
  const dir = path.join(FIDELITY, entry.folder);
  const record = { modules: {}, fixtures: {}, exampleInputs: {}, listings: {} };
  for (const file of entry.modules ?? []) {
    const ns = await import(pathToFileURL(path.join(dir, file)));
    record.modules[file] = Object.keys(ns).map((name) => ({ name, type: kind(ns[name]), ...(typeof ns[name] === 'function' ? { length: ns[name].length } : {}) }));
  }
  for (const input of entry.inputs ?? []) {
    if (!input.fixture) continue;
    const ns = await import(pathToFileURL(path.join(dir, input.fixture.module)));
    let value = pick(ns, input.fixture.path);
    if (value === undefined) throw new Error(`${entry.id}: fixture ${input.fixture.module}#${input.fixture.path} is undefined`);
    // `through`: the example is what an exported function of the input's module returns for the fixture.
    if (input.fixture.through) value = (await import(pathToFileURL(path.join(dir, input.module))))[input.fixture.through](value);
    record.fixtures[input.schema] = JSON.parse(JSON.stringify(value));
  }
  for (const example of entry.examples ?? []) {
    if (!example.input) continue;
    const html = readFileSync(path.join(dir, example.file), 'utf8');
    record.exampleInputs[`${example.input.schema}#${example.input.index ?? 1}`] = extractLiteral(html, example.input.name ?? 'input');
  }
  for (const [name, spec] of Object.entries(entry.listings ?? {})) {
    record.listings[name] = listingRows(await import(pathToFileURL(path.join(dir, spec.module))), spec);
  }
  out.entries[entry.id] = record;
}
process.stdout.write(JSON.stringify(out));
