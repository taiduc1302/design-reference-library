import test from 'node:test';
import assert from 'node:assert/strict';
import { temporalMeasures, trendDirection, yearsAbove, topnYear, periodChange, rankingMeasuresPage, rankingSubtitle, RANKING_CHARTS, historyRows, citySeries, filterPanelValues, overallPerformance } from '../fidelity/city-dashboard/city-report-data.mjs';
import { renderOverallPerformanceCard, renderIconMeasure, renderFilterPanel, renderWelcomeCover, WELCOME_TEXT } from '../fidelity/city-dashboard/city-report-html.mjs';
import { autoAxis, axisTicks, renderTemporalChart, renderBarChart, renderHistoryTable, HISTORY_COLUMNS, NAV_BUTTON_SVG } from '../fidelity/city-dashboard/city-report-native.mjs';
import { renderCityReport, pageFrameSvg, REPORT_LAYOUT, REPORT_PAGES, pageYear } from '../fidelity/city-dashboard/city-report.mjs';
import { TEMPORAL_REPLICA, TEMPORAL_DECLINING, REPORT_STATES, REPORT_BASE } from '../fidelity/city-dashboard/report-fixtures.mjs';
import { renderExecutiveSummary } from '../fidelity/city-dashboard/city-dashboard.mjs';
import { BASE } from '../fidelity/city-dashboard/fixtures.mjs';
import { renderLineChart } from '../fidelity/city-dashboard/city-native.mjs';

const replica = () => temporalMeasures(TEMPORAL_REPLICA.data, { city: TEMPORAL_REPLICA.city, year: null });

test('temporal replica reproduces every title and subtitle on the author screenshot', () => {
  const t = replica();
  const by = Object.fromEntries(t.charts.map((c) => [c.dim, c]));
  assert.equal(by.livability.title, 'Livability is stable →');
  assert.equal(by.livability.subtitle, ' over 10 years • Best: 2019 (62.9) • Worst: 2016 (60.2) • 10 of 10 years above avg');
  assert.equal(by.affordability.subtitle, ' over 10 years • Best: 2023 (31.2) • Worst: 2020 (35.2) • 10 of 10 years above avg');
  assert.equal(by.transit.title, 'Transit Quality is declining ↘');
  assert.equal(by.transit.color, '#C75B5B');
  assert.equal(by.emissions.title, 'Emission Levels improving ↗');
  assert.equal(by.emissions.subtitle, ' over 10 years • Best: 2022 (33.3) • Worst: 2021 (40.7) • 10 of 10 years above avg');
  assert.equal(by.greenSpace.title, 'Green Space is improving ↗');
  assert.equal(by.greenSpace.subtitle, ' over 10 years • Best: 2024 (42.2) • Worst: 2016 (36.5) • 5 of 10 years above avg');
  assert.equal(t.overall.BestMetric, 'Emissions');
  assert.equal(t.overall.WorstMetric, 'Transit');
  const card = renderOverallPerformanceCard(t.overall);
  assert.match(card, />-9\.6%</);
  assert.match(card, />-8\.0%</);
  assert.match(card, /2 of 5 metrics improving/);
});

test('trend direction: ±5 % rule, Housing and Emissions inverted, BLANK is stable', () => {
  assert.equal(trendDirection(0.05, true), 'improving');
  assert.equal(trendDirection(-0.05, true), 'declining');
  assert.equal(trendDirection(0.049, true), 'stable');
  assert.equal(trendDirection(-0.05, false), 'improving');
  assert.equal(trendDirection(0.05, false), 'declining');
  assert.equal(trendDirection(null, true), 'stable');
});

test('years above average and TOPN follow the DAX BLANK and tie rules', () => {
  const s = [{ year: 2015, city: 5, bench: 4 }, { year: 2016, city: 3, bench: 4 }];
  assert.equal(yearsAbove(s, true, true), 1);
  assert.equal(yearsAbove(s, false, true), 1);
  // No city selected: the city score is BLANK (0), so "<" counts every year and ">" none (BLANK, not 0).
  assert.equal(yearsAbove(s, false, false), 2);
  assert.equal(yearsAbove(s, true, false), null);
  assert.deepEqual(topnYear([{ year: 2015, city: 7 }, { year: 2019, city: 7 }, { year: 2017, city: 1 }], 'DESC'), { year: 2019, score: 7 });
  assert.deepEqual(topnYear([{ year: 2015, city: null }, { year: 2016, city: 2 }], 'ASC'), { year: 2015, score: null });
});

test('declining fixture flips the overall card to the negative colour and arrow', () => {
  const t = temporalMeasures(TEMPORAL_DECLINING.data, { city: TEMPORAL_DECLINING.city, year: null });
  assert.ok(t.overall.OverallScore < 0);
  const html = renderOverallPerformanceCard(t.overall, { animate: false });
  assert.match(html, /color:#C75B5B;line-height:1/);
  assert.match(html, /M17 7L7 17/);
  assert.ok(!html.includes('<animate'));
  assert.deepEqual(Object.keys(overallPerformance(t.charts)).sort(), ['BestMetric', 'BestValue', 'MetricsImproving', 'OverallScore', 'WorstMetric', 'WorstValue']);
});

test('one-year filter: change is zero, trend stable', () => {
  const pct = periodChange(BASE.data, 'livability', { city: BASE.city, year: 2020 });
  assert.equal(pct, 0);
  const t = temporalMeasures(BASE.data, { city: BASE.city, year: 2020 });
  assert.ok(t.charts.every((c) => c.trend === 'stable' && c.series.length === 1));
});

test('ranking: subtitles, sort order and bar colours follow the measures', () => {
  const charts = rankingMeasuresPage(BASE.data, { city: BASE.city, year: 2024 });
  assert.equal(charts.length, 5);
  for (const c of charts) {
    assert.ok(c.bars.every((b, i) => i === 0 || c.bars[i - 1].value >= b.value), `${c.dim} sorted`);
    assert.equal(c.bars.filter((b) => b.color === '#0066CC').length, 1);
  }
  assert.match(charts[1].subtitleText, /^Copperton is \d+\.\d points (more|less) affordable than average$/);
  assert.match(charts[3].subtitleText, /points (cleaner|more polluting) than average$/);
  assert.equal(rankingSubtitle(BASE.data, RANKING_CHARTS[0], { city: null }), 'Select a city to compare');
  const all = rankingMeasuresPage(BASE.data, { city: null, year: 2024 });
  assert.ok(all.every((c) => c.bars.every((b) => b.color === '#E0E0E0')));
});

test('auto axis and ticks', () => {
  assert.deepEqual(autoAxis([56.6, 62.9]).step, 2);
  assert.equal(autoAxis([]), null);
  assert.deepEqual(axisTicks({ min: 56, max: 64, step: 2 }), [56, 58, 60, 62, 64]);
  assert.deepEqual(axisTicks({ min: 60.1, max: 75.8, step: 10 }), [70]);
});

test('temporal chart and bar chart markup', () => {
  const c = replica().charts[0];
  const svg = renderTemporalChart(c, { axis: { min: 56, max: 64, step: 2 } });
  assert.equal((svg.match(/class='cty-tc__dot'/g) || []).length, 10);
  assert.equal((svg.match(/class='cty-tc__value'/g) || []).length, 5);
  assert.match(svg, /role='img'/);
  const bars = rankingMeasuresPage(BASE.data, { city: BASE.city, year: 2024 })[0];
  const html = renderBarChart(bars);
  assert.equal((html.match(/class='cty-bc__row'/g) || []).length, 12);
  assert.equal((html.match(/data-selected='true'/g) || []).length, 1);
  assert.match(renderBarChart({ ...bars, bars: [] }), /No data/);
});

test('history table: years descending, author column names and widths', () => {
  const rows = historyRows(BASE.data, { city: BASE.city, year: null });
  assert.deepEqual(rows.map((r) => r.year), [2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015]);
  const html = renderHistoryTable(rows, { city: BASE.city, series: citySeries(BASE.data, BASE.city), animate: false });
  assert.equal((html.match(/<tr>/g) || []).length, 11);
  assert.match(html, />Liv\. YoY</);
  assert.match(html, />Combined Trend</);
  assert.equal(Math.round(HISTORY_COLUMNS.reduce((s, c) => s + c.width, 0) * 100) / 100, 965.76);
});

test('HTML measures keep the author markup and escape values', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const fp = renderFilterPanel(filterPanelValues({ city: evil, year: null }));
  assert.ok(!fp.includes('<img'));
  assert.match(fp, /All Years/);
  assert.match(fp, /Filters &amp; Settings/);
  assert.match(renderIconMeasure('transit'), /stroke='#999999'/);
  assert.throws(() => renderIconMeasure('nope'));
  const cover = renderWelcomeCover();
  assert.ok(!/video|https?:/i.test(cover), 'no media in the cover');
  assert.ok(!/Bavia|Championship/i.test(cover), 'no author credit or event line by default');
  assert.equal(WELCOME_TEXT.title, 'City Sustainability Scorecard');
  assert.ok(NAV_BUTTON_SVG.includes('>10-Year Overview<'));
});

test('every report state renders offline, escaped, with its page geometry', () => {
  for (const [name, state] of Object.entries(REPORT_STATES)) {
    const html = renderCityReport(state);
    assert.ok(html.includes(`data-page='${state.page}'`), name);
    assert.ok(!/(src|href)=['"]?https?:/i.test(html), `${name} must not reference the network`);
    assert.ok(!/<video|<image\b/i.test(html), `${name} must not embed media`);
  }
  const evil = renderCityReport({ ...REPORT_BASE, page: 'Ranking', city: '<script>x</script>' });
  assert.ok(!evil.includes('<script>x'));
  assert.deepEqual(REPORT_PAGES, ['Welcome', 'Executive Summary', 'Performance', 'Ranking', 'Temporal Analysis', '10 Year Overview']);
  assert.deepEqual([REPORT_LAYOUT['Temporal Analysis'].livability.x, REPORT_LAYOUT['Temporal Analysis'].livability.w], [256, 464]);
  assert.ok(REPORT_LAYOUT.Performance.radar.z > REPORT_LAYOUT.Performance.insight.z, 'radar above the insight card');
  for (const page of ['Performance', 'Ranking', 'Temporal Analysis', '10 Year Overview']) {
    const svg = pageFrameSvg(page);
    assert.ok(!/<image|pattern|xlink/.test(svg), `${page} frame has no raster`);
  }
  assert.ok(!pageFrameSvg('10 Year Overview').includes('SUPPORT'));
  assert.equal(pageYear({ year: 2024, periodYear: null }, 'Temporal Analysis'), null);
  assert.equal(pageYear({ year: 2024 }, 'Ranking'), 2024);
});

test('Executive Summary keeps its exports and markup inside the report', () => {
  const alone = renderExecutiveSummary(BASE);
  const inReport = renderCityReport({ ...REPORT_BASE, page: 'Executive Summary' });
  assert.equal(inReport, alone);
  const withPanel = renderCityReport({ ...REPORT_BASE, page: 'Executive Summary', panel: 'notifications' });
  assert.match(withPanel, /data-panel='notifications'/);
  assert.match(withPanel, /<\/div><\/div><\/div>$/);
});

test('markup in a year is escaped in the point titles of both line charts', () => {
  const year = "<img src=x onerror=alert(1)>";
  const line = renderLineChart({ series: [{ year, city: 1, benchmark: 2 }, { year: 2021, city: 2, benchmark: 2 }], axis: { min: 0, max: 3 } });
  const temporal = renderTemporalChart({ dim: 'livability', title: 't', subtitle: 's', color: '#000', series: [{ year, city: 1, bench: 2 }, { year: 2021, city: 2, bench: 2 }] });
  for (const html of [line, temporal]) assert.doesNotMatch(html, /<img/);
});

test('the welcome link opens web addresses only', () => {
  const page = (href) => renderCityReport({ ...REPORT_BASE, page: 'Welcome', welcomeLink: { label: 'More', href } });
  for (const href of ['https://example.org/a?b=1', 'http://example.org', '/about', './about.html', '../x', '#more', 'about.html']) assert.match(page(href), /<a class='cty-imgbtn'/, href);
  for (const href of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'vbscript:x', 7]) assert.doesNotMatch(page(href), /<a class='cty-imgbtn'/, String(href));
});

test('a bar chart without a positive value is drawn, with empty bars', { timeout: 20000 }, () => {
  const chart = (values) => ({ dim: 'livability', label: 'Livability', title: 'Livability', subtitleText: '', bars: values.map((value, i) => ({ city: `City ${i}`, value, color: '#04A8D1' })) });
  for (const values of [[0, 0], [-3, -1], [0]]) {
    const html = renderBarChart(chart(values));
    assert.equal((html.match(/cty-bc__row'/g) ?? []).length, values.length);
    assert.doesNotMatch(html, /NaN|Infinity/);
  }
});

test('two reports on one page can have their own ids', () => {
  const ids = (html) => [...html.matchAll(/\bid=["']((?:cdc|crd|crk|cpk|cnp|[ab]-)[^"']*)["']/g)].map((m) => m[1]);
  for (const page of ['Performance', 'Ranking', '10 Year Overview']) {
    const state = { ...REPORT_BASE, page, panel: 'notifications' };
    const a = renderCityReport(state, { idPrefix: 'a' }); const b = renderCityReport(state, { idPrefix: 'b' });
    assert.ok(ids(a).length > 5, page);
    assert.deepEqual(ids(a).filter((id) => ids(b).includes(id)), [], page);
    for (const [, ref] of a.matchAll(/aria-labelledby=["']((?:a-)[^"' ]*)["']/g)) assert.ok(ids(a).includes(ref), ref);
    assert.equal(a.replaceAll('a-c', 'c'), renderCityReport(state).replaceAll('a-c', 'c'), `${page}: only the ids change`);
  }
});

test('two reports on one page share no id: frame, sidebar art, tile art, cover and titles included', () => {
  const ids = (html) => [...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]);
  const refs = (html) => [...html.matchAll(/(?:aria-labelledby=["']|=["']url\(#)([^"' )]+)/g)].map((m) => m[1]);
  let framed = 0;
  for (const page of REPORT_PAGES) {
    for (const panel of [null, 'filter', 'notifications']) {
      const state = { ...REPORT_BASE, page, panel };
      const plain = renderCityReport(state);
      const a = renderCityReport(state, { idPrefix: 'a' }); const b = renderCityReport(state, { idPrefix: 'b' });
      assert.deepEqual(ids(a).filter((id) => ids(b).includes(id)), [], `${page} ${panel}: ids shared by two reports`);
      assert.deepEqual(ids(a).filter((id) => ids(plain).includes(id)), [], `${page} ${panel}: ids shared with a report without a prefix`);
      for (const ref of refs(a)) assert.ok(ids(a).includes(ref), `${page} ${panel}: ${ref} points at an id of its own report`);
      assert.equal(new Set(ids(a)).size, ids(a).length, `${page} ${panel}: an id twice in one report`);
      assert.equal(a.replaceAll('a-c', 'c'), plain.replaceAll('a-c', 'c'), `${page} ${panel}: only the ids change`);
      if (ids(plain).includes('cty-sb-field')) framed += 1;
    }
  }
  assert.ok(framed >= 12, 'the pages with a frame were looked at');
  // Text of the caller is never taken for an id: it cannot hold a quote after escaping.
  const named = { ...REPORT_BASE, page: 'Performance', city: REPORT_BASE.data.cities[0].city, welcomeText: " id='cty-clip' " };
  assert.equal(renderCityReport({ ...named, page: 'Welcome' }, { idPrefix: 'a' }).includes("id=&#39;cty-clip&#39;"), renderCityReport({ ...named, page: 'Welcome' }).includes("id=&#39;cty-clip&#39;"));
});

test('two Executive Summary pages on one page can have their own ids', () => {
  const ids = (html) => [...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]);
  const plain = renderExecutiveSummary(BASE);
  const a = renderExecutiveSummary(BASE, { idPrefix: 'a' });
  assert.ok(ids(plain).length >= 8);
  assert.deepEqual(ids(a).filter((id) => ids(plain).includes(id)), []);
  assert.equal(a.replaceAll('a-cty-', 'cty-'), plain, 'only the ids change');
  assert.equal(renderExecutiveSummary(BASE, {}), plain, 'no prefix: the markup of before');
});

test('report: a missing state or data model is named in the error; the Welcome page needs no data', () => {
  const data = { cities: [{ city: 'Port Maren' }], rows: [{ city: 'Port Maren', year: 2024, LivabilityComposite: 60, HousingAffordabilityIndex: 40, TransitScore: 70, GreenSpacePct: 30, EmissionsIndex: 45 }] };
  for (const bad of [undefined, null, 'Ranking', 7]) {
    assert.throws(() => renderCityReport(bad), { name: 'TypeError', message: 'state must be an object' }, String(bad));
  }
  for (const page of ['Executive Summary', 'Performance', 'Ranking', 'Temporal Analysis', '10 Year Overview']) {
    for (const broken of [undefined, null, {}, { cities: data.cities }, { rows: data.rows }, { cities: 'x', rows: [] }]) {
      assert.throws(() => renderCityReport({ page, data: broken }), { name: 'TypeError', message: 'state.data must have cities and rows arrays' }, `${page} ${JSON.stringify(broken)}`);
    }
    assert.equal(typeof renderCityReport({ page, data }, { animate: false }), 'string');
  }
  assert.ok(renderCityReport({ page: 'Welcome' }).includes("data-report-page='Welcome'"));
  assert.ok(renderCityReport({}).includes("data-report-page='Welcome'"), 'no page: Welcome');
  assert.equal(renderCityReport({ page: 'Welcome', panel: 'filter' }), renderCityReport({ page: 'Welcome' }), 'the Welcome page has no panel');
  assert.equal(renderCityReport({ page: 'Ranking', data }, null), renderCityReport({ page: 'Ranking', data }), 'null options are no options');
});

import { computeReportWarnings, mountCityReport } from '../fidelity/city-dashboard/city-report.mjs';
import { mountExecutiveSummary as mountSummary } from '../fidelity/city-dashboard/city-dashboard.mjs';

const PAGES_WITH_DATA = REPORT_PAGES.filter((p) => p !== 'Welcome');
const twoPorts = (years, more = {}) => ({ cities: [{ city: 'Port Maren' }, { city: 'Skerry Point' }], rows: years.flatMap((year, i) => ['Port Maren', 'Skerry Point'].map((city, j) => (
  { city, year, LivabilityComposite: 60 + i + j, HousingAffordabilityIndex: 40 + j, TransitScore: 70 - j, GreenSpacePct: 30, EmissionsIndex: 45 + j }))), ...more });
const plainHost = () => { const h = { html: '', replaceChildren(c) { h.html = c?.html ?? ''; }, querySelector: () => null, querySelectorAll: () => [], contains: () => false, addEventListener() {}, removeEventListener() {},
  ownerDocument: { activeElement: null, addEventListener() {}, removeEventListener() {}, defaultView: null, createElement: () => ({ content: {}, set innerHTML(html) { this.content.html = html; } }) } }; return h; };

test('report: every page draws its frame for a city without rows, the 10 Year Overview too (CRP-2)', () => {
  const data = { ...twoPorts([2015, 2024]), cities: [{ city: 'Port Maren' }, { city: 'Skerry Point' }, { city: 'Lantern Rock' }] };
  for (const page of PAGES_WITH_DATA) for (const city of ['Lantern Rock', 'Atlantis']) {
    const html = renderCityReport({ page, data, city });
    assert.ok(html.includes(`>${city}<`), `${page} ${city}`);
    assert.doesNotMatch(html, /NaN|undefined/, page);
  }
  const table = renderCityReport({ page: '10 Year Overview', data, city: 'Lantern Rock' });
  assert.match(table, /<th scope='row'[^>]*>2024<\/th>/);
  const later = renderCityReport({ page: '10 Year Overview', data: twoPorts([2026, 2027]), city: 'Port Maren' });
  assert.match(later, /<th scope='row'[^>]*>2027<\/th>/, 'years outside the sparkline range: the cells stay empty');
});

test('report: rows and filters that are plainly wrong throw and name the field (CRP-5)', () => {
  const good = { page: 'Performance', data: twoPorts([2015, 2024]), city: 'Port Maren', year: 2024 };
  const row = (more) => ({ ...good, data: { ...good.data, rows: [{ ...good.data.rows[0], ...more }, ...good.data.rows.slice(1)] } });
  const cases = [[row({ TransitScore: '70' }), 'TypeError', 'state.data.rows[0].TransitScore must be a finite number or null'], [row({ city: ' ' }), 'TypeError', 'state.data.rows[0].city must be a non-empty string'],
    [row({ year: 2015.5 }), 'TypeError', 'state.data.rows[0].year must be an integer year'], [{ ...good, data: { ...good.data, cities: [null] } }, 'TypeError', 'state.data.cities[0].city must be a non-empty string'],
    [{ ...good, year: '2024' }, 'TypeError', 'state.year must be an integer year'], [{ ...good, periodYear: '2024' }, 'TypeError', 'state.periodYear must be an integer year'],
    [{ ...good, metricOrder: 7 }, 'RangeError', 'state.metricOrder must be an integer from 0 to 4']];
  for (const page of PAGES_WITH_DATA) for (const [state, name, message] of cases) assert.throws(() => renderCityReport({ ...state, page }), { name, message }, `${page}: ${message}`);
  assert.throws(() => mountCityReport(null, good), { name: 'TypeError', message: 'target must be a DOM element' });
  const h = plainHost(); const report = mountCityReport(h, good, null); const before = h.html;
  assert.throws(() => report.update({ year: '2024' }), TypeError);
  assert.equal(report.state.year, 2024, 'a refused update changes nothing');
  assert.equal(h.html, before);
  report.update({ page: 'Ranking' });
  assert.match(h.html, /data-report-page='Ranking'/);
});

test('report: computeReportWarnings names what the pages draw without a word (CRP-3, CRP-4, CRP-5)', () => {
  const data = twoPorts([2015, 2024]);
  const state = { page: 'Performance', data, city: 'Port Maren', year: 2024 };
  assert.deepEqual(computeReportWarnings({ page: 'Welcome' }), []);
  for (const page of PAGES_WITH_DATA) assert.deepEqual(computeReportWarnings({ ...state, page }), [], page);
  for (const [name, s] of Object.entries(REPORT_STATES)) assert.deepEqual(computeReportWarnings({ ...s, allYearsLabel: 'All' }), [], name);
  const calendar = /^no year is selected: the scores are the mean of all years, but the header prints the current calendar year, \d{4}\./;
  for (const page of ['Executive Summary', 'Performance', 'Ranking']) assert.match(computeReportWarnings({ ...state, page, year: null })[0], calendar, page);
  for (const page of ['Temporal Analysis', '10 Year Overview']) assert.deepEqual(computeReportWarnings({ ...state, page, year: null }), [], `${page} prints the period`);
  const seven = computeReportWarnings({ ...state, page: 'Temporal Analysis', data: twoPorts([2021, 2022, 2027]) });
  assert.deepEqual(seven, ['the data runs from 2021 to 2027, but fixed texts and axes say 2015 to 2024 ("Period: 2015-2024", "over 10 years", "of 10 years above avg"), and the change is measured between these two years.']);
  assert.deepEqual(computeReportWarnings({ ...state, city: 'Atlantis' }), ['city "Atlantis" is not in data.cities: its visuals are empty, and a gap is the average with a minus sign.']);
  assert.deepEqual(computeReportWarnings({ ...state, year: 2030 }), ['year 2030 has no row in data.rows: the visuals are empty.']);
  assert.throws(() => computeReportWarnings(null), { name: 'TypeError', message: 'state must be an object' });
});

test('report: the header of the three yearly pages can print a text for "all years" (CRP-3)', () => {
  const state = { data: twoPorts([2015, 2024]), city: 'Port Maren' };
  for (const page of ['Executive Summary', 'Performance', 'Ranking']) {
    const year = (more) => renderCityReport({ ...state, page, ...more }).match(/Year:<\/span>\s*<span[^>]*>([^<]*)</)[1];
    assert.equal(year(), String(new Date().getFullYear()), `${page}: source behaviour`);
    assert.equal(year({ allYearsLabel: 'All years' }), 'All years', page);
  }
});

test('report: a report and an Executive Summary mounted on one page share no id (EXS-3)', () => {
  const ids = (h) => [...h.html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]);
  const state = { page: 'Executive Summary', data: twoPorts([2015, 2024]), city: 'Port Maren', year: 2024 };
  const a = plainHost(); const b = plainHost();
  mountSummary(a, state); mountCityReport(b, state);
  assert.ok(ids(a).length >= 8 && ids(b).length >= 8);
  assert.deepEqual(ids(a).filter((id) => ids(b).includes(id)), []);
});

test('report: the cover art is the markup of the page author, and must be a string (CRP-7)', () => {
  const page = (coverArt) => renderCityReport({ page: 'Welcome' }, { coverArt });
  assert.ok(page('<svg id="mine"></svg>').includes('<svg id="mine"></svg>'));
  assert.equal(page(null), page(undefined));
  for (const bad of [5, {}, ['<svg/>']]) assert.throws(() => page(bad), { name: 'TypeError', message: 'coverArt must be a string of SVG markup' });
});

import * as reportPages from '../fidelity/city-dashboard/city-report.mjs';
test('report pages: the exported page functions take null options (OPT-1)', () => {
  for (const [name, state] of [['Performance', { page: 'Performance' }], ['Ranking', { page: 'Ranking' }], ['Temporal', { page: 'Temporal Analysis' }], ['Overview', { page: '10 Year Overview' }], ['Welcome', { page: 'Welcome' }]]) {
    const render = reportPages[`render${name}Page`]; const input = { ...REPORT_BASE, ...state }; const plain = (html) => html.replace(/\b(crd|cpk|cnp|cdc|crk)-\d+/g, '$1');
    assert.equal(plain(render(input, null)), plain(render(input)), name);
  }
  const open = { ...REPORT_BASE, page: 'Ranking', panel: 'filter' };
  assert.equal(reportPages.renderPanel(open, 'Ranking', null), reportPages.renderPanel(open, 'Ranking'));
});
