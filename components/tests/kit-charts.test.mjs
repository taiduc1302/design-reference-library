import test from 'node:test';
import assert from 'node:assert/strict';
import * as kit from '../kit/charts/index.mjs';
import { numberFormat, seriesData, matrixData, describeSeries, KitChartError, approxTextWidth } from '../kit/charts/core.mjs';
import { labelPlan, resolveAxis } from '../kit/charts/line.mjs';
import { CASES } from '../kit/charts/examples/cases.mjs';
import { EQUIVALENCE, comparable } from '../kit/charts/examples/equivalence.mjs';
import { FERRY } from '../kit/charts/ferry.mjs';

const count = (html, needle) => html.split(needle).length - 1;
const throwsKit = (fn, pattern) => assert.throws(fn, (e) => e instanceof KitChartError && pattern.test(e.message), `expected KitChartError matching ${pattern}`);

// ------------------------------------------------------------------ SSR
test('every render function is pure: no document, window or navigator is touched', () => {
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof globalThis.window, 'undefined');
  for (const c of CASES) {
    const render = kit[`render${c.chart}`];
    assert.equal(typeof render, 'function', `render${c.chart} is exported`);
    assert.equal(typeof kit[`mount${c.chart}`], 'function', `mount${c.chart} is exported`);
    const html = render(c.data, c.options);
    assert.equal(typeof html, 'string');
    assert.match(html, /^<div class='kc kc--/, `${c.id}: kit root`);
    assert.match(html, /role='img'|role="img"|<img [^>]*alt=|<table|aria-label=/, `${c.id}: has a named graphic or table`);
    assert.equal(render(c.data, c.options), html, `${c.id}: deterministic`);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/, `${c.id}: no broken numbers in the markup`);
  }
});

test('gallery cases cover every exported chart and only fictional ferry data', () => {
  const charts = Object.keys(kit).filter((k) => k.startsWith('render')).map((k) => k.slice(6));
  for (const chart of charts) assert.ok(CASES.some((c) => c.chart === chart), `${chart} has a gallery case`);
  assert.equal(new Set(CASES.map((c) => c.id)).size, CASES.length, 'case ids are unique');
  assert.match(FERRY.name, /Harbourline Ferry Network/);
});

test('EXAMPLE_* inputs render', () => {
  for (const [name, example] of Object.entries(kit).filter(([k]) => k.startsWith('EXAMPLE_'))) {
    const chart = { LINE: 'LineChart', BAR: 'BarChart', SPARKLINE: 'Sparkline', DELTA_PILL: 'DeltaPill', RADAR: 'Radar', DONUT: 'Donut', WATERFALL: 'Waterfall', HEATMAP: 'Heatmap', TABLE: 'DataTable', AREA: 'AreaChart', TREND: 'TrendChart', SHARE: 'ShareRing', WAFFLE: 'Waffle' }[name.slice(8)];
    assert.ok(chart && kit[`render${chart}`], `${name} maps to a chart`);
    assert.match(kit[`render${chart}`](example.data, example.options), /^<div class='kc /);
  }
});

// ------------------------------------------------------------------ equivalence (markup level; pixels: scripts/qa_kit_charts.py)
test('fed the source page data, the kit markup contains the port markup unchanged', () => {
  let checked = 0;
  for (const [key, pair] of Object.entries(EQUIVALENCE)) {
    if (!pair.portHtml || !pair.kitHtml || pair.markup === false) continue;
    const port = comparable(pair.portHtml());
    const mine = comparable(pair.kitHtml());
    assert.ok(port.length > 200, `${key}: port markup present`);
    assert.ok(mine.includes(port), `${key}: kit markup differs from the port markup`);
    checked += 1;
  }
  assert.ok(checked >= 6);
});

// ------------------------------------------------------------------ numbers
test('numberFormat: decimals, locale separators, compact, grouping, sign', () => {
  const f = (v, o, d) => numberFormat('t', o, d)(v);
  assert.equal(f(59.75), '59.8');
  assert.equal(f(59.75, { locale: 'pt-BR' }), '59,8');
  assert.equal(f(59.75, { decimal: ',' }), '59,8');
  assert.equal(f(1234567.891, { format: { decimals: 2, grouping: true } }), '1,234,567.89');
  assert.equal(f(1234567.891, { locale: 'de-DE', format: { decimals: 2, grouping: true } }), '1.234.567,89');
  assert.equal(f(1234567.891, { decimal: ',', format: { decimals: 0, grouping: true } }), '1.234.568');
  assert.equal(f(2193000000, { format: { decimals: 2, compact: true } }), '2.19B');
  assert.equal(f(-1250, { format: { decimals: 1, compact: true, prefix: '$' } }), '-$1.3K');
  assert.equal(f(999, { format: { compact: true, decimals: 0 } }), '999');
  assert.equal(f(18, { format: { decimals: 0, sign: true } }), '+18');
  assert.equal(f(-7, { format: { decimals: 0, sign: true } }), '-7');
  assert.equal(f(91.5, { format: { suffix: '%' } }), '91.5%');
  assert.equal(f(0.05), '0.1', 'rounds half away from zero');
  assert.equal(f(-0.04), '-0.0', 'sign of the unrounded value, as DAX FORMAT and toFixed print it');
  assert.equal(f(null), '');
  assert.equal(f(3, { format: (v) => `${v} sailings` }), '3 sailings');
  assert.equal(f(12.5, {}, { decimals: 0 }), '13', 'chart defaults apply');
  throwsKit(() => f(1, { locale: 'not a locale' }), /options\.locale .* BCP 47/);
  throwsKit(() => f(1, { format: { decimals: 9 } }), /decimals must be an integer from 0 to 6/);
  throwsKit(() => f(1, { decimal: 'comma' }), /options\.decimal must be one character/);
  throwsKit(() => f(1, { format: 'percent' }), /options\.format must be an object/);
});

// ------------------------------------------------------------------ validation
test('helpful validation errors name the function, the path and the fix', () => {
  const ok = { categories: ['a', 'b'], series: [{ name: 'S', values: [1, 2] }] };
  throwsKit(() => kit.renderLineChart(null), /renderLineChart: data must be an object like \{ categories/);
  throwsKit(() => kit.renderLineChart({ categories: 'Jan', series: [] }), /data\.categories must be an array/);
  throwsKit(() => kit.renderLineChart({ categories: ['a', {}], series: [] }), /data\.categories\[1\] must be a string or a finite number/);
  throwsKit(() => kit.renderLineChart({ categories: ['a', 'b'], series: [{ name: 'S', values: [1] }] }), /data\.series\[0\]\.values \("S"\) has 1 values but data\.categories has 2/);
  throwsKit(() => kit.renderLineChart({ categories: ['a', 'b'], series: [{ values: [1, 2] }] }), /data\.series\[0\]\.name must be a non-empty string/);
  throwsKit(() => kit.renderLineChart({ categories: ['a', 'b'], series: [{ name: 'S', values: [1, '2'] }] }), /data\.series\[0\]\.values\[1\] \("S"\) must be a finite number or null \(missing\), got "2"/);
  throwsKit(() => kit.renderLineChart({ categories: ['a', 'b'], series: [{ name: 'S', values: [1, Infinity] }] }), /must be a finite number or null/);
  throwsKit(() => kit.renderLineChart({ categories: ['a', 'b'], series: [{ name: 'S', values: [1, 2], role: 'target' }] }), /role must be one of "primary", "benchmark", "series"/);
  throwsKit(() => kit.renderLineChart(ok, { style: 'neon' }), /options\.style "neon" is not available for this chart; use one of "city"/);
  throwsKit(() => kit.renderLineChart(ok, { width: -5 }), /options\.width must be a positive number/);
  throwsKit(() => kit.renderLineChart(ok, { axis: 'log' }), /options\.axis must be "smart", "data" or \{ min, max \}/);
  throwsKit(() => kit.renderLineChart(ok, { axis: { min: 5, max: 1 } }), /axis\.min \(5\) must not be greater than options\.axis\.max \(1\)/);
  throwsKit(() => kit.renderLineChart({ categories: ['a'], series: Array.from({ length: 7 }, (_, i) => ({ name: `S${i}`, values: [i] })) }), /has 7 series; this chart draws at most 6/);
  throwsKit(() => kit.renderLineChart({ categories: ['a'], series: [{ name: 'A', role: 'primary', values: [1] }, { name: 'B', role: 'primary', values: [2] }] }), /only one line carries the markers/);
  throwsKit(() => kit.renderLineChart({ categories: Array.from({ length: 241 }, (_, i) => i), series: [] }), /at most 240\. Aggregate/);
  throwsKit(() => kit.mountLineChart(null, ok), /mountLineChart: target must be a DOM element/);
  throwsKit(() => matrixData('renderHeatmap', { rows: ['a'], columns: ['x', 'y'], values: [[1]] }), /data\.values\[0\] \("a"\) must have one value per column \(2\), got 1/);
});

test('seriesData: roles default to one primary, missing values become null, empty is valid', () => {
  const n = seriesData('t', { categories: [2024, 2025], series: [{ name: 'A', values: [1, undefined] }, { name: 'B', values: [NaN, 4] }] });
  assert.deepEqual(n.series.map((s) => s.role), ['primary', 'series']);
  assert.deepEqual(n.series.map((s) => s.values), [[1, null], [null, 4]]);
  assert.deepEqual(n.labels, ['2024', '2025']);
  assert.equal(seriesData('t', { categories: [], series: [] }).empty, true);
  assert.equal(seriesData('t', FERRY.stress.allMissing).empty, true);
  assert.match(describeSeries(n, (v) => v.toFixed(1)), /2024: A 1\.0, B no data; 2025: A no data, B 4\.0\./);
});

// ------------------------------------------------------------------ line chart (City)
test('line chart, city: axis options and the smart axis of the report', () => {
  assert.deepEqual(resolveAxis('t', 'smart', [58.5, 61, 56.5, 60.4]), { min: 55, max: 62 }, 'the Executive Summary replica axis');
  assert.deepEqual(resolveAxis('t', 'data', [3, 9]), { min: 3, max: 9 });
  assert.deepEqual(resolveAxis('t', { min: 0 }, [3, 9]), { min: 0, max: 9, step: undefined });
  assert.deepEqual(resolveAxis('t', undefined, [-12, 130]), { min: -25, max: 145 }, 'negative values');
});

test('line chart, city: label-density rule keeps first, last and extremes, then drops overlaps by prominence', () => {
  const values = [5, 3, 4, 9, 9.1, 2, 6];
  const xs = values.map((_, i) => i * 60);
  const far = labelPlan(values, xs, values.map((v) => 100 - v * 10), values.map(() => 20));
  assert.deepEqual(far, [0, 1, 4, 5, 6], 'port rule (labelIndexes) when nothing overlaps');
  const near = labelPlan(values, values.map((_, i) => i * 12), values.map(() => 50), values.map(() => 20));
  assert.ok(near.includes(0) && near.includes(6), 'first and last survive');
  assert.ok(near.length < far.length, 'overlapping labels are dropped');
  assert.deepEqual(labelPlan(values, xs, xs, xs, false), []);
  assert.deepEqual(labelPlan([1, null, 3], [0, 1, 2], [0, 0, 0], [1, 1, 1], 'all'), [0, 2]);
});

test('line chart, city: ticks thin with the width; numeric categories give a continuous axis', () => {
  const ticks = (html) => [...html.matchAll(/class='cty-line__tick'[^>]*>([^<]*)</g)].map((m) => m[1]);
  assert.deepEqual(ticks(kit.renderLineChart(FERRY.punctualityByYear, { style: 'city' })), ['2016', '2018', '2020', '2022', '2024']);
  assert.deepEqual(ticks(kit.renderLineChart(FERRY.punctualityByYear, { style: 'city', width: 200 })), ['2020', '2025']);
  assert.deepEqual(ticks(kit.renderLineChart(FERRY.punctuality, { style: 'city' })), ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov']);
  assert.deepEqual(ticks(kit.renderLineChart(FERRY.punctuality, { style: 'city', width: 280 })), ['Jan', 'Jun', 'Nov']);
  const long = kit.renderLineChart(FERRY.stress.longLabels, { style: 'city', width: 320 });
  assert.match(long, /…<title>Harbour Loop via Old Customs Wharf/, 'truncated tick keeps the full label');
});

test('line chart, city: roles, legend rows, gaps, single point, empty', () => {
  const many = kit.renderLineChart(FERRY.stress.manySeries, { style: 'city' });
  assert.equal(count(many, "class='cty-line__bench'"), 2);
  assert.equal(count(many, "<path class='cty-line__city'"), 4);
  assert.match(many, /stroke-dasharray='5 4'/); assert.match(many, /stroke-dasharray='2 3'/);
  assert.match(many, /style='stroke:var\(--kc-series-2, #4A9B9B\)' data-kc-s='2'/);
  assert.equal(count(many, "<g class='cty-legend'"), 1);
  assert.equal(count(kit.renderLineChart(FERRY.stress.manySeries, { style: 'city', width: 320 }), "<g class='cty-legend'"), 2, 'legend wraps at 320 px');
  assert.equal(count(kit.renderLineChart(FERRY.ridership, { style: 'city', legend: false }), 'cty-legend'), 0);
  const gap = kit.renderLineChart({ categories: [1, 2, 3, 4], series: [{ name: 'A', values: [1, null, 3, 2] }] }, { style: 'city', labels: 'all' });
  assert.equal(count(gap, "class='cty-line__dot'"), 3, 'missing value: no marker');
  assert.equal(count(gap, "class='cty-line__label'"), 3);
  const single = kit.renderLineChart(FERRY.stress.single, { style: 'city', format: { decimals: 0 } });
  assert.equal(count(single, "class='cty-line__dot'"), 1);
  assert.match(single, />182<\/text>/);
  const empty = kit.renderLineChart(FERRY.stress.empty, { style: 'city', title: 'Ridership', emptyText: 'Nothing to show' });
  assert.match(empty, /aria-label='Ridership: no data'/); assert.match(empty, />Nothing to show</); assert.match(empty, /data-empty='true'/);
  assert.match(kit.renderLineChart(FERRY.stress.allMissing, { style: 'city' }), /No data/);
  const dense = kit.renderLineChart(FERRY.stress.manyPoints, { style: 'city', width: 440, format: { decimals: 0 } });
  assert.ok(count(dense, "class='cty-line__dot'") < 12, 'dense series: markers only at labelled points');
  assert.match(dense, /<desc>36 points\. Ridership: 151 \(Jan 23\) to 189 \(Dec 25\), low 149 \(Feb 23\), high 342 \(Aug 25\)\.<\/desc>/);
});

test('line chart: accessible name, description, hidden table and escaping', () => {
  const evil = { categories: ['<b>Q1</b>', "Q2'\"&"], series: [{ name: '<script>alert(1)</script>', values: [1, 2] }, { name: "O'Hara & Sons", role: 'benchmark', values: [2, 1] }] };
  for (const style of ['city', 'city-temporal']) {
    const html = kit.renderLineChart(evil, { style, title: 'T <img src=x onerror=1>', subtitle: '<i>s</i>', table: true, titleColor: 'red;background:url(x)' });
    assert.doesNotMatch(html, /<script|<img|<b>|<i>|onerror=1>/, `${style}: markup is escaped`);
    assert.doesNotMatch(html, /url\(x\)/, `${style}: unsafe colour is ignored`);
    assert.match(html, /role='img' aria-label='T &lt;img src=x onerror=1&gt;/);
    assert.match(html, /<desc>&lt;b&gt;Q1&lt;\/b&gt;: &lt;script&gt;/);
    assert.match(html, /<div class='kc-sr'><table><caption>T &lt;img/);
    assert.match(html, /<th scope='row'>Q2&#39;&quot;&amp;<\/th><td>2\.0<\/td><td>1\.0<\/td>/);
  }
});

test('line chart, city-temporal: value axis ticks, every category while it fits, opacity option', () => {
  const html = kit.renderLineChart(FERRY.ridership, { style: 'city-temporal', title: 'Ridership', format: { decimals: 0 } });
  assert.deepEqual([...html.matchAll(/class='cty-tc__value'[^>]*>([^<]*)</g)].map((m) => m[1]), ['150', '200', '250', '300', '350']);
  assert.equal(count(html, "class='cty-tc__cat'"), 12);
  assert.match(html, /stroke-opacity='0\.74'/);
  const narrow = kit.renderLineChart(FERRY.stress.manyPoints, { style: 'city-temporal', title: 'R', width: 320 });
  assert.ok(count(narrow, "class='cty-tc__cat'") <= 6, 'category labels thin out');
  assert.equal(count(narrow, "class='cty-tc__dot'"), 0, 'dense: line only');
  assert.match(kit.renderLineChart(FERRY.stress.empty, { style: 'city-temporal', title: 'R' }), /aria-label='R: no data'/);
  assert.ok(approxTextWidth('Harbour Loop', 12) > approxTextWidth('ill', 12));
});
