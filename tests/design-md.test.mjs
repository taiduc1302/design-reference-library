// The DESIGN.md files are generated text. These tests read them as an agent would and compare them with the
// stylesheets themselves (not with the catalogue they were generated from), so a wrong value cannot hide in both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const text = (path) => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
const index = JSON.parse(text('catalog/library-index.json'));
const SYSTEMS = [
  { id: 'design-system-city', doc: 'components/fidelity/design-systems/DESIGN-city.md', css: 'components/fidelity/design-systems/city.css', prefix: '--city-' },
  { id: 'design-system-peaches', doc: 'components/fidelity/design-systems/DESIGN-peaches.md', css: 'components/fidelity/design-systems/peaches.css', prefix: '--peach-' },
  { id: 'design-system-pbi-theme', doc: 'components/fidelity/design-systems/DESIGN-pbi-theme.md', css: 'components/fidelity/design-systems/pbi-theme.css', prefix: '--pbi-' },
];
const SECTIONS = ['1. Visual theme and atmosphere', '2. Colour palette and roles', '3. Typography rules', '4. Component stylings',
  '5. Layout principles', '6. Depth and elevation', '7. Do and do not', '8. Responsive behaviour', '9. Agent prompt guide'];

/** Custom properties of the first rule that declares any (the default mode), comments removed. */
function defaultProperties(css) {
  const block = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/\{([^{}]*--[\w-]+\s*:[^{}]*)\}/)[1];
  const raw = Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  // An alias (--pbi-canvas: var(--pbi-bg2)) stands for the value it points to.
  const resolve = (value, depth = 0) => {
    const alias = /^var\((--[\w-]+)\)$/.exec(value);
    return alias && alias[1] in raw && depth < 8 ? resolve(raw[alias[1]], depth + 1) : value;
  };
  return Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, resolve(value)]));
}
/** Rows of every markdown table whose first cell is a token in backticks: token -> the other backticked cells. */
function tokenRows(doc) {
  const rows = new Map();
  for (const line of doc.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    const token = /^`(--[\w-]+)`$/.exec(cells[1] ?? '');
    if (!token) continue;
    const values = cells.slice(2).map((c) => /^`(.*)`$/.exec(c)?.[1]).filter((v) => v !== undefined);
    if (!rows.has(token[1])) rows.set(token[1], values);
  }
  return rows;
}
const hexes = (s) => new Set([...s.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase()));

for (const system of SYSTEMS) {
  const doc = text(system.doc);
  const css = text(system.css);

  test(`${system.id}: the nine sections are there, in order, and none is empty`, () => {
    let from = 0;
    for (const [i, title] of SECTIONS.entries()) {
      const at = doc.indexOf(`\n## ${title}\n`, from);
      assert.ok(at > from - 1 && at !== -1, `section "${title}" missing or out of order`);
      const next = i + 1 < SECTIONS.length ? doc.indexOf(`\n## ${SECTIONS[i + 1]}\n`, at) : doc.length;
      assert.ok(doc.slice(at, next).trim().split('\n').length >= 3, `section "${title}" is empty`);
      from = at + 1;
    }
  });

  test(`${system.id}: every value the document gives for a token is the value in the stylesheet`, () => {
    const declared = defaultProperties(css);
    const rows = tokenRows(doc);
    assert.ok(rows.size >= 30, `only ${rows.size} token rows found`);
    let compared = 0;
    for (const [token, values] of rows) {
      assert.ok(token.startsWith(system.prefix), `${token} does not belong to this system`);
      if (!(token in declared)) continue; // preset or mode-only tokens are checked by the colour test below
      assert.ok(values.length >= 1, `${token}: the document gives no value in backticks`);
      assert.equal(values[0].toLowerCase(), declared[token].toLowerCase(), `${token}: document and stylesheet differ`);
      compared += 1;
    }
    assert.ok(compared >= 30, `only ${compared} tokens could be compared with the stylesheet`);
  });

  test(`${system.id}: the document names no colour that the stylesheet does not hold`, () => {
    const known = hexes(css);
    const foreign = [...hexes(doc)].filter((h) => !known.has(h));
    assert.deepEqual(foreign, []);
  });

  test(`${system.id}: every item named in section 4 exists, can be exported, and the system carries this file`, () => {
    const section = doc.slice(doc.indexOf('\n## 4. Component stylings\n'), doc.indexOf('\n## 5. Layout principles\n'));
    const ids = [...section.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]);
    assert.ok(ids.length >= 1 && ids.includes(system.id), `section 4 must list the items of this look, found ${ids.length}`);
    for (const id of ids) {
      const item = index.items.find((i) => i.id === id);
      assert.ok(item, `${id} is not in the library index`);
      assert.equal(item.exportable, true, `${id} cannot be exported`);
    }
    const own = index.items.find((i) => i.id === system.id);
    assert.equal(own.design_doc, system.doc);
    assert.ok(own.export_files.includes(system.doc), 'the DESIGN.md must travel with the exported design system');
  });

  test(`${system.id}: status is stated as it is in the index, and no approval is claimed`, () => {
    const own = index.items.find((i) => i.id === system.id);
    assert.ok(doc.includes(`fidelity \`${own.status.fidelity}\``) && doc.includes(`reviewer verdict \`${own.status.reviewer_verdict}\``));
    assert.equal(doc.includes('Approved by the owner.'), own.status.approved === true);
  });
}

test('only design systems carry a DESIGN.md', () => {
  for (const item of index.items) {
    if (item.kind === 'design-system') assert.match(item.design_doc ?? '', /\/DESIGN-[a-z-]+\.md$/, item.id);
    else assert.equal(item.design_doc ?? null, null, item.id);
  }
});
