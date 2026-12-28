// Inputs that charts get wrong, and the checks that find it: shared by the Node tests and scripts/qa_kit_charts.py (which measures the same
// inputs in a browser). STRESS is written by hand; randomCharts gives as many others as asked for, the same ones on every run.
import { measureText } from '../kit/type/measure.mjs';

const random = (seed) => { let state = seed; return () => { state = (state * 48271) % 2147483647; return state / 2147483647; }; };

// ------------------------------------------------------------------ odd inputs
const dice = random(7);
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const s = (name, values, role) => ({ name, values, ...(role ? { role } : {}) });
const big = { decimals: 0, grouping: true };
const LONG = ['Harbour Loop via the old fish market', 'North Quay express', 'Lighthouse Line (summer only)', 'Island Hopper', 'Estuary Shuttle and replacement bus', 'Airport Link'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const C = [];
const add = (chart, id, data, options = {}, only) => C.push({ chart, id, data, options, only });
// line (plain only in this list)
const L = (id, categories, series, o = {}) => add('LineChart', id, { categories, series }, o, ['plain']);
L('two', MON, [s('Ridership', seq(12, (i) => 100 + i * 7)), s('Plan', seq(12, (i) => 120 + i * 3), 'benchmark')]);
L('big', MON, [s('Ridership', seq(12, (i) => 4100000000 + i * 7e7)), s('Plan', seq(12, (i) => 4200000000 + i * 3e7), 'benchmark')], { format: big });
L('one-point', ['Jan'], [s('A', [5])]);
L('one-point-3', ['January 2026'], [s('Alpha', [5]), s('Beta', [6]), s('Gamma', [9])]);
L('two-points', ['January 2026', 'December 2026'], [s('Alpha', [5, 6]), s('Beta', [6, 5.9])]);
L('long-cats', LONG, [s('Trips', [3, 5, 1, 8, 2, 7])]);
L('long-cats-all', LONG, [s('Trips', [3, 5, 1, 8, 2, 7])], { labels: 'all' });
L('all-neg', MON, [s('Late', [-3, -1, -7, -2, -9, -4, -4, -4, -1, -6, -2, -8])], { labels: 'all' });
L('all-zigzag', MON, [s('Late', [9, 1, 9, 1, 9, 1, 9, 1, 9, 1, 9, 1])], { labels: 'all' });
L('all-flat', MON, [s('Late', seq(12, () => 5))], { labels: 'all' });
L('all-big', MON, [s('Late', seq(12, (i) => 1e6 + i * 12345))], { labels: 'all', format: big });
L('all-two', MON, [s('Late', seq(12, (i) => 10 + (i % 3))), s('Plan', seq(12, (i) => 10 + (i % 4)), 'benchmark')], { labels: 'all' });
L('six', MON, [...'ABCD'].map((n, k) => s(`Route ${n} by the coast`, seq(12, (i) => 10 + k * 3 + i))).concat([s('Plan', seq(12, () => 15), 'benchmark'), s('Last year', seq(12, () => 12), 'benchmark')]));
L('ref-long', MON, [s('Trips', seq(12, (i) => 100 + i * 5))], { reference: { value: 250, label: 'Capacity of the old berth before the extension of the northern quay' } });
L('ref-top', MON, [s('Trips', seq(12, (i) => 100 + i * 5))], { reference: { value: 200, label: 'Capacity' } });
L('ref-top-legend', MON, [s('Trips by the northern route', seq(12, (i) => 100 + i * 5)), s('Trips by the southern route', seq(12, (i) => 90 + i * 5))], { reference: { value: 160, label: 'Capacity' }, legend: true });
L('ref-num', MON, [s('Trips', seq(12, (i) => 100 + i * 5))], { reference: 120 });
L('ref-all', MON, [s('Trips', seq(12, (i) => 100 + i * 5))], { reference: { value: 101, label: 'Capacity' }, labels: 'all' });
L('dates', ['2027-01-04', '2027-01-05', '2027-01-06', '2027-03-29', '2027-06-14'], [s('Piles', [0, 6, 11, 24, 24])]);
L('years', seq(60, (i) => 1960 + i), [s('Trips', seq(60, (i) => 100 + Math.round(dice() * 80)))]);
L('days', seq(240, (i) => new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString().slice(0, 10)), [s('Trips', seq(240, () => 100 + Math.round(dice() * 80)))]);
L('last-missing', MON, [s('Trips', [...seq(9, (i) => 100 + i * 5), null, null, null]), s('Plan', seq(12, (i) => 100 + i * 4), 'benchmark')]);
L('close-ends', MON, [s('A', seq(12, (i) => 100 + i)), s('B', seq(12, (i) => 100.5 + i)), s('C', seq(12, (i) => 99.5 + i))]);
L('noise', ['a', 'b', 'c'], [s('A', [0.1 + 0.2, 0.3, 0.3])]);
L('tiny', ['a', 'b', 'c'], [s('A', [1e-9, 3e-9, 2e-9])]);
L('area-neg', MON, [s('A', seq(12, (i) => i - 6))], { area: true });
L('h120', MON, [s('A', seq(12, (i) => i - 6)), s('B', seq(12, (i) => 7 - i))], { height: 120 });
L('compact', MON, [s('Revenue', seq(12, (i) => 8e8 + i * 5e7))], { format: { compact: true, prefix: '$' } });
L('longname', MON, [s('An unusually long name of a series that nobody would shorten by hand', seq(12, (i) => i)), s('B', seq(12, (i) => i / 2))]);
// bars (plain)
const B = (id, categories, series, o = {}) => add('BarChart', id, { categories, series }, o, ['plain']);
for (const orientation of ['auto', 'vertical', 'horizontal']) {
  const o = { orientation }; const t = orientation.slice(0, 4);
  B(`one-${t}`, ['Harbour'], [s('Trips', [12])], o);
  B(`six-${t}`, MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], o);
  B(`long-${t}`, LONG, [s('Trips', [12, 9, 14, 3, 8, 11])], o);
  B(`neg-${t}`, MON.slice(0, 6), [s('Gap', [12, -9, 14, -3, 0, null])], o);
  B(`allneg-${t}`, MON.slice(0, 6), [s('Gap', [-12, -9, -14, -3, 0, null])], o);
  B(`big-${t}`, MON, [s('Trips', seq(12, (i) => 4e9 + i * 3e8))], { ...o, format: big });
  B(`bigneg-${t}`, MON, [s('Trips', seq(12, (i) => (i % 2 ? -1 : 1) * (4e9 + i * 3e8)))], { ...o, format: big });
  B(`forty-${t}`, seq(40, (i) => `Stop ${i + 1}`), [s('Trips', seq(40, (i) => 40 - i))], o);
  B(`grp2-${t}`, ['Q1', 'Q2', 'Q3', 'Q4'], [s('2024', [4, 7, 8, 5]), s('2025', [5, 8, 9, 6])], o);
  B(`grp3-${t}`, ['Q1', 'Q2', 'Q3', 'Q4'], [s('2023', [470, 717, -849, 542]), s('2024', [513, 738, 910, null]), s('2025', [559, 788, 967, 628])], { ...o, format: { decimals: 0 } });
  B(`grp3-12-${t}`, MON, ['2023', '2024', '2025'].map((n, k) => s(n, seq(12, (i) => 100 + i * k))), o);
  B(`ref-${t}`, MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { ...o, reference: { value: 13, label: 'Target of the year' } });
  B(`refhi-${t}`, MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { ...o, reference: { value: 40, label: 'Target of the year' } });
  B(`reflong-${t}`, MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { ...o, reference: { value: 10, label: 'Capacity of the old berth before the extension of the northern quay' } });
  B(`refneg-${t}`, MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { ...o, reference: { value: -5, label: 'Floor' } });
  B(`nolab-${t}`, MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { ...o, labels: false });
  B(`nolab-ref-${t}`, MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { ...o, labels: false, reference: { value: 12, label: 'Target' } });
}
B('hl', MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { highlight: 'Mar', sort: 'desc' });
B('axis-fixed', MON.slice(0, 6), [s('Trips', [12, 9, 14, 3, 8, 11])], { axis: { min: 0, max: 100 }, labels: false });
// stacked
const S = (id, categories, series, o = {}) => add('StackedBarChart', id, { categories, series }, o);
for (const orientation of ['auto', 'vertical', 'horizontal']) {
  const o = { orientation }; const t = orientation.slice(0, 4);
  S(`three-${t}`, LONG.slice(0, 4), [s('Online', [412, 198, 96, 61]), s('Counter', [221, 205, 187, 142]), s('On board', [38, 44, 29, 57])], { ...o, format: { decimals: 0 } });
  S(`big-${t}`, ['A', 'B', 'C', 'D', 'E', 'F'], [s('x', seq(6, () => 4e9)), s('y', seq(6, () => 2e9))], { ...o, format: big });
  S(`forty-${t}`, seq(40, (i) => `${i + 1}`), [s('x', seq(40, (i) => 1000 + i * 37.3)), s('y', seq(40, (i) => 700 + i * 5.1))], o);
  S(`mixed-${t}`, MON.slice(0, 6), [s('Fares', [12, -4, 5, -7, 0, 3]), s('Freight', [-2, 6, 5, -2, 0, null])], o);
  S(`allneg-${t}`, MON.slice(0, 6), [s('Fares', [-12, -4, -5, -7, 0, -3]), s('Freight', [-2, -6, -5, -2, 0, null])], o);
  for (const labels of [true, false]) S(`gaps-${labels ? '' : 'nolab-'}${t}`, seq(40, (i) => `${i + 1}`), [s('x', seq(40, (i) => (i % 9 < 3 ? null : 1000 + ((i * 7) % 11) * 90))), s('y', seq(40, (i) => 700 + i * 5.1))], { ...o, labels });
  S(`share-${t}`, MON.slice(0, 6), [s('Fares', [12, 4, 5, 7, 0, 3]), s('Freight', [2, 6, 5, 2, 0, null]), s('Mail', [0.01, 6, 5, 2, 0, 5])], { ...o, mode: 'share' });
  S(`equal-${t}`, seq(12, (i) => `W${i}`), [s('x', seq(12, () => 1234.5)), s('y', seq(12, () => 345.6))], o);
  S(`six-${t}`, ['A', 'B'], ['Online shop', 'Counter', 'On board', 'Travel agent', 'Season ticket', 'Other'].map((n, k) => s(n, [10 + k, 20 - k])), o);
}
// donut
const D = (id, categories, values, o = {}) => add('DonutChart', id, { categories, series: [s('Trips', values)] }, o);
D('six', LONG, [998, 646, 470, 821, 120, 3], { format: big });
D('big', LONG, seq(6, (i) => 4e11 + i * 1e10), { format: big });
D('tiny-part', ['A', 'B', 'C'], [1000, 1, 2]);
D('missing', ['A', 'B', 'C'], [10, null, 2], { centerLabel: 'A very long label for the centre of the ring' });
D('one', ['Only one'], [10]);
D('dec', ['A', 'B', 'C'], [1, 1, 1], { shareDecimals: 2 });
// waterfall
const W = (id, steps, o = {}) => add('WaterfallChart', id, { steps }, o);
for (const orientation of ['auto', 'vertical', 'horizontal']) {
  const o = { orientation }; const t = orientation.slice(0, 4);
  W(`ex-${t}`, [{ name: '2024', value: 48.2, type: 'total' }, { name: 'Fares', value: 6.4 }, { name: 'Freight', value: 2.1 }, { name: 'Refunds', value: -3.8 }, { name: 'Strike', value: -2.8 }, { name: '2025', type: 'total' }], o);
  W(`big-${t}`, [{ name: 'A', value: 5e9, type: 'total' }, ...seq(6, (i) => ({ name: `S${i}`, value: (i % 2 ? -1 : 1) * 1234567890 })), { name: 'T', type: 'total' }], { ...o, format: big });
  W(`equal-${t}`, seq(10, (i) => ({ name: `S${i}`, value: i % 2 ? -1000 : 1000 })), o);
  W(`neg-${t}`, [{ name: 'Start', value: -10, type: 'total' }, { name: 'Down', value: -5 }, { name: 'Up', value: 3 }, { name: 'Cross', value: 20 }, { name: 'Zero', value: 0 }, { name: 'End', type: 'total' }], o);
  W(`thirty-${t}`, seq(30, (i) => ({ name: `Step ${i}`, value: Math.round((dice() - 0.4) * 50) })), o);
  W(`long-${t}`, LONG.map((name, i) => ({ name, value: (i % 2 ? -1 : 1) * (i + 3) })), o);
}
// calendar
const day = (i, y = 2025) => new Date(Date.UTC(y, 0, 1) + i * 864e5).toISOString().slice(0, 10);
const K = (id, n, f, o = {}) => add('CalendarChart', id, { categories: seq(n, (i) => day(i)), series: [s('Trips', seq(n, f))] }, o);
K('year', 365, (i) => Math.round(50 + 40 * Math.sin(i / 20)));
K('two-years', 730, (i) => Math.round(50 + 40 * Math.sin(i / 20)));
K('one', 1, () => 5);
K('zeros', 20, () => 0);
K('noise', 3, (i) => [0.1 + 0.2, 0.3, 0.3][i]);
K('big', 60, (i) => 4e9 + i * 1e8, { format: big });
K('missing', 60, (i) => (i % 7 === 0 ? null : i - 20), { format: big, words: { missing: 'no count was made on this day' } });
K('neg', 40, (i) => -i);
// bullet
const U = (id, categories, values, targets, o = {}) => add('BulletChart', id, { categories, series: [s('On-time departures, %', values), ...(targets ? [s('Contract target of the port authority', targets, 'benchmark')] : [])] }, o);
U('ex', LONG.slice(0, 4), [91.5, 88.2, 84.7, 79.3], [90, 90, 85, 85], { ranges: [80, 90], rangeLabels: ['Poor', 'Fair', 'Good'], axis: { max: 100 } });
U('short', ['A', 'B', 'C'], [91.5, 88.2, null], [90, null, 85], { ranges: [20, 40, 80] });
U('big', ['A', 'B', 'C'], [91.5e9, 88.2e9, null], [90e9, null, 85e9], { ranges: [20e9, 40e9, 80e9], format: big });
U('neg', ['Alpha', 'Beta', 'C'], [-20, 30, -5], [5, -10, 85], { ranges: [-10, 40] });
U('longrange', ['A', 'B'], [20, 30], [5, 10], { ranges: [10, 40], rangeLabels: ['Far below what the contract of the port asks for in every season of the year', 'Fair', 'Good'] });
U('nolegend', ['A', 'B'], [20, 30], [5, 10], { ranges: [10, 40], legend: false });
// scatter
const P = (id, series, o = {}) => add('ScatterChart', id, { series }, o);
P('ex', [{ name: 'City routes', points: LONG.map((label, i) => ({ label, x: 50 + i * 5, y: 300 + ((i * 137) % 200) })) }], { labels: 'all', xLabel: 'Load factor, %', yLabel: 'kg CO2e per crossing', format: { decimals: 0 } });
P('longaxis', [{ name: 'City routes', points: seq(9, (i) => ({ x: i, y: i * i })) }], { yLabel: 'Average emissions per crossing including auxiliary engines, kg CO2e per passenger', xLabel: 'Average load factor over the year, per cent of the seats that were offered' });
P('many', [{ name: 'S', points: seq(200, (i) => ({ x: dice() * 100, y: dice() * 100, label: `point ${i}` })) }], { labels: 'all' });
P('noise', [{ name: 'S', points: [{ x: 1, y: 0.1 + 0.2 }, { x: 2, y: 0.3 }, { x: 3, y: 0.3 }] }]);
P('default', [{ name: 'S', points: [{ x: 1, y: 2 }, { x: 2, y: 5 }] }]);
P('big', [{ name: 'S', points: seq(9, (i) => ({ x: 4e9 + i * 1e9, y: 7e9 - i * 1e9 })) }, { name: 'T', points: [{ x: 1e9, y: null }] }], { format: big });
P('edge', [{ name: 'S', points: seq(5, (i) => ({ x: 0, y: i * 10, label: `row ${i} of five` })) }], { labels: 'all', xAxis: { min: 0, max: 10 } });
P('neg', [{ name: 'S', points: seq(9, (i) => ({ x: i - 4, y: 4 - i, label: `p${i}` })) }], { labels: 'all' });
// small marks
add('Sparkline', 'ex', { categories: MON, series: [s('Trips', seq(12, (i) => (i * 7) % 11))] }, {}, ['plain']);
add('Sparkline', 'noise', { categories: ['a', 'b', 'c'], series: [s('Trips', [0.1 + 0.2, 0.3, 0.3])] }, {}, ['plain']);

// ------------------------------------------------------------------ random inputs
const rnd = random(20261225); const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const one = (l) => l[int(0, l.length - 1)];
const WORDS = ['Harbour Loop', 'North Quay express', 'A', 'Q1', 'Lighthouse Line (summer only)', 'Mon', 'Estuary', 'Airport Link and replacement bus service', 'WWW', '2026', 'Jan', 'On-time departures, %', 'ferry-only stop-over', 'Île d’Orléans'];
const cats = (n) => { const k = int(0, 4); return seq(n, (i) => (k === 0 ? `${one(WORDS)} ${i}` : k === 1 ? `${i + 1}` : k === 2 ? 2000 + i : k === 3 ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i % 12] : new Date(Date.UTC(2026, 0, 1 + i * int(3, 4))).toISOString().slice(0, 10))); };
const values = (n, neg = true) => { const size = 10 ** int(-2, 13); const kind = int(0, 5); const base = rnd(); return seq(n, (i) => { if (rnd() < 0.05) return null; let v = kind === 0 ? base : kind === 1 ? base + i / n : kind === 2 ? 0.95 + rnd() * 0.05 : rnd(); if (neg && kind >= 3 && rnd() < (kind === 5 ? 1 : 0.4)) v = -v; return Number((v * size).toPrecision(int(2, 9))); }); };
const fmt = () => one([undefined, { decimals: 0 }, { decimals: 0, grouping: true }, { compact: true }, { decimals: 2 }, { decimals: 1, prefix: '$', grouping: true, suffix: ' m' }, { decimals: 0, sign: true }, { decimals: 0, suffix: ' %' }]);
const series = (n, m, neg) => seq(m, (k) => ({ name: `${one(WORDS)} ${k}`, values: values(n, neg) }));
const common = (min) => ({ width: int(200, 900), ...(rnd() < 0.3 ? { height: int(min, 420) } : {}), format: fmt(), ...(rnd() < 0.2 ? { legend: false } : {}) });
const ref = (all) => { if (rnd() < 0.45) return {}; const v = all.filter((x) => x !== null); if (!v.length) return {}; return { reference: { value: Number((one(v) * (1 + (rnd() - 0.5) * one([0.02, 0.3, 1]))).toPrecision(4)), label: one([...WORDS, 'Capacity of the old berth before the extension of the northern quay']) } }; };
const MAKE = {
  LineChart: () => { const n = one([1, 2, 3, 5, 12, 12, 24, 60, 200]); const m = int(1, 4); const b = int(0, 2); const s = series(n, m); const bench = seq(b, (k) => ({ name: `Bench ${k}`, role: 'benchmark', values: values(n) })); const near = rnd() < 0.5; const all = [...s, ...bench]; if (near) all.forEach((q) => { const f = 10 ** Math.floor(Math.log10(Math.max(...q.values.map((v) => Math.abs(v ?? 0)), 1))); q.values = q.values.map((v) => (v === null ? null : Number(((v / f) * 1000).toPrecision(5)))); }); return [{ categories: cats(n), series: all }, { ...common(200), labels: one(['last', 'all', 'none', undefined]), area: m === 1 && rnd() < 0.3, ...ref(all.flatMap((q) => q.values)), ...(rnd() < 0.2 ? { legend: true } : {}) }]; },
  BarChart: () => { const n = one([1, 2, 4, 6, 12, 40]); const m = int(1, 3); const s = series(n, m); const c = cats(n); return [{ categories: c, series: s }, { ...common(700), orientation: one(['auto', 'vertical', 'horizontal']), labels: rnd() < 0.8, sort: one([false, 'asc', 'desc']), ...ref(s.flatMap((q) => q.values)), ...(m === 1 && rnd() < 0.3 ? { highlight: String(one(c)) } : {}) }]; },
  StackedBarChart: () => { const n = one([1, 2, 4, 6, 12, 40]); const share = rnd() < 0.25; const s = series(n, int(1, 6), !share); return [{ categories: cats(n), series: s }, { ...common(700), orientation: one(['auto', 'vertical', 'horizontal']), labels: rnd() < 0.85, mode: share ? 'share' : 'value', sort: one([false, 'asc', 'desc']), shareDecimals: int(0, 2) }]; },
  DonutChart: () => { const n = int(1, 6); const { legend, height, ...o } = common(200); return [{ categories: cats(n), series: [{ name: 'Trips', values: values(n, false) }] }, { ...o, sort: one([false, 'asc', 'desc']), shareDecimals: int(0, 2), centerLabel: one([undefined, 'A long label for the centre', '']) }]; },
  WaterfallChart: () => { const n = one([1, 2, 4, 6, 10, 30]); const v = values(n).map((x) => x ?? 1); return [{ steps: [...v.map((value, i) => ({ name: `${one(WORDS)}`, value })), { name: 'Total', type: 'total' }].slice(0, 30) }, { ...common(700), orientation: one(['auto', 'vertical', 'horizontal']), lowerIsBetter: rnd() < 0.3 }]; },
  CalendarChart: () => { const n = one([1, 2, 9, 31, 90, 365, 500]); const { legend, height, ...o } = common(200); const start = int(0, 600); return [{ categories: seq(n, (i) => new Date(Date.UTC(2025, 0, 1 + start + i)).toISOString().slice(0, 10)), series: [{ name: 'Trips', values: values(n) }] }, { ...o, weekStart: one(['monday', 'sunday']), locale: one([undefined, 'de', 'pt-BR']) }]; },
  BulletChart: () => { const n = one([1, 2, 4, 8]); const s = [{ name: one(WORDS), values: values(n) }, ...(rnd() < 0.7 ? [{ name: 'Target', role: 'benchmark', values: values(n) }] : [])]; const hi = Math.max(...s[0].values.map((v) => v ?? 0)); return [{ categories: cats(n), series: s }, { ...common(700), ranges: rnd() < 0.3 || hi <= 0 ? [] : one([[hi * 0.5], [hi * 0.4, hi * 0.8], [hi * 0.2, hi * 0.5, hi * 0.9]]).map((v) => Number(v.toPrecision(3))) }]; },
  ScatterChart: () => { const m = int(1, 3); return [{ series: seq(m, (k) => { const n = one([1, 3, 9, 40]); const [x, y] = [values(n), values(n)]; return { name: `${one(WORDS)} ${k}`, points: x.map((v, i) => ({ x: v, y: y[i], label: `${one(WORDS)} ${i}` })) }; }) }, { ...common(300), labels: one(['none', 'all']), xLabel: one(WORDS), yLabel: one([...WORDS, 'Average emissions per crossing including auxiliary engines, kg CO2e per passenger']) }]; },
};

/** n random inputs of every chart: { chart, data, options }. */
export function* randomCharts(n) { for (let k = 0; k < n; k++) for (const chart of Object.keys(MAKE)) { const [data, options] = MAKE[chart](); yield { chart, id: `random ${k}`, data, options, only: ['LineChart', 'BarChart'].includes(chart) ? ['plain'] : ['city', 'plain'] }; } }
export const STRESS = C;

// ------------------------------------------------------------------ the check of a string render
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
/** Width in Inter, which is a little more than Segoe UI, the City type, needs; style "plain" switches on figures and signs of one width. */
const inter = (s, plain, size, weight) => measureText(plain ? s.replace(/[-+<>=~×÷±−≈≤≥*]/g, '0') : s, { size, weight });
/** Every text of a drawing: { s, cls, x0, x1, y0, y1, part }; part is the shape that a label on a mark belongs to. */
export function textsOf(html) {
  const plain = html.includes('kc--plain'); const texts = []; let part = null;
  const body = html.replace(/<style>[\s\S]*?<\/style>|<desc>[\s\S]*?<\/desc>/g, '');
  for (const [, shape, attrs, inner] of body.matchAll(/<path class='kcm'[^>]*? d='([^']*)'|<text([^>]*)>([\s\S]*?)<\/text>/g)) {
    if (shape !== undefined) { const b = /^M([-\d.]+) ([-\d.]+)h([-\d.]+)v([-\d.]+)h/.exec(shape); part = b && [+b[1], +b[2], +b[1] + +b[3], +b[2] + +b[4]]; continue; }
    const get = (name, or = '') => new RegExp(` ${name}='([^']*)'`).exec(attrs)?.[1] ?? or; const cls = get('class'); const [x, y] = [+get('x'), +get('y')]; let w = 0; let s = '';
    for (const [, own, a, b] of inner.replace(/<title>[\s\S]*?<\/title>/g, '').matchAll(/<tspan(?: class='([^']*)')?>([^<]*)<\/tspan>|([^<]+)/g)) { const t = unescape(a ?? b); s += t; const c = own ?? cls; const big = c.includes('kcx__big'); w += inter(t, plain, big ? (plain ? 19.5 : 17.33) : plain ? 12 : 10.67, big || c.includes('kcx__strong') ? 600 : 400); }
    let up = cls.includes('kcx__big') ? 7 : plain ? 4.3 : 3.9; let down = up; if (s === '*') { w = plain ? 4.7 : 4.2; up *= 1.26; down = 0; } // an asterisk alone: its ink, in the upper half of a box that is wider
    const x0 = x - { start: 0, middle: w / 2, end: w }[get('text-anchor', 'start')];
    texts.push({ s, cls, x0, x1: x0 + w, y0: y - up, y1: y + down, part: cls.includes('kcx__on') ? part : null });
  }
  return texts;
}
/** What is wrong with a drawing: a value that is no number, text that is cut, meets other text, is wider than its part or stands on a mark, marks outside, a scale that runs backwards. */
export function faultsOf(html) {
  const faults = []; const body = html.replace(/<style>[\s\S]*?<\/style>|<desc>[\s\S]*?<\/desc>/g, ''); const nan = /NaN|Infinity|undefined/.exec(body); if (nan) faults.push(`the markup holds ${nan[0]}`);
  const [, W, H] = /viewBox='0 0 ([\d.]+) ([\d.]+)'/.exec(body).map(Number); const texts = textsOf(html); const px = (v) => v.toFixed(1); const type = /data-kc='([\w-]+)'/.exec(html)[1];
  texts.forEach((a, i) => {
    if (a.x0 < -0.5 || a.x1 > W + 0.5 || a.y0 < -0.5 || a.y1 > H + 0.5) faults.push(`"${a.s}" is cut off at the edge (${px(a.x0)} to ${px(a.x1)} of ${W}, ${px(a.y0)} to ${px(a.y1)} of ${H})`);
    if (a.part && (a.x0 < a.part[0] - 0.5 || a.x1 > a.part[2] + 0.5 || a.y0 < a.part[1] - 0.5 || a.y1 > a.part[3] + 0.5)) faults.push(`"${a.s}" is larger than its part`);
    for (const b of texts.slice(i + 1)) if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > -1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5) faults.push(`"${a.s}" and "${b.s}" meet`);
  });
  const drawn = body.replace(/<g class='kcx__legend'>.*?<\/g>(?=<path class='kc(x__grid|x__zero|x__track|m)|<text|<g style='--kc-mark:var\(--kc-(series|positive|negative|total|quiet))/s, '');
  if (['bar', 'stacked-bar', 'waterfall'].includes(type)) for (const [, d] of drawn.matchAll(/class='kcm' d='([^']+)'/g)) {
    const r = /^M([-\d.]+) ([-\d.]+)h([-\d.]+)v([-\d.]+)h/.exec(d); const p = [...d.matchAll(/[MLQ ]([-\d.]+) ([-\d.]+)/g)]; const xs = r ? [+r[1], +r[1] + +r[3]] : p.map((q) => +q[1]); const ys = r ? [+r[2], +r[2] + +r[4]] : p.map((q) => +q[2]); const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (b[0] < -0.5 || b[1] < -0.5 || b[2] > W + 0.5 || b[3] > H + 0.5 || (r && (+r[3] < 0 || +r[4] < 0))) faults.push(`a mark from ${px(b[0])}, ${px(b[1])} to ${px(b[2])}, ${px(b[3])} is not inside ${W} x ${H}`);
    if (b[2] - b[0] > 0.6 && b[3] - b[1] > 0.6) for (const t of texts) if (!t.cls.includes('kcx__on') && Math.min(t.x1, b[2]) - Math.max(t.x0, b[0]) > 1 && Math.min(t.y1, b[3]) - Math.max(t.y0, b[1]) > 1) faults.push(`"${t.s}" stands on a mark`);
  }
  const lines = [...body.matchAll(/class='kcx__grid' d='M([-\d.]+) ([-\d.]+)([HV])/g)]; const down = lines.filter((l) => l[3] === 'H').map((l) => +l[2]); const across = lines.filter((l) => l[3] === 'V').map((l) => +l[1]);
  if (down.some((v, i) => i && v >= down[i - 1]) || across.some((v, i) => i && v <= across[i - 1])) faults.push('a scale runs backwards');
  for (const [, d] of body.matchAll(/class='kcp-line'[^>]*? d='([^']+)'/g)) { const x = [...d.matchAll(/[ML]([-\d.]+) /g)].map((q) => +q[1]); if (x.some((v, i) => i && v <= x[i - 1])) faults.push('a line runs backwards'); }
  for (const [, d] of body.matchAll(/class='kcp-ref' d='([^']+)'/g)) for (const [, x, y, way, end] of d.matchAll(/M([-\d.]+) ([-\d.]+)([HV])([-\d.]+)/g)) for (const t of texts) if (way === 'H' ? +y > t.y0 && +y < t.y1 && +x < t.x1 && +end > t.x0 : +x > t.x0 && +x < t.x1 && +y < t.y1 && +end > t.y0) faults.push(`the reference line runs through "${t.s}"`);
  // the lines of a line chart against the text inside the plot: every segment in steps of a pixel
  for (const [, d] of body.matchAll(/class='kcp-line'[^>]*? d='([^']+)'/g)) for (const run of d.split('M').slice(1)) { const p = run.split('L').map((q) => q.split(' ').map(Number)); const hit = new Set(); p.slice(1).forEach((b, i) => { const a = p[i]; const n = Math.ceil(b[0] - a[0]); for (let k = 0; k <= n; k++) { const x = a[0] + (k / n) * (b[0] - a[0]); const y = a[1] + (k / n) * (b[1] - a[1]); for (const t of texts) if (!t.cls.includes('kcp-over') && x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1) hit.add(t.s); } }); for (const s of hit) faults.push(`a line runs through "${s}"`); }
  return faults;
}
