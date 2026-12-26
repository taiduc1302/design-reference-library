import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Kits stand together on one page, so each has two letters of its own for its classes and custom properties.
const root = fileURLToPath(new URL('../kit/', import.meta.url));
const NAME = /(?:\.|--)(k[a-z])(?![a-z0-9])/g;
const kits = readdirSync(root).filter((k) => statSync(join(root, k)).isDirectory())
  .map((kit) => [kit, readdirSync(join(root, kit)).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(root, kit, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n')]).filter(([, css]) => css);
const own = new Map(kits.map(([kit, css]) => { const n = {}; for (const [, two] of css.matchAll(NAME)) n[two] = (n[two] ?? 0) + 1; return [kit, Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]]; }));

test('no two kits use the same two letters', () => {
  assert.ok(kits.length > 10, `${kits.length}`); const letters = [...own.values()]; assert.ok(letters.every(Boolean), JSON.stringify([...own]));
  assert.equal(new Set(letters).size, letters.length, JSON.stringify([...own]));
});

test('a rule about a class of another kit holds only inside the kit that wrote it', () => {
  const wrong = [];
  for (const [kit, css] of kits) for (const [, selector] of css.matchAll(/([^{}]+)\{/g)) for (const one of selector.split(/,(?![^(]*\))/)) {
    const used = new Set([...one.matchAll(NAME)].map((m) => m[1])); if (used.size && !used.has(own.get(kit))) wrong.push(`${kit}: ${one.trim()}`);
  }
  assert.deepEqual(wrong, []);
});
