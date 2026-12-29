import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  CONCEPT, STATES, LIMITS, normalizeInput, renderWithWithoutToggle, render, mount, mountWithWithoutToggle,
  escapeHtml, formatNumber, withUnit, formatDelta, splitGeometry, dotDelays, washGeometry, nextStateForKey,
  valuesFor, lerpValues, easeOutCubic, figureLabels, otherState,
} from '../concepts/with-without-toggle/with-without-toggle.mjs';
import { BASE_INPUT, STRESS_INPUTS } from '../concepts/with-without-toggle/fixtures.mjs';
import { withSnapshot } from '../concepts/with-without-toggle/build-static.mjs';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..', 'concepts', 'with-without-toggle');
const read = (name) => readFileSync(join(HERE, name), 'utf8');
const count = (html, re) => (html.match(re) ?? []).length;

test('concept metadata records an original concept, not a port', () => {
  assert.equal(CONCEPT.fidelity, 'ORIGINAL_CONCEPT');
  assert.match(CONCEPT.reference, /^https:\/\//);
  assert.equal(CONCEPT.observedOn, '2026-12-09');
  assert.deepEqual([...STATES], ['without', 'with']);
  assert.equal(render, renderWithWithoutToggle);
  assert.equal(mount, mountWithWithoutToggle);
});

test('default render is static markup for pages without JavaScript', () => {
  const html = renderWithWithoutToggle(BASE_INPUT, { idPrefix: 'x' });
  assert.match(html, /^<section class="wwt" id="x" data-state="with" data-mode="static"/);
  assert.equal(count(html, /<input/g), 0, 'no dead form controls');
  assert.equal(count(html, /role="status"/g), 0);
  assert.match(html, /class="wwt-switch wwt-switch--static" aria-hidden="true"/);
  assert.match(html, /<p class="wwt-static-note">This is the week “With an operator”\. The comparison switch needs JavaScript\.<\/p>/);
  // the visible state is the "with" one; the other variant is hidden from assistive technology
  assert.match(html, /<div class="wwt-variant" data-for="without" aria-hidden="true"><h3 class="wwt-headline">Admin fills/);
  assert.match(html, /<div class="wwt-variant" data-for="with"><h3 class="wwt-headline">Routine admin runs/);
  assert.match(html, /<span class="wwt-sr" data-sr="metric-0">91%<\/span>/);
});

test('a metric or split part that is not an object is refused with its path, not with an engine error', () => {
  const id = /^(metrics|split\.parts)\[1\]\.id must match /;
  for (const bad of [null, undefined, 7, 'x']) {
    assert.throws(() => normalizeInput({ ...BASE_INPUT, metrics: [BASE_INPUT.metrics[0], bad] }), { name: 'TypeError', message: id }, String(bad));
    assert.throws(() => normalizeInput({ ...BASE_INPUT, split: { ...BASE_INPUT.split, parts: [BASE_INPUT.split.parts[0], bad] } }), { name: 'TypeError', message: id }, String(bad));
  }
});

test('interactive render: native two-option radio group with visible labels and a live region', () => {
  const html = renderWithWithoutToggle(BASE_INPUT, { idPrefix: 'q', interactive: true, state: 'without' });
  assert.match(html, /data-state="without" data-mode="interactive"/);
  assert.match(html, /<fieldset class="wwt-switch" data-switch><legend class="wwt-sr">Show the week<\/legend>/);
  assert.equal(count(html, /<input class="wwt-radio" type="radio" name="q-state"/g), 2);
  assert.match(html, /value="without" checked><span class="wwt-ring" aria-hidden="true"><\/span><span class="wwt-opt-text">Without an operator<\/span>/);
  assert.match(html, /value="with"><span class="wwt-ring" aria-hidden="true"><\/span><span class="wwt-opt-text">With an operator<\/span>/);
  assert.match(html, /<p class="wwt-sr" role="status" aria-live="polite" aria-atomic="true" data-live><\/p>/);
  assert.match(html, /aria-label="Loose ends still open on Friday: 14 of 14"/);
  assert.doesNotMatch(html, /wwt-static-note/);
});

test('every caller-supplied string is escaped', () => {
  const html = renderWithWithoutToggle(STRESS_INPUTS.hostileText, { idPrefix: 'h', interactive: true });
  assert.doesNotMatch(html, /<script|<img|<svg onload|<b>|<i>/i);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&quot;&gt;&lt;svg onload=alert\(1\)&gt;/);
  assert.match(html, /Quotes &quot; and &#39; &amp; &lt;b&gt;tags&lt;\/b&gt;/);
  assert.match(html, /a &amp; b &lt; c &gt; d &quot;e&quot; &#39;f&#39;/);
  assert.equal(escapeHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
});

test('ids, heading levels and states are validated', () => {
  assert.throws(() => renderWithWithoutToggle(BASE_INPUT, { idPrefix: '"><x' }), TypeError);
  assert.throws(() => renderWithWithoutToggle(BASE_INPUT, { idPrefix: '1abc' }), TypeError);
  assert.throws(() => renderWithWithoutToggle(BASE_INPUT, { state: 'maybe' }), RangeError);
  assert.throws(() => renderWithWithoutToggle(BASE_INPUT, { headingLevel: 1 }), RangeError);
  const h4 = renderWithWithoutToggle(BASE_INPUT, { idPrefix: 'l', headingLevel: 4 });
  assert.match(h4, /<h4 class="wwt-title" id="l-title">/);
  assert.equal(count(h4, /<h5 class="wwt-headline">/g), 2);
  const auto = renderWithWithoutToggle(BASE_INPUT);
  assert.match(auto, /id="wwt-\d+"/);
});

test('input validation rejects broken contracts', () => {
  const bad = [
    [null, TypeError],
    [{ ...BASE_INPUT, title: '' }, TypeError],
    [{ ...BASE_INPUT, title: 'x'.repeat(LIMITS.text + 1) }, RangeError],
    [{ ...BASE_INPUT, states: { with: BASE_INPUT.states.with } }, TypeError],
    [{ ...BASE_INPUT, initialState: 'both' }, RangeError],
    [{ ...BASE_INPUT, metrics: [...BASE_INPUT.metrics, ...BASE_INPUT.metrics] }, RangeError],
    [{ ...BASE_INPUT, metrics: [{ ...BASE_INPUT.metrics[0], without: Number.NaN }] }, TypeError],
    [{ ...BASE_INPUT, metrics: [{ ...BASE_INPUT.metrics[0], with: -1 }] }, TypeError],
    [{ ...BASE_INPUT, metrics: [{ ...BASE_INPUT.metrics[0], id: 'Bad Id' }] }, TypeError],
    [{ ...BASE_INPUT, metrics: [{ ...BASE_INPUT.metrics[0], decimals: 9 }] }, RangeError],
    [{ ...BASE_INPUT, split: { ...BASE_INPUT.split, parts: [BASE_INPUT.split.parts[0]] } }, RangeError],
    [{ ...BASE_INPUT, split: { ...BASE_INPUT.split, parts: BASE_INPUT.split.parts.map((p) => ({ ...p, without: 0, with: 0 })) } }, RangeError],
    [{ ...BASE_INPUT, dots: { ...BASE_INPUT.dots, without: LIMITS.dots + 1 } }, RangeError],
    [{ ...BASE_INPUT, dots: { ...BASE_INPUT.dots, with: 2.5 } }, RangeError],
  ];
  for (const [input, error] of bad) assert.throws(() => normalizeInput(input), error, JSON.stringify(input)?.slice(0, 80));
  const m = normalizeInput(STRESS_INPUTS.minimal);
  assert.equal(m.split, null);
  assert.equal(m.dots, null);
  assert.equal(m.states.with.announce, 'With.');
  assert.equal(m.labels.deltaSuffix, 'vs without');
});

test('number, unit and delta formatting', () => {
  assert.equal(formatNumber(91, 0), '91');
  assert.equal(formatNumber(12650, 0), '12,650');
  assert.equal(formatNumber(-0.04, 1), '0.0');
  assert.equal(formatNumber(Number.NaN, 0), '–');
  assert.equal(withUnit('91', '%'), '91%');
  assert.equal(withUnit('0.5', 'days'), '0.5 days');
  const [sameDay, quote] = normalizeInput(BASE_INPUT).metrics;
  assert.equal(formatDelta(sameDay), '+53 pts vs without');
  assert.equal(formatDelta(quote), '−2.0 days vs without');
  const long = normalizeInput(STRESS_INPUTS.longLabels).metrics;
  assert.equal(formatDelta(long[2]), '+10,810 per month vs without');
  assert.equal(formatDelta(long[3]), 'No change vs without');
});

test('split bar geometry follows the values and keeps a gap between parts', () => {
  const m = normalizeInput(BASE_INPUT);
  assert.equal(m.split.scale, 37.5);
  const withGeo = splitGeometry(valuesFor(m, 'with').split, m.split.scale);
  assert.deepEqual(withGeo.segments.map((s) => Math.round(s.width)), [120, 880]);
  assert.deepEqual(withGeo.gaps.map(Math.round), [120]);
  const withoutGeo = splitGeometry(valuesFor(m, 'without').split, m.split.scale);
  assert.equal(Math.round(withoutGeo.segments[0].width), 333);
  const long = normalizeInput(STRESS_INPUTS.longLabels);
  assert.equal(splitGeometry(valuesFor(long, 'with').split, long.split.scale).gaps.length, 2);
  const html = renderWithWithoutToggle(BASE_INPUT, { idPrefix: 'g' });
  assert.match(html, /<rect class="wwt-seg" data-slot="1" x="0.00" y="0" width="120.00" height="28"\/>/);
  assert.match(html, /<line class="wwt-gap" x1="120.00" x2="120.00" y1="0" y2="28" vector-effect="non-scaling-stroke"\/>/);
  assert.equal(figureLabels(m, 'without').split, 'Where a 37.5-hour week goes, per person: Routine admin 12.5 h, Client work 25.0 h');
});

test('dot chart: open dots per state and staggered delays in the right order', () => {
  const html = renderWithWithoutToggle(BASE_INPUT, { idPrefix: 'd', state: 'without' });
  assert.equal(count(html, /class="wwt-dot" data-open="true"/g), 14 + 1); // 14 dots + the key swatch
  const delays = dotDelays(14, 3, 14, 28);
  assert.deepEqual(delays.slice(0, 3), [0, 0, 0]);
  assert.equal(delays[13], 0); // closing starts with the last open dot
  assert.equal(delays[3], 10 * 28);
  const opening = dotDelays(3, 14, 14, 28);
  assert.equal(opening[3], 0);
  assert.equal(opening[13], 10 * 28);
  assert.deepEqual(dotDelays(5, 5, 8), new Array(8).fill(0));
});

test('wash circle starts at the chosen option and covers the whole panel', () => {
  const g = washGeometry({ left: 0, top: 100, width: 400, height: 300 }, { left: 200, top: 40, width: 100, height: 40 });
  assert.equal(g.x, 250);
  assert.equal(g.y, -40);
  assert.equal(g.r, Math.ceil(Math.hypot(250, 340)) + 2);
});

test('keyboard additions and state helpers', () => {
  assert.equal(nextStateForKey('Enter', 'with'), 'without');
  assert.equal(nextStateForKey('Enter', 'without'), 'with');
  assert.equal(nextStateForKey('Home', 'with'), 'without');
  assert.equal(nextStateForKey('End', 'without'), 'with');
  assert.equal(nextStateForKey('ArrowLeft', 'with'), null); // native radio behaviour
  assert.equal(nextStateForKey(' ', 'with'), null);
  assert.equal(otherState('with'), 'without');
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  const m = normalizeInput(BASE_INPUT);
  const mid = lerpValues(valuesFor(m, 'without'), valuesFor(m, 'with'), 0.5);
  assert.deepEqual(mid.metrics, [64.5, 1.5]);
  assert.equal(mid.dots, 8.5);
});

test('every fixture renders in both states and both modes', () => {
  for (const [name, input] of Object.entries({ base: BASE_INPUT, ...STRESS_INPUTS })) {
    for (const state of STATES) {
      for (const interactive of [false, true]) {
        const html = renderWithWithoutToggle(input, { idPrefix: `f-${name}`, state, interactive });
        assert.match(html, new RegExp(`data-state="${state}"`), name);
        assert.equal(count(html, /data-for="(with|without)"(?! aria-hidden)/g) > 0, true);
      }
    }
  }
});

test('demo.html ships the current static snapshot (works without JavaScript)', () => {
  const demo = read('demo.html').replace(/\r\n/g, '\n'); // checkouts may use CRLF
  assert.equal(withSnapshot(demo), demo, 'run: node components/concepts/with-without-toggle/build-static.mjs');
  assert.match(demo, /<script type="module" src="\.\/demo\.mjs"><\/script>/);
  assert.doesNotMatch(demo, /(src|href)="https?:/, 'the demo loads nothing from the network');
});

test('CSS is scoped, has motion and forced-colour handling and no external resources', () => {
  const css = read('with-without-toggle.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /@import|@font-face|url\(|!important/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@media \(forced-colors: active\)/);
  assert.match(css, /container: wwt \/ inline-size/);
  const selectors = [];
  for (const match of css.matchAll(/([^{}]+)\{/g)) {
    const head = match[1].trim();
    if (head.startsWith('@')) continue;
    selectors.push(...head.split(',').map((s) => s.trim()).filter(Boolean));
  }
  assert.ok(selectors.length > 40);
  for (const selector of selectors) assert.match(selector, /^\.wwt($|[.[:\s])/, `unscoped selector: ${selector}`);
});

test('labels must be an object (WWT-1); null options are no options', () => {
  for (const labels of ['With', 5, true, ['With']]) assert.throws(() => normalizeInput({ ...BASE_INPUT, labels }), { name: 'TypeError', message: 'labels must be an object' });
  assert.deepEqual(normalizeInput({ ...BASE_INPUT, labels: null }).labels, normalizeInput({ ...BASE_INPUT, labels: {} }).labels);
  const stable = (html) => html.replace(/wwt-\d+/g, 'wwt-n');
  assert.equal(stable(renderWithWithoutToggle(BASE_INPUT, null)), stable(renderWithWithoutToggle(BASE_INPUT)));
});

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('colour tokens meet WCAG contrast (text 4.5:1, marks and focus 3:1)', () => {
  const css = read('with-without-toggle.css');
  const token = (name) => { const m = css.match(new RegExp(`--wwt-${name}: (#[0-9a-f]{6});`)); assert.ok(m, name); return m[1]; };
  for (const text of ['ink', 'ink-2', 'ink-3']) {
    for (const surface of ['panel-without', 'panel-with', 'glow', 'card']) {
      assert.ok(contrast(token(text), token(surface)) >= 4.5, `${text} on ${surface}: ${contrast(token(text), token(surface)).toFixed(2)}`);
    }
  }
  for (const thumb of ['thumb-without', 'thumb-with']) assert.ok(contrast(token('on-thumb'), token(thumb)) >= 4.5, thumb);
  for (const mark of ['series-1', 'series-2', 'series-3', 'dot', 'dot-closed', 'focus']) assert.ok(contrast(token(mark), token('card')) >= 3, mark);
  assert.ok(contrast(token('focus'), token('panel-without')) >= 3);
});

test('module makes no network requests and has no dependencies', () => {
  const src = read('with-without-toggle.mjs');
  assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|import\s*\(/);
  assert.doesNotMatch(src, /^import /m);
  assert.equal((src.match(/https:\/\//g) ?? []).length, 1, 'only the recorded reference URL');
  assert.doesNotMatch(src, /\.innerHTML\s*=\s*(?!\s|renderWithWithoutToggle\()/, 'innerHTML only receives escaped renderer output');
});
