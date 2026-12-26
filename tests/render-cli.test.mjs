// Checks of scripts/render_component.py that need no browser: id resolution and refused input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);
const skip = python ? false : 'NOT_RUN: python not found on PATH';
const cli = (...args) => spawnSync(python, [join(ROOT, 'scripts/render_component.py'), ...args], { encoding: 'utf8', cwd: ROOT });
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog/visual-fidelity/patterns.json'), 'utf8')).entries;

test('every catalogue entry resolves to a renderable item or to a stated reason', { skip }, () => {
  const run = cli('--list', '--no-states', '--json');
  assert.equal(run.status, 0, run.stderr);
  const rows = JSON.parse(run.stdout);
  const kits = JSON.parse(readFileSync(join(ROOT, 'catalog/library-index.json'), 'utf8')).items.filter((i) => i.kind === 'kit' && i.primary).map((i) => i.id); assert.ok(kits.length > 10);
  assert.deepEqual(rows.map((r) => r.id), [...catalog.map((e) => e.id), ...kits]);
  assert.deepEqual(rows.filter((r) => !r.renderable).map((r) => r.id), ['city-metric-image'], 'only the logic-only item has no figure');
  for (const row of rows) {
    if (!row.renderable) { assert.ok(row.reason, row.id); continue; }
    assert.ok(row.formats.includes('png'), row.id);
    assert.ok(row.size[0] > 0 && row.size[1] > 0, `${row.id}: size`);
    if (row.fixtures) assert.ok(existsSync(join(ROOT, row.fixtures)), `${row.id}: ${row.fixtures}`);
  }
  assert.deepEqual(rows.find((r) => r.id === 'city-ranking-cells').variants, ['gap', 'yoy', 'sparkline']);
});

test('a wrong call ends with exit code 2 and says what to do', { skip }, () => {
  const cases = [
    [['--id', 'city-radr', '--out', 'x.png'], /unknown id "city-radr"\. Did you mean: city-radar/],
    [['--id', 'city-radar', '--out', 'x.gif'], /use \.png, \.html or \.svg/],
    [['--id', 'city-radar'], /give an output file/],
    [['--id', 'city-radar', '--out', 'x.png', '--merge'], /--merge needs --input/],
    [['--id', 'city-radar', '--out', 'x.png', '--interactive'], /apply to \.html output only/],
    [['--id', 'city-metric-image', '--out', 'x.png'], /logic only: it returns an image URL and draws nothing; import selectMetricImage/],
    [['--id', 'city-radar', '--out', 'x.png', '--input', 'no-such-file.json'], /no-such-file\.json/],
    [['--id', 'kit-map', '--out', 'x.png', '--options', 'no-such-file.json'], /no-such-file\.json/],
    [[], /give --id/],
  ];
  for (const [args, message] of cases) {
    const run = cli(...args);
    assert.equal(run.status, 2, `${args.join(' ')}: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, message, args.join(' '));
  }
  assert.ok(!existsSync(join(ROOT, 'x.png')));
});
