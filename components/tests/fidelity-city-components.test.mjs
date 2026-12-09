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

test('peak card: invalid input throws instead of rendering blanks', () => {
  assert.throws(() => computePeakCardModel({ dimension: 'noise', city: 'X', series: [] }), RangeError);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: 'X', series: [] }), /at least one/);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: 'X', series: [{ year: 2020, value: '7' }] }), TypeError);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: 'X', series: [{ year: 2020, value: 1 }, { year: 2020, value: 2 }] }), /two rows/);
  assert.throws(() => computePeakCardModel({ dimension: 'transit', city: '', series: [{ year: 2020, value: 1 }] }), TypeError);
});
