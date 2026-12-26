import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { commandOf, editable, examplesOf, filesOf, findItems, readJson, snippetOf, valueAt, wordsOf } from '../gallery/workbench-model.mjs';

const index = JSON.parse(readFileSync(new URL('../catalog/library-index.json', import.meta.url), 'utf8'));
const drawable = index.items.filter((i) => i.primary?.render && i.primary.fixture);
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
  assert.ok(all >= 100, String(all)); assert.deepEqual(refusedAll, ['city-ranking-cells/noCity', 'city-trend-sparkline/noCity']);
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
  assert.match(snippetOf(item, { ...e, mount: null, before: [] }, { input: 1 }), /host\.innerHTML = renderA\(input\);/); assert.equal(commandOf(item), 'python scripts/export_component.py --id x-y --out <your project>');
});

test('paths, JSON and search', () => {
  assert.equal(valueAt({ A: { b: [5, 6] } }, 'A.b[1]'), 6); for (const bad of ['A.c', 'A.constructor', 'B', 'a-b', '', undefined]) assert.throws(() => valueAt({ A: {} }, bad), /fixture/); assert.equal(wordsOf('EXAMPLE_ONE_PAGER'), 'one pager'); assert.equal(wordsOf('firstYear'), 'first year');
  assert.equal(editable({ a: 1 }), '{\n  "a": 1\n}'); assert.equal(editable({ a: () => 1 }), null); assert.equal(editable({ a: NaN }), null); assert.equal(editable('x'.repeat(70000)), null); assert.equal(editable(undefined), '');
  assert.equal(readJson(' ', 'Options'), undefined); assert.throws(() => readJson('{a', 'Input'), /^Error: Input is not valid JSON/);
  assert.ok(findItems(index.items, 'gantt').some((i) => i.id === 'kit-schedule')); assert.equal(findItems(index.items, 'gantt', 'page').length, 0); assert.equal(findItems(index.items, '').length, index.items.length);
  for (const bad of ['https://host/x.mjs', '../x.mjs', 'components/../x.mjs', '//host/x', 'components/./x', 'scripts/x.mjs']) assert.throws(() => filesOf({ entrypoint: bad, css: [] }), /not a library file/, bad);
});
