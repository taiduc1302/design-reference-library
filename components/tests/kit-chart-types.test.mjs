// The chart types that the kit draws with its own code: stacked bars, donut, waterfall, calendar, bullet, scatter.
// Expected numbers are worked out by hand or by a second, simpler method, never with the code under test.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as kit from '../kit/charts/index.mjs';
import { KitChartError } from '../kit/charts/core.mjs';
import { niceAxis, plus, same } from '../kit/charts/scale.mjs';
import { SLOTS, axisLabels, shareFormat } from '../kit/charts/marks.mjs';
import { stackOf } from '../kit/charts/stacked.mjs';
import { donutAngles } from '../kit/charts/donut.mjs';
import { dayNumber, calendarScale } from '../kit/charts/calendar.mjs';
import { waterfallSteps } from '../kit/charts/waterfall.mjs';
import { FERRY } from '../kit/charts/ferry.mjs';
import { STRESS, randomCharts, textsOf, faultsOf } from './kit-chart-stress.mjs';

const refuses = (fn, pattern) => assert.throws(fn, (e) => e instanceof KitChartError && pattern.test(e.message), `expected a refusal matching ${pattern}`);
const count = (html, needle) => html.split(needle).length - 1;
const desc = (html) => /<desc>([^<]*)<\/desc>/.exec(html)[1];
const near = (a, b, tolerance = 0.03) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
/** Rectangles of the marks in drawing order, without the keys of the legend. */
const boxes = (html) => [...html.replace(/<g class='kcx__legend'>.*?<\/g>(?=<path class='kcx__grid')/s, '').matchAll(/class='kcm(?: kcm-cell)?' d='M([-\d.]+) ([-\d.]+)h([-\d.]+)v([-\d.]+)h/g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }));
/** Gridlines with their labels: pixel → text. */
const lines = (html, vertical) => [...html.matchAll(/class='kcx__grid' d='M([-\d.]+) ([-\d.]+)[^']*'\/><text[^>]*>([^<]*)</g)].map((m) => ({ at: +m[vertical ? 2 : 1], text: m[3] }));
/** Pixels per unit, measured on the drawing from the first and the last gridline. */
const perUnit = (html, vertical) => { const g = lines(html, vertical); return Math.abs(g.at(-1).at - g[0].at) / (Number(g.at(-1).text) - Number(g[0].text)); };


// ------------------------------------------------------------------ axis steps
test('niceAxis: ends and steps worked out by hand', () => {
  for (const [lo, hi, count, min, max, step] of [
    [0, 671, 5, 0, 800, 200], // 671 / 5 = 134.2 → 200
    [0, 447, 5, 0, 500, 100],
    [-18, 34, 5, -20, 40, 20], // 52 / 5 = 10.4 → 20
    [0, 12, 5, 0, 12.5, 2.5], // 2.4 → 2.5
    [0, 13, 5, 0, 15, 5], // 2.6 → 5
    [-7, 2, 5, -8, 2, 2], // 1.8 → 2
    [-9, 2, 5, -10, 2.5, 2.5], // 2.2 → 2.5
    [-3, 2.1, 5, -4, 4, 2], // 1.02 → 2
    [0, 56.7, 3, 0, 60, 20],
    [31, 33, 5, 0, 40, 10], // zero belongs to the axis
    [0, 1397500000, 5, 0, 1500000000, 500000000],
    [0, 0.00000003, 5, 0, 0.00000003, 0.00000001], // 6e-9 → 1e-8
  ]) assert.deepEqual((({ min: a, max: b, step: s }) => [a, b, s])(niceAxis(lo, hi, { count })), [min, max, step], `${lo} to ${hi} in ${count} steps`);
  assert.deepEqual(niceAxis(0, 671).ticks, [0, 200, 400, 600, 800]);
  assert.deepEqual(niceAxis(54, 92, { zero: false }).ticks, [50, 60, 70, 80, 90, 100]);
  assert.deepEqual(niceAxis(0.1, 0.3).ticks, [0, 0.1, 0.2, 0.3]);
});

test('niceAxis: no smaller step of 1, 2, 2.5 or 5 would do (found by trying them all)', () => {
  const nice = []; for (let e = -4; e <= 7; e++) for (const m of [1, 2, 2.5, 5]) nice.push(m * 10 ** e);
  let state = 7; const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  for (let k = 0; k < 400; k++) {
    const a = (random() - 0.4) * 10 ** (random() * 6 - 1); const b = (random() - 0.4) * 10 ** (random() * 6 - 1);
    const lo = Math.min(a, b, 0); const hi = Math.max(a, b, 0); const steps = 2 + Math.floor(random() * 5);
    const axis = niceAxis(lo, hi, { count: steps });
    const expected = nice.find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= steps);
    near(axis.step / expected, 1, 1e-9);
    assert.ok(axis.min <= lo && axis.max >= hi && axis.ticks.length <= steps + 1, `${lo} to ${hi}`);
  }
});

// The lines were written by ticks(min, max, number of steps) of d3-array 3.2.4 for the ends that niceAxis chose; nothing of it is
// part of this library. d3 has no steps of 2.5, so axes with such a step are not among them. On 2026-12-26 the same comparison
// ran over 18,225 random axes from 1e-6 to 1e8: every line was the same number to the last bit.
const D3_TICKS = [
  [0, 97, 5, true, [0, 20, 40, 60, 80, 100]],
  [0, 671, 5, true, [0, 200, 400, 600, 800]],
  [0, 1385, 3, true, [0, 500, 1000, 1500]],
  [54, 92, 5, false, [50, 60, 70, 80, 90, 100]],
  [-3.7, 8.2, 5, true, [-5, 0, 5, 10]],
  [0, 0.3, 3, true, [0, 0.1, 0.2, 0.3]],
  [0.1, 0.7, 6, false, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]],
  [-0.07, 0.02, 5, true, [-0.08, -0.06, -0.04, -0.02, 0, 0.02]],
  [0, 0.0007, 7, true, [0, 0.0001, 0.0002, 0.0003, 0.0004, 0.0005, 0.0006, 0.0007]],
  [0.0000021, 0.0000094, 5, false, [0.000002, 0.000004, 0.000006, 0.000008, 0.00001]],
  [1.13, 1.19, 6, false, [1.13, 1.14, 1.15, 1.16, 1.17, 1.18, 1.19]],
  [-52, -11, 5, true, [-60, -40, -20, 0]],
  [0, 535101, 6, true, [0, 100000, 200000, 300000, 400000, 500000, 600000]],
  [3, 4, 5, false, [3, 3.2, 3.4, 3.6, 3.8, 4]],
  [0, 7, 7, true, [0, 1, 2, 3, 4, 5, 6, 7]],
  [0, 10000000000000, 5, true, [0, 2000000000000, 4000000000000, 6000000000000, 8000000000000, 10000000000000]],
];
test('niceAxis: the same lines as another library, to the last bit', () => {
  for (const [lo, hi, count, zero, ticks] of D3_TICKS) assert.deepEqual(niceAxis(lo, hi, { count, zero }).ticks, ticks, `${lo} to ${hi}`);
});

test('axis labels carry the decimals of the steps, the same on every line of a unit', () => {
  const of = (ticks, format) => axisLabels('t', { format }, ticks);
  assert.deepEqual(of([0, 2.5, 5, 7.5]), ['0.0', '2.5', '5.0', '7.5']);
  assert.deepEqual(of([-20, 0, 20], { sign: true, decimals: 3 }), ['-20', '0', '+20']);
  assert.deepEqual(of([0, 500000000, 1000000000, 1500000000], { compact: true }), ['0', '500M', '1.0B', '1.5B']);
  assert.deepEqual(of([0, 50, 100], { suffix: '%' }), ['0%', '50%', '100%']);
  assert.deepEqual(of([0, 1e-8, 2e-8], { suffix: ' g' }), ['0 g', '1e-8 g', '2e-8 g']);
});

test('shares are never rounded to nothing or to everything', () => {
  const pct = shareFormat('t', {});
  assert.deepEqual([pct(1, 1000), pct(999, 1000), pct(0, 5), pct(5, 5), pct(1, 3), pct(2, 3), pct(1, 200)], ['<1%', '>99%', '0%', '100%', '33%', '67%', '1%']);
  assert.equal(shareFormat('t', { shareDecimals: 1 })(1, 3000), '<0.1%');
  refuses(() => shareFormat('t', { shareDecimals: 3 }), /shareDecimals must be 0, 1 or 2/);
});

test('labels on a coloured part have a contrast of 4.5:1 or more', () => {
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const s of SLOTS) { const [a, b] = [lum(s.color), lum(s.ink)].sort((x, y) => y - x); assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${s.role}: ${((a + 0.05) / (b + 0.05)).toFixed(2)}`); }
  assert.equal(new Set(SLOTS.map((s) => s.texture)).size, SLOTS.length, 'every part has a texture of its own');
});

// ------------------------------------------------------------------ stacked bars
const sales = { categories: ['A', 'B'], series: [{ name: 'Online', values: [40, 10] }, { name: 'Counter', values: [20, 0] }, { name: 'On board', values: [20, 30] }] };
test('stacked bars: parts stack from zero in the order of the legend, negative ones on the other side', () => {
  assert.deepEqual(stackOf([24, -9, -3]), { segments: [{ from: 0, to: 24 }, { from: 0, to: -9 }, { from: -9, to: -12 }], up: 24, down: -12, net: 12 });
  assert.deepEqual(stackOf([0.1, 0.2, null, 0]), { segments: [{ from: 0, to: 0.1 }, { from: 0.1, to: 0.3 }, null, null], up: 0.3, down: 0, net: 0.3 });
  const html = kit.renderStackedBarChart(sales, { orientation: 'vertical', format: { decimals: 0 } });
  assert.deepEqual(lines(html, true).map((g) => g.text), ['0', '20', '40', '60', '80']);
  const unit = perUnit(html, true); const zero = lines(html, true)[0].at;
  const [a1, a2, a3, b1, b3] = boxes(html);
  near(a1.h, 40 * unit); near(a1.y + a1.h, zero);
  near(a2.h, 20 * unit - 2); near(a2.y, zero - 60 * unit); // 2 px of surface below the second part
  near(a3.y, zero - 80 * unit); near(b1.h, 10 * unit); near(b3.y, zero - 40 * unit);
  assert.equal(boxes(html).length, 5, 'a part of 0 draws nothing');
  assert.equal(desc(html), 'A: Online 40, Counter 20, On board 20, Total 80; B: Online 10, Counter 0, On board 30, Total 40.');
});
test('stacked bars: horizontal bars have the same lengths, and auto takes them where the names do not fit', () => {
  const html = kit.renderStackedBarChart(sales, { orientation: 'horizontal', format: { decimals: 0 } });
  const unit = perUnit(html, false); near(boxes(html)[0].w, 40 * unit); near(boxes(html)[1].w, 20 * unit - 2);
  assert.match(html, /data-kc-orientation='horizontal'/);
  const auto = (width) => /data-kc-orientation='(\w+)'/.exec(kit.renderStackedBarChart(FERRY.ticketSales, { width }))[1];
  assert.deepEqual([auto(700), auto(350)], ['vertical', 'horizontal']);
});
test('stacked bars: a missing part is said, never counted as 0', () => {
  const data = { categories: ['A', 'B'], series: [{ name: 'Online', values: [40, 10] }, { name: 'Counter', values: [null, 5] }] };
  const html = kit.renderStackedBarChart(data, { format: { decimals: 0 }, table: true });
  assert.match(html, />40\*</); assert.match(html, /\* a part is missing/);
  assert.equal(desc(html), 'A: Online 40, Counter no data, Total no data; B: Online 10, Counter 5, Total 15.');
  const share = kit.renderStackedBarChart(data, { mode: 'share', format: { decimals: 0 } });
  assert.equal(boxes(share).length, 2, 'only the complete bar is drawn');
  assert.equal(desc(share), 'A: Online 40 (no share), Counter no data; B: Online 67%, Counter 33%.');
});
test('stacked bars: a bar whose values are not all known is marked, the others are not', () => {
  const data = { categories: ['A', 'B'], series: [{ name: 'Online', values: [40, 10] }, { name: 'Counter', values: [2, 0] }] }; const o = { format: { decimals: 0 }, table: true };
  const html = kit.renderStackedBarChart(data, { ...o, incomplete: ['A'], words: { incomplete: '* a value is not known' } });
  assert.match(html, />42\*</); assert.match(html, />10</); assert.match(html, />\* a value is not known</); assert.equal(desc(html), 'A: Online 40, Counter 2, Total 42 (a value is not known); B: Online 10, Counter 0, Total 10.'); assert.match(html, /<td>42 \(a value is not known\)<\/td>/);
  assert.equal(kit.renderStackedBarChart(data, { ...o, incomplete: [] }), kit.renderStackedBarChart(data, o)); assert.equal(boxes(kit.renderStackedBarChart(data, { mode: 'share', incomplete: ['A'] })).length, 1, 'no shares of a sum that is not whole');
  for (const wrong of [['C'], 'A']) refuses(() => kit.renderStackedBarChart(data, { incomplete: wrong }), /options\.incomplete must be a list of names from data\.categories/);
});
test('stacked bars: the asterisk of a bar that is not whole stays where its number does not', () => {
  const at = (data, o) => { const html = kit.renderStackedBarChart(data, o); return [textsOf(html).filter((t) => t.cls === 'kcx__val').map((t) => t.s), />\* a part is missing</.test(html)]; };
  const torn = { categories: ['A', 'B'], series: [{ name: 'Online', values: [40, 10] }, { name: 'Counter', values: [null, 5] }] }; const whole = { ...torn, series: [torn.series[0], { name: 'Counter', values: [2, 5] }] };
  for (const orientation of ['auto', 'vertical', 'horizontal']) {
    assert.deepEqual(at(torn, { orientation, labels: false }), [['*'], true], `${orientation}, labels off`); assert.deepEqual(at(whole, { orientation, labels: false, incomplete: ['B'] }), [['*'], true]);
    assert.deepEqual(at(whole, { orientation, labels: false }), [[], false]); assert.deepEqual(at(torn, { orientation, labels: false, mode: 'share' }), [[], false], 'a share that cannot be worked out draws no bar');
  }
  // numbers that find no room: over columns that stand close, beside bars with long names
  const wide = { categories: ['Harbour Loop by night', 'North Quay by night', 'Island Hopper by night'], series: [{ name: 'x', values: [4e9, 4e9, 4e9] }, { name: 'y', values: [null, 2e9, null] }] }; const o = { width: 200, format: { decimals: 0, grouping: true, suffix: ' t' } };
  assert.deepEqual(at(wide, { ...o, orientation: 'horizontal' }), [['*', '*'], true]);
  const [over, note] = at(wide, { ...o, width: 240, orientation: 'vertical' }); assert.equal(over.filter((t) => t.endsWith('*')).length, 2, over.join(' ')); assert.ok(note);
  // forty columns, narrower than the sign: every one that is not whole has its own
  const many = { categories: Array.from({ length: 40 }, (_, i) => `${i + 1}`), series: [{ name: 'x', values: Array.from({ length: 40 }, (_, i) => (i % 8 < 3 ? null : 5)) }, { name: 'y', values: Array(40).fill(3) }] };
  for (const width of [200, 240, 557]) for (const style of ['city', 'plain']) assert.equal(at(many, { style, width, orientation: 'vertical' })[0].filter((t) => t.endsWith('*')).length, 15, `${style}, ${width} px`);
});
test('stacked bars: shares, sorting and refusals', () => {
  const html = kit.renderStackedBarChart(sales, { mode: 'share', orientation: 'vertical' });
  assert.deepEqual(lines(html, true).map((g) => g.text), ['0%', '25%', '50%', '75%', '100%']);
  assert.equal(desc(html), 'A: Online 50%, Counter 25%, On board 25%; B: Online 25%, Counter 0%, On board 75%.');
  const names = (o) => [...kit.renderStackedBarChart({ categories: ['x', 'y', 'z'], series: [{ name: 'S', values: [2, 3, 1] }] }, { orientation: 'horizontal', ...o }).matchAll(/class='kcx__cat'[^>]*>(\w)</g)].map((m) => m[1]).join('');
  assert.deepEqual([names({}), names({ sort: 'desc' }), names({ sort: 'asc' })], ['xyz', 'yxz', 'zxy']);
  refuses(() => kit.renderStackedBarChart(FERRY.changeByCause, { mode: 'share' }), /"Fares" has a negative value \(-9\) for "Harbour Loop": shares need parts of 0 or more/);
  refuses(() => kit.renderStackedBarChart(sales, { mode: 'percent' }), /options\.mode/);
  refuses(() => kit.renderStackedBarChart(sales, { sort: 'up' }), /options\.sort/);
  refuses(() => kit.renderStackedBarChart(sales, { patterns: 'yes' }), /options\.patterns must be true or false/);
  refuses(() => kit.renderStackedBarChart(sales, { words: { sum: 'x' } }), /options\.words\.sum is not a word of this chart; use total/);
  refuses(() => kit.renderStackedBarChart({ categories: ['A'], series: Array.from({ length: 7 }, (_, i) => ({ name: `s${i}`, values: [1] })) }), /draws at most 6/);
  refuses(() => kit.renderStackedBarChart({ categories: Array.from({ length: 30 }, (_, i) => `row ${i}`), series: [{ name: 'S', values: Array(30).fill(1) }] }, { orientation: 'horizontal', height: 200 }), /options\.height 200 is too small .* give at least 3\d\d/);
});

// ------------------------------------------------------------------ donut
test('donut: angles, shares and the total', () => {
  assert.deepEqual(donutAngles([2, 1, null, 0, 1]), [[0, 0.5], [0.5, 0.75], null, null, [0.75, 1]]);
  const html = kit.renderDonutChart({ categories: ['A', 'B', 'C'], series: [{ name: 'Trips', values: [50, 25, 25] }] }, { format: { decimals: 0 } });
  assert.equal(desc(html), 'A: 50 (50%); B: 25 (25%); C: 25 (25%). Total: 100.');
  // the first part ends at 6 o'clock: its outer arc ends straight below the centre, half of the 2 px gap to the right
  const [, x0, , x1] = /class='kcm' d='M([\d.]+) ([\d.]+)A[\d.]+ [\d.]+ 0 0 1 ([\d.]+) /.exec(html).map(Number);
  near(x0, x1, 0.05);
});
test('donut: a missing part makes the total a known total; order, colours and refusals', () => {
  const data = { categories: ['A', 'B', 'C'], series: [{ name: 'Trips', values: [30, null, 70] }] };
  const html = kit.renderDonutChart(data, { format: { decimals: 0 }, sort: 'desc', table: true });
  assert.equal(desc(html), 'C: 70 (70%); A: 30 (30%); B: no data. Known total: 100.');
  assert.match(html, />Known total</);
  assert.match(html.slice(html.indexOf("<g style")), /^<g style='--kc-mark:var\(--kc-series-3,/, 'C keeps its own colour after sorting');
  assert.equal(desc(kit.renderDonutChart({ categories: ['A', 'B'], series: [{ name: 'T', values: [0, 0] }] }, { format: { decimals: 0 } })), 'A: 0; B: 0. Total: 0.');
  refuses(() => kit.renderDonutChart({ categories: ['A', 'B'], series: [{ name: 'T', values: [3, -1] }] }), /negative \(-1, "B"\)/);
  refuses(() => kit.renderDonutChart({ categories: ['A'], series: [{ name: 'S', values: [1] }, { name: 'T', values: [1] }] }), /a donut shows the parts of one/);
  refuses(() => kit.renderDonutChart({ categories: [...'ABCDEFG'], series: [{ name: 'S', values: [1, 1, 1, 1, 1, 1, 1] }] }), /at most 6\. Fold the smallest into "Other"/);
  refuses(() => kit.renderDonutChart(data, { width: 200, height: 120 }), /give at least \d+/);
});

// ------------------------------------------------------------------ waterfall
test('waterfall: the bars hang on the running total', () => {
  const html = kit.renderWaterfallChart({ steps: [{ name: 'Q1', value: 4 }, { name: 'Q2', value: -7 }, { name: 'Half', type: 'total' }, { name: 'Q3', value: 9 }] }, { orientation: 'vertical', format: { decimals: 0 } });
  // running totals 4, -3, -3, 6: 9 units in at most 5 steps → a step of 2 from -4 to 6
  assert.deepEqual(lines(html, true).map((g) => g.text), ['-4', '-2', '0', '2', '4', '6']);
  const unit = perUnit(html, true); const zero = lines(html, true)[2].at;
  const [q1, q2, half, q3] = boxes(html);
  near(q1.y, zero - 4 * unit); near(q1.h, 4 * unit); near(q2.y, zero - 4 * unit); near(q2.h, 7 * unit); near(half.y, zero); near(half.h, 3 * unit); near(q3.y, zero - 6 * unit); near(q3.h, 9 * unit);
  assert.equal(desc(html), 'Q1: +4, running total 4; Q2: -7, running total -3; Half: total -3; Q3: +9, running total 6.');
  assert.equal(count(html, "class='kcx__link'"), 3);
  assert.equal(waterfallSteps('t', { steps: [0.1, 0.2, -0.3].map((value, i) => ({ name: `s${i}`, value })) }, 0).at(-1).to, 0, '0.1 + 0.2 - 0.3 is 0, not 5.6e-17');
});
test('waterfall: a total that contradicts the steps, a missing change and wrong options are refused', () => {
  const steps = (last) => ({ steps: [{ name: 'Start', value: 10, type: 'total' }, { name: 'Up', value: 0.1 }, { name: 'Up again', value: 0.2 }, { name: 'End', value: last, type: 'total' }] });
  assert.match(desc(kit.renderWaterfallChart(steps(10.3))), /End: total 10\.3/);
  refuses(() => kit.renderWaterfallChart(steps(10.4)), /"End"\) says 10\.4, but the steps before it add up to 10\.3\. Correct the steps, add one for the difference of 0\.1/);
  assert.match(desc(kit.renderWaterfallChart(steps(10.4), { tolerance: 0.15 })), /End: total 10\.4/);
  refuses(() => kit.renderWaterfallChart({ steps: [{ name: 'Up', value: null }] }), /has no value/);
  refuses(() => kit.renderWaterfallChart({ steps: [{ name: 'Start', type: 'total' }] }), /give its value/);
  refuses(() => kit.renderWaterfallChart({ steps: [{ name: 'Up', value: 1, type: 'sum' }] }), /type must be "total" or "change"/);
  refuses(() => kit.renderWaterfallChart({ categories: [] }), /data must be an object like \{ steps/);
  refuses(() => kit.renderWaterfallChart(steps(10.3), { tolerance: -1 }), /tolerance/);
});
test('waterfall: lowerIsBetter turns the colours round, the texture still belongs to the direction', () => {
  const marks = (o) => [...kit.renderWaterfallChart({ steps: [{ name: 'Up', value: 3 }, { name: 'Down', value: -1 }] }, { legend: false, ...o }).matchAll(/--kc-mark:var\(--kc-(\w+),[^>]*data-kc-t='(\w+)'/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(marks({}), ['positive hollow', 'negative 1']);
  assert.deepEqual(marks({ lowerIsBetter: true }), ['negative hollow', 'positive 1']);
});

// ------------------------------------------------------------------ calendar
test('calendar: days, weekdays and colour steps', () => {
  assert.equal(dayNumber('1970-01-02'), 1); assert.equal(dayNumber('2024-02-29') - dayNumber('2024-02-28'), 1);
  for (const wrong of ['2025-02-29', '2025-13-01', '2025-1-1', '01.02.2025', 'Monday']) assert.equal(dayNumber(wrong), null, wrong);
  const s = calendarScale(6, 9.4); // 3.4 / 5 = 0.68 → 1: 6 to 10
  assert.deepEqual(s.limits, [6, 7, 8, 9, 10]); assert.deepEqual([6, 6.99, 7, 9.4, 10].map(s.level), [0, 0, 1, 3, 3]);
  // 1 March 2025 is a Saturday: with weeks from Monday it stands in the sixth row of the first column, 3 March starts the second
  const html = kit.renderCalendarChart(kit.EXAMPLE_CALENDAR.data, { width: 557 });
  const cells = boxes(html).slice(0, 29); const [sat, sun, mon] = cells;
  near(sun.x, sat.x); near(mon.x - sat.x, 16); near(sat.y - mon.y, 5 * 16); near(sun.y - mon.y, 6 * 16);
  const sunday = boxes(kit.renderCalendarChart(kit.EXAMPLE_CALENDAR.data, { width: 557, weekStart: 'sunday' }));
  near(sunday[1].x - sunday[0].x, 16); near(sunday[0].y - sunday[1].y, 6 * 16);
});
test('calendar: missing days, order of the dates, text alternative', () => {
  const data = { categories: ['2025-01-05', '2025-01-01', '2025-01-02'], series: [{ name: 'Trips', values: [5, 1, 3] }] };
  const html = kit.renderCalendarChart(data, { format: { decimals: 0 } });
  assert.equal(count(html, "class='kcx__none'"), 3, 'two missing days and the sign in the legend');
  assert.equal(desc(html), 'Wed, Jan 1, 2025 – Sun, Jan 5, 2025: 5 days, 2 no data. Low 1 (Wed, Jan 1, 2025), high 5 (Sun, Jan 5, 2025). Jan 2025: average 3.');
  const narrow = kit.renderCalendarChart(FERRY.daily, { width: 330 }); const wide = kit.renderCalendarChart(FERRY.daily, { width: 900 });
  assert.equal(boxes(narrow).length, 361 + 5, '365 days less 4 without a count, and the legend');
  assert.ok(Math.max(...boxes(narrow).map((b) => b.x + b.w)) <= 330); assert.equal(count(wide, '>Mon<'), 1); assert.equal(count(narrow, '>Mon<'), 2);
  const long = kit.renderCalendarChart({ ...data, series: [{ name: 'T', values: [5e9, 1e9, 3e9] }] }, { width: 200, format: { decimals: 0, grouping: true } });
  assert.ok(Math.max(...boxes(long).map((b) => b.x + b.w)) <= 200, 'the legend stays inside with long numbers');
});
test('calendar: refusals', () => {
  const of = (categories, values, o) => () => kit.renderCalendarChart({ categories, series: [{ name: 'T', values }] }, o);
  refuses(of(['2025-02-30'], [1]), /categories\[0\] must be a date such as "2025-03-01", got "2025-02-30"/);
  refuses(of(['2025-02-01', '2025-02-01'], [1, 2]), /repeats the date 2025-02-01/);
  refuses(of(['2020-01-01', '2025-01-01'], [1, 2]), /runs over 1828 days; the calendar draws at most 800/); // 5 × 365 + 2 leap days + 1
  refuses(of(['2025-01-01'], [1], { weekStart: 'saturday' }), /weekStart/);
  refuses(of(['2025-01-01'], [1], { height: 100 }), /options\.height is not used/); refuses(() => kit.renderCalendarChart({ categories: [], series: [] }, { height: 100 }), /options\.height is not used/);
});
test('calendar: all days 0: the scale starts at 0 and has no negative step', () => {
  const legend = textsOf(kit.renderCalendarChart({ categories: ['2025-01-01', '2025-01-02'], series: [{ name: 'T', values: [0, 0] }] })).map((t) => t.s).filter((s) => /^-?[\d.]+$/.test(s) && s.includes('.'));
  assert.deepEqual([legend[0], legend.at(-1)], ['0.0', '1.0']); assert.ok(legend.every((s) => !s.startsWith('-')));
});

// ------------------------------------------------------------------ bullet
test('bullet: bar from zero, target line and bands on one scale', () => {
  const html = kit.renderBulletChart({ categories: ['A', 'B'], series: [{ name: 'Value', values: [60, null] }, { name: 'Target', role: 'benchmark', values: [80, 50] }] }, { ranges: [40, 70], axis: { max: 100 }, format: { decimals: 0 } });
  assert.deepEqual(lines(html, false).map((g) => g.text), ['0', '20', '40', '60', '80', '100']);
  const zero = lines(html, false)[0].at; const unit = perUnit(html, false);
  assert.equal(boxes(html).length, 1); near(boxes(html)[0].x, zero); near(boxes(html)[0].w, 60 * unit);
  const targets = [...html.matchAll(/class='kcx__target' d='M([\d.]+) /g)].slice(1).map((m) => +m[1]); near(targets[0], zero + 80 * unit); near(targets[1], zero + 50 * unit);
  const bands = [...html.matchAll(/class='kcx__band' data-kc-band='(\d)' d='M([\d.]+) [\d.]+h([\d.]+)/g)].slice(3, 6).map((m) => [m[1], +m[2], +m[3]]);
  assert.deepEqual(bands.map((b) => b[0]), ['0', '1', '2']); near(bands[1][1], zero + 40 * unit); near(bands[1][2], 30 * unit); near(bands[2][2], 30 * unit);
  assert.equal(desc(html), 'A: 60, 40 – 70, Target 80 (-20); B: no data, Target 50.');
});
test('bullet: negative values and refusals', () => {
  const html = kit.renderBulletChart({ categories: ['A'], series: [{ name: 'Value', values: [-3] }] }, { format: { decimals: 0 } });
  const zero = lines(html, false).find((g) => g.text === '0').at; near(boxes(html)[0].x + boxes(html)[0].w, zero);
  const data = kit.EXAMPLE_BULLET.data;
  refuses(() => kit.renderBulletChart(data, { axis: { min: 70 } }), /must hold zero and all values/);
  refuses(() => kit.renderBulletChart(data, { ranges: [90, 80] }), /ascending numbers/);
  refuses(() => kit.renderBulletChart(data, { ranges: [80], rangeLabels: ['Good'] }), /must name the 2 bands/);
  refuses(() => kit.renderBulletChart({ categories: ['A'], series: [1, 2, 3].map((k) => ({ name: `s${k}`, values: [k] })) }), /one value and one target per row/);
});

test('bullet: every band has its own sign, shown with patterns and in forced colours; an axis without a length is refused', () => {
  const data = { categories: ['A'], series: [{ name: 'V', values: [50] }] };
  for (const style of ['city', 'plain']) { const html = kit.renderBulletChart(data, { style, ranges: [20, 40, 80], axis: { max: 100 } }).replace(/<style>[\s\S]*?<\/style>/g, ''); const signs = [...html.matchAll(/class='kcm-t' d='[^']+' fill='url\(#[\w-]+-b(\d)\)'/g)].map((m) => m[1]); assert.deepEqual([...new Set(signs)].sort(), ['0', '1', '2'], `${style}: three signs, the last band is empty`); assert.equal(signs.length, 6, `${style}: in the row and in the legend`); for (const id of new Set([...html.matchAll(/url\(#([\w-]+)\)/g)].map((m) => m[1]))) assert.ok(html.includes(`<pattern id='${id}'`), id); }
  refuses(() => kit.renderBulletChart({ categories: ['A'], series: [{ name: 'V', values: [0] }] }, { axis: { min: 0, max: 0 } }), /axis/);
});

// ------------------------------------------------------------------ scatter
test('scatter: a long axis name is cut with an ellipsis and said whole in its title', () => {
  const name = 'Average emissions per crossing including auxiliary engines, kg CO2e per passenger'; const html = kit.renderScatterChart({ series: [{ name: 'S', points: [{ x: 1, y: 2 }, { x: 2, y: 5 }] }] }, { width: 200, xLabel: name, yLabel: name });
  assert.equal(count(html, `…<title>${name}</title>`), 2); assert.deepEqual(faultsOf(html), []);
});
test('scatter: positions, shapes, missing and equal points', () => {
  const data = { series: [{ name: 'A', points: [{ x: 10, y: 100 }, { x: 20, y: 300, label: 'Peak' }, { x: 15, y: null }] }, { name: 'B', points: [{ x: 20, y: 300 }] }] };
  const html = kit.renderScatterChart(data, { format: { decimals: 0 }, xLabel: 'Load', yLabel: 'Delay' });
  const grid = [...html.matchAll(/class='kcx__grid' d='M([\d.]+) ([\d.]+)([HV])[^']*'\/><text[^>]*>([^<]*)</g)];
  const ys = grid.filter((g) => g[3] === 'H').map((g) => [Number(g[4]), +g[2]]); const xs = grid.filter((g) => g[3] === 'V').map((g) => [Number(g[4]), +g[1]]);
  const on = (list, v) => list[0][1] + ((v - list[0][0]) / (list.at(-1)[0] - list[0][0])) * (list.at(-1)[1] - list[0][1]);
  const dots = [...html.slice(html.lastIndexOf('kcx__grid')).matchAll(/kcm-dot' d='M([\d.]+) ([\d.]+)([ahL])/g)].map((m) => [+m[1], +m[2], m[3]]);
  assert.equal(dots.length, 3, 'the point without y is not drawn'); assert.deepEqual(dots.map((d) => d[2]), ['a', 'a', 'h'], 'circles for the first group, squares for the second');
  near(dots[0][0] + 4.5, on(xs, 10)); near(dots[0][1], on(ys, 100)); near(dots[1][1], on(ys, 300)); near(dots[2][0] + 4, on(xs, 20)); near(dots[2][1] + 4, on(ys, 300));
  assert.equal(desc(html), 'A: Load 10, Delay 100; Peak (A): Load 20, Delay 300; B: Load 20, Delay 300. Points without data: 1.');
});
test('scatter: many points are summarised, limits and refusals', () => {
  const points = Array.from({ length: 30 }, (_, i) => ({ x: i, y: 2 * i }));
  assert.equal(desc(kit.renderScatterChart({ series: [{ name: 'S', points }] }, { format: { decimals: 0 } })), 'S (30): x 0 – 29, y 0 – 58.');
  refuses(() => kit.renderScatterChart({ series: ['a', 'b', 'c', 'd'].map((name) => ({ name, points: [] })) }), /draws at most 3/);
  refuses(() => kit.renderScatterChart({ series: [{ name: 'S', points: [{ x: '1', y: 2 }] }] }), /points\[0\]\.x/);
  refuses(() => kit.renderScatterChart({ series: [{ name: 'S', points }] }, { xAxis: { max: 10 } }), /xAxis leaves points outside the chart: the values run from 0 to 29/);
  refuses(() => kit.renderScatterChart({ series: [{ name: 'S', points }] }, { labels: ['Nobody'] }), /names "Nobody", which no point has/);
  refuses(() => kit.renderScatterChart({ series: [{ name: 'S', points: Array.from({ length: 501 }, () => ({ x: 1, y: 1 })) }] }), /at most 500/);
});

// ------------------------------------------------------------------ exact numbers
test('values that differ by floating-point noise only: one scale, no NaN', () => {
  const noise = [0.1 + 0.2, 0.3, 0.3]; assert.notEqual(noise[0], noise[1]);
  const days = kit.renderCalendarChart({ categories: ['2025-01-01', '2025-01-02', '2025-01-03'], series: [{ name: 'T', values: noise }] });
  const points = (list) => kit.renderScatterChart({ series: [{ name: 'S', points: list.map(([x, y]) => ({ x, y })) }] });
  for (const [name, html] of Object.entries({ calendar: days, 'scatter, y': points([[1, noise[0]], [2, noise[1]]]), 'scatter, x': points([[1.1 * 3, 1], [3.3, 2]]), 'scatter, milliseconds': points([[1735689600001, 1], [1735689600004, 2]]) })) assert.doesNotMatch(html, /NaN|Infinity/, name);
  for (const [a, b] of [[0.3, 0.1 + 0.2], [1e15, 1e15 + 1], [1735689600001, 1735689600004], [-5e-9, 5e-9]]) { const axis = niceAxis(a, b, { zero: false }); assert.ok(axis.max > axis.min && axis.ticks.length > 1 && axis.ticks.every(Number.isFinite), `${a} to ${b}`); }
  assert.ok(same(0.3, 0.1 + 0.2) && !same(1e9, 1e9 + 1) && !same(0, 1e-300));
});
test('totals keep every digit that the values have', () => {
  for (const [a, b, sum] of [[0.1, 0.2, 0.3], [1234567890123, 2345678901234, 3580246791357], [12345678901.55, 0.01, 12345678901.56], [1e15, 1, 1000000000000001], [5, -5, 0], [0.3, -(0.1 + 0.2), 0], [1e-9, 2e-9, 3e-9]]) assert.equal(plus(a, b), sum, `${a} + ${b}`);
  const o = { format: { decimals: 0, grouping: true } }; const [a, b] = [1234567890123, 2345678901234]; const sum = /3,580,246,791,357/;
  assert.match(desc(kit.renderStackedBarChart({ categories: ['A'], series: [{ name: 'x', values: [a] }, { name: 'y', values: [b] }] }, o)), sum);
  assert.match(desc(kit.renderWaterfallChart({ steps: [{ name: 'a', value: a }, { name: 'b', value: b }, { name: 'T', type: 'total' }] }, o)), sum);
  assert.match(desc(kit.renderDonutChart({ categories: ['A', 'B'], series: [{ name: 'x', values: [a, b] }] }, o)), sum);
  assert.match(desc(kit.renderBulletChart({ categories: ['A'], series: [{ name: 'v', values: [a + b] }, { name: 'Goal', role: 'benchmark', values: [a] }] }, o)), /3,580,246,791,357/);
  assert.match(desc(kit.renderCalendarChart({ categories: ['2025-01-01', '2025-01-02'], series: [{ name: 'x', values: [a, a + 2] }] }, o)), /average 1,234,567,890,124/);
  assert.match(desc(kit.renderWaterfallChart({ steps: [{ name: 'a', value: 12345678901.55 }, { name: 'T', type: 'total' }] }, { format: { decimals: 2, grouping: true } })), /12,345,678,901\.55.*12,345,678,901\.55/);
});
test('waterfall: a total that is wrong by one unit is refused at any size', () => {
  const steps = (a, b) => ({ steps: [{ name: 's', value: a }, { name: 'T', value: b, type: 'total' }] });
  for (const [a, b] of [[5000000000, 5000000005], [1e9, 1e9 + 1], [1234567890123, 1234567890124], [0.0000001, 0.0000002]]) refuses(() => kit.renderWaterfallChart(steps(a, b)), /but the steps before it add up to/);
  assert.match(desc(kit.renderWaterfallChart({ steps: [{ name: 'a', value: 0.1 }, { name: 'b', value: 0.2 }, { name: 'T', value: 0.1 + 0.2, type: 'total' }] })), /T: total 0\.3/, 'noise of a sum made by the caller');
});

// ------------------------------------------------------------------ all of them
const TYPES = { StackedBarChart: kit.EXAMPLE_STACKED_BAR, DonutChart: kit.EXAMPLE_DONUT, WaterfallChart: kit.EXAMPLE_WATERFALL, CalendarChart: kit.EXAMPLE_CALENDAR, BulletChart: kit.EXAMPLE_BULLET, ScatterChart: kit.EXAMPLE_SCATTER };
const rename = (value, name) => JSON.parse(JSON.stringify(value), (k, v) => ((k === 'name' || k === 'label') && typeof v === 'string' ? name + v : v));

test('own chart types: text from the caller is escaped, ids are unique, nothing is drawn outside at 200 to 900 px', () => {
  for (const [chart, example] of Object.entries(TYPES)) {
    const render = kit[`render${chart}`];
    const evil = `<img src=x onerror='a("&")'> `;
    const html = render(rename(example.data, evil), { ...example.options, title: evil, labels: chart === 'ScatterChart' ? 'all' : undefined, table: true });
    assert.doesNotMatch(html, /<img/, `${chart}: escaped`);
    const ids = (h) => [...h.matchAll(/ id='([^']+)'/g)].map((m) => m[1]);
    const a = ids(render(example.data, { ...example.options, patterns: true })); const b = ids(render(example.data, { ...example.options, patterns: true, title: 'Another' }));
    for (const id of a) assert.ok(!b.includes(id), `${chart}: ${id} is used by two charts`);
    for (const width of [200, 320, 390, 557, 900]) {
      const out = render(example.data, { ...example.options, width });
      assert.doesNotMatch(out, /NaN|Infinity|undefined/, `${chart} at ${width} px`);
      assert.deepEqual(faultsOf(out), [], `${chart} at ${width} px`);
      for (const q of boxes(out)) assert.ok(q.x >= -0.01 && q.x + q.w <= width + 0.01 && q.w >= 0 && q.h >= 0, `${chart} at ${width} px: ${JSON.stringify(q)}`);
    }
  }
});
test('own chart types: known values are never called "no data" (zeros, a target without a value, a single day)', () => {
  const o = { format: { decimals: 0 } };
  const zeros = { categories: ['A', 'B'], series: [{ name: 'S', values: [0, 0] }] };
  assert.equal(desc(kit.renderStackedBarChart(zeros, { ...o, mode: 'share' })), 'A: 0 (no share); B: 0 (no share).');
  assert.equal(desc(kit.renderStackedBarChart(zeros, o)), 'A: S 0, Total 0; B: S 0, Total 0.');
  const goal = kit.renderBulletChart({ categories: ['A'], series: [{ name: 'Value', values: [null] }, { name: 'Target', role: 'benchmark', values: [4] }] }, o);
  assert.equal(desc(goal), 'A: no data, Target 4.'); assert.equal(count(goal, "class='kcx__target'"), 2, 'the target and its key');
  assert.equal(desc(kit.renderCalendarChart({ categories: ['2025-01-01'], series: [{ name: 'S', values: [5] }] }, o)), 'Wed, Jan 1, 2025: 5.');
  assert.equal(desc(kit.renderCalendarChart({ categories: ['2025-01-01', '2025-01-02'], series: [{ name: 'S', values: [5, 7] }] }, { ...o, locale: 'de', words: { days: 'Tage', low: 'Tiefster Wert', high: 'höchster Wert', average: 'Mittel' } })), 'Mi., 1. Jan. 2025 – Do., 2. Jan. 2025: 2 Tage. Tiefster Wert 5 (Mi., 1. Jan. 2025), höchster Wert 7 (Do., 2. Jan. 2025). Jan. 2025: Mittel 6.');
});
test('bars: long axis numbers beside short names stay inside the chart', () => {
  const wide = { decimals: 0, grouping: true, suffix: ' passengers' };
  const data = { categories: ['A', 'B'], series: [{ name: 'S', values: [-12345678, 12345678] }] };
  const long = { ...data, categories: ['A name that takes more than a third of the width', 'B'] };
  for (const [name, html] of Object.entries({
    stacked: kit.renderStackedBarChart(data, { orientation: 'horizontal', format: wide, width: 390, labels: false }),
    waterfall: kit.renderWaterfallChart({ steps: [{ name: 'A', value: 12345678 }, { name: 'B', value: -23456789 }] }, { orientation: 'horizontal', format: wide, width: 390 }),
    bullet: kit.renderBulletChart(data, { format: wide, width: 390 }), 'bullet, names above': kit.renderBulletChart(long, { format: wide, width: 390 }),
  })) assert.deepEqual(faultsOf(html), [], name);
});
test('every chart: odd inputs at 200 to 900 px: no text is cut, meets another, is wider than its part or stands on a bar; no scale runs backwards', () => {
  const found = new Map(); let drawn = 0;
  const look = (c, style, width) => {
    let html; try { html = kit[`render${c.chart}`](c.data, { ...c.options, style, ...(width ? { width } : {}) }); } catch (e) { if (e instanceof KitChartError && /options\.height \d+ is too small/.test(e.message)) return; throw new Error(`${style} ${c.chart} ${c.id}: ${e.message}`, { cause: e }); }
    drawn += 1; const faults = faultsOf(html); if (faults.length && !found.has(`${style} ${c.chart} ${c.id}`)) found.set(`${style} ${c.chart} ${c.id}`, `${width ?? c.options.width} px: ${faults[0]}`);
  };
  for (const c of STRESS) for (const style of c.only ?? ['city', 'plain']) if (c.chart !== 'Sparkline') for (const width of [200, 240, 290, 320, 390, 480, 557, 700, 900]) look(c, style, width);
  for (const c of randomCharts(60)) for (const style of c.only) look(c, style);
  assert.deepEqual([...found], []); assert.ok(drawn > 2500, `${drawn} drawings`);
});
test('totals under or beside the bars: drawn whole, or left out where there is no room', () => {
  const big = { categories: ['A', 'B', 'C', 'D', 'E', 'F'], series: [{ name: 'x', values: Array(6).fill(4e9) }, { name: 'y', values: Array(6).fill(2e9) }] }; const o = { format: { decimals: 0, grouping: true } };
  assert.match(kit.renderStackedBarChart(big, { ...o, width: 320 }), /data-kc-orientation='horizontal'/, 'auto: columns too narrow for the totals');
  const wide = kit.renderStackedBarChart(big, { ...o, width: 900 }); assert.match(wide, /data-kc-orientation='vertical'/); assert.equal(textsOf(wide).filter((t) => t.s === '6,000,000,000' && t.cls === 'kcx__val').length, 6);
});
test('own chart types: values from 1e-100 to 1e100 draw, others are refused; no data is said', () => {
  const one = { StackedBarChart: (v) => ({ categories: ['A', 'B'], series: [{ name: 'S', values: [v, v / 3] }] }), DonutChart: (v) => ({ categories: ['A', 'B'], series: [{ name: 'S', values: [v, v / 3] }] }), WaterfallChart: (v) => ({ steps: [{ name: 'A', value: v }, { name: 'B', value: -v / 3 }] }),
    CalendarChart: (v) => ({ categories: ['2025-01-01', '2025-01-02'], series: [{ name: 'S', values: [v, v / 3] }] }), BulletChart: (v) => ({ categories: ['A', 'B'], series: [{ name: 'S', values: [v, v / 3] }] }), ScatterChart: (v) => ({ series: [{ name: 'S', points: [{ x: v, y: v }, { x: v / 3, y: v }] }] }) };
  for (const chart of Object.keys(TYPES)) {
    for (const v of [1e-99, 1e-9, 0.04, 1, 7e12, 1e100]) { const html = kit[`render${chart}`](one[chart](v)); assert.ok(html.length < 9000, `${chart} at ${v}: ${html.length} characters`); assert.doesNotMatch(html, /NaN|Infinity/, `${chart} at ${v}`); }
    refuses(() => kit[`render${chart}`](one[chart](1e300)), /another unit/);
    const empty = kit[`render${chart}`](chart === 'WaterfallChart' ? { steps: [] } : { categories: [], series: [] }, { title: 'Trips' });
    assert.match(empty, /aria-label='Trips: no data'/); assert.match(empty, /data-empty='true'/); assert.match(empty, />No data</);
  }
});
