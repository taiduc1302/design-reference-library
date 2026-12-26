import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../scripts/get_flags.py', import.meta.url)); const table = JSON.parse(readFileSync(new URL('../scripts/flag-icons.json', import.meta.url), 'utf8'));
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);
const run = (...args) => spawnSync(python, [script, ...args], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });

test('the table: pinned commit, a name and a git id for every code', () => {
  const sweep = JSON.parse(readFileSync(new URL('../catalog/high-star-opportunity-matrix.json', import.meta.url), 'utf8')); assert.ok(JSON.stringify(sweep).includes(`${table.repository}/tree/${table.commit}`));
  const rows = Object.entries(table.flags); assert.ok(rows.length >= 249); for (const [code, [name, id]] of rows) { assert.match(code, /^[a-z]{2}$/); assert.ok(name.trim()); assert.match(id, /^[0-9a-f]{40}$/); } assert.equal(table.flags.es[0], 'Spain'); for (const [code, names] of Object.entries(table.also)) { assert.ok(table.flags[code], code); for (const n of names) assert.ok(!table.flags[code][0].includes(n), n); }
});

test('the index names the script, so that a reader of the catalogue finds it', () => {
  const { items } = JSON.parse(readFileSync(new URL('../catalog/library-index.json', import.meta.url), 'utf8')); const item = items.find((i) => i.script === 'scripts/get_flags.py'); assert.ok(item); assert.equal(item.kind, 'tool'); assert.match(item.use_for, /flags/); assert.ok(item.command.startsWith('python scripts/get_flags.py')); assert.match(items.find((i) => i.id === 'kit-icons').not_for, new RegExp(item.id));
});

test('list, refusals, and a file that is not the recorded one: nothing is written', () => {
  assert.match(run('--list', 'japan').stdout, /^jp {2}Japan/); for (const [word, code] of [['cote', 'ci'], ['ivory', 'ci'], ['turkey', 'tr'], ['TÜRK', 'tr'], ['cape verde', 'cv'], ['uk', 'gb']]) assert.match(run('--list', word).stdout, new RegExp(`^${code} `, 'm'), word);
  const dir = mkdtempSync(join(tmpdir(), 'drl-flags-')); const [source, out] = [join(dir, 'copy'), join(dir, 'out')];
  try {
    const none = run('--codes', 'ca,zz', '--out', out); assert.equal(none.status, 2); assert.match(none.stderr, /not a code in the table: zz/); assert.match(run('--codes', 'uk', '--out', out).stderr, /gb is United Kingdom/);
    const path = run('--codes', '../ca', '--out', out); assert.equal(path.status, 2); assert.match(path.stderr, /not a code/);
    mkdirSync(join(source, 'flags', '4x3'), { recursive: true }); writeFileSync(join(source, 'flags', '4x3', 'ca.svg'), '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'); writeFileSync(join(source, 'LICENSE'), 'x');
    const wrong = run('--codes', 'ca', '--out', out, '--source', source); assert.equal(wrong.status, 2); assert.match(wrong.stderr, /ca\.svg is not the recorded file/); assert.equal(existsSync(out), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('recorded files are written with the licence and as a module', () => {
  // The script beside a table of its own: the real flags are not in this library and tests ask no network.
  const dir = mkdtempSync(join(tmpdir(), 'drl-flags-')); const id = (s) => createHash('sha1').update(`blob ${Buffer.byteLength(s)}\0${s}`).digest('hex'); const [flag, licence] = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3">\n  <path fill="#d00" d="M0 0h4v3H0z"/>\n</svg>\n', 'MIT\n'];
  try {
    for (const p of ['copy/flags/4x3', 'tool']) mkdirSync(join(dir, p), { recursive: true }); writeFileSync(join(dir, 'copy/flags/4x3/xx.svg'), flag); writeFileSync(join(dir, 'copy/LICENSE'), licence); writeFileSync(join(dir, 'tool/get_flags.py'), readFileSync(script));
    writeFileSync(join(dir, 'tool/flag-icons.json'), JSON.stringify({ ...table, licence: id(licence), flags: { xx: ['Test', id(flag)] } }));
    const r = spawnSync(python, [join(dir, 'tool/get_flags.py'), '--codes', 'XX', '--out', join(dir, 'out'), '--source', join(dir, 'copy'), '--module'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /flags\.mjs holds 1: xx/);
    assert.deepEqual(readdirSync(join(dir, 'out')).sort(), ['LICENSE-flag-icons.txt', 'flags.mjs', 'xx.svg']); const m = readFileSync(join(dir, 'out/flags.mjs'), 'utf8'); assert.match(m, /"xx": "data:image\/svg\+xml,%3Csvg /); assert.match(m, /MIT, Copyright \(c\) 2013 Panayiotis Lipiridis/); assert.doesNotMatch(m, /<svg/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a later run adds to the module; a file of somebody else and a folder that cannot be written are refused with a sentence', () => {
  const dir = mkdtempSync(join(tmpdir(), 'drl-flags-')); const id = (s) => createHash('sha1').update(`blob ${Buffer.byteLength(s)}\0${s}`).digest('hex'); const flag = (c) => `<svg xmlns="http://www.w3.org/2000/svg"><path fill="${c}"/></svg>\n`; const colours = { aa: '#a00', bb: '#0b0', cc: '#00c' }; const out = join(dir, 'out');
  const get = (codes, to = out) => spawnSync(python, [join(dir, 'tool/get_flags.py'), '--codes', codes, '--out', to, '--source', join(dir, 'copy'), '--module'], { encoding: 'utf8' }); const codes = () => [...readFileSync(join(out, 'flags.mjs'), 'utf8').matchAll(/^ {2}"([a-z]{2})": "data:/gm)].map((m) => m[1]);
  try {
    for (const p of ['copy/flags/4x3', 'tool']) mkdirSync(join(dir, p), { recursive: true }); for (const [c, colour] of Object.entries(colours)) writeFileSync(join(dir, `copy/flags/4x3/${c}.svg`), flag(colour)); writeFileSync(join(dir, 'copy/LICENSE'), 'MIT\n'); writeFileSync(join(dir, 'tool/get_flags.py'), readFileSync(script));
    writeFileSync(join(dir, 'tool/flag-icons.json'), JSON.stringify({ ...table, also: {}, licence: id('MIT\n'), flags: Object.fromEntries(Object.entries(colours).map(([c, colour]) => [c, [c, id(flag(colour))]])) }));
    assert.equal(get('cc,aa').status, 0); assert.deepEqual(codes(), ['aa', 'cc']); assert.equal(get('bb').status, 0); assert.deepEqual(codes(), ['aa', 'bb', 'cc']);
    writeFileSync(join(out, 'aa.svg'), 'mine'); const mine = get('aa,bb'); assert.equal(mine.status, 2); assert.match(mine.stderr, /aa\.svg is another file/); assert.equal(readFileSync(join(out, 'aa.svg'), 'utf8'), 'mine');
    writeFileSync(join(out, 'flags.mjs'), 'export const FLAGS = {};\n'); assert.match(get('bb').stderr, /flags\.mjs was not written by this script/);
    writeFileSync(join(dir, 'file'), 'x'); const file = get('aa', join(dir, 'file')); assert.equal(file.status, 2); assert.match(file.stderr, /^ERROR: could not write/); assert.doesNotMatch(file.stderr, /Traceback/);
    // A run that breaks in the middle leaves no flag without the licence.
    const half = join(dir, 'half'); mkdirSync(half); writeFileSync(join(half, 'aa.svg'), flag(colours.aa)); chmodSync(join(half, 'aa.svg'), 0o444); const broken = get('aa,bb', half); chmodSync(join(half, 'aa.svg'), 0o644);
    assert.equal(broken.status, 2); assert.match(broken.stderr, /^ERROR: could not write .*aa\.svg.*Written before that: LICENSE-flag-icons\.txt, bb\.svg/); assert.deepEqual(readdirSync(half).sort(), ['LICENSE-flag-icons.txt', 'aa.svg', 'bb.svg']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
