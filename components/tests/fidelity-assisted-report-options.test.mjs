// Assisted Report: the options labels and repairSource, and proof that without them every text and drawing is the one of
// commit 6c19556, before there were such options. What needs a browser is the part "repairs" of scripts/qa_after_mount.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as page from '../fidelity/assisted-report/assisted-report.mjs';
import * as charts from '../fidelity/assisted-report/charts.mjs';
import * as tour from '../fidelity/assisted-report/tour.mjs';
import { REPORT, CHAPTERS } from '../fidelity/assisted-report/fixtures.mjs';

const { renderAssistedReport, LABELS } = page;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SCHEMA = JSON.parse(readFileSync(new URL('../fidelity/assisted-report/input.schema.json', import.meta.url), 'utf8'));
const KEYS = ['revenue-area', 'margin-line', 'segment-bars', 'cash-waterfall', 'aging-heatmap', 'region-donut', 'spark-revenue', 'spark-ebitda', 'spark-fcf', 'spark-eps'];
const measure = (s, font) => String(s).length * parseFloat(/([\d.]+)px/.exec(font)[1]) * 0.55;

/** Everything the charts write: names, drawings at two sizes with and without fitLabels, tooltips. */
function drawings(chartSpec, F, options = {}) {
  const out = [];
  for (const key of KEYS) for (const fitLabels of [false, true]) {
    const spec = chartSpec(key, F, { ...options, fitLabels });
    out.push(spec.label);
    for (const [W, H] of [[1104, 420], [310, 300]]) {
      const L = spec.layout(W, H, measure);
      out.push(spec.draw(L, 1, null));
      if (spec.hit) for (let x = 0; x < W; x += 31) for (let y = 0; y < H; y += 37) { const hit = spec.hit(L, x, y); if (hit) out.push(JSON.stringify(spec.tip(L, hit))); }
    }
  }
  return out;
}

/** What the briefing says and shows: a full one with both kinds of pause, one chapter, a stop. */
function briefing(createTourEngine, chapters, lines, options = {}) {
  const out = [];
  let now = 0, id = 0, timers = [];
  const clock = { now: () => now, setTimeout: (fn, ms) => { timers.push({ id: ++id, at: now + ms, fn }); return id; }, clearTimeout: (x) => { timers = timers.filter((t) => t.id !== x); } };
  const run = (ms) => { const end = now + ms; for (;;) { const t = timers.filter((q) => q.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; timers = timers.filter((q) => q !== t); now = t.at; t.fn(); } now = end; };
  const e = createTourEngine({ ...options, chapters, lines, clock, ui: { setState: (...a) => out.push(a.join(': ')), announce: (t) => out.push(t), speechBusy: () => false } });
  e.start(); run(2000); e.pick('full'); run(3000); e.togglePause(); run(100); e.togglePause(); e.attentionEnter(); e.attentionLeave(); run(600000);
  e.start(); e.pick('1'); run(500); e.stop();
  return out;
}

const figuresBelowZero = () => {
  const r = clone(REPORT);
  r.fin.revenueByQuarter = r.fin.revenueByQuarter.map((v, i) => (i % 3 ? v : -v));
  r.fin.marginByYear = [-5, 0, -0.04, 12.345, 3];
  r.fin.aging.values[0] = [-3, 0, -0.5, 1200, 7.25];
  Object.assign(r.fin.segments[0], { growth: -0.01, margin: -3 }); r.fin.segments[1].revenue = 0;
  r.fin.waterfall[1].value = -0.04; r.fin.regions[0].share = 33.333;
  return r;
};

test('without the options every text and drawing is the one of 6c19556', () => {
  const digest = (parts) => createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0, 16);
  const got = {
    author: digest([renderAssistedReport(REPORT)]),
    prefixed: digest([renderAssistedReport(REPORT, { idPrefix: 'q-1' })]),
    ferry: digest([renderAssistedReport(SCHEMA.examples[1])]),
    belowZero: digest([renderAssistedReport(figuresBelowZero())]),
    charts: digest(drawings(charts.chartSpec, REPORT.fin)),
    chartsBelowZero: digest(drawings(charts.chartSpec, figuresBelowZero().fin)),
    briefing: digest(briefing(tour.createTourEngine, REPORT.briefing.chapters, REPORT.briefing.lines)),
  };
  // computed with the code of 6c19556 by this same function
  assert.deepEqual(got, {
    author: '6aa226db95fc189f',
    prefixed: 'f798ca6502bec132',
    ferry: 'd6ed63a48a9d5803',
    belowZero: '07d2652902318b96',
    charts: 'be49c514fcdb8457',
    chartsBelowZero: '51df1f693606312b',
    briefing: 'ffec79528e819597',
  });
  for (const none of [null, {}, { labels: null }, { labels: {} }, { labels: { currency: null, lang: undefined } }, { labels: { ...LABELS } }, { repairSource: false }, { repairSource: null }]) assert.equal(renderAssistedReport(REPORT, none), renderAssistedReport(REPORT), JSON.stringify(none));
});

test('options.labels: a wrong type, an unknown name, a place that is not filled in and a wrong language are refused by name', () => {
  const refuses = (labels, message) => assert.throws(() => renderAssistedReport(REPORT, { labels }), (error) => { assert.equal(error.constructor, TypeError); assert.equal(error.message, `assisted-report: ${message}`); return true; });
  for (const wrong of ['€', 5, true, [], ['€'], new Map([['currency', '€']]), new Date(0), () => ({})]) refuses(wrong, 'options.labels must be an object');
  for (const name of ['curency', 'constructor', 'toString', '0']) refuses({ [name]: 'x' }, `options.labels.${name} is not a label; use ${Object.keys(LABELS).join(', ')}`);
  for (const name of Object.keys(LABELS)) {
    const empty = ['currency', 'billions', 'millions', 'percent'].includes(name);
    for (const wrong of [5, true, {}, [], () => 'x', NaN]) refuses({ [name]: wrong }, `options.labels.${name} must be a ${empty ? '' : 'non-empty '}string`);
    if (empty) assert.doesNotThrow(() => renderAssistedReport(REPORT, { labels: { [name]: '' } }));
    else for (const blank of ['', ' ']) refuses({ [name]: blank }, `options.labels.${name} must be a non-empty string`);
  }
  refuses({ altRevenue: '{year}: {first}' }, 'options.labels.altRevenue must not contain {year}; it can use {currency}, {first}, {last}');
  refuses({ skip: 'Zum {id}' }, 'options.labels.skip must not contain {id}; nothing is filled in here');
  for (const lang of ['en_US', 'x', 'German (Germany)']) refuses({ lang }, 'options.labels.lang must be a language tag such as "en-US"');
  for (const wrong of [1, 'true', {}]) assert.throws(() => renderAssistedReport(REPORT, { repairSource: wrong }), { name: 'TypeError', message: 'assisted-report: options.repairSource must be true or false' });
});

test('options.labels: every label is used, and none of the source\'s words is left in the page, the charts or the briefing', () => {
  // every label is its own name with its places; nothing of the default text
  const labels = Object.fromEntries(Object.entries(LABELS).map(([name, text]) => [name, name === 'lang' ? 'de-DE' : `«${name}»${(text.match(/\{\w+\}/g) ?? []).join('')}`]));
  const F = REPORT.fin;
  const html = renderAssistedReport(REPORT, { labels });
  const all = [html, ...drawings(charts.chartSpec, F, { labels }), ...briefing(tour.createTourEngine, CHAPTERS, REPORT.briefing.lines, { labels })].join('\n');
  // these stand in the controls of the briefing, which only a browser draws; the check in the browser looks at them
  const controls = ['menu', 'full', 'answer', 'listening', 'example', 'noMicrophone', 'readAloud', 'captions', 'captionsName', 'start', 'stop', 'resume', 'pause', 'goOn', 'lang'];
  assert.deepEqual(Object.keys(LABELS).filter((name) => !all.includes(`«${name}»`)), controls);
  assert.match(html, /data-prefix="«currency»" data-suffix="«billions»">«currency»18\.6«billions»</);
  assert.match(html, /aria-label="«altSegments»FY25Industrial Automation «currency»18\.6«billions», /);
  // the bands of the receivables ("> $5M") and the steps of the waterfall ("Revenue") are the report's own text
  const own = [...F.aging.bands, ...F.waterfall.map((s) => s.name)].flatMap((s) => [s, s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')]);
  const drawn = own.reduce((text, name) => text.replaceAll(name, ''), drawings(charts.chartSpec, F, { labels }).join('\n'));
  assert.deepEqual([...drawn.matchAll(/.{0,30}(?:\$\d|\d%|\dB\b|\dM\b|USD|[Rr]evenue(?!»)|EBITDA margin|EPS).{0,20}/g)].map(([s]) => s).slice(0, 5), []);
});

test('options.labels: a report in euros reads as one', () => {
  const labels = { ...LABELS, currency: '', billions: ' Mrd. €', millions: ' Mio. €', percent: ' %', currencyName: 'EUR', cardMargin: 'Marge {value}', altWaterfall: 'Wasserfall {year} in Mrd. {currency}: {list}' };
  const html = renderAssistedReport(SCHEMA.examples[1], { labels });
  for (const part of ['>3.9 Mrd. €<', '<b>Marge 27.5 %</b>', '+10.9 % YoY', 'Quarterly revenue, EUR billions, Q1 25 1.6 Mrd. € to Q4 26 2.0 Mrd. €', 'aria-label="Wasserfall FY26 in Mrd. EUR: Revenue 8.4, ', 'Current 210 Mio. €']) assert.ok(html.includes(part), part);
  const F = { ...figuresBelowZero().fin };
  const all = drawings(charts.chartSpec, F, { labels }).join('\n');
  assert.ok(all.includes('\u22123 Mio. €') && !/[^\d]-\d+(\.\d+)? M(rd|io)\./.test(all), 'a minus before the figure where no currency sign stands before it');

  // the fixed room of the source is for "$12.8B": a longer unit gets more, and nothing leaves the drawing at phone width
  const width = (s, size) => s.length * size * 0.55;
  for (const key of ['revenue-area', 'segment-bars']) {
    const spec = charts.chartSpec(key, REPORT.fin, { labels }), W = 310;
    for (const [, x, anchor, size, label] of spec.draw(spec.layout(W, 300, measure), 1, null).matchAll(/<text x="([-\d.]+)"[^>]*text-anchor="(\w+)" font-size="([\d.]+)"[^>]*>([^<]*)</g)) {
      const right = +x + (anchor === 'start' ? 1 : anchor === 'middle' ? 0.5 : 0) * width(label, +size);
      assert.ok(right <= W + 0.01, `${key}: "${label}" ends at ${right} of ${W}`);
    }
  }
});

test('options.labels: a long unit does not take the room of the segment bars; the names go above them where it is short', () => {
  const layout = (labels, W, F = REPORT.fin) => { const spec = charts.chartSpec('segment-bars', F, { labels: { ...LABELS, ...labels } }), L = spec.layout(W, 300, measure); return { L, svg: spec.draw(L, 1, null) }; };
  const nine = { ...REPORT.fin, segments: Array.from({ length: 9 }, (_, i) => ({ ...REPORT.fin.segments[0], name: `Segment ${i + 1}`, revenue: 10 + i })) };
  for (const F of [REPORT.fin, nine]) for (const W of [240, 310, 1104]) for (const billions of [' Mrd. €', ' Mrd. EUR', ' billion €', ' Milliarden €']) {
    const { L, svg } = layout({ currency: '', billions }, W, F);
    assert.ok(L.gw >= 48, `${W}, ${billions}: ${L.gw}`);
    assert.ok(!svg.includes(' d=""'), `${W}, ${billions}: a bar is missing`);
    if (L.above) L.bars.forEach((b, i) => { // name, bar and the next name below one another
      assert.ok(b.y - 17 >= L.gy - 0.01 && b.y + b.h <= L.gy + L.gh + 0.01 && (i === 0 || b.y + b.h <= L.bars[i - 1].y - 17));
    });
  }
  assert.deepEqual([240, 1104].map((W) => layout({ billions: ' Mrd. €' }, W).L.above), [true, false]);
  assert.deepEqual([240, 310, 1104].map((W) => layout({}, W).L.above), [false, false, false]); // the source's own unit: its drawing
});

test('options.labels: nothing reaches the markup unescaped, and a filled-in text is not read as a place or a pattern', () => {
  const evil = `<img src=x onerror="alert(1)">'&`;
  const labels = Object.fromEntries(Object.keys(LABELS).filter((k) => k !== 'lang').map((k) => [k, evil]));
  const html = renderAssistedReport(REPORT, { labels });
  assert.ok(html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&#39;&amp;'));
  for (const text of [html, ...drawings(charts.chartSpec, REPORT.fin, { labels }).filter((s) => s.startsWith('<path') || s.includes('<text'))]) assert.ok(!text.includes('<img') && !/\sonerror="/.test(text));
  const r = clone(REPORT);
  r.fin.segments[0].name = '{year} $& $1 {list}';
  assert.ok(renderAssistedReport(r).includes('FY25 revenue by segment: {year} $&amp; $1 {list} $18.6B, '));
  assert.ok(renderAssistedReport(REPORT, { labels: { currency: '$&', altSegments: '{list} $1' } }).includes('Industrial Automation $&amp;18.6B, '));
});

test('a spoken answer in another language: chapter titles and the name of the full briefing, not the English words', () => {
  const chapters = [{ title: 'Überblick', target: 'top' }, { title: 'Rentabilität', target: 'chart-margin' }];
  const de = { ...LABELS, lang: 'de-DE', full: 'Gesamter Bericht' };
  const heard = (text, labels) => tour.matchSpokenTopic(text, chapters, labels);
  assert.deepEqual(['bitte den gesamter bericht', 'die Rentabilität bitte', 'margin', 'full'].map((t) => heard(t, de)), ['full', '1', null, null]);
  // the name of the full briefing inside a chapter title that was said, or a title inside another
  const own = [{ title: 'Lage', target: 'top' }, { title: 'Lagebericht', target: 'closing' }], short = { ...LABELS, lang: 'de-DE', full: 'Bericht' };
  assert.deepEqual(['den Lagebericht bitte', 'die Lage bitte', 'den Bericht bitte', 'den Bericht mit der Lage'].map((t) => tour.matchSpokenTopic(t, own, short)), ['1', '0', 'full', 'full']);
  assert.equal(tour.matchSpokenTopic('the annual report please', [{ title: 'Annual report', target: 'closing' }], { ...LABELS, full: 'Report' }), '0');
  assert.equal(tour.matchSpokenTopic('the full briefing on ships please', [{ title: 'Full briefing on ships', target: 'closing' }]), 'full'); // the source's words, as before
  assert.deepEqual(['full briefing', 'margin', 'everything'].map((t) => heard(t)), ['full', '1', 'full']);
});

test('options.repairSource: one class more on the root, nothing else in the markup', () => {
  const html = renderAssistedReport(REPORT, { repairSource: true });
  assert.ok(html.startsWith('<div class="ar-root ar-repaired" data-ar-root>'));
  assert.equal(html.replace(' ar-repaired', ''), renderAssistedReport(REPORT));
  // every rule of the repairs is behind that class
  const css = readFileSync(new URL('../fidelity/assisted-report/assisted-report.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(css.split('ar-repaired').length > 5 && [...css.matchAll(/[^{},]*ar-repaired/g)].every(([selector]) => selector.trim() === '.ar-root.ar-repaired'));
});
