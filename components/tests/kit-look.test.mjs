import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLAIN_ROLES } from '../kit/charts/plain-css.mjs';
import { rulesOf, winner } from './css-weight.mjs';

// One look for a page: the kits take their colours and typeface from --look-… properties of the page.
const root = fileURLToPath(new URL('../kit/', import.meta.url)); const readme = readFileSync(join(root, 'README.md'), 'utf8'); const NEUTRAL = ['deck', 'diagram', 'forms', 'map', 'overlays', 'print', 'schedule', 'site', 'tour'];
const sheets = readdirSync(root).filter((k) => statSync(join(root, k)).isDirectory()).flatMap((k) => readdirSync(join(root, k)).filter((f) => f.endsWith('.css')).map((f) => [k, readFileSync(join(root, k, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]));
const listed = new Set([...readme.matchAll(/^\| `--look-([a-z0-9-]+)`/gm)].map((m) => m[1]));

test('every neutral kit follows the page in accent, text, ground and typeface, by day and by night', () => {
  for (const kit of NEUTRAL) { const css = sheets.filter(([k]) => k === kit).map(([, s]) => s).join('\n'); for (const role of ['accent', 'text', 'muted', 'font', ...(kit === 'print' ? [] : ['surface', 'dark-accent', 'dark-text', 'dark-surface'])]) assert.ok(css.includes(`var(--look-${role}, `), `${kit}: ${role}`); }
});

test('the names of the look are the ones in the table of the README, each with a value to fall back to', () => {
  const used = new Set(Object.values(PLAIN_ROLES).map(([name]) => name)); for (const [kit, css] of sheets) for (const [, name, rest] of css.matchAll(/var\(--look-([a-z0-9-]+)(.)/g)) { assert.equal(rest, ',', `${kit}: --look-${name} has nothing to fall back to`); used.add(name.replace(/^dark-/, '')); }
  assert.ok(listed.size > 10); for (const name of listed) assert.ok(used.has(name), `${name} is in the table and in no kit`); for (const name of used) assert.ok(listed.has(name) || /^(on-|series-|level-|band-)/.test(name) || name === 'quiet', `${name} is not in the table`);
});

test('a property set on the element of a kit wins by day and by night, and light-dark() gives each its own', () => {
  const ELEMENTS = { dashboard: '.cty .kd-table', deck: '.kk', diagram: '.kw', forms: '.kf', map: '.kx', overlays: '.ko', schedule: '.ks', skeleton: '.kl', tour: '.kg' };
  for (const [kit, css] of sheets.filter(([, s]) => /data-theme[^{}]*\{[^{}]*--look-dark-/.test(s))) {
    const element = ELEMENTS[kit]; assert.ok(element, `${kit} has a dark theme: name its element here`); const [page] = rulesOf(`${element} {}`); page.order = Infinity; // a rule of the page, after the sheet of the kit
    const rules = rulesOf(css).filter((r) => /--k[a-z]-[\w-]+: var\(--look-/.test(r.body)); const dark = rules.filter((r) => r.selector.includes('data-theme')); assert.ok(dark.length, kit);
    for (const r of rules) assert.equal(winner(page, r), page, `${kit}: "${element} { … }" loses to "${r.selector}"`);
    for (const r of dark) assert.match(r.body, /color-scheme: dark/, kit);
  }
  // Inside a tour the card has no values of its own, or it would not see what is set on .kg.
  const card = rulesOf(sheets.find(([kit]) => kit === 'tour')[1]).filter((r) => r.selector.includes('.kg-card') && r.body.includes('--kg-accent: ')); assert.deepEqual(card.map((r) => r.selector), ['.kg-card:where(:not(.kg *))']);
});

test('a kit that knows a dark theme has it under both ways of asking for it, with the same values', () => {
  for (const [kit, css] of sheets) { const of = (theme) => [...css.matchAll(new RegExp(`\\[data-theme='${theme}'\\][^{}]*\\{([^{}]*--k[a-z]-[^{}]*)\\}`, 'g'))].map((m) => [...m[1].matchAll(/--k[a-z]-[a-z0-9-]+: [^;]+/g)].map((x) => x[0]).sort().join('\n')); const [dark, auto] = [of('dark'), of('auto')]; if (auto.length) assert.equal(auto[0], dark[0], kit); }
});
