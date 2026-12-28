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

test('a name filter that matches nothing is refused, not reported as passed', { skip }, () => {
  const calls = [
    ['scripts/build_usage_docs.py', '--check', '--only', 'nope'],
    ['scripts/qa_usage_examples.py', '--only', 'nope'],
    ['scripts/qa_kit_dashboard.py', '--steps', 'eq,nope'],
    ['scripts/qa_kit_charts.py', '--only', 'nope'],
    ['scripts/qa_fidelity_peaches_pages.py', '--upstream', '.', '--only', 'nope'],
    ['scripts/qa_fidelity_misc_templates.py', '--peaches', '.', '--only', 'nope'],
    ['scripts/qa_fidelity_city_tutorial.py', '--upstream', '.', '--only', 'nope-1'],
  ];
  for (const call of calls) {
    const done = run(...call);
    assert.equal(done.status, 2, `${call.join(' ')}: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, /nope/, call[0]);
  }
});

test('a small missing part and another picture size are noticed', { skip }, (t) => {
  if (run('-c', 'import PIL, numpy').status !== 0) return t.skip('NOT_RUN: Pillow and numpy are not installed');
  const out = ask(`
import tempfile, os
from pathlib import Path
from PIL import Image, ImageDraw
from qa_fidelity_peaches_kpi import compare
with tempfile.TemporaryDirectory() as d:
    d = Path(d)
    im = Image.new('RGB', (800, 1100), 'white'); im.save(d / 'without.png')
    ImageDraw.Draw(im).rectangle((100, 700, 160, 716), fill='black'); im.save(d / 'with.png')
    Image.new('RGB', (800, 1000), 'white').save(d / 'short.png')
    out = [compare(d / 'with.png', d / b, d / 'sheet.png') for b in ('with.png', 'without.png', 'short.png')]`);
  assert.deepEqual([out[0].changed_pixel_ratio, out[0].changed_blocks], [0, 0]);
  assert.ok(out[1].changed_pixel_ratio < 0.0015, 'far below the 1 % limit of the comparisons');
  assert.ok(out[1].changed_blocks >= 2, `blocks ${out[1].changed_blocks}`);
  assert.equal(out[2].changed_pixel_ratio, 1);
  assert.deepEqual(out[2].sizes, [[800, 1100], [800, 1000]]);
});

test('the index of a kit names every licence it was built from, and a lost guide marker is an error', { skip }, () => {
  const out = ask(`
import build_library_index as b
origin, licence = b.kit_origin('components/kit/dashboard')
index = json.load(open(b.ROOT / b.INDEX, encoding='utf-8'))
kit = next(i for i in index['items'] if i['id'] == 'kit-dashboard')
try:
    b.render_guide('a guide without markers', index); lost = None
except b.BuildError as error:
    lost = str(error)
out = {'files': licence.get('files'), 'exported': [f for f in kit['export_files'] if 'kit/dashboard/LICENSE-' in f], 'lost': lost}`);
  const both = ['components/kit/dashboard/LICENSE-city-sustainability-scorecard.txt', 'components/kit/dashboard/LICENSE-the-world-of-peaches.txt'];
  assert.deepEqual(out.files, both);
  assert.deepEqual(out.exported, both);
  assert.match(out.lost ?? '', /decision-table/);
});

test('Peaches pages: only a pair within its limit that differs by blocks alone is captured again', { skip }, () => {
  const value = ask(`
import qa_fidelity_peaches_pages as q
cases = {'blocks only, within the limit': (0.02, 3, 1.0, 0), 'no block differs': (0.02, 0, 1.0, 0), 'only the known blocks differ': (0.16, 4, 1.0, 4),
  'one more than the known blocks': (0.16, 5, 1.0, 4), 'over the pixel limit': (1.4, 3, 1.0, 0), 'a measure without a block rule': (2.1, 30, 3.0, 0),
  'such a measure over its limit': (3.4, 30, 3.0, 0)}
out = {'captures': q.CAPTURES, **{name: q.capture_again(*args) for name, args in cases.items()}}`);
  assert.deepEqual(value, { captures: 3, 'blocks only, within the limit': true, 'no block differs': false, 'only the known blocks differ': false,
    'one more than the known blocks': true, 'over the pixel limit': false, 'a measure without a block rule': false, 'such a measure over its limit': false });
});

test('visual regression: one shade and one pixel count, a second way of drawing does not', { skip }, (t) => {
  if (run('-c', 'import PIL, numpy').status !== 0) return t.skip('NOT_RUN: Pillow and numpy are not installed');
  const out = ask(`
import io
from PIL import Image, ImageDraw
from visual_regression import judge, chosen, unsettled
def png(box=(10, 10, 30, 20), ink=(29, 78, 216), size=(100, 80), dot=None):
    im = Image.new('RGB', size, 'white'); d = ImageDraw.Draw(im); d.rectangle(box, fill=ink)
    if dot: d.point((90, 70), fill=dot)
    held = io.BytesIO(); im.save(held, 'PNG'); return held.getvalue()
def told(a, b):
    r = judge(a, b); r.pop('mask', None); return r
a = png()
out = {'same': told([a], [png()]), 'shade': told([a, a], [png(ink=(29, 78, 217))] * 2), 'shift': told([a, a], [png(box=(11, 10, 31, 20))] * 2), 'taller': told([a], [png(size=(100, 90))]),
  'two ways': told([a, png(dot='red')], [png(dot='blue'), a]), 'restless': told([a, png(dot='red')], [png(dot='blue'), png(dot='green')]),
  'restless and moved': told([a, png(dot='red')], [png(box=(11, 10, 31, 20), dot='blue'), png(box=(11, 10, 31, 20), dot='green')]),
  'draw on': [unsettled([a, png(dot='red')], [png(dot='blue'), png(dot='green')]), unsettled([a, a], [png(ink=(29, 78, 217))] * 2), unsettled([a, 'not drawn'], [a]), unsettled([a, a], [png(dot=(254, 254, 254))] * 2)],
  'only': chosen(['kit-map', 'recipe article', 'page gallery/index.html', 'page components/kit/map/examples/map.html'], 'kit-map,recipes,gallery')}`);
  assert.deepEqual([out.same.is, out['two ways'].is, out.restless.is], ['same', 'same', 'unsteady']);
  assert.deepEqual([out.shade.is, out.shade.pixels, out.shade.most, out.shade.box], ['changed', 21 * 11, 1, [10, 10, 31, 21]]);
  assert.deepEqual([out.shift.is, out.shift.pixels, out.shift.box], ['changed', 22, [10, 10, 32, 21]]);
  assert.deepEqual([out.taller.is, out.taller.pixels, out.taller.sizes], ['changed', 1000, [[100, 80], [100, 90]]]);
  assert.deepEqual([out['restless and moved'].is, out['restless and moved'].pixels], ['changed', 22]);
  assert.deepEqual(out['draw on'], [true, false, false, true]);
  assert.deepEqual(out.only, ['kit-map', 'recipe article', 'page gallery/index.html']);
  const calls = [[['HEAD', '--only', 'nope'], /nope/], ...[',', ' ', ''].map((only) => [['HEAD', '--only', only], /names nothing/]), [['nope-1'], /no such commit: nope-1/], [[], /name the commit/]];
  for (const [args, words] of calls) { const done = run('scripts/visual_regression.py', ...args); assert.equal(done.status, 2, args.join(' ')); assert.match(done.stderr, words); }
});

test('visual regression: a page that one side cannot draw is told once with its reason, a long page to its end', { skip }, (t) => {
  if (run('-c', 'import PIL, numpy').status !== 0) return t.skip('NOT_RUN: Pillow and numpy are not installed');
  const out = ask(`
import io
import visual_regression as v
from PIL import Image
def png(shade):
    held = io.BytesIO(); Image.new('RGB', (20, 10), (shade, 0, 0)).save(held, 'PNG'); return held.getvalue()
def told(before, after):
    v.tried = lambda browser, base, *rest: {'before': before, 'after': after}[base]
    rows = v.compare(None, ['before', 'after'], [('item', 'x')] * 2, 'kit-forms', 390)
    return [[r['is'], v.sentence(r)] for r in rows]
drawn = {'default light': png(1), 'long light': png(2)}
class Page:
    frames, viewport_size = [None], {'width': 390, 'height': 900}
    def evaluate(self, code): return 2 * v.TALLEST + 5
    def screenshot(self, clip, **more): return [clip['y'], clip['height']]
long = {'light': png(1), 'light, from 40,000 px': png(1), 'dark': png(1), 'dark, from 40,000 px': png(1)}
out = {'after': told(drawn, {'': 'Unexpected token'}), 'before': told({'': 'Unexpected token'}, drawn), 'both': told({'': 'one'}, {'': 'two'}), 'a view': told(drawn, {**drawn, 'long light': 'no such date'}), 'none': told({}, {}),
  'pieces': v.shoot(Page(), 'light'), 'end': told(long, {**long, 'light, from 40,000 px': png(9)})}`);
  assert.deepEqual(out.after, [['not drawn', 'kit-forms 390 px: not drawn in the working tree: Unexpected token']]);
  assert.deepEqual(out.before, [['not drawn', 'kit-forms 390 px: not drawn in the commit: Unexpected token']]);
  assert.deepEqual(out.both, [['not drawn', 'kit-forms 390 px: not drawn in the commit: one | not drawn in the working tree: two']]);
  assert.deepEqual(out['a view'].map(([is]) => is), ['same', 'not drawn']);
  assert.match(out['a view'][1][1], /long light 390 px: not drawn in the working tree: no such date/);
  assert.equal(out.none[0][0], 'not drawn');
  assert.deepEqual(out.pieces, { light: [0, 40000], 'light, from 40,000 px': [40000, 40000], 'light, from 80,000 px': [80000, 5] });
  assert.deepEqual(out.end.map(([is]) => is), ['same', 'changed', 'same']);
});
