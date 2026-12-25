import test from 'node:test';
import assert from 'node:assert/strict';
import { divide, formatDax, daxText, denseRankDesc, smartAxis, executiveSummaryMeasures, trendMeasures, compareMeasures, rankingMeasures, barChartColor, subtract } from '../fidelity/city-dashboard/city-data.mjs';
import { renderPageHeader, renderDimensionCard, renderLivabilityCard, renderLineHeader, escapeHtml } from '../fidelity/city-dashboard/city-page-html.mjs';
import { monotonePath, labelIndexes, renderLineChart } from '../fidelity/city-dashboard/city-native.mjs';
import { renderExecutiveSummary, EXEC_LAYOUT, TILE_ORDERS } from '../fidelity/city-dashboard/city-dashboard.mjs';
import { REPLICA, BASE, STATES } from '../fidelity/city-dashboard/fixtures.mjs';

test('formatDax follows DAX FORMAT sections and rounding', () => {
  assert.equal(formatDax(59.75, '0.0'), '59.8');
  assert.equal(formatDax(-0.045, '0%'), '-5%');
  assert.equal(formatDax(0.0187, '+0.0%;-0.0%'), '+1.9%');
  assert.equal(formatDax(-0.1, '+0.0;-0.0'), '-0.1');
  assert.equal(formatDax(0, '+0.0;-0.0'), '+0.0');
  assert.equal(formatDax(null, '0.0'), '');
  assert.equal(daxText(0.1 + 0.2), '0.3');
  assert.equal(subtract(null, 4), -4);
  assert.equal(subtract(null, null), null);
  assert.equal(divide(null, 5, 0), null);
  assert.equal(divide(5, null, 0), 0);
  assert.equal(divide(5, 0), null);
});

test('replica fixture reproduces the figures on the author screenshot', () => {
  const s = executiveSummaryMeasures(REPLICA.data, REPLICA);
  assert.equal(formatDax(s['Avg Livability Score'], '0.0'), '59.8');
  assert.equal(formatDax(s['All Cities Avg Livability'], '0.0'), '57.9');
  assert.equal(s['Gap with Sign'], '+1.9');
  assert.equal(s['Rank Display'], '#5');
  assert.equal(s['Rank Context'], 'out of 12 cities');
  assert.equal(s['Performance Tier'], 'Middle Tier');
  assert.equal(s.strongest.name, 'Housing Affordability');
  assert.equal(s.strongest.gapText, '-13.3 vs avg');
  assert.equal(s.weakest.name, 'Green Space');
  assert.equal(s.weakest.gapText, '-4.5 vs avg');
  const t = trendMeasures(REPLICA.data, REPLICA);
  assert.equal(t['Analysis - Trend Direction'], 'stable');
  assert.equal(formatDax(t['Analysis - Period Change %'], '+0.0%;-0.0%'), '+1.9%');
  assert.equal(formatDax(t['Analysis - YoY Change'], '+0.0;-0.0'), '-0.1');
  assert.deepEqual(t.axis, { min: 55, max: 62 });
});

test('rank, tier, smart axis and colour rules follow the DAX', () => {
  assert.equal(denseRankDesc([5, 7, 7, 3], 5), 2);
  assert.equal(denseRankDesc([5, 7, 7, 3], null), null);
  // range 4.5 → 15 % padding, rounding factor 1
  assert.deepEqual(smartAxis([{ city: 56.5, benchmark: 61 }]), { min: 55, max: 62 });
  // range 25 → 8 % padding, rounding factor 2
  assert.deepEqual(smartAxis([{ city: 30, benchmark: 55 }]), { min: 28, max: 58 });
  assert.equal(barChartColor(3, false), '#4A5D66');
  assert.equal(barChartColor(-1, false), '#A0B1BA');
  assert.equal(barChartColor(-5, false), '#C5D1D8');
  assert.equal(barChartColor(null, false), '#F0F0F0');
  assert.equal(barChartColor(-5, true), '#0066CC');
});

test('trend direction thresholds are ±2 points between 2015 and 2024', () => {
  const data = { cities: [{ city: 'A' }, { city: 'B' }], rows: [] };
  for (const [y, v] of [[2015, 50], [2024, 52.5]]) data.rows.push({ city: 'A', year: y, LivabilityComposite: v }, { city: 'B', year: y, LivabilityComposite: 40 });
  assert.equal(trendMeasures(data, { city: 'A', metricOrder: 0 })['Analysis - Trend Direction'], 'improving');
  data.rows[2].LivabilityComposite = 47.9;
  assert.equal(trendMeasures(data, { city: 'A', metricOrder: 0 })['Analysis - Trend Direction'], 'declining');
});

test('compare and ranking measures pick the leader and the biggest gain', () => {
  const c = compareMeasures(BASE.data, BASE);
  assert.equal(c.columns.length, 12);
  assert.ok(c.topValue >= c.selectedValue);
  const r = rankingMeasures(BASE.data, BASE);
  assert.equal(r.rows.length, 12);
  assert.equal(r.rows[0].rank, 1);
  assert.equal(r.cityRank, 5);
});

test('every value is escaped in the ported measures', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const header = renderPageHeader({ title: 'Executive Summary', city: evil, metricOrder: 0, year: 2024 });
  assert.ok(!header.includes('<img'));
  assert.ok(header.includes(escapeHtml(evil)));
  const card = renderDimensionCard({ name: evil, value: 1, gapText: '1 vs avg' }, 'strongest');
  assert.ok(!card.includes('<img'));
  const page = renderExecutiveSummary({ ...BASE, city: evil });
  assert.ok(!page.includes('<img src=x'));
  assert.throws(() => renderPageHeader({ title: 'Unknown' }));
});

test('cards keep the author markup and the Gap colour rule', () => {
  const s = executiveSummaryMeasures(REPLICA.data, REPLICA);
  const html = renderLivabilityCard(s);
  assert.match(html, /font-size:25px;font-weight:700;color:#1a1a1a;line-height:1;margin-bottom:3px'>59\.8</);
  assert.match(html, /color:#0066CC'>\+1\.9</);
  const weak = renderDimensionCard(s.weakest, 'weakest');
  assert.match(weak, /Analysis based on -5% variance/);
  assert.match(weak, /stroke='#C75B5B'/);
});

test('line chart: monotone path, labels at ends and extremes, accessible description', () => {
  assert.equal(monotonePath([[0, 0], [10, 10]]).startsWith('M0,0C'), true);
  assert.deepEqual(labelIndexes([58.7, 58.5, 59.36, 60.69, 61, 59.83, 58.8, 59.2, 59.9, 59.8]), [0, 1, 4, 6, 8, 9]);
  const t = trendMeasures(REPLICA.data, REPLICA);
  const svg = renderLineChart({ series: t.series, axis: t.axis, decimal: ',' });
  assert.match(svg, /role='img'/);
  assert.match(svg, />61,0</);
  assert.equal((svg.match(/class='cty-line__tick'/g) || []).length, 5); // 2016, 2018, … 2024
  assert.match(renderLineChart({ series: [], axis: {} }), /no data/);
});

test('metric tile images: a URL that names another host without https is dropped, a relative path is kept', () => {
  const srcs = (tileImages) => [...renderExecutiveSummary({ ...BASE, tileImages }).matchAll(/<img src='([^']*)' alt=''>/g)].map((m) => m[1]);
  assert.deepEqual(srcs({ 0: 'https://img.example/a.webp', 1: './b.png', 2: '../c.jpg', 4: '/static/d.png' }), ['https://img.example/a.webp', './b.png', '../c.jpg', '/static/d.png']);
  assert.deepEqual(srcs({ 0: 'img/a.png' }), ['img/a.png'], 'a bare relative path, as in the other ports');
  for (const bad of ['//other.example/x.png', '/\\other.example/x.png', '/a\tb.png', 'http://other.example/x.png', 'javascript:alert(1)', 'data:text/html,x', '', 5, null]) {
    assert.deepEqual(srcs({ 0: bad }), [], String(bad));
  }
  assert.equal(renderExecutiveSummary({ ...BASE, tileImages: {} }), renderExecutiveSummary(BASE), 'no images: the placeholder art, unchanged');
});

test('page assembly uses the report geometry and every state renders', () => {
  assert.deepEqual([EXEC_LAYOUT.livability.x, EXEC_LAYOUT.livability.y, EXEC_LAYOUT.livability.w, EXEC_LAYOUT.livability.h], [243, 114.44, 222, 173]);
  assert.ok(EXEC_LAYOUT.toggle.z > EXEC_LAYOUT.lineHeader.z, 'toggle must stay above the chart header');
  assert.deepEqual(TILE_ORDERS, [0, 1, 2, 4]);
  for (const [name, input] of Object.entries({ BASE, REPLICA, ...STATES })) {
    const html = renderExecutiveSummary(input);
    assert.ok(html.includes("data-page='Executive Summary'"), name);
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html), `${name} must not reference the network`);
  }
  assert.match(renderExecutiveSummary(STATES.compare), /data-visual='columnChart'/);
  assert.match(renderExecutiveSummary(STATES.ranking), /<table class='cty-table cty-table--cells'>.*10y Trend.*Yoy.*Gap/s);
  assert.equal((renderExecutiveSummary(STATES.ranking).match(/<img class="crc/g) ?? []).length, 36, 'three ported cell images per city');
  assert.match(renderLineHeader(trendMeasures(BASE.data, { ...BASE, metricOrder: 4 }), { city: 'X', metricOrder: 4 }), /Emissions is/);
});

test('an idPrefix that could leave its attribute is refused by the Executive Summary', () => {
  for (const idPrefix of ['"><img src=x onerror=1>', "a' onload='x", 'x y', '1a', 5]) {
    assert.throws(() => renderExecutiveSummary(BASE, { idPrefix }), /idPrefix must start with a letter/);
  }
  assert.equal(renderExecutiveSummary(BASE, { idPrefix: '' }), renderExecutiveSummary(BASE));
  assert.match(renderExecutiveSummary(BASE, { idPrefix: 'second' }), /id='second-cty-clip'/);
});

test('tile images: an address that the shared rule accepts is shown, whatever characters it holds', () => {
  const src = (url) => renderExecutiveSummary({ ...BASE, tileImages: { 2: url } }).match(/<img src='([^']*)' alt=''>/)?.[1];
  assert.equal(src('./img/night bus.webp'), './img/night bus.webp');
  assert.equal(src("https://cdn.example/a.png?t='x'&b=\"y\""), 'https://cdn.example/a.png?t=&#39;x&#39;&amp;b=&quot;y&quot;');
  const svg = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>";
  assert.equal(src(svg), escapeHtml(svg));
  assert.doesNotMatch(renderExecutiveSummary({ ...BASE, tileImages: { 2: "x' onerror='alert(1)" } }), /onerror='/, 'it cannot leave the attribute');
  assert.equal(src('javascript:alert(1)'), undefined);
  assert.equal(src('//host/x.png'), undefined);
});
