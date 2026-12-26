import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../scripts/get_flags.py', import.meta.url)); const table = JSON.parse(readFileSync(new URL('../scripts/flag-icons.json', import.meta.url), 'utf8'));
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);
const run = (...args) => spawnSync(python, [script, ...args], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });

test('the table: pinned commit, a name and a git id for every code', () => {
  const sweep = JSON.parse(readFileSync(new URL('../catalog/high-star-opportunity-matrix.json', import.meta.url), 'utf8')); assert.ok(JSON.stringify(sweep).includes(`${table.repository}/tree/${table.commit}`));
  const rows = Object.entries(table.flags); assert.ok(rows.length >= 249); for (const [code, [name, id]] of rows) { assert.match(code, /^[a-z]{2}$/); assert.ok(name.trim()); assert.match(id, /^[0-9a-f]{40}$/); } assert.equal(table.flags.es[0], 'Spain');
});

test('list, refusals, and a file that is not the recorded one: nothing is written', () => {
  assert.match(run('--list', 'japan').stdout, /^jp {2}Japan/); const dir = mkdtempSync(join(tmpdir(), 'drl-flags-')); const [source, out] = [join(dir, 'copy'), join(dir, 'out')];
  try {
    const none = run('--codes', 'ca,zz', '--out', out); assert.equal(none.status, 2); assert.match(none.stderr, /not a code in the table: zz/);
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
    const r = spawnSync(python, [join(dir, 'tool/get_flags.py'), '--codes', 'XX', '--out', join(dir, 'out'), '--source', join(dir, 'copy'), '--module'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(readdirSync(join(dir, 'out')).sort(), ['LICENSE-flag-icons.txt', 'flags.mjs', 'xx.svg']); const m = readFileSync(join(dir, 'out/flags.mjs'), 'utf8'); assert.match(m, /"xx": "data:image\/svg\+xml,%3Csvg /); assert.match(m, /MIT, Copyright \(c\) 2013 Panayiotis Lipiridis/); assert.doesNotMatch(m, /<svg/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
