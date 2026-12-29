import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { baseOf, boxOf, commandOf, drawable as draws, editable, examplesOf, filesOf, findItems, linksOf, notDrawn, readJson, readOptions, sentenceOf, snippetOf, stillOf, valueAt, wordsOf } from '../gallery/workbench-model.mjs';

const index = JSON.parse(readFileSync(new URL('../catalog/library-index.json', import.meta.url), 'utf8'));
const drawable = index.items.filter(draws);
const load = (path) => import(new URL(`../${path}`, import.meta.url));

test('every item with a render function has a default example, and every example draws', async () => {
  assert.ok(drawable.length >= 31, String(drawable.length)); let all = 0; const refusedAll = [];
  for (const item of drawable) {
    const [mod, fixtures] = await Promise.all([load(item.entrypoint), load(filesOf(item).fixtures)]); const list = examplesOf(item, fixtures, mod); refusedAll.push(...examplesOf(item, fixtures).filter((e) => !list.some((x) => x.id === e.id)).map((e) => `${item.id}/${e.id}`));
    assert.equal(list[0].id, 'default', item.id); assert.equal(new Set(list.map((e) => e.id)).size, list.length, item.id);
    for (const e of list) {
      all += 1; const at = `${item.id}/${e.id}`; if (e.mount) assert.equal(typeof mod[e.mount], 'function', `${at}: ${e.mount}`);
      let html; assert.doesNotThrow(() => { html = mod[e.render](e.input, e.options); }, at); assert.equal(typeof html, 'string', at); assert.ok(html.length > 40, at); assert.doesNotMatch(html.replace(/<style[\s\S]*?<\/style>/g, ''), />\s*(undefined|NaN|\[object Object\])\s*</, at);
    }
  }
  assert.ok(all >= 183, String(all)); assert.deepEqual(refusedAll, ['city-ranking-cells/noCity', 'city-trend-sparkline/noCity']);
});

test('kits: every example goes to its own function', async () => {
  const get = async (id) => { const item = index.items.find((i) => i.id === id); return examplesOf(item, await load(item.primary.fixture_module)); };
  const charts = await get('kit-charts'); assert.deepEqual(charts.map((e) => e.render).sort(), ['renderBarChart', 'renderBulletChart', 'renderCalendarChart', 'renderDeltaPill', 'renderDonutChart', 'renderLineChart', 'renderScatterChart', 'renderSparkline', 'renderStackedBarChart', 'renderWaterfallChart']); assert.ok(charts.every((e) => e.options));
  assert.deepEqual((await get('kit-diagram')).map((e) => [e.id, e.render]), [['default', 'renderDiagram'], ['architecture', 'renderDiagram'], ['quadrant', 'renderDiagram'], ['sequence', 'renderDiagram']]);
  assert.deepEqual((await get('kit-print')).map((e) => e.render), ['renderDocument', 'renderDocument', 'renderDocument']); assert.ok((await get('kit-dashboard')).some((e) => e.mount === 'mountDataTable' || e.render === 'renderDataTable'));
  assert.deepEqual((await get('city-ranking-cells'))[0].before, ['gap']);
});

test('code to copy: stylesheets, call and data, and nothing that ends the script', () => {
  const item = { id: 'x-y', css: ['components/a.css'], entrypoint: 'components/a.mjs' }; const e = { render: 'renderA', mount: 'mountA', before: ['gap'], input: { a: '</script><b>\u2028' }, options: { theme: 'dark' } };
  const code = snippetOf(item, e, undefined, '../lib/'); assert.match(code, /href="\.\.\/lib\/components\/a\.css"/); assert.match(code, /mountA\(host, "gap", input, options\);/); assert.equal(code.split('</script>').length, 2); assert.doesNotMatch(code, /\u2028/);
  const first = (options, unread) => snippetOf(item, e, { input: 1, options, unread }).split('\n')[0]; const frame = readFileSync(new URL('../gallery/workbench-frame.html', import.meta.url), 'utf8');
  assert.match(first({ theme: 'dark' }), /^<!-- theme "dark": the page around it needs a dark ground, for example body \{/); assert.match(first({ theme: 'auto' }, ['stile']), /^<!-- theme "auto": .* @media \(prefers-color-scheme: dark\) \{ body \{/); for (const theme of ['dark', 'auto']) { const [, colours] = /body (\{[^}]*\})/.exec(first({ theme })); assert.ok(frame.includes(`body[data-ground='${theme}'] ${colours}`), 'the ground of the preview'); }
  for (const [options, unread] of [[{ theme: 'light' }], [{ theme: 'constructor' }], [{}], [{ theme: 'dark' }, ['theme']], [{ theme: 'auto' }, ['theme']]]) assert.match(first(options, unread), /^<link /, `${JSON.stringify(options)}, not read: ${unread}`);
  assert.match(snippetOf(item, { ...e, mount: null, before: [] }, { input: 1 }), /host\.innerHTML = renderA\(input\);/); assert.equal(commandOf(item), 'python scripts/export_component.py --id x-y --out <your project>');
});

test('code to copy: the box of the preview, a name of its own for every part, keys that survive', () => {
  const of = (id) => index.items.find((i) => i.id === id); const e = { render: 'renderA', mount: 'mountA', before: [], input: { a: 1 }, options: undefined }; const idOf = (code) => /<div id="([\w-]+)"/.exec(code)[1];
  for (const [id, box] of [['city-dimension-card', 'width:222px;max-width:100%;height:191px;overflow:hidden'], ['peaches-trade-tower', 'width:min(100%,198px)'], ['peaches-tutorial', 'position:relative;width:min(100%,1012px);aspect-ratio:1012/599'], ['city-yoy-pill', 'display:inline-block;vertical-align:middle'], ['kit-charts', '']]) {
    assert.equal(boxOf(of(id)), box); for (const text of [snippetOf(of(id), e), stillOf(of(id), '<b>x</b>')]) { assert.equal(text.includes(` style="${box}"`), box !== '', id); assert.match(text, /href="\.\/design-reference-library\/components\//); }
  }
  const [a, b, again] = [e, { ...e, render: 'renderB', mount: 'mountB' }, e].map((x) => idOf(snippetOf(of('kit-charts'), x))); assert.notEqual(a, b); assert.equal(a, again); assert.notEqual(a, idOf(snippetOf(of('kit-charts'), e, { input: { a: 2 } }))); assert.match(snippetOf(of('kit-charts'), e), new RegExp(`querySelector\\('#${a}'\\)`));
  const data = JSON.parse('{"__proto__": {"x": 1}, "t": "\\"__proto__\\": 1"}'); const source = /const input = ([\s\S]*?);\nconst host/.exec(snippetOf(of('kit-charts'), e, { input: data }))[1]; assert.deepEqual(Object.keys(Function(`return ${source}`)()), ['__proto__', 't']);
  for (const [text, base] of [['', './'], ['vendor/lib', './vendor/lib/'], ['../lib/', '../lib/'], ['/lib', '/lib/'], [' a\\b ', './a/b/'], ['my "lib\'s"', './my%20%22lib%27s%22/'], ['https://host/x', 'https://host/x/']]) assert.equal(baseOf(text), base, text);
});

const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);
test('the box of the copied code is the box of the example page of the export', { skip: python ? false : 'NOT_RUN: python not found on PATH' }, () => {
  const code = 'import json, sys; sys.path.insert(0, "scripts"); sys.dont_write_bytecode = True; from export_component import host_css; print(json.dumps({i["id"]: host_css(i) for i in json.load(open("catalog/library-index.json", encoding="utf-8"))["items"]}))';
  const r = spawnSync(python, ['-c', code], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); const exported = JSON.parse(r.stdout); const flat = (css) => css.replace(/background:[^;]*;?/, '').replace(/\s*([:;/,])\s*/g, '$1').replace(/;$/, '').trim();
  for (const item of drawable) assert.equal(flat(exported[item.id]), flat(boxOf(item)).replace('position:relative;', ''), item.id); assert.match(exported['city-tutorial'], /aspect-ratio/);
});

test('every item: pages that exist, each once, and what is not drawn is named', async () => {
  for (const item of index.items) { const links = linksOf(item); assert.ok(links.length, item.id); assert.equal(new Set(links.map(([f]) => f)).size, links.length, item.id); for (const [f] of links) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f); assert.ok(commandOf(item).startsWith('python '), item.id); }
  for (const kit of index.items.filter((i) => i.kind === 'kit')) { const folder = kit.entrypoint.replace('index.mjs', 'examples/'); assert.deepEqual(linksOf(kit).map(([f]) => f).filter((f) => f.endsWith('.html')).sort(), (existsSync(new URL(`../${folder}`, import.meta.url)) ? readdirSync(new URL(`../${folder}`, import.meta.url)) : []).filter((f) => f.endsWith('.html')).map((f) => folder + f).sort(), kit.id); }
  const left = async (id) => { const item = index.items.find((i) => i.id === id); return notDrawn(item, examplesOf(item, await load(item.primary.fixture_module))); };
  assert.deepEqual(await left('kit-overlays'), ['attachMenu', 'attachTooltip', 'createToaster', 'openCommandMenu', 'openDialog']); assert.deepEqual(await left('kit-diagram'), []); assert.ok((await left('city-notifications-panel')).includes('renderInsightsPanel'));
  const tutorial = index.items.find((i) => i.id === 'city-tutorial'); assert.equal(examplesOf(tutorial, await load(tutorial.primary.fixture_module)).length, 35);
});

test('wrong input: a sentence', () => {
  assert.equal(readOptions(''), undefined); assert.deepEqual(readOptions('{"a": 1}'), { a: 1 }); for (const bad of ['null', '5', '[]', '"x"']) assert.throws(() => readOptions(bad), /Options must be an object/);
  for (const accident of [() => null.x, () => { const { a } = null; return a; }, () => [...{}], () => ({}).map(), () => new Array(-1), () => new Date(NaN).toISOString()]) { let e; try { accident(); } catch (x) { e = x; } assert.match(sentenceOf(e), /^The component cannot read this data: .*\(/, e.message); }
  for (const own of ['nodes must be a list with at least 1', 'options.stile is not an option; use width', 'cards[0].value is not a number']) assert.equal(sentenceOf(new TypeError(own)), own);
});

test('paths, JSON and search', () => {
  assert.equal(valueAt({ A: { b: [5, 6] } }, 'A.b[1]'), 6); for (const bad of ['A.c', 'A.constructor', 'B', 'a-b', '', undefined]) assert.throws(() => valueAt({ A: {} }, bad), /fixture/); for (const [from, path] of [[null, 'A'], [{}, 'constructor']]) assert.throws(() => valueAt(from, path), /no fixture at/); const loop = {}; loop.a = loop; assert.equal(editable(loop), null); assert.equal(readJson(undefined, 'Data'), undefined); assert.equal(findItems([{ id: 'a', title: 'A' }], null).length, 1); assert.equal(findItems([{ id: 'a', title: 'A' }], 'a').length, 1); assert.throws(() => filesOf({}), /not a library file/); assert.equal(wordsOf('EXAMPLE_ONE_PAGER'), 'one pager'); assert.equal(wordsOf('firstYear'), 'first year');
  assert.equal(editable({ a: 1 }), '{\n  "a": 1\n}'); assert.equal(editable({ a: () => 1 }), null); assert.equal(editable({ a: NaN }), null); assert.equal(editable('x'.repeat(70000)), null); assert.equal(editable(undefined), '');
  assert.equal(readJson(' ', 'Options'), undefined); assert.throws(() => readJson('{a', 'Input'), /^Error: Input is not valid JSON/);
  assert.ok(findItems(index.items, 'gantt').some((i) => i.id === 'kit-schedule')); assert.equal(findItems(index.items, 'gantt', 'page').length, 0); assert.equal(findItems(index.items, '').length, index.items.length);
  for (const bad of ['https://host/x.mjs', '../x.mjs', 'components/../x.mjs', '//host/x', 'components/./x', 'scripts/x.mjs']) assert.throws(() => filesOf({ entrypoint: bad, css: [] }), /not a library file/, bad);
});
