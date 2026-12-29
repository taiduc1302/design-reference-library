import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fmt, roundHalfAway, divide, createModel, context, overviewTrend, continentalShare, overviewKpiInput, displayName, CHINA_EXCL_PROD } from '../fidelity/peaches-dashboard/peaches-data.mjs';
import { renderTrendHeader, buildTrendSvg, trendFmtVal, trendTooltip, renderContinentalShare, esc } from '../fidelity/peaches-dashboard/peaches-measures.mjs';
import { tradeInsight, tradeBars, mapHeader, tradeMapValues, renderTradeInsight, renderTradeBars, renderMapHeader } from '../fidelity/peaches-dashboard/peaches-page-trade.mjs';
import { renderPeachesPage, renderVisual, computePage, normaliseState, mountPeachesDashboard, LAYOUTS, PAGES, PAGE_MODULES } from '../fidelity/peaches-dashboard/peaches-dashboard.mjs';
import { frameSvg, renderTileMap, regionOptions, renderDropdownSlicer, renderButtonSlicer } from '../fidelity/peaches-dashboard/peaches-native.mjs';
import { computeKpiRowModel } from '../fidelity/peaches-kpi-row/peaches-kpi-row.mjs';
import { computeTowerModel } from '../fidelity/peaches-trade-tower/peaches-trade-tower.mjs';
import { BASE, REPLICA, STATES, buildDataset } from '../fidelity/peaches-dashboard/fixtures.mjs';

const model = createModel(BASE.data);
const ctx = context(model, { year: 2024 });

test('FORMAT, ROUND and DIVIDE follow DAX', () => {
  assert.equal(fmt(20.44, '0.#'), '20.4');
  assert.equal(fmt(20, '0.#'), '20.'); // DAX keeps the decimal point of an optional digit
  assert.equal(fmt(1.1135, '0.##'), '1.11');
  assert.equal(fmt(1234567.4, '#,##0'), '1,234,567');
  assert.equal(fmt(0.0661, '0.#%'), '6.6%');
  assert.equal(fmt(-0.0255, '0.0%'), '-2.6%');
  assert.equal(fmt(2.5, '0'), '3');
  assert.equal(fmt(null, '0'), '');
  assert.equal(roundHalfAway(-2.5, 0), -3);
  assert.equal(divide(null, 3), null);
  assert.equal(divide(3, 0, 0), 0);
  assert.equal(displayName('Türkiye'), 'Turkey');
});

test('replica fixture reproduces the figures of the author screenshots', () => {
  const k = computeKpiRowModel(overviewKpiInput(model, ctx, 'Production'));
  assert.deepEqual([k._ProdFmt, k._PDF, k._ProdCnt, k._TopVF, k._TopSh], ['27.9M', '+2.6%', '79', '17.6M', '63%']);
  assert.deepEqual([k._ExpFmt, k._EDF, k._TE1F, k._TE1S, k._ImpFmt, k._IDF, k._TI1F, k._TI1S], ['$2.8B', '+6.6%', '$1.1B', '39.9%', '$3.0B', '+9.8%', '$445M', '14.8%']);
  assert.deepEqual([k._BalFmt, k._BDF, k._Vol, k._Rat], ['-$0.2B', '-75.8%', '3.9M tons', '7%']);
  const t = overviewTrend(model, ctx, 'Production');
  assert.deepEqual([t.growthPct, t.fmtFrom, t.fmtTo, t.title, t.yearRange], ['+36.8%', '20.4M', '27.9M', 'Production 14y Trend', '2010 — 2024']);
  const labels = t.vals.map((v) => trendFmtVal(v, { isProd: true, isBal: false }));
  assert.deepEqual(labels, ['20M', '21M', '21M', '22M', '22M', '24M', '23M', '24M', '24M', '25M', '24M', '25M', '27M', '27M', '28M']);
  const s = continentalShare(model, ctx, 'Production');
  assert.deepEqual([s.c1Name, s.c1Pct, s.c2Name, s.c2Pct, s.restPct], ['Asia', 75, 'Europe', 13, 12]);
  const b = tradeBars(model, ctx, 'Export');
  assert.deepEqual(b.rows.map((r) => r.expPct), [42, 61, 55, 80, 93]);
  const tower = computeTowerModel(computePage({ ...BASE, page: 'Trade' }).tower);
  assert.deepEqual([tower.k1Value, tower.k1Delta], ['7%', '2.0M tonnes of 27.9M tonnes produced']);
  assert.deepEqual(tower.gap.map((g) => [g.share, g.rate]), [['63%', '1%'], ['5%', '50%'], ['4%', '22%'], ['4%', '11%']]);
  assert.deepEqual(tower.rankRows.map((r) => [r.val, r.pct]), [['$1.11B', '39.9'], ['$256.9M', '9.2'], ['$181.7M', '6.5']]);
  const html = renderMapHeader(mapHeader(model, ctx, 'Export'));
  assert.match(html, />\$2\.79B</);
  assert.match(html, />\+6\.6% vs 2023</);
  assert.match(html, />\+2\.0%</);
  assert.match(html, />-\$222\.5M</);
  assert.match(renderTradeInsight(tradeInsight(model, ctx, 'Export')), /57\.5% of global peach exports/);
});

test('trend chart: in a narrow chart labels that would run into each other are left out; at the source size all are drawn (PPG-1)', () => {
  const attr = (tag, name) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
  const texts = (svg) => [...svg.matchAll(/(<text [^>]*>)([^<]*)<\/text>/g)].map(([, tag, text]) => ({
    x: Number(attr(tag, 'x')), y: Number(attr(tag, 'y')), year: /wt-yr/.test(attr(tag, 'class') ?? ''), hi: /wt-yr-hi/.test(attr(tag, 'class') ?? ''), size: attr(tag, 'font-size')?.replace('px', ''), text,
  }));
  const count = (svg) => ({ years: texts(svg).filter((t) => t.year).length, values: texts(svg).filter((t) => !t.year && t.size === '10').length });
  for (const metric of ['Production', 'Export Value', 'Trade Balance']) {
    const t = overviewTrend(model, ctx, metric);
    // 566 px is the size of the visual in the report: 15 years, 13 values beside the PEAK and LOW call-outs.
    assert.deepEqual(count(buildTrendSvg(t, 566, 191).svg), { years: 15, values: 13 }, `${metric} at 566`);
    for (const W of [334, 264]) { // the chart in a 390 and a 320 px page
      const { svg, meta } = buildTrendSvg(t, W, 118);
      const seen = texts(svg);
      const years = seen.filter((l) => l.year);
      const values = seen.filter((l) => !l.year && l.size === '10');
      assert.ok(years.length < 15 && years.length >= 5, `${metric} at ${W}: ${years.length} year labels`);
      assert.ok(values.length < 13, `${metric} at ${W}: ${values.length} value labels`);
      // The best and the worst year keep their label; the hover and keyboard tooltip still names every year.
      assert.equal(years.filter((l) => l.hi).length, 2);
      assert.equal(meta.years.length, 15);
      assert.equal((svg.match(/class="wt-hz"/g) || []).length, 15);
      // Year labels are 12 px Jost, about 16 px wide: kept ones are at least that far apart.
      const xs = years.map((l) => l.x).sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 16, `${metric} at ${W}: year labels ${xs[i] - xs[i - 1]} px apart`);
      // Two value labels on about the same line are at least a label apart.
      for (const a of values) for (const b of values) if (a !== b && Math.abs(a.y - b.y) < 11) assert.ok(Math.abs(a.x - b.x) >= 18, `${metric} at ${W}: ${a.text} and ${b.text}`);
    }
  }
});

test('trend chart: the changes below the years never cover the sign or a digit of one another, also with long numbers (PPG-11)', () => {
  const below = (svg) => [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-size="7px" font-weight="600"[^>]*>([^<]*)<\/text>/g)].map(([, x, y, text]) => ({ x: Number(x), y: Number(y), text }));
  // Width in Jost semibold, measured in Chromium in parts of the font size.
  const WIDTH = { 0: 0.643, 1: 0.491, 2: 0.629, 3: 0.597, 4: 0.662, 5: 0.62, 6: 0.64, 7: 0.579, 8: 0.602, 9: 0.64, '.': 0.315, '+': 0.656, '-': 0.219, '%': 0.867 };
  const half = (t) => [...t.text].reduce((w, c) => w + WIDTH[c], 0) * 3.5;
  const touching = (list) => list.flatMap((a, i) => list.slice(i + 1).filter((b) => Math.abs(a.y - b.y) < 6 && Math.abs(a.x - b.x) < half(a) + half(b) + 0.5).map((b) => `${a.text} on ${b.text}`));
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const series = ['Production', 'Export Value', 'Import Value', 'Trade Balance'].map((m) => overviewTrend(model, ctx, m));
  for (let k = 0; k < 120; k += 1) series.push({ vals: Array.from({ length: 15 }, () => (k % 3 ? 20 + rnd() ** 4 * 60000 : (rnd() - 0.5) * 10 ** (1 + rnd() * 6))), years: Array.from({ length: 15 }, (_, i) => 2010 + i), isProd: k % 3 > 0, isBalance: k % 3 === 0 });
  for (const [W, H] of [[566, 191], [374, 118], [334, 118], [264, 118]]) {
    let drawn = 0; let marks = 0;
    for (const [i, t] of series.entries()) {
      const { svg, meta } = buildTrendSvg(t, W, H); const list = below(svg);
      assert.deepEqual(touching(list), [], `series ${i} at ${W}`);
      assert.ok(list.every((l) => l.y <= H - 3), 'inside the picture');
      if (i < 4) assert.equal(list.length, Object.keys(meta.yoyMarks).length, `series ${i} at ${W}: with the numbers of the report every change is still there`);
      if (i < 4 && W === 566) assert.ok(list.every((l) => l.y === H - 40 + 29), 'at the size of the report all on the line of the measure');
      drawn += list.length; marks += Object.keys(meta.yoyMarks).length;
    }
    assert.ok(drawn > marks * 0.85, `${W}: ${drawn} of ${marks} drawn`);
  }
  // The 0 of the balance axis does not stand on the sign of the first value either.
  const vals = [-800000, 900000, 200000, -900000, ...Array(11).fill(100000)]; const t = { vals, years: vals.map((_, i) => 2010 + i), isProd: false, isBalance: true };
  const first = /<text x="48" y="([\d.]+)" text-anchor="middle"[^>]*font-size="10px"/.exec(buildTrendSvg(t, 334, 118).svg); const zero = /y="([\d.]+)" text-anchor="end"/.exec(buildTrendSvg(t, 334, 118).svg);
  assert.ok(!first || !zero || Math.abs(first[1] - zero[1]) > 7, `first value at ${first?.[1]}, 0 at ${zero?.[1]}`);
});

test('trend chart: same marks as the measure script', () => {
  const t = overviewTrend(model, ctx, 'Production');
  const { svg, meta } = buildTrendSvg(t, 566, 191);
  assert.equal((svg.match(/class="wt-grid"/g) || []).length, 4);
  assert.equal((svg.match(/class="wt-hz"/g) || []).length, 15);
  assert.match(svg, />PEAK</);
  assert.match(svg, />LOW</);
  assert.match(svg, />\+6\.2%</); // two largest gains and two largest drops are marked
  assert.match(svg, />-2\.8%</);
  assert.equal(meta.bestIdx, 14);
  assert.match(trendTooltip(meta, 14), /PEAK VALUE/);
  assert.match(trendTooltip(meta, 6), /LARGEST YOY DROP/);
  const bal = overviewTrend(model, ctx, 'Trade Balance');
  // all-negative balance: dataMax is clamped to 0, so the zero line sits on the top edge and is not drawn (as upstream)
  assert.doesNotMatch(buildTrendSvg(bal, 566, 191).svg, /stroke-dasharray="4,3"/);
  assert.match(renderTrendHeader(bal), /Export minus import value per year/);
});

test('China parts are excluded from the trend totals as in the measure', () => {
  const data = buildDataset();
  data.countries.push({ name: CHINA_EXCL_PROD[0], continent: 'Asia' });
  data.production.push({ country: CHINA_EXCL_PROD[0], year: 2024, element: 'Production', value: 5e6 });
  const m2 = createModel(data);
  assert.equal(overviewTrend(m2, context(m2, { year: 2024 }), 'Production').vals.at(-1), 27900);
});

test('slicer context: continent, country and HASONEVALUE', () => {
  const eu = context(model, { year: 2024, continent: 'Europe' });
  assert.ok(eu.hasOneContinent && !eu.hasOneCountry);
  const one = context(model, { year: 2024, country: 'Marisol' });
  assert.ok(one.hasOneCountry && one.continent === 'Europe');
  const s = continentalShare(model, one, 'Export Value');
  assert.equal(s.c2Name, 'Others');
  assert.match(renderContinentalShare(s), /Marisol&#39;s share of global exports/);
  const ti = tradeInsight(model, one, 'Import');
  assert.ok(ti.single && ti.selRank > 0);
  assert.match(renderTradeInsight(ti), /Marisol<br>Imports/);
  assert.equal(tradeBars(model, eu, 'Export').selContinent, 'Europe');
  assert.match(renderTradeBars(tradeBars(model, eu, 'Export')), /opacity:0\.35/);
  assert.equal(tradeMapValues(model, ctx, 'Export').filter((v) => v.value != null).length, 5);
});

test('every dynamic value is escaped and no network URL is emitted', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const data = buildDataset({ names: { Calvera: evil, Veloria: `${evil}'"` } });
  for (const page of PAGES) {
    const html = renderPeachesPage({ ...BASE, data, page, country: page === 'Trade' ? `${evil}'"` : null });
    assert.ok(!html.includes('<img src=x'), page);
    // no fetched resource from the network (attribution links to the source repository are plain anchors)
    assert.ok(!/(src|poster|srcset)=['"]https?:|url\(['"]?https?:|<link|<script/i.test(html), `${page} must not load from the network`);
    assert.ok([...html.matchAll(/https?:\/\/[^'" )]+/g)].every((m) => /^https:\/\/(www\.w3\.org|github\.com\/gusbavia\/the-world-of-peaches)/.test(m[0])), `${page} links only to the source`);
  }
  assert.equal(esc(`a'"<>&`), 'a&#39;&quot;&lt;&gt;&amp;');
  assert.ok(!renderTileMap([{ name: evil, continent: 'Asia', value: 1 }]).includes('<img'));
  assert.ok(!renderDropdownSlicer({ id: 'x', label: evil, field: 'f', options: [{ value: evil, label: evil }], selected: evil }).includes('<img'));
  assert.ok(!renderButtonSlicer({ label: evil, field: 'f', items: [{ value: evil, label: evil }], selected: evil }).includes('<img'));
  assert.throws(() => normaliseState({}), TypeError);
  assert.throws(() => createModel({ countries: [{ name: 'A', continent: 'Atlantis' }], production: [], trade: [] }), RangeError);
});

test('page assembly follows the report layout', () => {
  assert.deepEqual(PAGES, ['Welcome', 'Overview', 'Production', 'Trade', 'Tabular View']);
  const o = LAYOUTS.Overview;
  assert.deepEqual([o.kpi.x, o.kpi.y, o.kpi.w, o.kpi.h, o.kpi.z], [272.22, 141.11, 977.78, 210, 6000]);
  assert.deepEqual([o.year.z, o.region.z, o.nav.z], [0, 1000, 10000]);
  const t = LAYOUTS.Trade;
  assert.deepEqual([t.tower.x, t.tower.w, t.flow.z, t.tmap.z], [1053.57, 197.1, 6000, 7000]);
  for (const [name, input] of Object.entries({ BASE, REPLICA, ...STATES })) {
    for (const page of Object.keys(PAGE_MODULES)) {
      const html = renderPeachesPage({ ...input, page });
      assert.ok(html.includes(`data-page='${page}'`), `${name} ${page}`);
      const m = computePage({ ...input, page });
      assert.doesNotThrow(() => JSON.stringify(m), `${name} ${page} model is serialisable`);
    }
  }
  assert.match(renderVisual('metric', { ...BASE, metric: 'Trade Balance' }), /data-value='Trade Balance' aria-checked='true'/);
  assert.match(frameSvg('Trade'), />Who Trades</);
  assert.equal(regionOptions(model).filter((o) => o.level === 0).length, 5);
});

test('Production, Tabular View and Welcome reproduce the replica figures', () => {
  const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const kpi2 = strip(renderVisual('kpi2', { ...BASE, page: 'Production' }));
  for (const s of ['17.6M tonnes', '27.9M t', '+2.6% vs 2023', '1.6M ha', '-0.7% vs 2023', '17.8 t/ha', '+3.3% vs 2023', '2.3%']) assert.ok(kpi2.includes(s), s);
  const waffle = strip(renderVisual('waffle', { ...BASE, page: 'Production' }));
  for (const s of ['63.2%', '4.9%', '4.2%', '17.6M of 27.9M tonnes']) assert.ok(waffle.includes(s), s);
  const tab = computePage({ ...BASE, page: 'Tabular View' }).tabular;
  assert.equal(tab.totalCountries, 79);
  assert.match(renderVisual('cover', { ...BASE, page: 'Welcome' }), /Peach/);
  for (const page of ['Production', 'Tabular View', 'Welcome']) {
    const L = LAYOUTS[page];
    assert.ok(Object.values(L).every((b) => Number.isFinite(b.x) && Number.isFinite(b.z) && typeof b.src === 'string'), page);
  }
});

test('a missing year leaves a gap in the trend instead of stopping the page', () => {
  const html = renderPeachesPage({ ...STATES.sparse, page: 'Overview', country: 'Ostrel' });
  assert.doesNotMatch(html, /NaN|undefined|Infinity/);
  const t = (vals) => ({ vals, years: vals.map((_, i) => 2010 + i), isProd: true, isBalance: false });
  const { svg, points, meta } = buildTrendSvg(t([1000, 1200, NaN, 1500, 1400]), 566, 191);
  assert.doesNotMatch(svg, /NaN|undefined/);
  assert.equal(points[2], null);
  assert.equal((svg.match(/class="wt-line"><\/path>/g) ?? []).length, 1);
  assert.equal((/<path d="([^"]*)" class="wt-line">/.exec(svg)[1].match(/M/g) ?? []).length, 2, 'two runs, no line across the gap');
  assert.equal((svg.match(/class="wt-hz"/g) ?? []).length, 4);
  assert.deepEqual([meta.bestIdx, meta.worstIdx], [3, 0]);
  assert.match(trendTooltip(meta, 2), /No data/);
  assert.doesNotMatch(trendTooltip(meta, 3), /NaN|undefined|vs /);
  assert.equal(buildTrendSvg(t([NaN, NaN]), 566, 191).svg, '');
});

test('a world total that rounds to zero gives 0 %, not NaN', () => {
  for (const viewMode of ['Waffle', 'Table']) {
    for (const prodMetric of ['Production', 'Harvested', 'Yield']) {
      const html = renderPeachesPage({ ...BASE, page: 'Production', year: 2010, continent: null, country: 'Corivale', prodMetric, viewMode });
      assert.doesNotMatch(html, /NaN|Infinity/, `${prodMetric} ${viewMode}`);
    }
    assert.doesNotMatch(renderPeachesPage({ ...BASE, page: 'Production', year: 1990, prodMetric: 'Harvested', viewMode }), /NaN|Infinity/, viewMode);
  }
});

test('Welcome page: a cover link icon is drawing shapes only, a missing icon or a null credit falls back', () => {
  const page = (patch) => renderPeachesPage({ ...BASE, page: 'Welcome', ...patch }, { idPrefix: 'w' });
  const base = page({});
  const hostile = page({ coverLinks: [{ label: 'Timetable', href: 'https://example.invalid/t', icon: "<script>alert(1)</script><path d='M0 0' onload='x()'/>" }] });
  assert.ok(!hostile.includes('<script>') && !hostile.includes('onload'), 'markup other than plain shapes must not reach the page');
  assert.ok(hostile.includes('Timetable'));
  const bare = page({ coverLinks: [{ label: 'Timetable', href: 'https://example.invalid/t' }] });
  assert.ok(!bare.includes('undefined'), 'a link without icon must not print "undefined"');
  const shapes = "<circle cx='8' cy='8' r='6'/><line x1='8' y1='4' x2='8' y2='12'/>";
  assert.ok(page({ coverLinks: [{ label: 'Timetable', href: 'https://example.invalid/t', icon: shapes }] }).includes(shapes), 'plain shapes are kept');
  assert.equal(page({ coverLinks: undefined }), base);
  assert.equal(page({ credit: null }).replaceAll('w-', 'x-'), page({ credit: undefined }).replaceAll('w-', 'x-'), 'credit: null is the default credit');
  assert.equal(renderPeachesPage({ ...BASE, credit: null }, { idPrefix: 'w' }), renderPeachesPage(BASE, { idPrefix: 'w' }));
});

// ---- selections and data without rows (PPG-2 to PPG-5), credit (PPG-8), first year (PPG-9)
const visible = (html) => html.replace(/<[^>]+>/g, '|').replace(/\|[\s|]*/g, '|');
const only = (from, names) => ({ ...from, countries: from.countries.filter((c) => names.includes(c.name)), production: from.production.filter((r) => names.includes(r.country)), trade: from.trade.filter((r) => names.includes(r.country)) });
const since = (from, year) => ({ ...from, production: from.production.filter((r) => r.year >= year), trade: from.trade.filter((r) => r.year >= year) });

test('no page prints Infinity, NaN, undefined or null for an empty selection, year or model', () => {
  const none = { ...BASE.data, production: [], trade: [] };
  const states = {
    country: { ...BASE, country: 'Atlantis' }, continent: { ...BASE, continent: 'Atlantis' }, late: { ...BASE, year: 2030 }, early: { ...BASE, year: 2005 },
    noProduction: { ...BASE, year: null, data: { ...BASE.data, production: [] } }, noTrade: { ...BASE, year: null, data: { ...BASE.data, trade: [] } },
    noRows: { ...BASE, year: null, data: none }, noRowsYear: { ...BASE, year: 2021, data: none }, nothing: { data: { countries: [], production: [], trade: [] } },
    three: { ...BASE, data: only(BASE.data, ['Calvera', 'Veloria', 'Ostrel']) },
  };
  for (const [name, state] of Object.entries(states)) for (const page of PAGES) for (const variant of [{}, { tradeFlow: 'Import', prodMetric: 'Yield', viewMode: 'Table', metric: 'Trade Balance' }]) {
    const html = renderPeachesPage({ ...state, page, ...variant }, { idPrefix: 'e' });
    assert.doesNotMatch(html, /Infinity|NaN|undefined|\bnull\b/, `${name} / ${page}`);
  }
});

test('CAGR card without production rows shows a dash and says why (PPG-2)', () => {
  const card = (state) => visible(renderVisual('kpi2', { ...BASE, page: 'Production', ...state }));
  assert.match(card({ country: 'Atlantis' }), /\|CAGR\|–\|no production rows\|CAGR\|No production rows for this selection in 2024, so there is no growth rate\./);
  // One country without rows in the chosen year: no period either (the port printed 100 % down).
  assert.match(card({ country: 'Sundar', data: STATES.sparse.data }), /\|CAGR\|–\|no production rows\|/);
  assert.match(card({}), /\|CAGR 2010—2024\|2\.3%\|14-year growth\|/);
  const header = visible(renderVisual('mapHeader', { ...BASE, page: 'Trade', year: 2030 }));
  assert.match(header, /\|20-YEAR CAGR\|–\|/);
  assert.match(header, /from 2010 to 2030 \(no trade rows for this selection\)/);
});

test('Welcome page without production rows prints the dash of the measure as its year range (PPG-3)', () => {
  const cover = (data) => visible(renderVisual('cover', { ...BASE, page: 'Welcome', data }));
  assert.match(cover({ ...BASE.data, production: [] }), /\|—\s+·\s+\|SYNTH Data\|/);
  assert.match(cover(BASE.data), /\|2010 — 2024\s+·\s+\|SYNTH Data\|/);
});

test('Trade page with too few or no traders draws a tower with the rows there are (PPG-4)', () => {
  const thin = computePage({ ...BASE, page: 'Trade', data: only(BASE.data, ['Calvera', 'Veloria', 'Ostrel']) });
  assert.equal(thin.towerModel.gap.length, 3);
  assert.equal(thin.towerModel.rankRows.length, 3);
  const empty = computePage({ ...BASE, page: 'Trade', year: 2030 });
  assert.deepEqual([empty.towerModel.topValue, empty.towerModel.topDelta, empty.towerModel.rankRows], ['–', '$0/year', []]);
  assert.match(visible(renderVisual('insight', { ...BASE, page: 'Trade', year: 2030, tradeFlow: 'Import' })), /\|No imports\|recorded\|No country has a value for 2030\|–\|/);
  // A listed country whose name is the short form of another one: the page stopped with "must be the full name".
  const rename = { Calvera: 'China', Ostrel: 'China, mainland' };
  const china = buildDataset({ names: rename });
  const page = computePage({ ...BASE, page: 'Trade', country: 'China', data: { ...china, trade: china.trade.filter((r) => r.country !== 'China') } });
  assert.equal(page.towerModel.topValue, 'China');
});

test('a model without rows shows 2024, or the year asked for, and the slicers name what was asked for (PPG-5)', () => {
  const none = { ...BASE.data, production: [], trade: [] };
  const slicer = (state, label) => new RegExp(`aria-label='${label}: ([^']*)'`).exec(renderPeachesPage(state, { idPrefix: 's' }))[1];
  assert.equal(slicer({ data: none }, 'Year'), '2024');
  assert.equal(slicer({ data: none, year: 2021 }, 'Year'), '2021');
  assert.equal(slicer({ ...BASE, year: 2030 }, 'Year'), '2030');
  assert.equal(slicer({ ...BASE, country: 'Atlantis' }, 'Region'), 'Atlantis');
  assert.equal(slicer({ ...BASE, country: null, continent: null }, 'Region'), 'All');
  assert.equal(slicer({ ...BASE, continent: 'Asia' }, 'Region'), 'Asia');
});

test('credit must be an array of strings (PPG-8)', () => {
  for (const credit of ['Harbourline', 5, { 0: 'a' }, ['a', 5]]) assert.throws(() => renderPeachesPage({ ...BASE, credit }), { name: 'TypeError', message: 'credit must be an array of strings' });
  assert.match(renderPeachesPage({ ...BASE, credit: ['Harbourline Ferry Network'] }), />Harbourline Ferry Network</);
  assert.doesNotThrow(() => renderPeachesPage({ ...BASE, credit: [] }));
});

test('firstYear moves the start of the trend chart and of the map header; the default is the 2010 of the measures (PPG-9)', () => {
  const page = (extra) => computePage({ ...BASE, ...extra });
  assert.equal(page({}).trend.yearRange, '2010 — 2024');
  const late = since(BASE.data, 2018);
  const kept = page({ data: late }); // unchanged: the measure starts in 2010 whatever the data hold
  assert.deepEqual([kept.trend.yearRange, kept.trend.growthPct, kept.trend.vals.length], ['2010 — 2024', '+0.%', 15]);
  const moved = page({ data: late, firstYear: 2018 }).trend;
  assert.deepEqual([moved.yearRange, moved.title, moved.vals.length, moved.growthPct], ['2018 — 2024', 'Production 6y Trend', 7, '+16.3%']);
  const map = page({ page: 'Trade', data: late, firstYear: 2018 }).mapHeader;
  assert.equal(map.startYear, 2018);
  assert.ok(map.expStart > 0);
  // The reader picks a year before the first one: a chart of that year, not of minus five years.
  assert.equal(page({ year: 2010, firstYear: 2015 }).trend.title, 'Production 0y Trend');
  for (const firstYear of ['2015', 2015.5, NaN, 0, 20240]) assert.throws(() => page({ firstYear }), { name: 'TypeError', message: 'firstYear must be a whole year from 1 to 9999' });
});

test('computePage(input).warnings names what is drawn but probably not meant, and is empty for the fixtures', () => {
  const warn = (extra) => computePage({ ...BASE, ...extra }).warnings;
  for (const [name, state] of Object.entries(STATES)) for (const page of PAGES) assert.deepEqual(warn({ ...state, page }), [], `${name} / ${page}`);
  assert.deepEqual(warn({ country: 'Atlantis' }), ['country "Atlantis" is not in data.countries: nothing is selected, and the figures that follow the Region slicer are empty.']);
  assert.deepEqual(warn({ continent: 'Atlantis' }), ['continent "Atlantis" has no country in data.countries: nothing is selected, and the figures that follow the Region slicer are empty.']);
  assert.deepEqual(warn({ year: 2030 }), ['data.production has no row for 2030: its figures are empty.', 'data.trade has no row for 2030: its figures are empty.']);
  assert.deepEqual(warn({ year: 2030, page: 'Production' }), ['data.production has no row for 2030: its figures are empty.']);
  assert.deepEqual(warn({ page: 'Welcome', data: { ...BASE.data, production: [] } }), ['data.production has no row: the cover shows no years and zero totals.']);
  assert.deepEqual(warn({ page: 'Welcome', data: { ...BASE.data, trade: [] } }), ['data.trade has no row for 2024, the last year of data.production: the cover shows a trade balance of zero.']);
  // The selection is judged, not the whole table.
  assert.deepEqual(warn({ data: STATES.sparse.data, country: 'Sundar', page: 'Production' }), ['data.production has no row of "Sundar" for 2024: its figures that follow the Region slicer are empty.']);
  const veloria = { ...BASE.data, production: BASE.data.production.filter((r) => r.country !== 'Veloria' || r.year >= 2018) };
  assert.deepEqual(warn({ data: veloria }), []);
  assert.deepEqual(warn({ data: veloria, country: 'Veloria' }), ['The trend chart starts in 2010, the data of "Veloria" in 2018: the years between are empty and the growth is printed as 0 %. Pass firstYear: 2018.']);
  assert.deepEqual(warn({ firstYear: 2020, year: 2015 }), ['The trend chart is empty: it needs two years, and 2015 is not after its first year 2020.']);
  assert.deepEqual(warn({ year: 2010 }), ['The trend chart is empty: it needs two years, and 2010 is not after its first year 2010.']);
  const late = since(BASE.data, 2018);
  assert.deepEqual(warn({ data: late }), ['The trend chart starts in 2010, the data in 2018: the years between are empty and the growth is printed as 0 %. Pass firstYear: 2018.']);
  assert.deepEqual(warn({ data: late, page: 'Trade' }), ['The growth rate of the map header starts in 2010, the data in 2018: the years between are empty and the growth is printed as 0 %. Pass firstYear: 2018.']);
  assert.deepEqual(warn({ data: late, firstYear: 2018 }), []);
  assert.deepEqual(warn({ firstYear: 2015 }), ['The trend chart starts in 2015, the data in 2010: the earlier years are not shown. Pass firstYear: 2010.']);
  assert.ok(!renderPeachesPage({ ...BASE, country: 'Atlantis' }).includes('is not in data.countries')); // never drawn
});

test('a country named like a member of Object.prototype is drawn with its name on every page', () => {
  assert.equal(displayName('constructor'), 'constructor');
  const data = buildDataset({ names: { Calvera: 'constructor', Veloria: 'toString' } });
  for (const page of PAGES) for (const state of [{}, { country: 'constructor' }, { country: 'toString', tradeFlow: 'Import', viewMode: 'Table' }]) {
    assert.doesNotMatch(renderPeachesPage({ ...BASE, data, page, ...state }, { idPrefix: 'p' }), /native code|\[object/, page);
  }
});

test('Trade insight card: names and ranks that do not exist stay empty as in the measure, and the model says so', () => {
  const asia = BASE.data.countries.filter((c) => c.continent === 'Asia').map((c) => c.name);
  const without = (names) => ({ ...BASE, page: 'Trade', data: { ...BASE.data, trade: BASE.data.trade.filter((r) => !names.includes(r.country) || r.element.startsWith('Import')) } });
  const region = { ...without(asia), continent: 'Asia' };
  assert.match(visible(renderVisual('insight', region)), /· led by ,  and \.  alone represents \$M \(K tonnes\)\./); // the concatenation of the DAX with BLANK names
  assert.deepEqual(computePage(region).warnings, ['The Trade insight card names the three largest countries of Asia, but 0 of them have an export value for 2024: its sentences have empty places.']);
  assert.deepEqual(computePage({ ...region, data: without(asia.slice(1)).data }).warnings, ['The Trade insight card names the three largest countries of Asia, but 1 of them has an export value for 2024: its sentences have empty places.']);
  assert.deepEqual(computePage({ ...region, tradeFlow: 'Import' }).warnings, []);
  const country = { ...without(asia), country: 'Calvera' };
  assert.match(visible(renderVisual('insight', country)), /\|# globally · /);
  assert.deepEqual(computePage(country).warnings, ['The Trade insight card prints "#" without a rank: "Calvera" has no export value for 2024.']);
});

test('map header: from a year to itself there is no growth rate', () => {
  for (const state of [{ year: 2010 }, { year: 2015, firstYear: 2015 }]) {
    assert.match(visible(renderVisual('mapHeader', { ...BASE, page: 'Trade', ...state })), /\|0-YEAR CAGR\|–\|.*\(one year has no growth rate\)/s);
  }
});

test('a year that is not a calendar year and a row that is not an object are refused by name on every page', () => {
  const rows = (table, row) => ({ data: { ...BASE.data, [table]: [row] } });
  const good = BASE.data.production[0];
  for (const page of PAGES) {
    for (const year of [2019.5, 0, -1, 20240]) assert.throws(() => renderPeachesPage({ ...BASE, page, year }), { name: 'TypeError', message: 'year must be a whole year from 1 to 9999' });
    for (const table of ['production', 'trade']) {
      for (const row of [null, undefined, 5]) assert.throws(() => renderPeachesPage({ ...BASE, page, ...rows(table, row) }), { name: 'TypeError', message: `${table}[0] must be an object` });
      assert.throws(() => renderPeachesPage({ ...BASE, page, ...rows(table, { ...good, year: 2019.5 }) }), { name: 'TypeError', message: `${table}[0].year must be a whole year from 1 to 9999` });
    }
  }
  assert.equal(normaliseState({ ...BASE, year: '2020' }).year, null); // not a number: the latest year, as documented
});

test('mount: null options are no options; an arrow key on a trend chart without points does nothing', (t) => {
  const events = {}; // the least of a DOM that the mount touches
  const chart = { dataset: {}, offsetWidth: 566, offsetHeight: 191, querySelector: () => null, insertAdjacentHTML() {}, closest: (s) => (s === "[data-chart='trend']" ? chart : null) };
  const marks = [];
  const root = { dataset: {}, clientWidth: 1024, style: { setProperty() {} }, toggleAttribute: (name, on) => marks.push([name, on]) };
  const doc = { activeElement: null, createElement: () => ({ content: {} }), addEventListener() {}, removeEventListener() {} };
  const target = {
    ownerDocument: doc, replaceChildren() {}, contains: () => true, removeEventListener() {},
    addEventListener: (type, fn) => { (events[type] ??= []).push(fn); },
    querySelector: (s) => (s === '.wopd' ? root : s === "[data-chart='trend']" ? chart : null),
    querySelectorAll: (s) => (s === "[data-chart='trend']" ? [chart] : []),
  };
  globalThis.document = doc;
  t.after(() => { delete globalThis.document; });
  const view = mountPeachesDashboard(target, { ...BASE, year: 2010 }, null);
  assert.equal(view.state.year, 2010);
  assert.deepEqual(marks.at(-1), ['data-scaled', true]); // Chromium draws the words of a scaled canvas in their place only with the rule that hangs on it (PPG-10)
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) for (const press of events.keydown) assert.doesNotThrow(() => press({ key, target: chart, preventDefault() {} }), key);
  assert.equal(chart.dataset.focusIndex, undefined);
  view.destroy();
});

test('usage pages and schemas of the Peaches items call a defect open only while the handoff lists it as open', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const open = new Set(read('../../docs/handoff/usage-docs.md').split(/^## Open defects$/m)[1].match(/^- [A-Z]{3}-\d+/gm).map((l) => l.slice(2)));
  assert.ok(open.size > 0);
  for (const dir of readdirSync(new URL('../fidelity/', import.meta.url)).filter((d) => d.startsWith('peaches-'))) {
    for (const file of readdirSync(new URL(`../fidelity/${dir}/`, import.meta.url)).filter((f) => /^USAGE.*\.md$|input.*\.schema\.json$/.test(f))) {
      for (const [phrase, ids] of read(`../fidelity/${dir}/${file}`).matchAll(/open defects? ((?:[A-Z]{3}-\d+(?:, )?)+)/g)) {
        for (const id of ids.split(', ')) assert.ok(open.has(id), `${dir}/${file}: "${phrase}" is not in the list of open defects`);
      }
    }
  }
});

test('null options are no options', () => {
  assert.match(renderPeachesPage(BASE, null), /^<div class='wopd'/);
  assert.equal(renderVisual('metric', BASE, null), renderVisual('metric', BASE));
});
