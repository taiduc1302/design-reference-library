import test from 'node:test';
import assert from 'node:assert/strict';
import * as kit from '../kit/charts/index.mjs';
import { numberFormat, seriesData, describeSeries, KitChartError, approxTextWidth } from '../kit/charts/core.mjs';
import { labelPlan, resolveAxis } from '../kit/charts/line.mjs';
import { CASES } from '../kit/charts/examples/cases.mjs';
import { EQUIVALENCE, comparable } from '../kit/charts/examples/equivalence.mjs';
import { FERRY } from '../kit/charts/ferry.mjs';
import { readFileSync } from 'node:fs';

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
    const chart = { LINE: 'LineChart', BAR: 'BarChart', SPARKLINE: 'Sparkline', DELTA_PILL: 'DeltaPill', STACKED_BAR: 'StackedBarChart', DONUT: 'DonutChart', WATERFALL: 'WaterfallChart', CALENDAR: 'CalendarChart', BULLET: 'BulletChart', SCATTER: 'ScatterChart' }[name.slice(8)];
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

// ------------------------------------------------------------------ bar / column chart (City)
test('bar chart, city vertical: reference line, baseline modes, grey ramp and highlight', () => {
  const rect = (html) => [...html.matchAll(/<rect data-kc-tone='(\w+)' x='([\d.]+)' y='([\d.]+)' width='([\d.]+)' height='([\d.]+)' fill='(#\w+)'/g)].map((m) => ({ tone: m[1], y: +m[3], h: +m[5], fill: m[6] }));
  const gap = kit.renderBarChart(FERRY.emissionsGap, { style: 'city', reference: { value: 0, label: 'Target' }, highlight: 'Harbour Loop', rampStep: 50, format: { decimals: 0, sign: true } });
  const bars = rect(gap);
  assert.deepEqual(bars.map((b) => b.tone), ['hl', 'r3', 'r1', 'r1', 'r4', 'r3'], 'highlight, then the report ramp: > step, > 0, > -step, else');
  assert.match(gap, /<line class='cty-cols__ref' x1='16' x2='537\.14' y1='98\.43' y2='98\.43'\/>/, 'mixed signs: reference line in the middle');
  assert.match(gap, />Target<\/text>/); assert.match(gap, />\+130<\/text>/); assert.match(gap, />-104<\/text>/);
  assert.ok(bars[3].y < 98.43 && bars[4].y === 98.43, 'positive columns rise, negative hang');
  const plain = kit.renderBarChart(FERRY.emissions, { style: 'city', format: { decimals: 0 } });
  assert.match(plain, /y1='178\.86' y2='178\.86'/, 'one-sided data: baseline at the bottom');
  assert.doesNotMatch(plain, /cty-cols__reflabel/);
  const centred = kit.renderBarChart(FERRY.emissions, { style: 'city', baseline: 'center', labelFit: false });
  assert.match(centred, /y1='98\.43' y2='98\.43'/, 'baseline: center keeps the report layout');
  const ref = kit.renderBarChart(FERRY.availability, { style: 'city', reference: { value: 92, label: 'Target 92 %' } });
  assert.match(ref, />97\.4<\/text>/, 'labels show the value, not the gap');
  assert.equal(rect(ref).filter((b) => b.y >= 98.43).length, 4, 'four vessels below the reference');
});

test('bar chart, city vertical: label fitting, limits and edge cases', () => {
  const cats = (html) => [...html.matchAll(/class='cty-cols__cat'[^>]*>([^<]*)</g)].map((m) => m[1]);
  const long = { categories: FERRY.stress.longLabels.categories, series: [FERRY.stress.longLabels.series[0]] };
  assert.ok(cats(kit.renderBarChart(long, { style: 'city', width: 320 })).every((c) => c.length <= 14 && c.endsWith('…')));
  assert.deepEqual(cats(kit.renderBarChart(long, { style: 'city', width: 320, labelFit: false })), long.categories, 'labelFit: false leaves the names whole (port layout)');
  const many = { categories: Array.from({ length: 40 }, (_, i) => `W${i + 1}`), series: [{ name: 'n', values: Array.from({ length: 40 }, (_, i) => (i % 7) - 3) }] };
  const html = kit.renderBarChart(many, { style: 'city', width: 320 });
  assert.equal(count(html, '<rect '), 40);
  assert.ok(cats(html).length <= 8, 'category labels thin out');
  assert.ok(count(html, "class='cty-cols__val'") <= 12, 'value labels stay on the extremes');
  throwsKit(() => kit.renderBarChart({ categories: Array.from({ length: 41 }, (_, i) => `c${i}`), series: [] }), /at most 40/);
  throwsKit(() => kit.renderBarChart(FERRY.ridership), /has 2 series; the bar chart draws one/);
  throwsKit(() => kit.renderBarChart(FERRY.emissions, { orientation: 'diagonal' }), /options\.orientation must be "vertical" or "horizontal"/);
  throwsKit(() => kit.renderBarChart(FERRY.emissions, { reference: 'avg' }), /options\.reference must be a number or \{ value, label \}/);
  throwsKit(() => kit.renderBarChart(FERRY.emissions, { sort: 'up' }), /options\.sort must be/);
  assert.match(kit.renderBarChart(FERRY.stress.empty, { style: 'city', title: 'Trips' }), /aria-label='Trips: no data'/);
  assert.match(kit.renderBarChart({ categories: ['a', 'b'], series: [{ name: 's', values: [0, 0] }] }, { style: 'city' }), /height='0\.5'/, 'all zero: hairline columns, no division by zero');
  assert.match(kit.renderBarChart({ categories: ['<i>x</i>'], series: [{ name: 's', values: [1] }] }, { style: 'city', reference: { label: '<b>r</b>' } }), /&lt;i&gt;x&lt;\/i&gt;[\s\S]*&lt;b&gt;r&lt;\/b&gt;|&lt;b&gt;r&lt;\/b&gt;[\s\S]*&lt;i&gt;x&lt;\/i&gt;/);
});

test('bar chart, city horizontal: ticks, label column, reference, sorting, negative values', () => {
  const html = kit.renderBarChart(FERRY.availability, { style: 'city', orientation: 'horizontal', title: 'Fleet availability', subtitle: 'by vessel', highlight: 'MV Gannet', reference: { value: 92, label: 'Target' }, format: { decimals: 1, suffix: '%' } });
  assert.match(html, /--cat:min\(50%, 76\.2px\);--gap:4px;--vl:35px;--inner:0\.75/, 'label column from the longest name, value column from the longest label');
  assert.equal(count(html, "class='cty-bc__grid'"), 2, 'gridlines at 50 and 100');
  assert.match(html, /class='cty-bc__ref' style='--p:0\.92'/);
  assert.match(html, /<ol class='cty-bc__rows' aria-label='Fleet availability; reference line: Target 92\.0%'>/);
  assert.match(html, /<li class='cty-bc__row' data-selected='true' data-kc-i='3'><span class='cty-bc__cat' title='MV Gannet'>/);
  const sorted = kit.renderBarChart(FERRY.emissionsGap, { style: 'city', orientation: 'horizontal', sort: 'desc', format: { decimals: 0 } });
  assert.deepEqual([...sorted.matchAll(/class='cty-bc__cat' title='([^']*)'/g)].map((m) => m[1]), ['Island Hopper', 'Lighthouse Line', 'Harbour Loop', 'North Quay', 'Airport Link', 'Estuary Shuttle']);
  assert.match(sorted, /--p:0;--fill:#E0E0E0'><\/span><span class='cty-bc__val' style='--p:0'>-104</, 'negative value: label, no bar');
  assert.doesNotMatch(kit.renderBarChart(FERRY.emissions, { style: 'city', orientation: 'horizontal' }), /figcaption/, 'no title: no header');
  assert.match(kit.renderBarChart({ categories: ['a'], series: [{ name: 's', values: [-5] }] }, { style: 'city', orientation: 'horizontal' }), /--p:0/, 'all negative: no NaN');
});

// ------------------------------------------------------------------ sparkline and delta pill
const svgOf = (html) => decodeURIComponent(html.match(/src="data:image\/svg\+xml[^,]*,([^"]+)"/)[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
const altOf = (html) => html.match(/alt="([^"]*)"/)?.[1];
const weeks = (values) => ({ categories: values.map((_, i) => `W${i + 1}`), series: [{ name: 'Trips', values }] });

test('sparkline: text alternative names range, low and peak; empty, single and gap states', () => {
  assert.equal(altOf(kit.renderSparkline(weeks([4, 2, 9, 5]))), 'Trips, W1–W4: 4.0 to 5.0, low 2.0 (W2), peak 9.0 (W3)');
  assert.equal(altOf(kit.renderSparkline(weeks([4]))), 'Trips, W1: 4.0');
  assert.match(kit.renderSparkline(weeks([null, null])), /data-empty='true'.*aria-label='Trips: no data'/);
  assert.match(altOf(kit.renderSparkline(weeks([null, 3, null, 6]))), /^Trips, W2–W4: 3\.0 to 6\.0/);
  assert.doesNotMatch(svgOf(kit.renderSparkline(weeks([5, 5, 5]))), /NaN|Infinity/);
});

test('sparkline: the selected dot follows the change and lowerIsBetter', () => {
  const dot = (options) => svgOf(kit.renderSparkline(weeks([4, 2, 9, 5]), options));
  assert.match(dot({ selected: 'W3' }), /#0066CC/);
  assert.match(dot({ selected: 'W2' }), /#C75B5B/);
  assert.doesNotMatch(dot({ selected: 'W2', lowerIsBetter: true }), /#C75B5B/);
  assert.match(dot({ selected: 'W2', colors: { bad: '#123456' } }), /#123456/);
  throwsKit(() => kit.renderSparkline(weeks([1, 2]), { selected: 'W9' }), /not one of data\.categories/);
  throwsKit(() => kit.renderSparkline(weeks([1, 2]), { markers: 'stars' }), /options\.markers/);
  throwsKit(() => kit.renderSparkline(weeks([1, 2]), { colors: { line: "red' onload='x" } }), /must be a CSS colour/);
  throwsKit(() => kit.renderSparkline({ categories: ['a'], series: [{ name: 'A', values: [1] }, { name: 'B', values: [2] }] }), /a sparkline draws one/);
});

test('delta pill: sign, highlight rules, missing previous value', () => {
  const pill = (data, options) => { const html = kit.renderDeltaPill(data, options); return { alt: altOf(html), svg: svgOf(html) }; };
  assert.equal(pill({ value: 12, previous: 10 }).alt, 'Change: +2.0 (10.0 to 12.0), better');
  assert.equal(pill({ value: 12, previous: 10 }, { lowerIsBetter: true }).alt, 'Change: +2.0 (10.0 to 12.0), worse');
  assert.equal(pill({ value: 10, previous: 10 }).alt, 'Change: +0.0 (10.0 to 10.0)');
  assert.match(pill({ delta: -3.25 }).svg, /-3\.3/);
  assert.equal(pill({ value: 5 }).alt, 'Change: no previous value');
  assert.match(pill({ value: 5 }).svg, /—/);
  assert.match(kit.renderDeltaPill({ value: null }), /data-empty='true'/);
  const series = weeks([10, 14, 13, 13.5, 9, 16, 15.8, 20]);
  assert.match(pill(series, { at: 'W8' }).alt, /among the three best changes/);
  assert.match(pill(series, { at: 'W5' }).alt, /among the three worst changes/);
  assert.equal(pill(series, { at: 'W4' }).alt, 'W4: +0.5 vs W3');
  throwsKit(() => kit.renderDeltaPill({ value: 1, previous: 2 }, { highlight: 'top3' }), /needs the series shape/);
  throwsKit(() => kit.renderDeltaPill({ value: '1' }), /data\.value must be a finite number/);
  throwsKit(() => kit.renderDeltaPill(series, { at: 'W99' }), /not one of data\.categories/);
});

test('delta pill: a long text is squeezed to stay inside the pill, a short one keeps the markup of the report (CYP-2)', () => {
  const svgOf = (html) => decodeURIComponent(html.match(/src="data:image\/svg\+xml[^,]*,([^"]*)"/)[1].replaceAll('&#39;', "'"));
  const pill = (delta, format) => svgOf(kit.renderDeltaPill({ delta }, { format: { sign: true, ...format } }));
  for (const [delta, format] of [[1.5], [-12.3], [100], [-1234.5], [12340.6], [1182000, { compact: true }]]) assert.doesNotMatch(pill(delta, format), /textLength/, String(delta));
  assert.match(pill(-123456.7), / textLength='61' lengthAdjust='spacingAndGlyphs' fill='#C62828'>-123456\.7<\/text>/, '4.0 + 7 × 7.7 + 2.9 = 60.8 units');
  assert.match(pill(12.5, { suffix: ' departures' }), / textLength='78' lengthAdjust='spacingAndGlyphs'/, 'at most 78 of the 90 units');
  assert.match(kit.renderDeltaPill({ delta: 12.5 }, { format: { suffix: ' departures', sign: true } }), /alt="Change: \+12\.5 departures, better"/);
});

test('sparkline and pill names are escaped', () => {
  const evil = { categories: ['a', 'b'], series: [{ name: '"><script>x</script>', values: [1, 2] }] };
  for (const html of [kit.renderSparkline(evil), kit.renderDeltaPill(evil)]) assert.doesNotMatch(html, /<script/);
});

test('line chart, city-temporal: benchmarkOpacity is a number from 0 to 1, nothing else reaches the markup', () => {
  const draw = (benchmarkOpacity) => kit.renderLineChart(FERRY.ridership, { style: 'city-temporal', benchmarkOpacity });
  assert.match(draw(0.5), /stroke-opacity='0\.5'/);
  assert.match(draw(0), /stroke-opacity='0'/);
  for (const bad of ["1' onload='alert(1)", '0.5', 2, -1, NaN]) throwsKit(() => draw(bad), /options\.benchmarkOpacity must be a number from 0 to 1/);
});

test('line chart, city-temporal: an axis step that cannot be drawn is refused instead of looping', () => {
  const draw = (step) => kit.renderLineChart(FERRY.ridership, { style: 'city-temporal', axis: { min: 0, max: 400, step } });
  assert.equal(count(draw(100), "class='cty-tc__grid'"), 5);
  for (const bad of [0, NaN, '50', Infinity, -100]) throwsKit(() => draw(bad), /options\.axis\.step must be a positive number/);
  throwsKit(() => draw(0.001), /options\.axis\.step \(0\.001\) gives more than 100 ticks/);
});

test('bar chart: highlight finds a numeric category', () => {
  const data = { categories: [2022, 2023, 2024], series: [{ name: 'Trips', values: [3, 1, 2] }] };
  for (const orientation of ['vertical', 'horizontal']) {
    const plain = kit.renderBarChart(data, { orientation });
    const marked = kit.renderBarChart(data, { orientation, highlight: 2024 });
    assert.notEqual(marked, plain, `${orientation}: the bar is marked`);
    assert.equal(marked, kit.renderBarChart(data, { orientation, highlight: '2024' }), `${orientation}: number and text are the same category`);
  }
});

test('numberFormat: compact goes up a unit when rounding reaches 1,000', () => {
  const f = (v, decimals = 1) => numberFormat('t', { format: { compact: true, decimals } })(v);
  assert.deepEqual([999960, 999.96, 999999999, -999960].map((v) => f(v)), ['1.0M', '1.0K', '1.0B', '-1.0M']);
  assert.deepEqual([999949, 999.94, 1000, 1e15].map((v) => f(v)), ['999.9K', '999.9', '1.0K', '1000.0T']);
  assert.equal(f(999600, 0), '1M');
});

test('a missing value breaks the line (README: null is a gap), in every style and in the sparkline', () => {
  const years = [2017, 2018, 2019, 2020, 2021, 2022];
  const one = (values, role) => ({ categories: years, series: [{ name: 'A', role, values }, { name: 'B', role: role === 'benchmark' ? 'primary' : 'series', values: years.map(() => 2) }] });
  const paths = (html, cls) => [...html.matchAll(new RegExp(`class='${cls}' d='([^']*)'`, 'g'))].map((m) => m[1]);
  for (const [style, solid, bench] of [['city', 'cty-line__city', 'cty-line__bench'], ['city-temporal', 'cty-tc__city', 'cty-tc__bench']]) {
    const d = paths(kit.renderLineChart(one([1, 2, null, 3, 2, 4], 'primary'), { style }), solid).find((p) => count(p, 'M') > 1);
    assert.ok(d, `${style}: the path starts again after the gap`);
    assert.deepEqual([count(d, 'M'), count(d, 'C')], [2, 3]);
    // Benchmarks have no markers: a value alone between two gaps still has to be visible.
    const [b] = paths(kit.renderLineChart(one([1, 2, null, 3, null, 4], 'benchmark'), { style }), bench);
    assert.deepEqual([count(b, 'M'), count(b, 'h4')], [3, 2], style);
  }
  const whole = svgOf(kit.renderSparkline(weeks([4, 2, 9, 5])));
  const broken = svgOf(kit.renderSparkline(weeks([4, 2, null, 5, 6, null, 3])));
  assert.equal(count(whole, "<polyline fill='none'"), 1);
  assert.equal(count(broken, "<polyline fill='none'"), 3);
  assert.doesNotMatch(broken, /NaN|undefined/);
});

// ------------------------------------------------------------------ styles "assisted" and "peaches"
const one = (values, name = 'Trips') => ({ categories: values.map((_, i) => `W${i + 1}`), series: [{ name, values }] });
const dOf = (html, needle) => [...html.matchAll(/<path d="([^"]*)"([^>]*)>/g)].filter((m) => m[2].includes(needle)).map((m) => m[1]);

test('every chart names its styles; a style a chart does not have is refused with the list', () => {
  assert.deepEqual(Object.keys(kit.LINE_STYLES), ['city', 'city-temporal', 'assisted', 'peaches', 'plain']);
  assert.deepEqual(Object.keys(kit.BAR_STYLES), ['city', 'assisted', 'peaches', 'plain']);
  assert.deepEqual(Object.keys(kit.SPARKLINE_STYLES), ['city', 'assisted', 'plain']);
  throwsKit(() => kit.renderSparkline(one([1, 2]), { style: 'peaches' }), /options\.style "peaches" is not available for this chart; use one of "city", "assisted"/);
  throwsKit(() => kit.renderDeltaPill({ value: 1, previous: 2 }, { style: 'assisted' }), /is not available for this chart; use one of "city"/);
});

test('assisted line: value axis steps are the nice steps of the source, checked against values worked out by hand', () => {
  const ticks = (html) => [...html.matchAll(/text-anchor="end" font-size="11" fill="#5e5e5e">([^<]*)</g)].map((m) => m[1]);
  // 7.4 … 12.8 with 0 in view: 12.8 / 5 = 2.56 -> step 3 (1, 2, 3, 5, 10 ladder) -> 0, 3, …, 15
  assert.deepEqual(ticks(kit.renderLineChart(one([7.4, 9.2, 12.8]), { style: 'assisted', format: { decimals: 1, prefix: '$', suffix: 'B' } })), ['$0B', '$3B', '$6B', '$9B', '$12B', '$15B']);
  // minimum fixed at 18, top 24.1: 6.1 / 5 = 1.22 -> step 1 -> 18 … 25
  assert.deepEqual(ticks(kit.renderLineChart(one([21.1, 24.1]), { style: 'assisted', axis: { min: 18 }, format: { suffix: '%' } })), ['18%', '19%', '20%', '21%', '22%', '23%', '24%', '25%']);
  // the ladder is 1, 2, 3, 5, 10 (below 1.5, 2.5, 4, 7): -40 … 130 -> 170 / 5 = 34 -> step 30 -> -60 … 150
  assert.deepEqual(ticks(kit.renderLineChart(one([-40, 130]), { style: 'assisted', format: { decimals: 0 } })), ['-60', '-30', '0', '30', '60', '90', '120', '150']);
  // 0.3 … 1.2 -> 1.2 / 5 = 0.24 -> step 0.2; a step with decimals prints them, with the locale's separator
  assert.deepEqual(ticks(kit.renderLineChart(one([0.3, 1.2]), { style: 'assisted', locale: 'de-DE' })), ['0', '0,2', '0,4', '0,6', '0,8', '1', '1,2']);
  assert.deepEqual(kit.assistedAxis('t', { min: 0, max: 100 }, [12, 40]).ticks, [0, 20, 40, 60, 80, 100]);
});

test('assisted line: wrong options are refused by name', () => {
  const data = one([3, 5, 4]);
  const draw = (options) => kit.renderLineChart(data, { style: 'assisted', ...options });
  throwsKit(() => draw({ surface: 'neon' }), /options\.surface must be "dark" or "paper", got "neon"/);
  throwsKit(() => draw({ axis: 'smart' }), /options\.axis must be "nice" or \{ min, max \} in the "assisted" style/);
  throwsKit(() => draw({ axis: { min: 9 } }), /options\.axis leaves no room for the values: the axis would run from 9 to 5/);
  throwsKit(() => draw({ axis: { max: '10' } }), /options\.axis\.max must be a finite number/);
  for (const bad of [0, 1.5, -2, '4']) throwsKit(() => draw({ categoryStep: bad }), /options\.categoryStep must be a whole number of 1 or more/);
  throwsKit(() => draw({ padding: { right: -1 } }), /options\.padding\.right must be a number of CSS pixels from 0 to 400/);
  throwsKit(() => draw({ padding: { inner: 3 } }), /options\.padding\.inner is not a side/);
  throwsKit(() => draw({ labels: 'some' }), /options\.labels must be "all", "last" or "none"/);
  throwsKit(() => draw({ area: 'yes' }), /options\.area must be true or false/);
  throwsKit(() => draw({ markers: 'extremes' }), /options\.markers must be true or false in the "assisted" style/);
  throwsKit(() => draw({ measure: 12 }), /options\.measure must be a function/);
  throwsKit(() => draw({ colors: { series: "red' onload='x" } }), /options\.colors\.series must be a CSS colour/);
  throwsKit(() => draw({ colors: { line: '#fff' } }), /options\.colors\.line is not a colour role of this chart; use series, benchmark, bar, highlight/);
  assert.match(draw({ colors: { series: ['#123456'] }, area: true }), /stroke="#123456"[\s\S]*|stop-color="#123456" stop-opacity="0.38"/);
});

test('assisted line: a missing value is a gap in the line and in its area; a lone value stays visible', () => {
  const data = one([4, 6, null, 5, null, 7, 8]);
  const plain = kit.renderLineChart(data, { style: 'assisted', markers: false, labels: 'none', area: true });
  const [line] = dOf(plain, 'stroke="#2BFF88"');
  assert.deepEqual([count(line, 'M'), count(line, 'h4')], [3, 1], 'two runs and one 4 px stroke for the value between the gaps');
  const [areaPath] = dOf(plain, 'fill="url(#');
  assert.deepEqual([count(areaPath, 'M'), count(areaPath, 'Z')], [2, 2], 'the area closes under each run');
  const marked = kit.renderLineChart(data, { style: 'assisted', markers: true, labels: 'all' });
  assert.equal(count(dOf(marked, 'stroke="#2BFF88"')[0], 'h4'), 0, 'with markers the lone value is its marker');
  assert.equal(count(marked, '<circle '), 5);
  assert.match(marked, /<desc>W1: 4\.0; W2: 6\.0; W3: no data; /);
  assert.doesNotMatch(plain + marked, /NaN|undefined|Infinity/);
});

test('assisted and peaches: element ids are safe, stable and differ between charts', () => {
  const a = kit.renderLineChart(one([1, 2, 3]), { style: 'assisted', area: true });
  const b = kit.renderLineChart(one([1, 2, 4]), { style: 'assisted', area: true });
  const idOf = (html) => html.match(/<clipPath id="([^"]+)c">/)[1];
  assert.match(idOf(a), /^kc[0-9a-z]+$/);
  assert.notEqual(idOf(a), idOf(b), 'different data, different ids');
  assert.equal(a, kit.renderLineChart(one([1, 2, 3]), { style: 'assisted', area: true }), 'same input, same markup');
  assert.notEqual(idOf(a), idOf(kit.renderLineChart(one([1, 2, 3]), { style: 'assisted', area: true, width: 400 })), 'another size has its own clip path');
  const named = kit.renderLineChart(one([1, 2, 3]), { style: 'assisted', area: true, id: 'rev' });
  assert.match(named, /<linearGradient id="revg"/); assert.match(named, /fill="url\(#revg\)"/); assert.match(named, /<g clip-path="url\(#revc\)">/);
  assert.match(kit.renderLineChart(one([1, 2, 3]), { style: 'peaches', id: 'trend-1' }), /<linearGradient id="trend-1-areaGrad"[\s\S]*fill="url\(#trend-1-areaGrad\)"/);
  assert.match(kit.renderSparkline(one([1, 2, 3]), { style: 'assisted', id: 'k1' }), /id="k1g"[\s\S]*id="k1c"/);
  for (const style of ['assisted', 'peaches']) {
    for (const bad of ['1st', 'a b', 'x"y', "a'b", 'a)b', '', 7, 'x'.repeat(65)]) throwsKit(() => kit.renderLineChart(one([1, 2, 3]), { style, id: bad }), /options\.id must start with a letter/);
  }
  assert.equal(kit.chartId('t', {}, ['a', 1]), kit.chartId('t', {}, ['a', 1]));
  assert.notEqual(kit.chartId('t', {}, ['a', 1]), kit.chartId('t', {}, ['a', 2]));
});

test('assisted and peaches: every chart has a name and a text alternative, and caller text is escaped', () => {
  const evil = { categories: ['<b>Q1</b>', "Q2'\"&", 'Q3'], series: [{ name: '<script>alert(1)</script>', values: [1, 2, 3] }] };
  const two = { categories: evil.categories, series: [evil.series[0], { name: "O'Hara & <i>Sons</i>", values: [2, 1, 3] }] };
  const charts = [
    kit.renderLineChart(evil, { style: 'assisted', title: 'T <img src=x onerror=1>', table: true }),
    kit.renderLineChart(evil, { style: 'peaches', title: 'T <img src=x onerror=1>', subtitle: '<i>s</i>', badge: '<u>b</u>', callouts: { high: '<b>H</b>', low: 'L' }, changeLabels: ['<i>up</i>', 'down'], table: true }),
    kit.renderBarChart(evil, { style: 'assisted', title: 'T <img src=x onerror=1>', table: true }),
    kit.renderBarChart(two, { style: 'peaches', title: 'T <img src=x onerror=1>', subtitle: '<i>s</i>', hint: '<u>h</u>', table: true }),
    kit.renderSparkline(evil, { style: 'assisted', title: 'T <img src=x onerror=1>' }),
  ];
  for (const html of charts) {
    assert.doesNotMatch(html, /<script|<img|<b>|<i>|<u>|onerror=1>/);
    assert.match(html, /role=["']img["'] aria-label=["']T &lt;img src=x onerror=1&gt;/);
    assert.match(html, /&lt;b&gt;Q1&lt;\/b&gt;/, 'the text alternative names the categories');
  }
  assert.match(charts[0], /<desc>&lt;b&gt;Q1&lt;\/b&gt;: 1\.0; Q2&#39;&quot;&amp;: 2\.0; Q3: 3\.0\.<\/desc>/);
  assert.match(charts[3], /aria-label='T &lt;img src=x onerror=1&gt;\. &lt;b&gt;Q1&lt;\/b&gt;: &lt;script&gt;alert\(1\)&lt;\/script&gt; 33%, O&#39;Hara &amp; &lt;i&gt;Sons&lt;\/i&gt; 67%; /);
  assert.match(charts[4], /aria-label="T &lt;img src=x onerror=1&gt;, &lt;b&gt;Q1&lt;\/b&gt;–Q3: 1\.0 to 3\.0, low 1\.0 \(&lt;b&gt;Q1&lt;\/b&gt;\), peak 3\.0 \(Q3\)"/);
  for (const html of charts.slice(0, 4)) assert.match(html, /<div class='kc-sr'><table><caption>T &lt;img/);
  assert.match(kit.renderLineChart(evil, { style: 'assisted', description: 'Rising all year.' }), /<desc>Rising all year\.<\/desc>/);
  assert.match(kit.renderLineChart(evil, { style: 'peaches', description: 'Rising all year.' }), /<desc>Rising all year\.<\/desc>/);
  for (const [fn, data, style] of [['renderLineChart', FERRY.stress.empty, 'assisted'], ['renderLineChart', FERRY.stress.allMissing, 'peaches'], ['renderBarChart', FERRY.stress.empty, 'assisted'], ['renderBarChart', FERRY.stress.empty, 'peaches'], ['renderSparkline', FERRY.stress.empty, 'assisted']]) {
    const html = kit[fn](data, { style, title: 'Trips' });
    assert.match(html, /data-empty='true'/, `${fn} ${style}`);
    assert.match(html, /aria-label=["']Trips: no data["']/, `${fn} ${style}`);
  }
});

test('assisted line: series roles, legend, labels and the room for the last label', () => {
  const many = kit.renderLineChart(FERRY.stress.manySeries, { style: 'assisted', markers: false, labels: 'none' });
  assert.equal(count(many, 'stroke-dasharray="4 4"'), 2, 'first benchmark in the line and in the legend');
  assert.equal(count(many, 'stroke-dasharray="2 3"'), 2, 'second benchmark');
  assert.equal(count(many, 'h14'), 6, 'six legend marks');
  assert.ok(new Set([...kit.renderLineChart(FERRY.stress.manySeries, { style: 'assisted', width: 320 }).matchAll(/<path d="M[\d.]+ (\d+)h14"/g)].map((m) => m[1])).size >= 3, 'the legend wraps at 320 px');
  assert.equal(count(many, 'stroke="#2BFF88"'), 2, 'primary line and its legend mark');
  assert.match(many, /stroke="#f1f1f1" stroke-width="2"/);
  assert.equal(count(kit.renderLineChart(FERRY.ridership, { style: 'assisted', legend: false }), 'h14'), 0);
  const paper = kit.renderLineChart(FERRY.ridership, { style: 'assisted', surface: 'paper' });
  assert.match(paper, /data-kc-surface='paper'/); assert.match(paper, /stroke="#12b76a" stroke-width="2"/); assert.doesNotMatch(paper, /#2BFF88/);
  const last = kit.renderLineChart(one([5, 6, 7.25]), { style: 'assisted', labels: 'last', markers: false });
  assert.equal(count(last, '<circle '), 1); assert.match(last, /font-weight="600" fill="#f1f1f1">7\.3<\/text>/);
  const dense = kit.renderLineChart(FERRY.stress.manyPoints, { style: 'assisted', width: 320 });
  assert.equal(count(dense, '<circle '), 1, '36 points: no markers, the last value is marked');
  assert.ok(count(dense, 'fill="#5e5e5e">') - count(dense, 'text-anchor="end" font-size="11" fill="#5e5e5e"') <= 8, 'category labels thin out');
  const long = kit.renderLineChart(FERRY.stress.longLabels, { style: 'assisted' });
  assert.match(long, /text-anchor="start" font-size="11" fill="#5e5e5e">Harbour Loop vi…<title>Harbour Loop via Old Customs Wharf/, 'a shortened first label starts at the edge and keeps its full text');
  // with a measurer the plot edge follows the real label width: 8 + widest tick label + 8
  const wide = kit.renderLineChart(one([1, 2]), { style: 'assisted', measure: (text) => text.length * 10 });
  assert.match(wide, /<path d="M46 /, 'the widest tick label ("0.5") is 3 characters = 30 px: 8 + 30 + 8');
});

test('assisted bars: order, accent, gaps, negative values, limits', () => {
  const names = (html) => [...html.matchAll(/font-size="13" font-weight="500" fill="[^"]*">([^<]*)</g)].map((m) => m[1]);
  const sorted = kit.renderBarChart(FERRY.emissions, { style: 'assisted', sort: 'desc', format: { decimals: 0 } });
  assert.deepEqual(names(sorted), ['Estuary Shuttle', 'Airport Link', 'North Quay', 'Harbour Loop', 'Lighthouse Line', 'Island Hopper'], 'drawn bottom row first, as the source does');
  assert.equal(count(sorted, 'fill="#12b76a"'), 1, 'the largest bar is accented');
  assert.match(sorted, /fill="#12b76a"\/><text [^>]*>530</);
  assert.equal(count(kit.renderBarChart(FERRY.emissions, { style: 'assisted', highlight: false }), 'fill="#12b76a"'), 0);
  assert.match(kit.renderBarChart(FERRY.emissions, { style: 'assisted', highlight: 'North Quay', format: { decimals: 0 } }), /fill="#12b76a"\/><text [^>]*>388</);
  const gap = kit.renderBarChart({ categories: ['a', 'b', 'c'], series: [{ name: 's', values: [4, null, -2] }] }, { style: 'assisted', format: { decimals: 0 } });
  assert.equal(count(gap, '<path d="M') - count(gap, 'stroke-width="1"'), 2, 'the missing value has no bar');
  assert.match(gap, />–<\/text>/); assert.match(gap, /<desc>a: 4; b: no data; c: -2\.<\/desc>/);
  assert.equal(count(gap, 'stroke="rgba(32,37,46,0.08)"'), 1, 'negative values: a zero line');
  const long = kit.renderBarChart({ categories: FERRY.stress.longLabels.categories, series: [FERRY.stress.longLabels.series[0]] }, { style: 'assisted', width: 320 });
  assert.match(long, /…<title>Harbour Loop via Old Customs Wharf/);
  throwsKit(() => kit.renderBarChart(FERRY.emissions, { style: 'assisted', orientation: 'vertical' }), /the "assisted" style draws horizontal bars only/);
  throwsKit(() => kit.renderBarChart(FERRY.ridership, { style: 'assisted' }), /has 2 series; the bar chart draws one/);
  throwsKit(() => kit.renderBarChart(FERRY.emissions, { style: 'assisted', sort: 'up' }), /options\.sort must be/);
  throwsKit(() => kit.renderBarChart(FERRY.emissions, { style: 'assisted', surface: 'night' }), /options\.surface must be "dark" or "paper"/);
  assert.doesNotMatch(kit.renderBarChart({ categories: ['a', 'b'], series: [{ name: 's', values: [0, 0] }] }, { style: 'assisted' }), /NaN|Infinity/);
});

test('assisted sparkline: gap, single value, colour', () => {
  const broken = kit.renderSparkline(one([4, 2, null, 5, 6, null, 3]), { style: 'assisted' });
  assert.deepEqual([count(dOf(broken, 'stroke="#2BFF88"')[0], 'M'), count(dOf(broken, 'fill="url(#')[0], 'Z')], [3, 2]);
  assert.match(broken, /aria-label="Trips, W1–W7: 4\.0 to 3\.0, low 2\.0 \(W2\), peak 6\.0 \(W5\)"/);
  assert.match(kit.renderSparkline(one([4]), { style: 'assisted' }), /aria-label="Trips, W1: 4\.0"/);
  assert.match(kit.renderSparkline(one([4, 5]), { style: 'assisted', colors: { line: '#abcdef' }, width: 120, height: 30 }), /width="120" height="30"[\s\S]*stroke="#abcdef"/);
  assert.doesNotMatch(kit.renderSparkline(one([5, 5, 5]), { style: 'assisted' }) + kit.renderSparkline(one([-5, -2]), { style: 'assisted' }), /NaN|Infinity/);
  throwsKit(() => kit.renderSparkline(one([1, 2]), { style: 'assisted', colors: { area: '#fff' } }), /options\.colors\.area is not a colour role/);
});

test('peaches line: one series, call-outs, change marks, gaps, single value, dense labels', () => {
  const data = one([10, 12, 9, 15, 14, 20]);
  const html = kit.renderLineChart(data, { style: 'peaches', format: { decimals: 0 } });
  assert.match(html, />PEAK<\/text><rect [^>]*><\/rect><text [^>]*>20<\/text>/); assert.match(html, />LOW<\/text><rect [^>]*><\/rect><text [^>]*>9<\/text>/);
  // changes on the previous value: +20.0, -25.0, +66.7, -6.7, +42.9 %; the two largest rises and falls are marked unless a call-out stands there
  assert.deepEqual([...html.matchAll(/font-size="7px" font-weight="600"[^>]*>([^<]*)</g)].map((m) => m[1]), ['+66.7%', '-6.7%'], 'W6 (+42.9) and W3 (-25.0) carry the call-outs');
  assert.equal(count(html, 'class="wt-yr'), 6); assert.equal(count(html, 'class="wt-yr wt-yr-hi"'), 2);
  assert.doesNotMatch(html, /wt-hdr/, 'no title, no header');
  assert.match(kit.renderLineChart(data, { style: 'peaches', title: 'Trips', subtitle: 'per week', badge: 'TRIPS' }), /class='wt-hdr'>[\s\S]*>TRIPS<[\s\S]*>Trips<[\s\S]*>per week<[\s\S]*>Rise<[\s\S]*>Fall</);
  assert.doesNotMatch(kit.renderLineChart(data, { style: 'peaches', title: 'Trips', header: false }), /wt-hdr/);
  assert.match(kit.renderLineChart(data, { style: 'peaches', callouts: { high: 'BEST', low: 'WORST' } }), />BEST<[\s\S]*>WORST</);
  const quiet = kit.renderLineChart(data, { style: 'peaches', callouts: false, changeMarks: false });
  assert.equal(count(quiet, 'wt-tip-box') + count(quiet, 'stroke-dasharray="3,2"'), 0);
  const zero = kit.renderLineChart(one([-4, 6, 2]), { style: 'peaches', axis: 'zero' });
  assert.match(zero, /stroke-dasharray="4,3" stroke-opacity="0\.35"><\/line><text [^>]*>0<\/text>/);
  const gap = kit.renderLineChart(one([4, 6, null, 5, null, 7, 8]), { style: 'peaches' });
  const d = gap.match(/<path d="([^"]*)" class="wt-line">/)[1];
  assert.deepEqual([count(d, 'M'), count(d, 'h0')], [3, 1], 'three runs, the lone value is a round-capped point');
  assert.equal(count(gap, 'class="wt-hdot"'), 5); assert.match(gap, /<desc>W1: 4\.0; W2: 6\.0; W3: no data;/);
  const single = kit.renderLineChart(one([182]), { style: 'peaches', format: { decimals: 0 } });
  assert.equal(count(single, 'wt-tip-box'), 0); assert.match(single, />182<\/text>/); assert.match(single, /<circle cx="285" cy="[\d.]+" r="3" fill="#6B5D52">/);
  const dense = kit.renderLineChart(FERRY.stress.manyPoints, { style: 'peaches', width: 320 });
  assert.ok(count(dense, 'class="wt-yr') <= 9, 'category labels thin out');
  assert.ok(dense.includes('class="wt-yr wt-yr-hi">Aug 25<'), 'the call-outs keep their category label');
  assert.doesNotMatch(html + gap + single + dense + zero, /NaN|undefined|Infinity/);
  throwsKit(() => kit.renderLineChart(FERRY.ridership, { style: 'peaches' }), /the "peaches" style draws one series .* got 2\. Use style "city" or "assisted"/);
  throwsKit(() => kit.renderLineChart(data, { style: 'peaches', axis: 'smart' }), /options\.axis must be "data" or "zero", got "smart"/);
  throwsKit(() => kit.renderLineChart(data, { style: 'peaches', callouts: 'yes' }), /options\.callouts must be true or false or \{ high, low \}/);
  throwsKit(() => kit.renderLineChart(data, { style: 'peaches', changeMarks: 2 }), /options\.changeMarks must be true or false/);
  throwsKit(() => kit.renderLineChart(data, { style: 'peaches', changeLabels: ['up'] }), /options\.changeLabels must be two captions/);
  throwsKit(() => kit.renderLineChart(data, { style: 'peaches', colors: { line: 'url(x)' } }), /options\.colors\.line must be a CSS colour/);
});

test('peaches bars: two parts per row, focus, highlight, rows without data, refusals', () => {
  const html = kit.renderBarChart(FERRY.ticketChannels, { style: 'peaches', title: 'Ticket sales by channel' });
  const widths = [...html.matchAll(/class='wtb-seg wtb-(?:exp|imp)' style='width:(\d+)%/g)].map((m) => +m[1]);
  // 412 / (412 + 221) = 65.09 %, 198 / 403 = 49.13 %, 96 / 283 = 33.92 %, 61 / 203 = 30.05 %, 88 / 159 = 55.35 %, 143 / 182 = 78.57 %
  assert.deepEqual(widths, [65, 35, 49, 51, 34, 66, 30, 70, 55, 45, 79, 21]);
  assert.match(html, /role='img' aria-label='Ticket sales by channel\. Harbour Loop: Online 65%, Counter 35%; North Quay: Online 49%, Counter 51%; /);
  assert.equal(kit.renderBarChart({ categories: ['a'], series: [{ name: 'x', values: [1] }, { name: 'y', values: [1] }] }, { style: 'peaches' }).match(/width:(\d+)%/)[1], '50', 'a tie rounds up for the first part, as in the source');
  const focus = kit.renderBarChart(FERRY.ticketChannels, { style: 'peaches', focusSeries: 'Counter', highlight: 'North Quay' });
  assert.match(focus, /background:rgba\(212,168,106,0\.25\)'><span class='wtb-pct'><\/span>/, 'the part out of focus is a tint without its percentage');
  assert.equal(count(focus, "style='opacity:0.35'"), 5); assert.equal(count(focus, "style='opacity:1'"), 1);
  const holes = kit.renderBarChart({ categories: ['a', 'b', 'c'], series: [{ name: 'x', values: [3, null, 0] }, { name: 'y', values: [1, 2, 0] }] }, { style: 'peaches' });
  assert.equal(count(holes, "data-kc-none='true'"), 2, 'a missing part and a row with nothing to split keep an empty track');
  assert.match(holes, /aria-label='x and y\. a: x 75%, y 25%; b: no data; c: no data\.'/);
  assert.match(kit.renderBarChart({ categories: FERRY.stress.longLabels.categories, series: [{ name: 'x', values: [1, 2, 3, 4] }, { name: 'y', values: [4, 3, 2, 1] }] }, { style: 'peaches', width: 400 }), /class='wtb-body' style='--kc-label:160px'/, 'long names widen the label column up to 40 %');
  assert.doesNotMatch(kit.renderBarChart({ categories: ['North', 'South'], series: FERRY.ticketChannels.series.map((s) => ({ name: s.name, values: s.values.slice(0, 2) })) }, { style: 'peaches' }), /--kc-label/, 'short names keep the 54 px of the source');
  assert.match(kit.renderBarChart(FERRY.ticketChannels, { style: 'peaches', colors: { first: '#224466' }, focusSeries: 'Online' }), /background:#224466;opacity:0\.22'/);
  throwsKit(() => kit.renderBarChart(FERRY.emissions, { style: 'peaches' }), /data\.series must hold exactly two series, the two parts of each row .* got 1/);
  throwsKit(() => kit.renderBarChart({ categories: ['a'], series: [1, 2, 3].map((v) => ({ name: `s${v}`, values: [v] })) }, { style: 'peaches' }), /has 3 series; the "peaches" style draws 2/);
  throwsKit(() => kit.renderBarChart({ categories: ['a'], series: [{ name: 'x', values: [-1] }, { name: 'y', values: [2] }] }, { style: 'peaches' }), /data\.series "x" has a negative value \(-1\) for "a"/);
  throwsKit(() => kit.renderBarChart(FERRY.ticketChannels, { style: 'peaches', focusSeries: 'Phone' }), /options\.focusSeries must be the name of one of the two series \("Online" or "Counter"\)/);
  throwsKit(() => kit.renderBarChart(FERRY.ticketChannels, { style: 'peaches', orientation: 'vertical' }), /the "peaches" style draws horizontal share bars only/);
  throwsKit(() => kit.renderBarChart(FERRY.ticketChannels, { style: 'peaches', colors: { third: '#fff' } }), /options\.colors\.third is not a colour role of this chart; use first, second/);
});

// ------------------------------------------------------------------ findings of the review of 2026-12-25
const CHART_STYLES = [['renderLineChart', { style: 'city' }], ['renderLineChart', { style: 'city-temporal' }], ['renderLineChart', { style: 'assisted' }], ['renderLineChart', { style: 'peaches' }],
  ['renderBarChart', { style: 'city' }], ['renderBarChart', { style: 'city', orientation: 'horizontal' }], ['renderBarChart', { style: 'assisted' }], ['renderSparkline', { style: 'city' }], ['renderSparkline', { style: 'assisted' }]];

test('ids: two charts that differ only in an option never point at the same gradient or clip path (R1)', () => {
  const idsOf = (html) => [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const data = one([1, 2, 3, 4]);
  const cases = {
    'assisted line': ['renderLineChart', { style: 'assisted', area: true }, [{ padding: { left: 120, top: 90 } }, { colors: { series: '#ff0000' } }, { labels: 'last' }, { axis: { min: -5 } }, { format: { decimals: 3 } }, { measure: (s) => s.length * 9 }]],
    'peaches line': ['renderLineChart', { style: 'peaches' }, [{ colors: { line: '#ff0000' } }, { axis: 'zero' }, { callouts: false }]],
    'assisted sparkline': ['renderSparkline', { style: 'assisted' }, [{ colors: { line: '#ff0000' } }, { surface: 'paper' }]],
  };
  for (const [name, [fn, base, variants]] of Object.entries(cases)) {
    const drawn = [{}, ...variants].map((v) => kit[fn](data, { ...base, ...v }));
    const ids = drawn.map(idsOf);
    assert.ok(ids.every((list) => list.length >= 1), `${name}: the drawing has ids`);
    assert.equal(new Set(ids.flat()).size, ids.flat().length, `${name}: ${ids.map((x) => x[0]).join(' ')}`);
    drawn.forEach((html, k) => { for (const [, ref] of html.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids[k].includes(ref), `${name}: url(#${ref}) is defined in the same chart`); });
    assert.equal(drawn[1], kit[fn](data, { ...base, ...variants[0] }), `${name}: the same input gives the same markup`);
    assert.doesNotMatch(drawn.join(''), /\u0000/, `${name}: no placeholder is left`);
  }
});

test('very small, very large and close values draw in every style, with a bounded number of steps (R2)', () => {
  for (const values of [[1e-5, 2e-5], [1e-6, 2e-6], [1e-7, -2e-7], [1e-9, 2e-9, 3e-9], [1e-60, 2e-60], [0.001, 0.004], [1e15, 1e15 + 1], [1e60, 3e60], [1e17, 1e17], [0, 0]]) {
    for (const [fn, options] of CHART_STYLES) {
      const html = kit[fn](one(values), options);
      assert.doesNotMatch(html, /NaN|undefined|Infinity/, `${fn} ${JSON.stringify(options)} ${values}`);
      assert.ok(html.length < 9000, `${fn} ${JSON.stringify(options)} ${values}: ${html.length} characters of markup`);
    }
  }
  for (const v of [1.7e308, -1e101, 1e-101]) for (const [fn, options] of CHART_STYLES) throwsKit(() => kit[fn](one([1, v]), options), /values\[1\] \("Trips"\) is .*Give the values in another unit/);
  // steps worked out by hand: 0…3e-9 in about five steps of 5e-10; 0…2e-7 in steps of 5e-8
  assert.deepEqual(kit.assistedAxis('t', 'nice', [1e-9, 2e-9, 3e-9]), { min: 0, max: 3e-9, interval: 5e-10, ticks: [0, 5e-10, 1e-9, 1.5e-9, 2e-9, 2.5e-9, 3e-9] });
  assert.deepEqual(kit.assistedAxis('t', { min: 1, max: 1.0000001 }, [1, 1.00000005]).ticks, [1, 1.00000002, 1.00000004, 1.00000006, 1.00000008, 1.0000001]);
  assert.match(kit.renderLineChart(one([1e-7, 2e-7]), { style: 'assisted', format: { suffix: ' g' } }), />1\.5e-7 g<\/text>/, 'axis labels name the small steps');
  throwsKit(() => kit.assistedAxis('t', { min: 1e16, max: 1e16 + 2 }, [1e16]), /too close together/);
  // the temporal style: gridlines at their value, not at the value rounded to two decimals (0.002, 0.004 → 0)
  const ys = [...kit.renderLineChart(one([0.001, 0.006]), { style: 'city-temporal', format: { decimals: 3 } }).matchAll(/class='cty-tc__value'[^>]* y='([\d.]+)'>([^<]*)</g)].map((m) => [Number(m[1]), m[2]]);
  assert.deepEqual(ys.map((y) => y[1]), ['0', '0.002', '0.004', '0.006']);
  assert.equal(new Set(ys.map((y) => y[0])).size, 4, 'four gridlines at four heights');
});

test('peaches line: a rise from 0 has no percentage (R3)', () => {
  const html = kit.renderLineChart(one([0, 5, 3, 8, 2, 9]), { style: 'peaches', callouts: false });
  assert.doesNotMatch(html, /[+-]0\.0%/);
  // changes: 0→5 none, 5→3 -40, 3→8 +166.7, 8→2 -75, 2→9 +350
  assert.deepEqual([...html.matchAll(/font-size="7px" font-weight="600"[^>]*>([^<]*)</g)].map((m) => m[1]).sort(), ['+166.7%', '+350.0%', '-40.0%', '-75.0%']);
  assert.doesNotMatch(kit.renderLineChart(one([0, 5, 3]), { style: 'peaches', callouts: false }), /\+0\.0%/, 'no mark for the rise from 0');
  assert.match(kit.renderLineChart(one([4, 4, 5]), { style: 'peaches', callouts: false }), />\+0\.0%</, 'an unchanged value is a change of 0 %');
  const rows = (values) => kit.LINE_STYLES.peaches(seriesData('t', one(values)), { format: { decimals: 0 } }, {}).points.map((p) => p.rows[1]?.value);
  assert.deepEqual(rows([0, 5, 4, 0, -3, 0, 0]), [undefined, '+5', '-20.0%', '-100.0%', '-3', '+100.0%', '+0.0%'], 'the tooltip gives the difference instead');
});

test('a refusal names the limit of the style that was asked for (R4)', () => {
  const six = { categories: ['a'], series: Array.from({ length: 6 }, (_, i) => ({ name: `S${i}`, values: [i] })) };
  throwsKit(() => kit.renderLineChart(six, { style: 'peaches' }), /^renderLineChart: the "peaches" style draws one series .* got 6\. Use style "city" or "assisted"/);
  throwsKit(() => kit.renderLineChart(six, { style: 'city' }), /the "city" style draws at most 4 solid lines \(1 primary \+ 3 series\) and 2 benchmarks; got 6 solid lines/);
});

test('bar charts: a highlight that names no category is refused in every style (R5)', () => {
  const two = { categories: ['a', 'b'], series: [{ name: 'x', values: [1, 2] }, { name: 'y', values: [3, 4] }] };
  const first = { categories: two.categories, series: [two.series[0]] };
  for (const [data, options] of [[two, { style: 'peaches' }], [first, { style: 'assisted' }], [first, { style: 'city' }], [first, { style: 'city', orientation: 'horizontal' }]]) {
    throwsKit(() => kit.renderBarChart(data, { ...options, highlight: 'nope' }), /options\.highlight "nope" is not one of data\.categories/);
    for (const highlight of ['a', false, null, undefined]) assert.match(kit.renderBarChart(data, { ...options, highlight }), /^<div class='kc /);
    assert.match(kit.renderBarChart({ categories: [], series: [] }, { ...options, highlight: 'a' }), /data-empty='true'/, 'no rows yet: the empty state, not an error');
  }
});

test('maxLabelChars and sort are checked, and the share bars can be sorted (R6)', () => {
  for (const [fn, options] of CHART_STYLES.slice(0, 4)) for (const bad of [0, 1, -3, 1.5, 'x', NaN]) throwsKit(() => kit[fn](one([1, 2]), { ...options, maxLabelChars: bad }), /options\.maxLabelChars must be a whole number of 2 or more/);
  assert.match(kit.renderLineChart({ categories: ['Lighthouse', 'b'], series: [{ name: 's', values: [1, 2] }] }, { style: 'assisted', maxLabelChars: 5 }), />Ligh…<title>Lighthouse</);
  const data = { categories: ['a', 'b', 'c', 'd'], series: [{ name: 'x', values: [1, 3, null, 2] }, { name: 'y', values: [3, 1, 2, 2] }] }; // shares of x: 25, 75, none, 50 %
  const order = (o) => [...kit.renderBarChart(data, { style: 'peaches', ...o }).matchAll(/class='wtb-label'[^>]*>([^<]*)</g)].map((m) => m[1]).join('');
  assert.deepEqual([order({}), order({ sort: false }), order({ sort: 'desc' }), order({ sort: 'asc' }), order({ sort: 'desc', focusSeries: 'y' })], ['abcd', 'abcd', 'bdac', 'adbc', 'adbc']);
  throwsKit(() => kit.renderBarChart(data, { style: 'peaches', sort: 'x' }), /options\.sort must be "desc", "asc" or false, got "x"/);
});

test('the catalogue shows the kit with the options of EXAMPLE_LINE, character for character', () => {
  // the exported example page is written from these values: a damaged character there is a damaged title for the reader
  const meta = JSON.parse(readFileSync(new URL('../../catalog/library-index.meta.json', import.meta.url), 'utf8')).items['kit-charts'];
  for (const key of ['render_args', 'mount_args']) assert.deepEqual(meta.primary[key][1].value, kit.EXAMPLE_LINE.options, `primary.${key}`);
  const index = JSON.parse(readFileSync(new URL('../../catalog/library-index.json', import.meta.url), 'utf8')).items.find((item) => item.id === 'kit-charts');
  assert.doesNotMatch(JSON.stringify(index), /\u00e2\u20ac|\u00c3[\u0080-\u00bf]/, 'no UTF-8 text read as Windows-1252 in the generated entry');
});

