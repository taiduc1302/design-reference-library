import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY_SOURCE, formatDax, topnTies, topYear, svgDataUri, daxInt } from '../fidelity/city-shared/city-shared.mjs';
import { computePeakCardModel, renderPeakCard, SOURCE as PEAK_SOURCE } from '../fidelity/city-peak-card/city-peak-card.mjs';
import { BASE_PEAK_CARDS, PEAK_CARD_STATES } from '../fidelity/city-peak-card/fixtures.mjs';

const ids = (html) => {
  for (const ref of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) {
    for (const id of ref[1].split(' ')) assert.ok(html.includes(`id="${id}"`), `missing id ${id}`);
  }
};

// ---------------------------------------------------------------- shared DAX helpers
test('city source pin', () => {
  assert.equal(CITY_SOURCE.commit, '87020be37c73b8b5e34c91407919987e55e75780');
  assert.equal(CITY_SOURCE.license, 'MIT');
});

test('FORMAT patterns used by the City measures', () => {
  assert.equal(formatDax(62.65, '0.0'), '62.7');
  assert.equal(formatDax(-1.25, '0.0'), '-1.3');
  assert.equal(formatDax(1.25, '+0.0;-0.0'), '+1.3');
  assert.equal(formatDax(-1.25, '+0.0;-0.0'), '-1.3');
  assert.equal(formatDax(0, '+0.0;-0.0'), '+0.0');
  assert.equal(formatDax(-0.04, '+0.0;-0.0'), '-0.0');
  assert.equal(formatDax(24.575, '0.00'), '24.58');
  assert.equal(formatDax(NaN, '0.0'), '');
});

test('TOPN keeps ties at the boundary; INT rounds down', () => {
  const rows = [{ k: 5 }, { k: 9 }, { k: 7 }, { k: 7 }, { k: 1 }];
  assert.deepEqual(topnTies(rows, 2, (r) => r.k, 'DESC').map((r) => r.k), [9, 7, 7]);
  assert.deepEqual(topnTies(rows, 1, (r) => r.k, 'ASC').map((r) => r.k), [1]);
  assert.equal(topYear([{ year: 2017, value: 4 }, { year: 2019, value: 4 }, { year: 2018, value: 3 }], 'DESC'), 2019);
  assert.equal(daxInt(3.99), 3);
  assert.equal(daxInt(-0.5), -1);
});

test('SVG data URIs are percent-encoded', () => {
  const uri = svgDataUri("<svg xmlns='http://www.w3.org/2000/svg'><rect fill='#E3F2FD'/></svg>");
  assert.ok(uri.startsWith('data:image/svg+xml;utf8,%3Csvg'));
  assert.ok(!/[#<>"' ]/.test(uri.slice(25)));
});

// ---------------------------------------------------------------- peak card
test('peak card: source paths and reference size', () => {
  assert.equal(PEAK_SOURCE.paths.length, 5);
  assert.deepEqual({ ...PEAK_SOURCE.referenceSize }, { width: 184, height: 213 });
});

test('peak card: peak/low/range follow the measure VARs', () => {
  const [liv, aff, tra, emi, grn] = BASE_PEAK_CARDS.map(computePeakCardModel);
  assert.deepEqual([liv.peakText, liv.lowText, liv.rangeText, liv.rangeWord, liv.IsImproving], ['2019: 63.1', '2021: 59.4', '3.7', 'significant volatility', true]);
  assert.deepEqual([aff.peakText, aff.lowText, aff.rangeWord, aff.IsImproving, aff.statusText], ['2015: 38.4', '2023: 33.9', 'moderate variation', false, 'Declining affordability']);
  assert.equal(tra.rangeWord, null); // the transit sentence has no threshold
  // Emissions: best = lowest (TOPN ASC), Range = worst - best, improving when current <= best * 1.05
  assert.deepEqual([emi.peakText, emi.lowText, emi.rangeText, emi.rangeWord, emi.IsImproving], ['2024: 37.8', '2015: 46.8', '9.0', 'moderate', true]);
  assert.deepEqual([grn.peakText, grn.lowText, grn.rangeText], ['2024: 41.3%', '2016: 33.6%', '7.7%']);
});

test('peak card: tied years resolve to the latest year (MAXX over TOPN ties)', () => {
  const m = computePeakCardModel(PEAK_CARD_STATES.ties[0]);
  assert.equal(m.PeakYear, 2019);
  assert.equal(m.LowYear, 2021);
});

test('peak card: thresholds are strict (Range > N)', () => {
  const base = { dimension: 'livability', city: 'Larkhaven' };
  assert.equal(computePeakCardModel({ ...base, series: [{ year: 2015, value: 60 }, { year: 2024, value: 63 }] }).rangeWord, 'stability');
  assert.equal(computePeakCardModel({ ...base, series: [{ year: 2015, value: 60 }, { year: 2024, value: 63.01 }] }).rangeWord, 'significant volatility');
  // IsImproving: current >= peak * 0.95
  assert.equal(computePeakCardModel({ ...base, series: [{ year: 2019, value: 100 }, { year: 2024, value: 95 }] }).IsImproving, true);
  assert.equal(computePeakCardModel({ ...base, series: [{ year: 2019, value: 100 }, { year: 2024, value: 94.9 }] }).IsImproving, false);
});

test('peak card: a missing 2024 value compares as BLANK (0)', () => {
  const m = computePeakCardModel(PEAK_CARD_STATES.missingCurrentYear[0]);
  assert.equal(m.CurrentValue, 0);
  assert.equal(m.IsImproving, false);
  const emi = computePeakCardModel({ dimension: 'emissions', city: 'X', series: [{ year: 2015, value: 40 }] });
  assert.equal(emi.IsImproving, true); // 0 <= best * 1.05: the source quirk is kept
});

test('peak card: no city renders nothing; markup has ids, no inline script or style', () => {
  assert.equal(renderPeakCard(PEAK_CARD_STATES.noCity[0]), '');
  for (const input of BASE_PEAK_CARDS) {
    const html = renderPeakCard(input, { idPrefix: 'p' });
    ids(html);
    assert.ok(!/<script|style=|on\w+=/i.test(html));
    assert.equal((html.match(/class="cpk-tip"/g) ?? []).length, 1);
  }
  assert.match(renderPeakCard(BASE_PEAK_CARDS[1], { idPrefix: 'p' }), /subsidized housing, wage-gap fix\./);
  assert.match(renderPeakCard(BASE_PEAK_CARDS[0], { idPrefix: 'p' }), /community programs &amp; infrastructure/);
});

test('peak card: a missing city is an error; null still means "no city selected" (CPK-2)', () => {
  const { city: _left, ...noMember } = BASE_PEAK_CARDS[0];
  const required = { name: 'TypeError', message: 'city is required: pass the name, or null when no city is selected (the card then renders nothing)' };
  assert.throws(() => renderPeakCard(noMember), required);
  assert.throws(() => computePeakCardModel({ ...BASE_PEAK_CARDS[0], city: undefined }), required);
  assert.equal(renderPeakCard({ ...BASE_PEAK_CARDS[0], city: null }), '');
  assert.equal(computePeakCardModel({ ...BASE_PEAK_CARDS[0], city: null }).visible, false);
});

test('peak card: the model reports a current year that was not given or has no row, and a series that is not ten years (CPK-4)', () => {
  const base = BASE_PEAK_CARDS[2]; // transit, Larkhaven, 2015-2024
  const shifted = { ...base, series: base.series.map((r) => ({ year: r.year + 1, value: r.value })) }; // 2016-2025
  assert.deepEqual(computePeakCardModel(base).warnings, []);
  assert.deepEqual(computePeakCardModel({ ...base, city: null }).warnings, []);
  // The series ends in another year than the source's 2024 and no currentYear says which year to judge.
  assert.deepEqual(computePeakCardModel(shifted).warnings, ['currentYear was not given, so the year 2024 of the source is compared with the peak, but the series ends in 2025. Pass currentYear: 2025.']);
  assert.deepEqual(computePeakCardModel({ ...shifted, currentYear: 2025 }).warnings, []);
  assert.deepEqual(computePeakCardModel({ ...shifted, currentYear: 2024 }).warnings, []); // a stated choice
  // No row for the year that is judged: BLANK compares as 0 (N1).
  assert.deepEqual(computePeakCardModel(PEAK_CARD_STATES.missingCurrentYear[0]).warnings, [
    'series has no row for 2024 (the default currentYear): its value counts as 0 in the comparison with the peak. Pass currentYear or add the row.',
    'the heading "10-Year Analysis" is fixed copy, but the series has 8 years.',
  ]);
  assert.deepEqual(computePeakCardModel({ ...base, currentYear: 2030 }).warnings, ['series has no row for currentYear 2030: its value counts as 0 in the comparison with the peak.']);
  // What is drawn does not change: the default still judges 2024.
  assert.equal(renderPeakCard(shifted, { idPrefix: 'w' }), renderPeakCard({ ...shifted, currentYear: 2024 }, { idPrefix: 'w' }));
  assert.ok(!renderPeakCard(shifted, { idPrefix: 'w' }).includes('Pass currentYear'));
});

test('peak card: the icon and the Action tint take their colour from --cpk-accent (CPK-3)', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../fidelity/city-peak-card/city-peak-card.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (selector) => css.split('}').find((r) => r.trim().startsWith(`${selector} {`)) ?? '';
  assert.match(rule('.cpk .cpk-icon'), /stroke:\s*var\(--cpk-accent\)/);
  // The source tint first (for a browser without color-mix), then the same tint computed from the accent.
  assert.match(rule('.cpk .cpk-action'), /background:\s*rgba\(74,155,155,0\.12\);\s*background:\s*color-mix\(in srgb, var\(--cpk-accent\) 12%, transparent\)/);
  assert.match(css, /--cpk-accent:\s*#4A9B9B;/);
  // The markup keeps the source attribute, so the icon is teal without the stylesheet too.
  assert.match(renderPeakCard(BASE_PEAK_CARDS[0], { idPrefix: 'c3' }), /<svg class='cpk-icon' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='#4A9B9B'/);
});

test('peak card: invalid input throws instead of rendering blanks', () => {
  assert.throws(() => computePeakCardModel({ dimension: 'noise', city: 'X', series: [] }), RangeError);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: 'X', series: [] }), /at least one/);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: 'X', series: [{ year: 2020, value: '7' }] }), TypeError);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: 'X', series: [{ year: 2020, value: 1 }, { year: 2020, value: 2 }] }), /two rows/);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: '', series: [{ year: 2020, value: 1 }] }), TypeError);
});

// ---------------------------------------------------------------- YoY pill
import { computeYoyPillModel, renderYoyPill, renderYoyPillImage, yoyPillSvg, SOURCE as PILL_SOURCE } from '../fidelity/city-yoy-pill/city-yoy-pill.mjs';
import { PILL_ROWS, PILL_STATES } from '../fidelity/city-yoy-pill/fixtures.mjs';

test('yoy pill: sizes and paths', () => {
  assert.equal(PILL_SOURCE.paths.length, 5);
  assert.deepEqual({ ...PILL_SOURCE.referenceSize }, { width: 76, height: 22 });
});

test('yoy pill: top three rises are blue, top three falls red, first year grey dash', () => {
  const states = PILL_ROWS.livability.map((r) => computeYoyPillModel(r).state);
  assert.deepEqual(states, ['none', 'bad', 'neutral', 'good', 'neutral', 'bad', 'bad', 'good', 'neutral', 'good']);
  const first = computeYoyPillModel(PILL_STATES.first);
  assert.deepEqual([first.FormattedValue, first._BgColor, first._TextColor], ['—', 'transparent', '#9E9E9E']);
  const good = computeYoyPillModel(PILL_STATES.good);
  assert.deepEqual([good.FormattedValue, good._BgColor, good._TextColor], ['+1.5', '#E3F2FD', '#1565C0']);
  const neutral = computeYoyPillModel(PILL_STATES.neutral);
  assert.deepEqual([neutral._BgColor, neutral._TextColor], ['transparent', '#424242']);
});

test('yoy pill: emissions invert the ranking (a fall is good)', () => {
  assert.equal(computeYoyPillModel(PILL_STATES.emissionsGood).state, 'good');
  assert.equal(computeYoyPillModel(PILL_STATES.emissionsBad).state, 'bad');
  assert.equal(computeYoyPillModel(PILL_STATES.emissionsGood).FormattedValue, '-3.8');
});

test('yoy pill: TOPN ties widen the top three', () => {
  const series = [2015, 2016, 2017, 2018, 2019, 2020].map((year, i) => ({ year, value: [0, 2, 4, 6, 8, 9][i] }));
  // changes: +2 +2 +2 +2 +1 → the four tied +2 changes are all "top 3"
  const states = [2016, 2017, 2018, 2019, 2020].map((year) => computeYoyPillModel({ dimension: 'transit', series, year }).state);
  assert.deepEqual(states, ['good', 'good', 'good', 'good', 'neutral']);
});

test('yoy pill: published DAX evaluation mode highlights every year (N1)', () => {
  assert.equal(computeYoyPillModel(PILL_STATES.allYears).state, 'good');
  assert.equal(computeYoyPillModel(PILL_STATES.allYearsEmissions).state, 'bad');
  assert.equal(computeYoyPillModel({ ...PILL_STATES.first, highlight: 'all-years' }).state, 'none');
  assert.throws(() => computeYoyPillModel({ ...PILL_STATES.good, highlight: 'top5' }), RangeError);
});

test('yoy pill: SVG keeps the measure markup; data URI is encoded; img is labelled', () => {
  const svg = yoyPillSvg(PILL_STATES.bad);
  assert.match(svg, /<rect x='0' y='0' width='90' height='28' rx='14' fill='#FFEBEE'\/>/);
  assert.match(svg, /font-family='Segoe UI,system-ui,sans-serif' font-size='14' font-weight='600' letter-spacing='-0.01em' fill='#C62828'>-2.9<\/text>/);
  assert.equal(decodeURIComponent(renderYoyPill(PILL_STATES.bad).slice('data:image/svg+xml;utf8,'.length)), svg);
  assert.ok(!renderYoyPill(PILL_STATES.bad).includes('#'));
  assert.match(renderYoyPillImage(PILL_STATES.bad), /alt="2020: -2.9 vs 2019, among the three worst changes"/);
  assert.throws(() => computeYoyPillModel({ ...PILL_STATES.good, year: 2030 }), /no row for 2030/);
});

test('yoy pill: a change too long for the pill is squeezed to fit; ordinary changes keep the measure markup (CYP-1)', () => {
  const pill = (change) => yoyPillSvg({ dimension: 'transit', year: 2021, series: [{ year: 2020, value: 0 }, { year: 2021, value: change }] });
  const textTag = (svg) => /<text [^>]*>/.exec(svg)[0];
  // Up to eight characters the text is narrower than 60 units: nothing is added to the source element.
  for (const change of [1.5, -12.3, 100, -1234.5, 12340.6]) assert.ok(!textTag(pill(change)).includes('textLength'), String(change));
  for (const row of Object.values(PILL_ROWS).flat()) assert.ok(!yoyPillSvg(row).includes('textLength'));
  // From there on the text gets a fixed length: its width in Segoe UI, at most 78 of the 90 units.
  assert.match(textTag(pill(-123456.7)), / textLength='61' lengthAdjust='spacingAndGlyphs' fill=/);
  assert.match(textTag(pill(1234567.8)), / textLength='73' lengthAdjust='spacingAndGlyphs' fill=/);
  assert.match(textTag(pill(123456789.1)), / textLength='78' lengthAdjust='spacingAndGlyphs' fill=/);
  // The value itself is not shortened, in the image or in its text alternative.
  const long = { dimension: 'transit', year: 2021, series: [{ year: 2020, value: 0 }, { year: 2021, value: 123456789 }] };
  const printed = computeYoyPillModel(long).FormattedValue;
  assert.match(printed, /^\+12345678\d\.\d$/); // twelve characters (the last digits are the formatter's business, not this test's)
  assert.ok(yoyPillSvg(long).includes(`>${printed}</text>`));
  assert.ok(renderYoyPillImage(long).includes(`alt="2021: ${printed} vs 2020`));
});

// ---------------------------------------------------------------- trend sparkline
import { computeSparklineModel, sparklineSvg, sparklineLabel, renderSparkline, renderSparklineImage, SOURCE as SPARK_SOURCE } from '../fidelity/city-trend-sparkline/city-trend-sparkline.mjs';
import { SPARK_STATES } from '../fidelity/city-trend-sparkline/fixtures.mjs';

test('sparkline: points follow 5 + INT(74 * t) and 24 - (4 + INT(16 * s))', () => {
  assert.deepEqual({ ...SPARK_SOURCE.referenceSize }, { width: 76, height: 22 });
  const m = computeSparklineModel(SPARK_STATES.third);
  assert.equal(m.Points, '5,4 42,20 79,5');
  assert.deepEqual([m.LowYear, m.PeakYear, m.LastX], [2016, 2015, 79]);
  const full = computeSparklineModel(SPARK_STATES.full);
  assert.equal(full.rows.map((r) => r.x).join(','), '5,13,21,29,37,46,54,62,70,79');
  assert.equal(full.GradID, 'gradBaseLarkhaven2024');
});

test('sparkline: overall score inverts emissions', () => {
  const m = computeSparklineModel(SPARK_STATES.first);
  const s = SPARK_STATES.first.series;
  assert.equal(m.rows[0].score, (s.livability[0].value + s.affordability[0].value + s.transit[0].value + (100 - s.emissions[0].value) + s.greenSpace[0].value) / 5);
});

test('sparkline: edge cases (first year, flat series, names, blank)', () => {
  const first = computeSparklineModel(SPARK_STATES.first);
  assert.equal(first.Points, '5,20');
  assert.equal(first.showBullets, false);
  assert.ok(!sparklineSvg(SPARK_STATES.first).includes('<circle'));
  const flat = computeSparklineModel(SPARK_STATES.flat);
  assert.ok(flat.rows.every((r) => r.y === 4));
  assert.deepEqual([flat.LowYear, flat.PeakYear], [2015, 2024]);
  assert.equal(computeSparklineModel(SPARK_STATES.spacedName).GradID, 'gradBasePortElmVale2022');
  assert.equal(computeSparklineModel({ ...SPARK_STATES.full, city: 'A<b>"x' }).GradID, 'gradBaseAbx2024');
  assert.equal(renderSparkline(SPARK_STATES.noCity), '');
  assert.equal(renderSparklineImage({ ...SPARK_STATES.full, year: 2014 }), '');
});

test('sparkline: null options mean no options (CTS-3)', () => {
  assert.equal(sparklineSvg(SPARK_STATES.full, null), sparklineSvg(SPARK_STATES.full));
  assert.equal(renderSparkline(SPARK_STATES.full, null), renderSparkline(SPARK_STATES.full, {}));
  assert.equal(renderSparklineImage(SPARK_STATES.full, null), renderSparklineImage(SPARK_STATES.full, undefined));
  assert.ok(!sparklineSvg(SPARK_STATES.full, { animate: false }).includes('<animate'));
});

test('sparkline: the text alternative names the years that have data, and the model says when the axis starts earlier (CTS-2)', () => {
  const from = (first, input = SPARK_STATES.full) => ({ ...input, series: Object.fromEntries(Object.entries(input.series).map(([d, rows]) => [d, rows.filter((r) => r.year >= first)])) });
  const late = from(2018); // data 2018-2024, startYear left at the source's 2015
  assert.equal(sparklineLabel(SPARK_STATES.full), 'Overall score 2015–2024: low in 2016, peak in 2024');
  assert.match(sparklineLabel(late), /^Overall score 2018–2024: low in \d{4}, peak in \d{4}$/);
  assert.equal(sparklineLabel({ ...late, startYear: 2018 }), sparklineLabel(late));
  assert.equal(sparklineLabel(from(2024)), 'Overall score 2024: one year of data');
  assert.equal(sparklineLabel(SPARK_STATES.first), 'Overall score 2015: one year of data');
  // The line itself is the measure's: it still starts part-way across (x = 5 + INT(74 * 3 / 9) = 29).
  assert.equal(computeSparklineModel(late).rows[0].x, 29);
  assert.equal(sparklineSvg(late), sparklineSvg(late, {}));
  assert.deepEqual(computeSparklineModel(late).warnings, ['the data starts in 2018, after startYear 2015 (the default of the source): the line starts part-way across the image. Pass startYear: 2018.']);
  assert.deepEqual(computeSparklineModel({ ...late, startYear: 2018 }).warnings, []);
  assert.deepEqual(computeSparklineModel(SPARK_STATES.full).warnings, []);
  assert.deepEqual(computeSparklineModel(SPARK_STATES.noCity).warnings, []);
});

test('sparkline: a year that one series lacks still counts as 0, and the model names it (CTS-1)', () => {
  const full = SPARK_STATES.full;
  const drop = (dim, ...years) => ({ ...full, series: { ...full.series, [dim]: full.series[dim].filter((r) => !years.includes(r.year)) } });
  const scoreOf = (input, year) => computeSparklineModel(input).rows.find((r) => r.year === year).score;
  // Source arithmetic, unchanged: BLANK is 0, so a missing emissions year scores the full 100 for emissions (its real value / 5 too much).
  const emissions2019 = full.series.emissions.find((r) => r.year === 2019).value;
  assert.ok(Math.abs(scoreOf(drop('emissions', 2019), 2019) - (scoreOf(full, 2019) + emissions2019 / 5)) < 1e-9);
  assert.deepEqual(computeSparklineModel(drop('emissions', 2019)).warnings,
    ['series.emissions has no row for 2019: it counts as 0, so that year gets the full 100 for emissions, the best possible value (the score uses 100 - emissions).']);
  assert.deepEqual(computeSparklineModel(drop('transit', 2017, 2018)).warnings,
    ['series.transit has no row for 2017, 2018: it counts as 0 in the score of those years.']);
  assert.deepEqual(computeSparklineModel({ ...full, series: { ...full.series, emissions: [] } }).warnings,
    ['series.emissions has no row for 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024: it counts as 0, so those years get the full 100 for emissions, the best possible value (the score uses 100 - emissions).']);
  // A year outside the drawn span is not reported, complete data reports nothing, and nothing of this is drawn.
  assert.deepEqual(computeSparklineModel({ ...drop('transit', 2024), year: 2020 }).warnings, []);
  assert.deepEqual(computeSparklineModel(full).warnings, []);
  assert.ok(!sparklineSvg(drop('emissions', 2019)).includes('no row'));
});

test('sparkline: reduced-motion variant drops SMIL and dash offset', () => {
  const animated = sparklineSvg(SPARK_STATES.full);
  const still = sparklineSvg(SPARK_STATES.full, { animate: false });
  assert.equal((animated.match(/<animate /g) ?? []).length, 4);
  assert.ok(!still.includes('<animate') && !still.includes('stroke-dashoffset'));
  assert.ok(!renderSparkline(SPARK_STATES.full).includes('#'));
  assert.match(renderSparklineImage(SPARK_STATES.full), /alt="Overall score 2015–2024: low in 2016, peak in 2024"/);
});

// ---------------------------------------------------------------- notification panels
import { computeInsightsPanelModel, computeNotificationsModel, computePage2NotificationsModel, renderNotificationsPanel, renderInsightsPanel, renderNotificationsComplete, renderPage2Notifications } from '../fidelity/city-notifications-panel/city-notifications-panel.mjs';
import { INSIGHTS_STATES, COMPLETE_STATES, PAGE2_STATES } from '../fidelity/city-notifications-panel/fixtures.mjs';

test('insights panel: biggest 10-year move, baseline and volatility thresholds', () => {
  const base = computeInsightsPanelModel(INSIGHTS_STATES.base);
  assert.deepEqual([base.vars.BiggestTransformer, base.vars.IsGoodChange, base.vars.HasAlert1, base.vars.HasAlert2, base.vars.HasAlert3], ['Emissions', true, true, false, true]);
  assert.equal(base.badge.text, '2 trends');
  assert.equal(base.subtitle, 'Larkhaven • 2015-2024');
  const three = computeInsightsPanelModel(INSIGHTS_STATES.three);
  assert.deepEqual(three.cards.map((c) => c.title), ['Housing Transformed', 'Long-Term Decline', 'Housing Fluctuated']);
  assert.equal(three.cards[0].label, 'Progress'); // housing falling counts as good in this measure (N3)
  assert.equal(three.footer.body[1].em, '-3.6 pts');
  assert.equal(computeInsightsPanelModel(INSIGHTS_STATES.allCities).subtitle, 'All Cities • 2015-2024');
  assert.equal(computeInsightsPanelModel(INSIGHTS_STATES.empty).empty, 'No long-term insights available');
});

test('insights panel: SWITCH order breaks ties; good/bad wording per dimension', () => {
  const flat = (v) => [{ year: 2015, value: 50 }, { year: 2024, value: v }];
  const series = { livability: flat(44), affordability: flat(56), transit: flat(50), greenSpace: flat(50), emissions: flat(50) };
  const m = computeInsightsPanelModel({ city: 'X', series });
  assert.equal(m.vars.BiggestTransformer, 'Livability'); // |−6| = |+6|: Livability comes first
  assert.equal(m.cards[0].body[0], 'Declined ');
  assert.equal(m.cards[0].label, 'Concern');
  const h = computeInsightsPanelModel({ city: 'X', series: { ...series, livability: flat(50), affordability: flat(57) } });
  assert.deepEqual([h.vars.BiggestTransformer, h.cards[0].body[0], h.cards[0].tone], ['Housing', 'Worsened ', 'amber']);
  assert.throws(() => computeInsightsPanelModel({ city: 'X', series: { ...series, transit: [{ year: 2016, value: 1 }] } }), /no row for 2015/);
});

test('complete panel: cross-city TOPN(1) picks, ties resolved by MAXX of the name', () => {
  const m = computeNotificationsModel(COMPLETE_STATES.base);
  assert.deepEqual(m.cards.map((c) => c.title), ['Quillmere Emissions Alert', 'Marrowdale Housing Crisis', 'Ostbrook Leads Overall']);
  assert.equal(m.cards[0].body[1].em, '+2.6 pts');
  assert.equal(m.cards[1].body[1].em, '-0.7 pts');
  assert.equal(m.badge.text, '3 alerts');
  const tie = computeNotificationsModel({ year: 2024, cities: [
    { name: 'Alder', current: { livability: 70, affordability: 1, emissions: 1, transit: 1 } },
    { name: 'Birch', current: { livability: 70, affordability: 1, emissions: 1, transit: 1 } }] });
  assert.equal(tie.vars.Alert3.city, 'Birch');
  // no previous year: the change is the whole current value (BLANK = 0), as in the source (N5)
  assert.equal(tie.vars.Alert1.change, 1);
  assert.equal(computeNotificationsModel(COMPLETE_STATES.oneAlert).badge.text, '1 alert');
  assert.equal(computeNotificationsModel(COMPLETE_STATES.empty).empty, 'No notifications available');
});

test('page-2 panel: mover > 2, baseline <> 0, strength >= 70, weakest dimension', () => {
  const m = computePage2NotificationsModel(PAGE2_STATES.base);
  assert.deepEqual(m.cards.map((c) => c.title), ['Green Space Improved', 'Overall Performance Up']);
  assert.equal(m.cards[0].body.map((s) => (typeof s === 'string' ? s : s.em)).join(''), 'Up 2.5 pts from 2023 to 2024.');
  assert.equal(m.footer.title, 'Focus Area: Housing');
  const strong = computePage2NotificationsModel({ ...PAGE2_STATES.base, current: { ...PAGE2_STATES.base.current, transit: 70 } });
  assert.equal(strong.cards.at(-1).title, 'Transit Leads');
  assert.equal(computePage2NotificationsModel(PAGE2_STATES.empty).empty, 'No notifications available');
  assert.equal(computePage2NotificationsModel(PAGE2_STATES.allCities).subtitle, 'All Cities • 2023');
});

test('panel shell: a view with a missing part is refused by name; no "undefined" in the panel (CNP-1)', () => {
  const view = () => structuredClone({ ...computeInsightsPanelModel(INSIGHTS_STATES.base), vars: undefined });
  const broken = (edit) => { const v = view(); edit(v); return v; };
  const refuses = (edit, message) => assert.throws(() => renderNotificationsPanel(broken(edit), { idPrefix: 'v' }), { name: 'TypeError', message }, message);
  assert.ok(view().cards.length >= 1);
  refuses((v) => { delete v.title; }, 'title must be a string');
  refuses((v) => { v.subtitle = 7; }, 'subtitle must be a string');
  refuses((v) => { delete v.badge; }, 'badge must be an object');
  refuses((v) => { delete v.badge.text; }, 'badge.text must be a string');
  refuses((v) => { delete v.cards; }, 'cards must be an array');
  refuses((v) => { v.cards = 'none'; }, 'cards must be an array');
  refuses((v) => { v.cards[0] = null; }, 'cards[0] must be an object');
  for (const key of ['label', 'meta', 'title']) refuses((v) => { delete v.cards[0][key]; }, `cards[0].${key} must be a string`);
  refuses((v) => { delete v.cards[0].body; }, 'cards[0].body must be an array');
  refuses((v) => { v.cards[0].body = 'Swell above 3.5 m.'; }, 'cards[0].body must be an array');
  refuses((v) => { v.cards[0].body[0] = 5; }, 'cards[0].body[0] must be a string, { em, tone } or { strong }');
  refuses((v) => { v.cards[0].body[1] = { tone: 'blue' }; }, 'cards[0].body[1].em must be a string');
  refuses((v) => { delete v.footer; }, 'footer must be an object');
  refuses((v) => { delete v.footer.label; }, 'footer.label must be a string');
  refuses((v) => { delete v.footer.title; }, 'footer.title must be a string');
  refuses((v) => { delete v.footer.body; }, 'footer.body must be an array');
  refuses((v) => { v.footer.body = [{ strong: null }]; }, 'footer.body[0].strong must be a string');
  assert.throws(() => renderNotificationsPanel({ empty: 5 }), { name: 'TypeError', message: 'empty must be a string' });
  // Complete views are drawn as before, the empty state too; an empty string is a caller's choice.
  for (const html of [renderNotificationsPanel(view(), { idPrefix: 'v' }), renderInsightsPanel(INSIGHTS_STATES.base, { idPrefix: 'v' })]) assert.ok(!html.includes('undefined'));
  assert.equal(renderNotificationsPanel(view(), { idPrefix: 'v' }), renderInsightsPanel(INSIGHTS_STATES.base, { idPrefix: 'v' }));
  assert.equal(renderNotificationsPanel({ empty: '' }), '<p class="cnp-empty"></p>');
  assert.doesNotThrow(() => renderNotificationsPanel(broken((v) => { v.cards = []; v.cards.length = 0; v.subtitle = ''; }), { idPrefix: 'v' }));
});

test('panel shell: the label option is the accessible name of the section (CNP-2)', () => {
  const view = computeInsightsPanelModel(INSIGHTS_STATES.base);
  const plain = renderNotificationsPanel(view, { idPrefix: 'n' });
  assert.match(plain, /<section class="cnp" aria-labelledby="n-h">/);
  assert.ok(!plain.includes('aria-label='));
  // aria-labelledby wins over aria-label, so a label next to it would never be read.
  const named = renderNotificationsPanel(view, { idPrefix: 'n', label: 'Larkhaven, ten-year insights <2015-2024>' });
  assert.match(named, /<section class="cnp" aria-label="Larkhaven, ten-year insights &lt;2015-2024&gt;">/);
  assert.ok(!named.includes('aria-labelledby'));
  assert.match(named, /<h2 class="cnp-h" id="n-h">/); // the heading stays, with its id
  assert.equal(renderNotificationsPanel(view, { idPrefix: 'n', label: '' }), plain);
  assert.equal(renderNotificationsPanel(view, { idPrefix: 'n', label: null }), plain);
  assert.throws(() => renderNotificationsPanel(view, { idPrefix: 'n', label: 5 }), { name: 'TypeError', message: 'label must be a string' });
  assert.match(renderInsightsPanel(INSIGHTS_STATES.base, { idPrefix: 'n', label: 'Insights' }), /<section class="cnp" aria-label="Insights">/);
});

test('panels: escaped markup, labelled sections, no inline styles or scripts', () => {
  const html = renderNotificationsComplete({ ...COMPLETE_STATES.base, cities: COMPLETE_STATES.base.cities.map((c, i) => (i === 2 ? { ...c, name: '<img src=x onerror=alert(1)>' } : c)) }, { idPrefix: 'n' });
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt; Emissions Alert'));
  for (const h of [html, renderInsightsPanel(INSIGHTS_STATES.three, { idPrefix: 'i' }), renderPage2Notifications(PAGE2_STATES.base, { idPrefix: 'p' })]) {
    ids(h);
    assert.ok(!/<script|<[^>]*\s(?:style|on\w+)=/i.test(h));
  }
  assert.equal(renderInsightsPanel(INSIGHTS_STATES.empty), '<p class="cnp-empty">No long-term insights available</p>');
  assert.throws(() => renderNotificationsPanel({ title: 't', subtitle: 's', badge: { text: '1', tone: 'pink' }, cards: [], footer: { icon: 'help', label: 'l', title: 't', body: [] } }), RangeError);
});

// ---------------------------------------------------------------- radar
import { computeRadarModel, renderRadar, fitRadarLabels, SOURCE as RADAR_SOURCE } from '../fidelity/city-radar/city-radar.mjs';
import { BASE_RADAR, RADAR_STATES } from '../fidelity/city-radar/fixtures.mjs';

test('radar: geometry follows the measure (π ≈ 3.14159, radius 180, labels at 210)', () => {
  assert.deepEqual({ ...RADAR_SOURCE.referenceSize }, { width: 515, height: 508 });
  const m = computeRadarModel(RADAR_STATES.full);
  const transit = m.axes[0];
  assert.equal(transit.key, 'transit');
  assert.ok(Math.abs(transit.outerX - 250) < 0.01 && Math.abs(transit.outerY - 70) < 1e-6);
  assert.equal(transit.outerX, 250 + 180 * Math.cos(270 * 3.14159 / 180));
  assert.deepEqual(m.rings.map((r) => [r.r, r.labelY]), [[45, 200], [90, 155], [135, 110], [180, 65]]);
  const low = computeRadarModel(RADAR_STATES.low);
  assert.equal(low.axes.find((a) => a.key === 'greenSpace').dataX, 250);
  assert.deepEqual(computeRadarModel(BASE_RADAR).axes.map((a) => a.valueText), ['69%', '63%', '41%', '35%', '38%']);
});

test('radar: a city that is not text is refused instead of being named "[object Object]" (CRD-1)', () => {
  const notText = { name: 'TypeError', message: 'city must be a string or null' };
  for (const city of [{ name: 'Larkhaven' }, 5, ['Larkhaven'], true]) {
    assert.throws(() => computeRadarModel({ ...BASE_RADAR, city }), notText, JSON.stringify(city));
    assert.throws(() => renderRadar({ ...BASE_RADAR, city }), notText);
  }
  // A name is used as it is; null, a missing member and an empty string give the name without a city.
  assert.match(renderRadar({ ...BASE_RADAR, city: 'Port Maren' }, { idPrefix: 'r1' }), /<title id='r1-t'>Port Maren: performance by dimension — /);
  for (const city of [null, undefined, '', '  ']) {
    assert.match(renderRadar({ ...BASE_RADAR, city }, { idPrefix: 'r1' }), /<title id='r1-t'>performance by dimension — /, JSON.stringify(city));
  }
});

test('radar: colours are custom properties with the source values as fallbacks (CRD-3)', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../fidelity/city-radar/city-radar.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const part of ['stroke: var(--crd-accent, #0066CC)', 'fill: var(--crd-accent, #0066CC)', 'stop-color: var(--crd-accent, #0066CC)', 'stroke: var(--crd-dot-ring, white)',
    'fill: var(--crd-text, #1a1a1a)', 'fill: var(--crd-muted, #666666)', 'fill: var(--crd-muted, #999999)',
    'stroke: var(--crd-grid, #e8e8e8)', 'stroke: var(--crd-grid, #e0e0e0)', 'stroke: var(--crd-grid, #d8d8d8)', 'stroke: var(--crd-grid, #d0d0d0)', 'stroke: var(--crd-grid, #c0c0c0)']) {
    assert.ok(css.includes(part), `stylesheet lacks "${part}"`);
  }
  // Every coloured element has a class for those rules and keeps the source attribute (the look without the stylesheet).
  const html = renderRadar(BASE_RADAR, { idPrefix: 'c3', animate: false });
  const count = (re) => (html.match(re) ?? []).length;
  assert.equal(count(/<circle class='crd-ring crd-ring-[1-4]' /g), 4);
  assert.equal(count(/<text class='crd-ring-label( crd-ring-label-4)?' /g), 4);
  assert.equal(count(/<line class='crd-spoke' /g), 5);
  assert.equal(count(/<polygon class='crd-outline' /g), 1);
  assert.equal(count(/<circle class='crd-dot' [^>]*fill='#0066CC' stroke='white'/g), 5);
  assert.equal(count(/<text class='crd-value' [^>]*fill='#0066CC'/g), 5);
  assert.equal(count(/<text class='crd-name' [^>]*fill='#1a1a1a'/g), 5);
  assert.equal(count(/<text class='crd-sub' [^>]*fill='#666666'/g), 5);
});

test('radar: a label wider than its room is squeezed to fit after mounting; Segoe UI widths are left alone (CRD-3)', () => {
  // Room of each two-line label in the 500-unit drawing, from its anchor to the nearer edge.
  const m = computeRadarModel(BASE_RADAR);
  assert.deepEqual(m.axes.map((a) => [a.key, Math.round(a.labelRoom * 10) / 10]), [['transit', 500], ['livability', 50.3], ['greenSpace', 126.6], ['affordability', 126.6], ['emissions', 55.3]]);
  assert.match(renderRadar(BASE_RADAR, { idPrefix: 'f' }), /<g transform='translate\(449\.7[\d.]*,[\d.]+\)' data-room='50\.3'>/);
  // A stand-in for the browser's text elements: measured width, room on the parent group.
  const label = (width, room) => ({
    attrs: {}, parentNode: { getAttribute: (n) => (n === 'data-room' ? String(room) : null) },
    getComputedTextLength: () => width,
    setAttribute(n, v) { this.attrs[n] = v; }, removeAttribute(n) { delete this.attrs[n]; },
  });
  const fits = label(49.2, 50.3); // "Livability" in Segoe UI
  const wide = label(61.7, 50.3); // the same word in a wider fallback font
  const stale = label(40, 50.3); stale.attrs = { textLength: '50.3', lengthAdjust: 'spacingAndGlyphs' };
  const root = { querySelectorAll: (sel) => (sel === '.crd-name, .crd-sub' ? [fits, wide, stale] : []) };
  assert.equal(fitRadarLabels(root), 1);
  assert.deepEqual(fits.attrs, {});
  assert.deepEqual(wide.attrs, { textLength: '48.8', lengthAdjust: 'spacingAndGlyphs' }); // the room less 1.5 units for the ink of the outer letters
  assert.deepEqual(stale.attrs, {}); // a fit from an earlier font is taken back
  // Without a DOM that can measure text (Node, string rendering) it does nothing.
  assert.equal(fitRadarLabels({ querySelectorAll: () => [{ parentNode: { getAttribute: () => '50' } }] }), 0);
  assert.equal(fitRadarLabels(null), 0);
});

test('radar: fit "contain" scales the chart to the smaller side of its host; the default stays the source box (CRD-4)', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../fidelity/city-radar/city-radar.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const plain = renderRadar(BASE_RADAR, { idPrefix: 'f4' });
  assert.ok(plain.startsWith('<div class="crd"><div class="crd-box">'));
  assert.equal(renderRadar(BASE_RADAR, { idPrefix: 'f4', fit: 'source' }), plain);
  assert.equal(renderRadar(BASE_RADAR, { idPrefix: 'f4', fit: null }), plain);
  const contained = renderRadar(BASE_RADAR, { idPrefix: 'f4', fit: 'contain' });
  assert.ok(contained.startsWith('<div class="crd" data-fit="contain"><div class="crd-box">'));
  assert.equal(contained.replace(' data-fit="contain"', ''), plain); // the drawing is the same
  assert.throws(() => renderRadar(BASE_RADAR, { fit: 'cover' }), { name: 'RangeError', message: 'fit must be "source" or "contain"' });
  // Source box: 95 % of the host's height, the chart as wide as the host (cut when the host is wider than tall).
  assert.match(css, /\.crd \.crd-box \{[^}]*height: 95%; overflow: hidden;/);
  // "contain": the whole host, and the SVG fills the box, so its viewBox is fitted to the smaller side.
  assert.match(css, /\.crd\[data-fit="contain"\] \.crd-box \{ height: 100%; \}/);
  assert.match(css, /\.crd\[data-fit="contain"\] \.crd-svg \{ width: 100%; height: 100%; max-width: none; \}/);
});

test('radar: unique ids per instance, accessible title, reduced-motion variant', () => {
  const a = renderRadar(BASE_RADAR, { idPrefix: 'a' });
  const b = renderRadar(BASE_RADAR, { idPrefix: 'b' });
  assert.match(a, /id='a-grad'/);
  assert.match(b, /fill='url\(#b-grad\)'/);
  assert.match(a, /<title id='a-t'>Larkhaven: performance by dimension — Transit Quality 69%, Livability Index 63%/);
  assert.equal((a.match(/<animate /g) ?? []).length, 6);
  assert.ok(!renderRadar(BASE_RADAR, { idPrefix: 'c', animate: false }).includes('<animate'));
  assert.ok(!renderRadar({ ...BASE_RADAR, city: '<b>' }, { idPrefix: 'd' }).includes('<b>'));
  assert.throws(() => computeRadarModel({ scores: { ...BASE_RADAR.scores, transit: null } }), /scores.transit/);
});

// ---------------------------------------------------------------- performance insight
import { computePerformanceInsightModel, renderPerformanceInsight } from '../fidelity/city-performance-insight/city-performance-insight.mjs';
import { BASE_INSIGHT, INSIGHT_STATES } from '../fidelity/city-performance-insight/fixtures.mjs';

test('performance insight: category, balance, phrases and count follow the measure', () => {
  const base = computePerformanceInsightModel(BASE_INSIGHT);
  assert.deepEqual([base.OverallCategory, base.IsBalanced, base.StrongestDimension, base.WeakestDimension, base.DimensionsAboveAvg, base.maxText, base.minText],
    ['developing', true, 'transit infrastructure', 'housing affordability', 2, '69.2', '34.6']);
  assert.equal(computePerformanceInsightModel(INSIGHT_STATES.strong).OverallCategory, 'strong');
  const uneven = computePerformanceInsightModel(INSIGHT_STATES.uneven);
  assert.deepEqual([uneven.OverallCategory, uneven.IsBalanced, uneven.StrongestDimension], ['moderate', false, 'livability']);
  assert.equal(computePerformanceInsightModel(INSIGHT_STATES.noCity).SelectedCityName, 'No City');
  // ties: SWITCH order picks livability first; average exactly 70 is "strong"; variance exactly 200 is not balanced
  const tie = computePerformanceInsightModel({ scores: { livability: 70, affordability: 70, transit: 70, emissions: 70, greenSpace: 70 } });
  assert.deepEqual([tie.StrongestDimension, tie.WeakestDimension, tie.OverallCategory, tie.DimensionsAboveAvg], ['livability', 'livability', 'strong', 0]);
  const v200 = computePerformanceInsightModel({ scores: { livability: 50 + Math.sqrt(500), affordability: 50 - Math.sqrt(500), transit: 50, emissions: 50, greenSpace: 50 } });
  assert.ok(Math.abs(v200.Variancee - 200) < 1e-9);
});

test('performance insight: markup keeps the source sentence and escapes the city', () => {
  const html = renderPerformanceInsight(INSIGHT_STATES.uneven);
  assert.match(html, /Ostbrook demonstrates moderate urban performance <\/h3>/);
  assert.match(html, /<span class="cpi-em" data-tone="bad">Variance<\/span> suggests focused intervention potential\. <span class="cpi-strong">3\/5 dimensions<\/span> exceed baseline\./);
  assert.ok(!renderPerformanceInsight({ ...BASE_INSIGHT, city: '<i>x</i>' }).includes('<i>'));
});

// ---------------------------------------------------------------- dimension cards
import { computeDimensionCardModel, renderDimensionCard, dimensionSparklineSvg, SOURCE as CARD_SOURCE } from '../fidelity/city-dimension-card/city-dimension-card.mjs';
import { BASE_CARDS, CARD_STATES } from '../fidelity/city-dimension-card/fixtures.mjs';

test('dimension card: sparkline geometry, mid label and selected-year dot', () => {
  assert.equal(CARD_SOURCE.paths.length, 6);
  const liv = computeDimensionCardModel(BASE_CARDS[1]);
  assert.equal(liv.Points, '5,13 13,19 21,14 29,8 37,4 46,17 54,20 62,14 70,11 79,6');
  assert.deepEqual([liv.MidX, liv.LastX, liv.valueText, liv.GradID], [46, 79, '62.7', 'gradLivLarkhaven']);
  assert.deepEqual([liv.dot.SelectedX, liv.dot.SelectedY, liv.dot.BulletColor], [79, 6, '#0066CC']);
  assert.equal(computeDimensionCardModel(BASE_CARDS[5]).valueText, '41.3%');
  assert.equal(computeDimensionCardModel(BASE_CARDS[2]).GradID, 'gradLarkhaven'); // the housing measure's prefix is just "grad"
});

test('dimension card: lower-is-better cards colour a fall blue; overall averages the raw five', () => {
  assert.equal(computeDimensionCardModel(BASE_CARDS[2]).dot.BulletColor, '#C75B5B'); // affordability +0.7
  assert.equal(computeDimensionCardModel(BASE_CARDS[4]).dot.BulletColor, '#0066CC'); // emissions -1.6
  assert.equal(computeDimensionCardModel(CARD_STATES.declining[2]).dot.BulletColor, '#0066CC'); // affordability -0.7
  const overall = computeDimensionCardModel(BASE_CARDS[0]);
  const s = BASE_CARDS[0].series;
  const last = (d) => s[d].at(-1).value;
  assert.equal(overall.valueText, ((last('livability') + last('affordability') + last('transit') + last('greenSpace') + last('emissions')) / 5).toFixed(1));
  const first = computeDimensionCardModel(CARD_STATES.firstYear[0]);
  assert.equal(first.dot.Diff, 46.8); // no 2014 row: BLANK counts as 0
  const none = computeDimensionCardModel(CARD_STATES.noYear[0]);
  assert.equal(none.dot, null);
  assert.ok(!dimensionSparklineSvg(CARD_STATES.noYear[0]).includes('<circle'));
});

test('dimension card: markup, escaping, ids and reduced-motion variant', () => {
  const html = renderDimensionCard(BASE_CARDS[1], { idPrefix: 'k' });
  ids(html);
  assert.ok(!/<script|<[^>]*\s(?:style|on\w+)=/i.test(html));
  assert.match(html, /<strong>quality of life<\/strong>/);
  assert.ok(!renderDimensionCard(BASE_CARDS[1], { idPrefix: 'k', animate: false }).includes('%3Canimate'));
  assert.equal(computeDimensionCardModel({ ...BASE_CARDS[1], city: 'A"b<c' }).GradID, 'gradLivAbc');
  assert.throws(() => computeDimensionCardModel({ ...BASE_CARDS[1], city: null }), TypeError);
  assert.throws(() => computeDimensionCardModel({ ...BASE_CARDS[1], year: 2031 }), /no row for 2031/);
});

test('dimension card: a dimension that is only an inherited object key is refused like any unknown one', () => {
  for (const dimension of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.throws(() => computeDimensionCardModel({ ...BASE_CARDS[1], dimension }), { name: 'RangeError', message: /^dimension must be one of livability, / }, dimension);
  }
});

// ---------------------------------------------------------------- rank cards
import { computeRankCardModel, renderRankCard, denseRank, formatSignedPercent, countUp } from '../fidelity/city-rank-card/city-rank-card.mjs';
import { BASE_RANK_CARDS, RANK_STATES } from '../fidelity/city-rank-card/fixtures.mjs';

test('rank card: RANKX DENSE with the measure order (emissions and housing ascending)', () => {
  const values = new Map([['A', 70], ['B', 67], ['C', 67], ['D', 50], ['E', null]]);
  assert.equal(denseRank(values, 'D', 'DESC'), 3);
  assert.equal(denseRank(values, 'B', 'DESC'), 2);
  assert.equal(denseRank(values, 'D', 'ASC'), 1);
  assert.equal(denseRank(values, 'E', 'DESC'), null);
  const [liv, aff, , emi] = BASE_RANK_CARDS.map(computeRankCardModel);
  assert.deepEqual([liv.rankText, liv.lastText, liv.changeText, liv.tone, liv.yoyText], ['3', '#2', '↓1', 'down', '+1.9%']);
  assert.deepEqual([aff.rankText, emi.rankText, emi.yoyText], ['3', '2', '-4.2%']);
  const tie = computeRankCardModel(RANK_STATES.tie[0]);
  assert.deepEqual([tie.rankText, tie.changeText, tie.tone], ['1', '↑3', 'up']);
  assert.equal(computeRankCardModel(RANK_STATES.manyCities[0]).rankText, '10');
});

test('rank card: missing previous year prints N/A and drops the percentage', () => {
  const m = computeRankCardModel(RANK_STATES.noPrevious[0]);
  assert.deepEqual([m.lastText, m.changeText, m.tone, m.yoyText], ['N/A', 'N/A', 'flat', null]);
  assert.ok(!renderRankCard(RANK_STATES.noPrevious[0], { idPrefix: 'r' }).includes('crk-pct'));
  assert.equal(formatSignedPercent(0), '0%');
  assert.equal(formatSignedPercent(-0.0004), '-0.0%');
});

test('rank card: a dimension that is only an inherited object key is refused like any unknown one', () => {
  for (const dimension of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.throws(() => computeRankCardModel({ ...BASE_RANK_CARDS[0], dimension }), { name: 'RangeError', message: /^dimension must be one of livability, / }, dimension);
  }
});

test('rank card: count-up reproduces the source script (60 steps, ceil, stops at target)', () => {
  const el = { textContent: '' };
  const ticks = [];
  let fn;
  let cancelled = false;
  countUp(el, 7, { schedule: (f, ms) => { fn = f; ticks.push(ms); return 1; }, cancel: () => { cancelled = true; } });
  assert.equal(el.textContent, '0');
  assert.equal(ticks[0], 20);
  const seen = [];
  for (let i = 0; i < 60 && !cancelled; i += 1) { fn(); seen.push(el.textContent); }
  assert.deepEqual(seen.slice(0, 3), ['1', '1', '1']);
  assert.equal(seen.at(-1), '7');
  assert.equal(seen.length, 52); // ceil(7/60 * 52) = 7: the interval stops early, as in the source
  assert.ok(cancelled);
});

test('rank card: static markup shows the final rank; escaped; no inline script', () => {
  const html = renderRankCard(BASE_RANK_CARDS[0], { idPrefix: 'r' });
  ids(html);
  assert.match(html, /#<span class="crk-number" data-target="3">3<\/span>/);
  assert.ok(!/<script|<[^>]*\s(?:style|on\w+)=/i.test(html));
  const evil = { ...BASE_RANK_CARDS[0], city: '<x>', cities: [...BASE_RANK_CARDS[0].cities, { name: '<x>', current: { livability: 1 } }] };
  assert.ok(!renderRankCard(evil, { idPrefix: 'r' }).includes('<x>'));
  assert.throws(() => computeRankCardModel({ ...BASE_RANK_CARDS[0], city: 'Nowhere' }), /no row for Nowhere/);
});

// ------------------------------------------------------------------ defects closed on 2026-12-25, second pass
import { mountSparkline } from '../fidelity/city-trend-sparkline/city-trend-sparkline.mjs';
import { formatDax as formatScore } from '../fidelity/city-shared/city-shared.mjs';

const TEN_YEARS = SPARK_STATES.full.series;

test('sparkline: an input without the city member is an error; null still means "no city selected" (CTS-4)', () => {
  const { city, ...rest } = SPARK_STATES.full;
  const missing = { name: 'TypeError', message: 'city is required: pass the name, or null when no city is selected (nothing is then drawn)' };
  for (const fn of [computeSparklineModel, sparklineSvg, renderSparkline, renderSparklineImage, sparklineLabel]) {
    assert.throws(() => fn(rest), missing, fn.name);
    assert.throws(() => fn({ ...rest, city: undefined }), missing, fn.name);
  }
  assert.equal(renderSparklineImage({ ...rest, city: null }), '');
  assert.notEqual(renderSparklineImage({ ...rest, city }), '');
});

test('sparkline: mounting with null options and an array as input (OPT-1, CPI-1)', () => {
  assert.throws(() => computeSparklineModel([]), { name: 'TypeError', message: 'input must be an object' });
  const host = { replaceChildren() {}, ownerDocument: { createElement: () => ({ content: null, set innerHTML(html) { host.html = html; } }) } };
  mountSparkline(host, SPARK_STATES.full, null);
  assert.equal(host.html, renderSparklineImage(SPARK_STATES.full));
});

test('sparkline: the model names a score outside 0 to 100 (CPI-2)', () => {
  const series = { ...TEN_YEARS, emissions: TEN_YEARS.emissions.map((r) => (r.year === 2019 ? { year: 2019, value: 427 } : r)) };
  assert.deepEqual(computeSparklineModel({ ...SPARK_STATES.full, series }).warnings,
    ['series.emissions for 2019 is 427, outside 0 to 100: the source has no range check and draws it as it is.']);
  assert.deepEqual(computeSparklineModel(SPARK_STATES.full).warnings, []);
});

test('FORMAT of the City measures prints no exponent and no stray digits for a very large value (CPI-2)', () => {
  assert.equal(formatScore(1e21, '0.0'), '1000000000000000000000.0');
  assert.equal(formatScore(1e21, '0.00'), '1000000000000000000000.00');
  assert.equal(formatScore(-1e21, '+0.0;-0.0'), '-1000000000000000000000.0');
  assert.equal(formatScore(700000000.25, '0.00'), '700000000.25');
});

test('performance insight: an array is not an input, and the model names a score outside 0 to 100 (CPI-1, CPI-2)', () => {
  for (const bad of [[], [1], null, 'x']) assert.throws(() => computePerformanceInsightModel(bad), { name: 'TypeError', message: 'input must be an object' });
  assert.deepEqual(computePerformanceInsightModel(BASE_INSIGHT).warnings, []);
  const odd = { ...BASE_INSIGHT, scores: { ...BASE_INSIGHT.scores, transit: 1e21, greenSpace: -3 } };
  assert.deepEqual(computePerformanceInsightModel(odd).warnings,
    ['scores.transit is 1e+21, outside 0 to 100 (and 1 more): the source has no range check and draws it as it is.']);
  assert.match(renderPerformanceInsight(odd), /\(1000000000000000000000\.0%\)/, 'printed in full, without an exponent');
});

import { mountDimensionCard } from '../fidelity/city-dimension-card/city-dimension-card.mjs';

const transitCard = (rows, more = {}) => ({ dimension: 'transit', city: 'Larkhaven', series: { transit: rows.map(([year, value]) => ({ year, value })) }, ...more });
const axisTexts = (input) => [...dimensionSparklineSvg(input).matchAll(/<text x='(\d+)'[^>]*text-anchor='(\w+)'>(\d+)</g)].map((m) => `${m[3]} ${m[2]} ${m[1]}`);
const altOf = (input) => renderDimensionCard(input).match(/ alt="([^"]*)"/)[1];

test('dimension card: the fixed year labels stay as in the source; the model says so, yearLabels "data" names the last year (CDC-1)', () => {
  const short = transitCard([[2018, 60], [2019, 62], [2020, 61]]);
  assert.deepEqual(axisTexts(short), ['2015 start 5', '2020 middle 46', '2024 end 46'], 'default: the literals of the measure');
  assert.deepEqual(computeDimensionCardModel(short).warnings,
    ['the last label is the literal 2024 of the source, but the data ends in 2020: "2024" stands under the point of 2020. Pass yearLabels: "data".']);
  const named = (rows) => axisTexts(transitCard(rows, { yearLabels: 'data' }));
  assert.deepEqual(named([[2018, 60], [2019, 62], [2020, 61]]), ['2015 start 5', '2020 end 46']);
  assert.deepEqual(named([[2015, 60], [2022, 61]]), ['2015 start 5', '2020 middle 46', '2022 end 62']);
  assert.deepEqual(named([[2016, 61]]), ['2016 end 13'], 'no label where two would touch');
  assert.deepEqual(named([[2015, 61]]), ['2015 start 5']);
  assert.deepEqual(computeDimensionCardModel({ ...short, yearLabels: 'data' }).warnings, []);
  for (const card of BASE_CARDS) assert.equal(dimensionSparklineSvg({ ...card, yearLabels: 'data' }), dimensionSparklineSvg(card), 'data up to 2024: the same drawing');
  assert.equal(altOf(short), 'Avg Transit Score 2018–2020', 'the text alternative names the years that have data');
  assert.equal(altOf(transitCard([[2021, 61]])), 'Avg Transit Score 2021');
  assert.throws(() => computeDimensionCardModel({ ...short, yearLabels: 'years' }), { name: 'RangeError', message: 'yearLabels must be "source" or "data"' });
});

test('dimension card: a selected year outside 2015 to 2024 is not called marked (CDC-2)', () => {
  const late = transitCard([[2023, 60], [2024, 62], [2026, 64]], { year: 2026 });
  assert.equal(altOf(late), 'Avg Transit Score 2023–2024', 'the dot is outside the image');
  assert.equal(altOf({ ...late, year: 2024 }), 'Avg Transit Score 2023–2024, 2024 marked');
  const model = computeDimensionCardModel(late);
  assert.equal(model.valueText, '64.0');
  assert.deepEqual(model.warnings, ['year 2026 is outside 2015 to 2024, the years of the sparkline: its value is printed, but no dot marks it.']);
  for (const card of BASE_CARDS) assert.deepEqual(computeDimensionCardModel(card).warnings, []);
});

test('dimension card: null options, an array as input, a score outside 0 to 100 (OPT-1, CPI-1, CPI-2)', () => {
  const card = BASE_CARDS[1];
  const plain = (html) => html.replace(/cdc-\d+/g, 'cdc');
  assert.equal(plain(renderDimensionCard(card, null)), plain(renderDimensionCard(card)));
  assert.equal(dimensionSparklineSvg(card, null), dimensionSparklineSvg(card));
  const host = { replaceChildren() {}, addEventListener() {}, removeEventListener() {}, ownerDocument: { addEventListener() {}, removeEventListener() {}, createElement: () => ({ content: null, set innerHTML(html) { host.html = html; } }) } };
  mountDimensionCard(host, card, null).destroy();
  assert.equal(plain(host.html), plain(renderDimensionCard(card)));
  assert.throws(() => computeDimensionCardModel([]), { name: 'TypeError', message: 'input must be an object' });
  assert.deepEqual(computeDimensionCardModel(transitCard([[2023, 60], [2024, 620]])).warnings,
    ['series.transit for 2024 is 620, outside 0 to 100: the source has no range check and draws it as it is.']);
});

import { readFileSync as readSource } from 'node:fs';
import { mountRankCard } from '../fidelity/city-rank-card/city-rank-card.mjs';

const plainIds = (html) => html.replace(/crk-\d+/g, 'crk');
const rankInput = (current, previous, more = {}) => ({ dimension: 'transit', city: 'Larkhaven', cities: [{ name: 'Larkhaven', current, previous }, { name: 'Tidewick', current: { transit: 50 }, previous: { transit: 50 } }], ...more });

test('rank card: the year is not used, so it may be left out; when given it must be a year (CRK-1)', () => {
  const { year, ...rest } = BASE_RANK_CARDS[0];
  assert.equal(plainIds(renderRankCard(rest)), plainIds(renderRankCard({ ...rest, year })));
  assert.equal(computeRankCardModel(rest).CurrentYear, null);
  assert.equal(computeRankCardModel({ ...rest, year }).CurrentYear, year);
  assert.throws(() => computeRankCardModel({ ...rest, year: '2024' }), { name: 'TypeError', message: 'year must be an integer year' });
});

test('rank card: a selected city without a value is named as such for a screen reader and in the warnings (CRK-2)', () => {
  const none = rankInput(null, { transit: 60 });
  const html = renderRankCard(none);
  assert.match(html, /#<span class="crk-number" data-target=""><\/span>/, 'drawn as in the source: a bare "#"');
  assert.match(html, /^<article class="crk" data-dimension="transit" tabindex="0" aria-label="Transit Rank: no value" aria-describedby=/);
  assert.deepEqual(computeRankCardModel(none).warnings, ['cities has no current transit value for Larkhaven: the card shows "#" without a number, and "N/A" for the change.']);
  assert.match(renderRankCard(rankInput({ transit: 60 })), /aria-labelledby="crk-\d+-t crk-\d+-n"/);
  for (const card of BASE_RANK_CARDS) assert.deepEqual(computeRankCardModel(card).warnings, []);
});

test('rank card: current and previous must be objects, and a value below zero is reported (CRK-3)', () => {
  for (const bad of ['72.8', 72.8, [72.8], true]) {
    assert.throws(() => computeRankCardModel(rankInput(bad)), { name: 'TypeError', message: 'cities[0].current must be an object of values by dimension, or null' }, String(bad));
    assert.throws(() => computeRankCardModel(rankInput({ transit: 1 }, bad)), { name: 'TypeError', message: 'cities[0].previous must be an object of values by dimension, or null' }, String(bad));
  }
  const below = computeRankCardModel(rankInput({ transit: -5 }, { transit: 72.8 }));
  assert.equal(below.yoyText, '+1556.0%', 'the measure divides the change by the current value');
  assert.deepEqual(below.warnings, ['the current transit value of Larkhaven is -5: the percentage divides by it, so a value below zero turns its sign.']);
});

test('rank card: null options and an array as input (OPT-1, CPI-1)', () => {
  const card = BASE_RANK_CARDS[0];
  assert.equal(plainIds(renderRankCard(card, null)), plainIds(renderRankCard(card)));
  assert.throws(() => computeRankCardModel([]), { name: 'TypeError', message: 'input must be an object' });
  const host = { replaceChildren() {}, querySelector: () => null, addEventListener() {}, removeEventListener() {}, ownerDocument: { addEventListener() {}, removeEventListener() {}, createElement: () => ({ content: null, set innerHTML(html) { host.html = html; } }) } };
  mountRankCard(host, card, null).destroy();
  assert.equal(plainIds(host.html), plainIds(renderRankCard(card)));
});

test('rank card: the number stays with its "#", and a narrow card has a rule (CRK-4)', () => {
  const css = readSource(new URL('../fidelity/city-rank-card/city-rank-card.css', import.meta.url), 'utf8');
  assert.match(css, /\.crk \.crk-rank \{ white-space: nowrap; \}/);
  const narrow = [...css.matchAll(/@container \(max-width: (\d+)px\) \{([\s\S]*?)\n\}/g)];
  for (const [, width] of narrow) assert.ok(Number(width) < 152, 'the 180 px card of the report (152 px inside its padding) is not touched');
  const rules = narrow.map((m) => m[2]).join('\n');
  for (const rule of [/crk-rank \{ font-size: min\(42px, \d+cqw\)/, /crk-yoy \{ flex-wrap: wrap/, /crk-tip \{[^}]*overflow-y: auto/]) assert.match(rules, rule);
});

test('rank card: with reduced motion the insights of a narrow card stay reachable with Tab (CRK-4)', () => {
  // Without the delay the text is hidden in the moment the card loses the focus, and Tab lands on the page body (measured in Chromium).
  const css = readSource(new URL('../fidelity/city-rank-card/city-rank-card.css', import.meta.url), 'utf8');
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced, /\.crk \.crk-tip \{ transition: visibility 0s 0\.4s; \}/);
  assert.match(reduced, /\.crk \.crk-content \{ transition: none; \}/);
});

test('radar, peak card and notification panels: null options are no options (OPT-1); an inherited key is no dimension', () => {
  const plain = (html) => html.replace(/\b(crd|cpk|cnp)-\d+/g, '$1');
  const peak = Object.values(BASE_PEAK_CARDS)[0];
  for (const [render, input] of [[renderRadar, BASE_RADAR], [renderPeakCard, peak], [renderNotificationsComplete, Object.values(COMPLETE_STATES)[0]],
    [renderPage2Notifications, Object.values(PAGE2_STATES)[0]], [renderInsightsPanel, Object.values(INSIGHTS_STATES)[0]]]) {
    assert.equal(plain(render(input, null)), plain(render(input)), render.name);
  }
  for (const dimension of ['constructor', 'toString', '__proto__']) assert.throws(() => computePeakCardModel({ ...peak, dimension }), { name: 'RangeError', message: /^dimension must be one of / });
});
