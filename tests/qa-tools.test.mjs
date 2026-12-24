// The checking scripts themselves: what they must refuse or notice. No browser is started.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);
const skip = python ? false : 'NOT_RUN: python not found on PATH';
const run = (...args) => spawnSync(python, args, { encoding: 'utf8', cwd: ROOT, timeout: 60000 });
/** Runs Python code with scripts/ importable; the code leaves its answer in `out`. */
const ask = (code) => {
  const done = run('-c', `import sys, json\nsys.path.insert(0, 'scripts')\n${code}\nprint(json.dumps(out))`);
  assert.equal(done.status, 0, done.stderr);
  return JSON.parse(done.stdout.trim().split(/\r?\n/).at(-1));
};

test('the DAX evaluator follows DAX in blanks, zero sections, signs, errors and comments', { skip }, () => {
  const value = ask(`
from dax_eval import DaxEval, BLANK, strip_comments
ev = lambda src: DaxEval('RETURN ' + src, {}).run(src)
out = {src: ev(src) for src in ['BLANK() = 0', 'BLANK() == 0', 'BLANK() == BLANK()', '10 * BLANK()', 'BLANK() / 3', 'BLANK() + 5', 'IFERROR(25/0, 9999)',
  '-2^2', '2^-1', '2*3^2', '"Ab" = "aB"', 'SWITCH("ab", "AB", 1, 2)', 'FORMAT(0, "+0.0;-0.0;0.0")', 'FORMAT(0, "+0.0%;-0.0%;0%")', 'FORMAT(-0.021, "+0.0%;-0.0%;0%")', 'FORMAT(0, "+#,##0;-#,##0;0")']}
q = chr(34)
out['comments'] = strip_comments('VAR a = ' + q + 'x{\\n--gap:4px;\\n// kept' + q + ' -- gone\\n-- gone\\n/* gone\\n */ RETURN a // gone')`);
  assert.deepEqual(value, {
    'BLANK() = 0': true, 'BLANK() == 0': false, 'BLANK() == BLANK()': true, '10 * BLANK()': null, 'BLANK() / 3': null, 'BLANK() + 5': 5, 'IFERROR(25/0, 9999)': 9999,
    '-2^2': -4, '2^-1': 0.5, '2*3^2': 18, '"Ab" = "aB"': true, 'SWITCH("ab", "AB", 1, 2)': 1, 'FORMAT(0, "+0.0;-0.0;0.0")': '0.0', 'FORMAT(0, "+0.0%;-0.0%;0%")': '0%',
    'FORMAT(-0.021, "+0.0%;-0.0%;0%")': '-2.1%', 'FORMAT(0, "+#,##0;-#,##0;0")': '0',
    comments: 'VAR a = "x{\n--gap:4px;\n// kept" \n RETURN a ',
  });
});
