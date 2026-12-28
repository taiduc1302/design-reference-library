import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as kit from '../kit/charts/index.mjs';
import { PLAIN_CSS, PLAIN_ROLES } from '../kit/charts/plain-css.mjs';
import { SLOTS } from '../kit/charts/marks.mjs';
import { textsOf, faultsOf } from './kit-chart-stress.mjs';
import { rulesOf } from './css-weight.mjs';

const P = { style: 'plain' };
const one = (values, categories = values.map((_, i) => `C${i + 1}`), name = 'A') => ({ categories, series: [{ name, values }] });
const EVERY = [['LineChart', kit.EXAMPLE_LINE], ['BarChart', kit.EXAMPLE_BAR], ['StackedBarChart', kit.EXAMPLE_STACKED_BAR], ['DonutChart', kit.EXAMPLE_DONUT], ['WaterfallChart', kit.EXAMPLE_WATERFALL], ['CalendarChart', kit.EXAMPLE_CALENDAR], ['BulletChart', kit.EXAMPLE_BULLET], ['ScatterChart', kit.EXAMPLE_SCATTER], ['Sparkline', kit.EXAMPLE_SPARKLINE], ['DeltaPill', kit.EXAMPLE_DELTA_PILL]];
const plain = (name, { data, options }, more = {}) => { const { rampStep, highlight, reference, orientation, axis, ...rest } = options; return kit[`render${name}`](data, { ...rest, ...P, ...more }); };
const bare = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, '');

test('every chart has the plain style and carries its own rules: no class of a port, no role without a value', () => {
  assert.doesNotMatch(PLAIN_CSS, /[<&]/); for (const part of PLAIN_CSS.split('\n')) assert.match(part, /^(@media [^{]+\{)?\.kc--plain/);
  for (const [name, example] of EVERY) for (const theme of ['light', 'dark', 'auto']) {
    const html = plain(name, example, { theme }); assert.equal(html.split('<style>').length, 2, name); assert.match(html, new RegExp(`class='kc kc--plain'[^>]* data-theme='${theme}'`), name);
    const markup = bare(html); assert.doesNotMatch(markup, /\b(cty|ar-|wt-|wopd|cts|cyp)/, name);
    for (const [, role] of markup.matchAll(/var\(--kc-([\w-]+)/g)) if (!['mark', 'on', 'dot', 'on-benchmark', 'on-quiet'].includes(role)) assert.ok(Object.hasOwn(PLAIN_ROLES, role), `${name}: --kc-${role} has no plain value`);
    for (const [, all] of markup.matchAll(/class='([^']+)'/g)) for (const c of all.split(' ')) if (/^kc[xmp]/.test(c) && !/^kcx-|^kcx__legend|^kcx$/.test(c)) assert.ok(PLAIN_CSS.includes(`.${c}`), `${name}: .${c} has no plain rule`);
  }
  assert.throws(() => plain('LineChart', kit.EXAMPLE_LINE, { theme: 'night' }), /options\.theme must be "light", "dark" or "auto"/);
  // The other styles have one look: on a dark page their words could not be read.
  for (const [name, example] of EVERY) for (const theme of ['dark', 'auto']) assert.throws(() => kit[`render${name}`](example.data, { ...example.options, style: undefined, theme }), /options\.theme "(dark|auto)" needs options\.style "plain"; the style "city"/, name);
  assert.throws(() => kit.renderLineChart(kit.EXAMPLE_LINE.data, { style: 'assisted', theme: 'dark' }), /its dark ground is options\.surface/); assert.ok(kit.renderLineChart(kit.EXAMPLE_LINE.data, { theme: 'light' }));
  assert.equal(kit.renderLineChart(kit.EXAMPLE_LINE.data, kit.EXAMPLE_LINE.options).includes('<style>'), false);
});

test('right to left: a drawing counts from the left on any page, in every style and in the other kits that draw text in an SVG', () => {
  // text-anchor follows the direction of the page: there "end" would put a name over the bars, and "start" a value.
  const kits = new URL('../kit/', import.meta.url); const read = (kit, ending) => readdirSync(new URL(`${kit}/`, kits)).filter((f) => f.endsWith(ending) && f !== 'examples.mjs').map((f) => readFileSync(new URL(`${kit}/${f}`, kits), 'utf8')).join('\n');
  const drawn = readdirSync(kits, { withFileTypes: true }).filter((d) => d.isDirectory() && read(d.name, '.mjs').includes('text-anchor')).map((d) => d.name); assert.ok(drawn.length > 2, `${drawn}`);
  for (const kit of drawn) assert.ok(rulesOf(read(kit, '.css')).some((r) => r.body.includes('direction: ltr')), kit);
  assert.ok(PLAIN_CSS.includes('.kc--plain :is(.kc__canvas>*,.kc-tip){direction:ltr}')); assert.ok(read('charts', '.css').includes('.kc :is(.kc__canvas > *, .kc-tip) { direction: ltr; }'));
});

test('the slots take the six checked colours in the checked order', () => {
  assert.deepEqual(SLOTS.map((s) => PLAIN_ROLES[s.role][1]), ['#1D4ED8', '#BD5209', '#0B7A5D', '#8A5CD0', '#B8860B', '#B83280']); assert.deepEqual(SLOTS.map((s) => PLAIN_ROLES[s.role][2]), ['#5B8DEF', '#D9772F', '#2FA083', '#9B7BE0', '#BD8F22', '#D45F9A']);
  const l = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }; const k = (a, b) => { const [x, y] = [l(a), l(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const mode of [1, 2]) { const ground = ['', '#FFFFFF', '#1A2029'][mode];
    for (const role of ['ink', 'label']) assert.ok(k(PLAIN_ROLES[role][mode], ground) >= 4.5, role); for (const s of [...SLOTS.map((x) => x.role), 'positive', 'negative', 'total']) { assert.ok(k(PLAIN_ROLES[s][mode], ground) >= 3, s); assert.ok(k(PLAIN_ROLES[s][mode], PLAIN_ROLES[`on-${s}`][mode]) >= 4.5, `on ${s}, ${mode}`); }
    for (const role of ['positive', 'negative']) assert.ok(k(PLAIN_ROLES[role][mode], ground) >= 4.5, `${role} as text`); }
});

test('line: names at the ends while they fit, else a legend; gaps stay open; an area starts at zero', () => {
  const two = kit.renderLineChart({ categories: ['a', 'b', 'c'], series: [{ name: 'North', values: [1, 2, 9] }, { name: 'South', role: 'benchmark', values: [1, 2, 3] }] }, P); assert.match(two, /kcx__strong'>9\.0<\/tspan><tspan> North<\/tspan>/); assert.doesNotMatch(two, /kcx__legend/); assert.match(two, /data-dash=''/);
  const close = kit.renderLineChart({ categories: ['a', 'b', 'c'], series: ['N', 'S', 'E', 'W'].map((name) => ({ name, values: [1, 90, 5] })) }, { ...P, height: 140 }); assert.match(close, /kcx__legend/);
  assert.match(kit.renderLineChart({ categories: ['a', 'b'], series: [{ name: 'A name that takes far more than a third of the whole width of this chart', values: [1, 2] }, { name: 'B', values: [3, 9] }] }, { ...P, width: 300 }), /kcx__legend/);
  const gap = bare(kit.renderLineChart(one([1, 2, null, 4, null, 6, 7]), P)); assert.equal(/class='kcp-line' d='([^']+)'/.exec(gap)[1].split('M').length - 1, 2); assert.equal(gap.split('<circle').length - 1, 2, 'the value alone and the last one');
  const ticks = (html) => [...bare(html).matchAll(/text-anchor='end'>([^<]*)</g)].map((m) => m[1]); assert.deepEqual(ticks(kit.renderLineChart(one([91, 94, 93]), { ...P, format: { decimals: 0 } })), ['91', '92', '93', '94', '95'].filter((t) => ticks(kit.renderLineChart(one([91, 94, 93]), P)).includes(t))); assert.ok(ticks(kit.renderLineChart(one([91, 94, 93]), { ...P, area: true })).includes('0'));
  assert.throws(() => kit.renderLineChart({ categories: ['a'], series: [{ name: 'A', values: [1] }, { name: 'B', values: [2] }] }, { ...P, area: true }), /fills one line; the data has 2/); assert.throws(() => kit.renderLineChart(one([5, 9]), { ...P, axis: { min: 6 } }), /cuts the data off: the values run from 5 to 9/);
});

test('line: dates and rising numbers stand where they belong, names evenly', () => {
  const xs = (categories) => [...bare(kit.renderLineChart(one([1, 2, 3], categories), P)).matchAll(/[ML]([\d.]+) [\d.]+(?=[ML'])/g)].map((m) => Number(m[1])).slice(-3); const share = ([a, b, c]) => Math.round(((b - a) / (c - a)) * 100);
  assert.equal(share(xs(['x', 'y', 'z'])), 50); assert.equal(share(xs(['2027-01-01', '2027-01-11', '2027-04-11'])), 10); assert.equal(share(xs([2000, 2020, 2025])), 80); assert.equal(share(xs(['2027-01-11', '2027-01-01', '2027-04-11'])), 50);
});

test('bars: a value at each, the axis only where they do not fit; groups up to three; one bar picked out', () => {
  const b = bare(kit.renderBarChart(one([3, -2, null], ['a', 'b', 'c']), { ...P, highlight: 'b', orientation: 'vertical' })); assert.match(b, />3\.0</); assert.match(b, />-2\.0</); assert.match(b, />–</); assert.doesNotMatch(b, /kcx__grid/); assert.equal(b.split('var(--kc-quiet').length - 1, 1); assert.match(b, /kcx__cat kcx__strong'[^>]*>b</);
  assert.match(bare(kit.renderBarChart(one(Array.from({ length: 14 }, (_, i) => 1000000 + i), Array.from({ length: 14 }, (_, i) => `${i}`)), P)), /kcx__grid/); assert.match(bare(kit.renderBarChart(one([1, 2]), { ...P, labels: false })), /kcx__grid/);
  const three = { categories: ['a', 'b'], series: ['X', 'Y', 'Z'].map((name, i) => ({ name, values: [i + 1, i + 2] })) }; assert.equal(bare(kit.renderBarChart(three, P)).split("class='kcm'").length - 1, 9, 'six bars, three keys'); assert.match(kit.renderBarChart(three, P), /kcx__legend/);
  assert.throws(() => kit.renderBarChart({ ...three, series: [...three.series, { name: 'Q', values: [1, 2] }] }, P), /draws 3 side by side; the stacked chart takes 6 parts/); assert.throws(() => kit.renderBarChart(three, { ...P, highlight: 'a' }), /highlight needs one series/); assert.throws(() => kit.renderBarChart(three, { style: 'city' }), /draws one/);
  assert.match(kit.renderBarChart(one([3, 4]), { ...P, reference: { value: 5, label: 'Target' } }), /kcp-ref[\s\S]*>Target</); assert.match(kit.renderBarChart(one([1, 2], ['A very long name of a place', 'Another very long name of a place']), { ...P, width: 300 }), /data-kc-orientation='horizontal'/);
  assert.match(kit.renderBarChart({ categories: [], series: [] }, P), /No data/); assert.match(kit.renderBarChart(one([0, 0]), P), />0\.0</);
});

test('line: two benchmarks have two dashes, in the drawing and in the legend', () => {
  const data = { categories: ['a', 'b', 'c'], series: [{ name: 'North', values: [1, 2, 9] }, { name: 'Plan', role: 'benchmark', values: [1, 2, 3] }, { name: 'Last year', role: 'benchmark', values: [2, 2, 2] }] }; const html = bare(kit.renderLineChart(data, { ...P, legend: true }));
  assert.equal(html.split("data-dash=''").length - 1, 2); assert.equal(html.split("data-dash='dots'").length - 1, 2); assert.match(PLAIN_CSS, /\.kcp-line\[data-dash='dots'\]\{[^}]*stroke-dasharray/);
});

test('the name of the reference line stands whole and free at its line, else in the legend', () => {
  const long = 'Capacity of the old berth before the extension of the northern quay'; const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  for (const [draw, top] of [[kit.renderLineChart, 150], [kit.renderBarChart, 14]]) for (const width of [200, 320, 560, 900]) for (const value of [0.6, 0.8, 0.95, 1, 1.05, 1.3].map((f) => f * top)) for (const label of ['Capacity', long]) {
    const html = draw(one([top * 0.8, top * 0.6, top, top * 0.2, top * 0.5, top * 0.75], months), { ...P, width, reference: { value, label } }); assert.deepEqual(faultsOf(html), [], `${label} at ${value}, ${width} px`);
    assert.equal(textsOf(html).filter((t) => t.s === label || (t.s.length > 2 && t.s.endsWith('…') && label.startsWith(t.s.slice(0, -1)))).length, 1, `${label} at ${value}, ${width} px is written once`);
  }
  const legend = bare(kit.renderLineChart(one([1, 2]), { ...P, width: 200, reference: { value: 2, label: long } })); assert.match(legend, /kcx__legend'><path class='kcp-ref'/); assert.match(legend, new RegExp(`<title>${long}</title>`));
});

test('bars: an axis without zero is refused; numbers that leave the bars no room give way to the axis', () => {
  for (const axis of [{ min: 2, max: 20 }, { min: 5 }]) for (const labels of [true, false]) assert.throws(() => kit.renderBarChart(one([12, 9]), { ...P, axis, labels }), /options\.axis must hold zero/); assert.throws(() => kit.renderBarChart(one([-12, -9]), { ...P, axis: { max: -5 } }), /options\.axis must hold zero/);
  const wide = one([4e9, -4.3e9, 4.6e9], ['Jan', 'Feb', 'Mar']); const html = bare(kit.renderBarChart(wide, { ...P, width: 200, orientation: 'horizontal', format: { decimals: 0, grouping: true } })); assert.match(html, /kcx__grid/);
  const bars = [...html.matchAll(/class='kcm' d='M([-\d.]+) [-\d.]+L([-\d.]+)/g)].map((m) => Number(m[2]) - Number(m[1])); assert.equal(bars.length, 3); assert.ok(bars[0] > 15 && bars[1] < -15 && bars[2] > bars[0], `${bars}`);
});

test('noise is no change: a flat sparkline, no direction in the pill, no binary tail for a format function', () => {
  const [, d] = /class='kcp-line' d='([^']+)'/.exec(bare(kit.renderSparkline(one([0.1 + 0.2, 0.3, 0.3]), P))); assert.equal(new Set([...d.matchAll(/ ([\d.]+)/g)].map((m) => m[1])).size, 1, d);
  assert.match(kit.renderDeltaPill({ value: 0.1 + 0.2, previous: 0.3 }, P), /data-tone='even'[^>]*aria-label='Change: no change'/); assert.match(kit.renderDeltaPill({ value: 0.1 + 0.2, previous: 0.3 }, { style: 'city' }), /alt="Change: \+?0\.0 \(0\.3 to 0\.3\)"/);
  for (const style of ['plain', 'city']) { const seen = []; kit.renderDeltaPill({ value: 12.1, previous: 8.7 }, { style, format: (v) => { seen.push(v); return String(v); } }); assert.deepEqual(seen.filter((v) => String(v).length > 5), [], style); }
});

test('the reference line stops at a value, its name and the values of a line stand on no line', () => {
  const ref = (html) => /class='kcp-ref' d='([^']+)'/.exec(html)[1]; const values = one([291.5, 583, 874.5, 1200]);
  assert.equal(ref(kit.renderBarChart(values, { ...P, orientation: 'horizontal', width: 440, reference: { value: 1000, label: 'Budget' } })).split('M').length, 3);
  assert.equal(ref(kit.renderBarChart(values, { ...P, orientation: 'horizontal', width: 440, reference: { value: 500, label: 'Budget' } })).split('M').length, 2, 'no gap where no value stands on it');
  const year = one([182, 176, 202, 224, 263, 300, 338, 342, 287, 242, 198, 189]);
  for (const [draw, options] of [[kit.renderBarChart, { orientation: 'horizontal' }], [kit.renderBarChart, { orientation: 'vertical' }], [kit.renderLineChart, { labels: 'all' }], [kit.renderLineChart, { area: true }]]) for (const width of [200, 440, 900]) for (const value of [190, 210, 250, 300]) {
    assert.deepEqual(faultsOf(draw(year, { ...P, ...options, width, reference: { value, label: 'Capacity of the old berth' } })), [], `${Object.values(options)[0]} ${value}, ${width} px`);
  }
  const all = (html) => textsOf(html).filter((t) => t.cls.startsWith('kcx__val')).map((t) => t.s).join(' '); const whole = { ...P, labels: 'all', format: { decimals: 0 } };
  assert.equal(all(kit.renderLineChart(one([3, 1, 4, 1, 5]), whole)), '3 1 4 1 5', 'with room every value is written');
  const two = kit.renderLineChart({ categories: ['A', 'B', 'C'], series: [{ name: 'Own', values: [30, 10, 30] }, { name: 'Average', role: 'benchmark', values: [8, 8, 8] }] }, whole); assert.match(two, /<text class='kcx__val kcp-over'[^>]*>10</, 'on the line of another series with a rim'); assert.equal(all(two), '30 10 30 Own 8 Average');
});

test('a dash for a missing value beside zeros stands over the zero line or right of it, never on a name', () => {
  for (const values of [[0, 0, null], [0, null, 0], [null, 0, 0], [5, 0, null], [-5, 0, null]]) for (const orientation of ['vertical', 'horizontal', 'auto']) for (const width of [200, 560]) for (const more of [{}, { labels: false }, { reference: { value: -4, label: 'Floor' } }]) {
    assert.deepEqual(faultsOf(kit.renderBarChart(one(values, ['Jan', 'Feb', 'Mar'], 'Accidents'), { ...P, ...more, orientation, width })), [], `${values} ${orientation} ${width} ${JSON.stringify(more)}`);
  }
  const dash = (values, orientation) => { const t = textsOf(kit.renderBarChart(one(values, ['Jan', 'Feb', 'Mar']), { ...P, orientation })).find((q) => q.s === '–'); return [t.x0, t.y0].map((v) => v.toFixed(1)).join(' '); }; for (const orientation of ['vertical', 'horizontal']) assert.equal(dash([0, 0, null], orientation), dash([5, 0, null], orientation), orientation);
  assert.deepEqual(faultsOf(kit.renderBarChart({ categories: ['Jan', 'Feb', 'Mar'], series: [{ name: 'A', values: [0, 0, null] }, { name: 'B', values: [0, null, null] }] }, P)), []);
});

test('a reference line whose label is null has no name; a label that is no text is refused', () => {
  for (const [name, style] of [['LineChart', 'plain'], ['BarChart', 'plain'], ['BarChart', 'city']]) for (const orientation of ['vertical', 'horizontal']) {
    const draw = (label) => bare(kit[`render${name}`](one([40, 55, 60]), { style, orientation, reference: { value: 50, label } })); assert.equal(draw(null), draw(undefined), `${name}, ${style}`); assert.doesNotMatch(draw(null), /null/); assert.equal(draw(2027), draw('2027'));
    assert.throws(() => draw({ text: 'Plan' }), /options\.reference\.label must be a text, got an object/);
  }
});

test('numbers from 1e21 on have an exponent: the axis keeps room for the drawing', () => {
  for (const power of [20, 21, 23, 39, 69, 99]) for (const width of [200, 320, 560]) for (const name of ['LineChart', 'BarChart', 'StackedBarChart', 'WaterfallChart', 'BulletChart', 'ScatterChart']) {
    const v = [3, 1.5, 6.02].map((x) => Number(`${x}e${power}`)); const data = name === 'WaterfallChart' ? { steps: v.map((value, i) => ({ name: 'ABC'[i], value })) } : name === 'ScatterChart' ? { series: [{ name: 'A', points: v.map((y, x) => ({ x, y })) }] } : one(v);
    assert.deepEqual(faultsOf(kit[`render${name}`](data, { ...P, width })), [], `${name}, 6e${power}, ${width} px`);
  }
  assert.ok(textsOf(kit.renderLineChart(one([6.02e23, 1.2e24, 9e23]), { ...P, width: 200 })).some((t) => t.s.includes('9e+23')));
});

test('columns: a name wider than its slot stays whole beside shorter ones and is cut beside another long one', () => {
  const names = (categories) => textsOf(kit.renderBarChart(one([1, 2, 3, 4, 5, 6], categories), { ...P, orientation: 'vertical', width: 560 })).filter((t) => t.cls.includes('cat')).map((t) => t.s);
  assert.deepEqual(names(['Quay', 'North', 'Lighthouse Line A', 'Hopper', 'Estuary', 'Airport']), ['Quay', 'North', 'Lighthouse Line A', 'Hopper', 'Estuary', 'Airport']);
  assert.equal(names(['Quay', 'North', 'Lighthouse Line A', 'Lighthouse Line B', 'Estuary', 'Airport']).filter((s) => s.endsWith('…')).length, 2); assert.equal(names(['Lighthouse Line A', 'N', 'O', 'H', 'E', 'A']).filter((s) => s.endsWith('…')).length, 1, 'at the edge of the chart');
});

test('pill: a fall has no plus sign; an area without zero on its axis is refused', () => {
  for (const [previous, text] of [[92.5, 'down 2\\.5, worse\'>↓ 2\\.5<'], [89, 'up 1\\.0, better\'>↑ 1\\.0<']]) assert.match(kit.renderDeltaPill({ value: 90, previous }, { ...P, format: { decimals: 1, sign: true } }), new RegExp(text));
  for (const axis of [{ min: 50, max: 100 }, { min: 50 }]) { assert.throws(() => kit.renderLineChart(one([60, 70, 80]), { ...P, area: true, axis }), /options\.axis must hold zero under an area/); assert.match(kit.renderLineChart(one([60, 70, 80]), { ...P, axis }), />50</); }
});

test('pill and sparkline: said in words, no colour alone', () => {
  assert.match(bare(kit.renderDeltaPill({ value: 90, previous: 92.5 }, P)), /data-tone='bad'[^>]*aria-label='Change: down 2\.5, worse'>↓ 2\.5</); assert.match(bare(kit.renderDeltaPill({ value: 90, previous: 92.5 }, { ...P, lowerIsBetter: true })), /data-tone='good'/); assert.match(bare(kit.renderDeltaPill({ value: 9 }, P)), /no previous value'>–</); assert.match(bare(kit.renderDeltaPill({ value: 9, previous: 9 }, P)), /data-tone='even'[^>]*no change'>0\.0</);
  const s = bare(kit.renderSparkline(one([1, null, 5, 2]), P)); assert.match(s, /aria-label='A, C1 to C4: 1\.0 to 2\.0, low 1\.0 \(C1\), high 5\.0 \(C3\)'/); assert.match(bare(kit.renderSparkline(one([null, null]), P)), /no data/);
});

test('plain: names moved apart at the ends of lines are led to their line; what is printed as 0.0 has no direction', () => {
  const data = { categories: ['Oct', 'Nov'], series: [{ name: 'Loop', values: [1500, 1340] }, { name: 'Express', values: [1100, 1316] }, { name: 'Night', values: [400, 380] }] }; const leads = (d) => (bare(kit.renderLineChart(d, { ...P, width: 560, labels: 'last' })).match(/class='kcp-lead'/g) ?? []).length;
  assert.equal(leads(data), 3); assert.equal(leads({ ...data, series: [data.series[0], data.series[2]] }), 0);
  assert.match(kit.renderDeltaPill({ delta: 0.03 }, { ...P, lowerIsBetter: true, format: { decimals: 1 } }), /data-tone='even'[^>]*no change'>0\.0</); assert.match(kit.renderDeltaPill({ delta: 0.06 }, { ...P, format: { decimals: 1 } }), /data-tone='good'/);
});
