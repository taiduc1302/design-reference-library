import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeKpiRowModel, renderPeachesKpiRow, formatFixed, formatPercent, divide, escapeHtml, safeImageUrl, SOURCE, METRICS,
} from '../fidelity/peaches-kpi-row/peaches-kpi-row.mjs';
import { BASE_INPUT, STRESS_INPUTS } from '../fidelity/peaches-kpi-row/fixtures.mjs';

test('source pin and reference size are recorded', () => {
  assert.equal(SOURCE.commit, '0692068e53acf75550c0290824f0fc0aa6090a8a');
  assert.deepEqual({ ...SOURCE.referenceSize }, { width: 982, height: 210 });
  assert.deepEqual([...METRICS], ['Production', 'Export Value', 'Import Value', 'Trade Balance']);
});

test('DAX-style number formats round half away from zero', () => {
  assert.equal(formatFixed(27.85, '0.0'), '27.9');
  assert.equal(formatFixed(-0.25, '0.0'), '-0.3');
  assert.equal(formatFixed(2.6, '0.#'), '2.6');
  assert.equal(formatFixed(3, '0.#'), '3'); // DAX prints "3."; documented deviation D7
  assert.equal(formatFixed(445.4, '#,##0'), '445');
  assert.equal(formatFixed(1234.5, '#,##0'), '1,235');
  assert.equal(formatFixed(0.04, '0.#'), '0');
  assert.equal(formatPercent(0.0655, 1), '6.6%');
  assert.equal(formatPercent(0.0699, 0), '7%');
  assert.equal(formatFixed(Number.NaN, '0.0'), '–');
  assert.equal(divide(1, 0), 0);
});

test('baseline model matches hand-computed source formulas', () => {
  const m = computeKpiRowModel(BASE_INPUT);
  assert.equal(m._ProdFmt, '26.5M');
  assert.equal(m._PDF, '+2.2%');
  assert.equal(m._PrevPY, '2023');
  assert.equal(m._TopVF, '16.9M');
  assert.equal(m._TopSh, '64%');
  assert.equal(m._ExpFmt, '$2.6B');
  assert.equal(m._EDF, '+6.5%');
  assert.equal(m._TE1F, '$1.0B');
  assert.equal(m._TE1S, '38.6%');
  assert.equal(m._ImpFmt, '$2.9B');
  assert.equal(m._IDF, '+7.8%');
  assert.equal(m._TI1F, '$431M');
  assert.equal(m._TI1S, '14.8%');
  assert.equal(m._BalFmt, '-$0.3B');
  assert.equal(m._IsDef, true);
  assert.equal(m._BDF, '-22.7%');
  assert.equal(m._Vol, '3.8M tons');
  assert.equal(m._Rat, '7%');
});

test('surplus and decline flip colours and copy like the source IF() branches', () => {
  const m = computeKpiRowModel(STRESS_INPUTS.surplusAndDecline);
  assert.equal(m._IsDef, false);
  assert.equal(m._BalFmt, '$1.1B');
  assert.ok(m._EDF.startsWith('-'));
  const html = renderPeachesKpiRow(STRESS_INPUTS.surplusAndDecline, { idPrefix: 't' });
  assert.match(html, /data-tone="positive-balance">\$1\.1B/);
  assert.match(html, /trade runs a surplus of \$1\.1B/);
  assert.match(html, /data-tone="down">-5\.5%/);
  assert.match(html, /22 17 13\.5 8\.5 8\.5 13\.5 2 7/); // source "trending down" polyline
});

test('active metric marks exactly one card and is validated', () => {
  for (const metric of METRICS.slice(1)) {
    const html = renderPeachesKpiRow({ ...BASE_INPUT, activeMetric: metric }, { idPrefix: 't' });
    assert.equal((html.match(/aria-current="true"/g) ?? []).length, 1);
    assert.match(html, new RegExp(`data-metric="${metric}" data-active="true"`));
  }
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, activeMetric: 'Margin' }), RangeError);
});

test('markup keeps the source structure, copy and icons', () => {
  const html = renderPeachesKpiRow(BASE_INPUT, { idPrefix: 't' });
  const order = ['wop-hero', 'EXPORT VALUE', 'IMPORT VALUE', 'TRADE BALANCE'].map((s) => html.indexOf(s));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(html, /GLOBAL PRODUCTION <span class="wop-hero-unit">· TONNES<\/span>/);
  assert.match(html, /#1 Calvera · 16\.9M t · 64% share/);
  assert.match(html, /74 countries · SYNTH 2024/);
  assert.match(html, /WHY THIS MATTERS/);
  assert.match(html, /Global peach production reached 26\.5M tonnes in 2024, driven primarily by Calvera\./);
  assert.match(html, /Veloria leads global peach exports at \$1\.0B\. Growth of 6\.5% reflects rising demand\./);
  assert.match(html, /wop-btm-line--offset16/);
  assert.equal((html.match(/wop-btm-line--offset17/g) ?? []).length, 2);
  assert.equal((html.match(/aria-hidden="true" focusable="false"/g) ?? []).length, 9);
});

test('all caller text is escaped and unsafe URLs are dropped', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const html = renderPeachesKpiRow({
    ...BASE_INPUT,
    subject: evil,
    sourceLabel: '"><script>alert(1)</script>',
    heroImageUrl: 'javascript:alert(1)',
    production: { ...BASE_INPUT.production, leader: { name: evil, tonnes: 1 } },
    exports: { ...BASE_INPUT.exports, leader: { name: "O'Brien & <Co>", usd: 1, flagUrl: 'http://insecure.example/flag.png' } },
  }, { idPrefix: 't' });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('http://insecure'));
  assert.match(html, /O&#39;Brien &amp; &lt;Co&gt; Leads/);
  assert.equal(escapeHtml(`"'<>&`), '&quot;&#39;&lt;&gt;&amp;');
  assert.equal(safeImageUrl('data:text/html,<b>x</b>'), null);
  assert.equal(safeImageUrl('https://example.org/a.png'), 'https://example.org/a.png');
  assert.equal(safeImageUrl('./art.svg'), './art.svg');
});

test('missing media renders without empty image tags', () => {
  const html = renderPeachesKpiRow(STRESS_INPUTS.noMedia, { idPrefix: 't' });
  assert.ok(!html.includes('wop-hero-bg'));
  assert.ok(!html.includes('wop-flag'));
});

test('invalid input fails loudly instead of rendering placeholders', () => {
  assert.throws(() => computeKpiRowModel(null), TypeError);
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, production: { ...BASE_INPUT.production, tonnes: '26M' } }), /production\.tonnes/);
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, exports: { ...BASE_INPUT.exports, leader: { name: '', usd: 1 } } }), /exports\.leader\.name/);
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, sourceLabel: undefined }), /sourceLabel/);
});

test('amounts, counts and years outside their range are refused (KPI-6)', () => {
  const set = (path, value) => {
    const copy = structuredClone(BASE_INPUT);
    const keys = path.split('.');
    keys.slice(0, -1).reduce((o, k) => o[k], copy)[keys.at(-1)] = value;
    return copy;
  };
  for (const path of ['production.tonnes', 'production.previousTonnes', 'production.leader.tonnes', 'exports.usd', 'exports.previousUsd', 'exports.leader.usd',
    'imports.usd', 'imports.previousUsd', 'imports.leader.usd', 'tradeVolume.exportTonnes', 'tradeVolume.importTonnes', 'production.producingCountries']) {
    assert.throws(() => computeKpiRowModel(set(path, -1)), { name: 'RangeError', message: `${path} must not be negative` }, path);
    assert.doesNotThrow(() => computeKpiRowModel(set(path, 0)), path);
  }
  assert.throws(() => computeKpiRowModel(set('production.producingCountries', 8.5)), { name: 'TypeError', message: 'production.producingCountries must be a whole number' });
  for (const path of ['productionYear', 'tradeYear']) {
    assert.throws(() => computeKpiRowModel(set(path, 2024.5)), { name: 'TypeError', message: `${path} must be an integer year` });
    assert.throws(() => computeKpiRowModel(set(path, 0)), { name: 'RangeError', message: `${path} must be 1 or later` });
    assert.throws(() => computeKpiRowModel(set(path, -2024)), { name: 'RangeError', message: `${path} must be 1 or later` });
    assert.throws(() => computeKpiRowModel(set(path, '2024')), { name: 'TypeError', message: `${path} must be a finite number` });
  }
  // The author's figures and the stress fixtures are inside every range.
  for (const input of [BASE_INPUT, ...Object.values(STRESS_INPUTS)]) assert.doesNotThrow(() => computeKpiRowModel(input));
});

test('a second tap closes the explanation although the touch screen leaves :hover and focus on the tile (TCH-1)', async () => {
  const { toggleExplanation } = await import('../fidelity/peaches-kpi-row/peaches-kpi-row.mjs');
  assert.equal(typeof toggleExplanation, 'function');
  const tile = () => ({
    attrs: {}, getAttribute(n) { return this.attrs[n] ?? null; }, hasAttribute(n) { return n in this.attrs; },
    setAttribute(n, v) { this.attrs[n] = v; }, removeAttribute(n) { delete this.attrs[n]; },
  });
  const [a, b] = [tile(), tile()];
  const open = () => [a, b].filter((x) => x.attrs['data-explain'] || x.attrs['data-dismissed']);
  assert.equal(toggleExplanation(open(), a), true); // first tap
  assert.deepEqual(a.attrs, { 'data-explain': 'true' });
  assert.equal(toggleExplanation(open(), a), false); // second tap: closed, and :hover / :focus are switched off for this tile
  assert.deepEqual(a.attrs, { 'data-dismissed': 'true' });
  assert.equal(toggleExplanation(open(), a), true); // third tap opens it again
  assert.deepEqual(a.attrs, { 'data-explain': 'true' });
  toggleExplanation(open(), a);
  assert.equal(toggleExplanation(open(), b), true); // another tile: the first one is clean again
  assert.deepEqual([a.attrs, b.attrs], [{}, { 'data-explain': 'true' }]);
  // The City pages use the same function with their own attribute.
  const c = tile();
  toggleExplanation([c], c, 'data-open'); toggleExplanation([c], c, 'data-open');
  assert.deepEqual(c.attrs, { 'data-dismissed': 'true' });

  // Every stylesheet that reveals on :hover or :focus has the rule that data-dismissed switches them off.
  const { readFile } = await import('node:fs/promises');
  const css = async (path) => (await readFile(new URL(`../fidelity/${path}`, import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const kpi = await css('peaches-kpi-row/peaches-kpi-row.css');
  assert.match(kpi, /\.wop-kpi \.wop-card\[data-dismissed\] \.wop-ov,\s*\.wop-kpi \.wop-hero\[data-dismissed\] \.wop-hov \{ opacity: 0; pointer-events: none; \}/);
  assert.ok(kpi.indexOf('[data-dismissed]') > kpi.indexOf('.wop-hero[data-explain="true"] .wop-hov'), 'the rule must come after the reveal rules (same specificity)');
  const tower = await css('peaches-trade-tower/peaches-trade-tower.css');
  assert.match(tower, /\.wtt \.wtt-row\[data-dismissed\] \.wtt-tip \{ opacity: 0; pointer-events: none; \}/);
  assert.ok(tower.indexOf('[data-dismissed]') > tower.indexOf('.wtt-row[data-explain="true"] .wtt-tip'));
  const page = await css('peaches-dashboard/peaches-dashboard.css');
  for (const [tileSel, panel] of [['.wti-root', '.wti-over'], ['.wmh-card', '.wmh-ov'], ['.wk-card', '.wk-ov'], ['.wf-mini', '.wf-over'], ['.wv-wrap', '.wv-over']]) {
    assert.ok(page.includes(`.wopd ${tileSel}[data-dismissed] ${panel}`), `${tileSel}: no data-dismissed rule`);
    assert.ok(page.lastIndexOf(`.wopd ${tileSel}[data-dismissed] ${panel}`) > page.lastIndexOf(`[data-explain='true'] ${panel}`), `${tileSel}: rule before its reveal rule`);
  }
  const city = await css('city-dashboard/city-dashboard.css');
  assert.match(city, /\.cty-card\[data-dismissed\] \.cty-flip:hover \.cty-flip__face[^{]*\{ transform: none; \}/);
  const report = await css('city-dashboard/city-report.css');
  assert.ok(report.includes('.cty-disclose[data-dismissed] .cty-ov:hover .cty-ov__tip') && report.includes('.cty-disclose[data-dismissed]:focus-visible .cty-ov__content'));
});

test('zero previous values follow DIVIDE(...,0) and show 0 change', () => {
  const m = computeKpiRowModel({ ...BASE_INPUT, exports: { ...BASE_INPUT.exports, previousUsd: 0 } });
  assert.equal(m._EDF, '+0.0%');
});

test('unique ids per instance keep aria references valid', () => {
  const a = renderPeachesKpiRow(BASE_INPUT);
  const b = renderPeachesKpiRow(BASE_INPUT);
  const id = (html) => html.match(/aria-labelledby="([^"]+)-hero-label"/)[1];
  assert.notEqual(id(a), id(b));
  for (const ref of a.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) {
    assert.ok(a.includes(`id="${ref[1]}"`), `missing target for ${ref[1]}`);
  }
});

// ---- 2026-12-25: image paths, label and alias values, null options (KPI-3, KPI-4, KPI-5)

test('safeImageUrl: a path that a browser would read as another host is dropped', () => {
  // A browser reads "\" as "/" and drops tabs and line breaks inside a URL, so each of these is //evil.example/x.png.
  for (const url of ['/\\evil.example/x.png', '/\\\\evil.example/x.png', './\\evil.example/x.png', '\\\\evil.example\\x.png',
    '/\t/evil.example/x.png', '/\n/evil.example/x.png', 'https://good.example\\@evil.example/x.png', 'img\\..\\x.png']) {
    assert.equal(safeImageUrl(url), null, JSON.stringify(url));
  }
  assert.equal(new URL('/\\evil.example/x.png', 'https://site.example/page').host, 'evil.example', 'the reason for the rule');
});

test('safeImageUrl: a bare relative path is a relative path (KPI-3), and everyday URLs still pass', () => {
  for (const url of ['img/flag.png', 'flag.png', 'assets/flags/tidewater-union.svg', './img/flag.png', '../img/flag.png', '/img/flag.png',
    '/x.png?a=b#c', 'https://example.org/a.png', 'data:image/png;base64,AAAA', 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E']) {
    assert.equal(safeImageUrl(url), url, url);
  }
  assert.equal(safeImageUrl('  img/flag.png  '), 'img/flag.png');
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'vbscript:x', 'http://example.org/a.png', '//host/x.png', 'data:text/html,x',
    'img/a:b.png', ':x', '', null, undefined, 42, {}]) {
    assert.equal(safeImageUrl(url), null, JSON.stringify(url));
  }
});

test('a leader named like a member of Object.prototype keeps its name', () => {
  for (const name of ['constructor', 'toString', '__proto__']) {
    const html = renderPeachesKpiRow({ ...BASE_INPUT, exports: { ...BASE_INPUT.exports, leader: { ...BASE_INPUT.exports.leader, name } } }, { idPrefix: 'p' });
    assert.ok(html.includes(name));
    assert.doesNotMatch(html, /native code|\[object/);
  }
});

test('labels and aliases: a wrong value is refused with its path, a missing one takes the default (KPI-4)', () => {
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, labels: { hero: 7 } }), { name: 'TypeError', message: /labels\.hero must be a string/ });
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, labels: { volume: { a: 1 } } }), /labels\.volume must be a string/);
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, labels: 'x' }), /labels must be an object/);
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, aliases: { [BASE_INPUT.exports.leader.name]: { a: 1 } } }), /aliases\[.+\] must be a string/);
  assert.throws(() => computeKpiRowModel({ ...BASE_INPUT, aliases: [] }), /aliases must be an object/);
  const html = renderPeachesKpiRow({ ...BASE_INPUT, labels: { hero: null, heroUnit: undefined, exports: 'SHIPPED' } }, { idPrefix: 'k4' });
  assert.ok(!/\bnull\b|undefined|\[object Object\]/.test(html), 'no "null", "undefined" or "[object Object]" in the markup');
  assert.ok(html.includes('GLOBAL PRODUCTION') && html.includes('TONNES') && html.includes('SHIPPED'));
  // An empty string is a caller's choice (no text), not a missing value.
  assert.ok(!renderPeachesKpiRow({ ...BASE_INPUT, labels: { volume: '' } }, { idPrefix: 'k4b' }).includes('>VOLUME<'));
  assert.equal(renderPeachesKpiRow({ ...BASE_INPUT, labels: {}, aliases: {} }, { idPrefix: 'same' }), renderPeachesKpiRow(BASE_INPUT, { idPrefix: 'same' }));
});

test('options: null and undefined mean no options (KPI-5)', () => {
  const strip = (html) => html.replace(/wop-kpi-\d+/g, 'wop-kpi-N');
  assert.equal(strip(renderPeachesKpiRow(BASE_INPUT, null)), strip(renderPeachesKpiRow(BASE_INPUT)));
  assert.equal(strip(renderPeachesKpiRow(BASE_INPUT, undefined)), strip(renderPeachesKpiRow(BASE_INPUT, {})));
  assert.throws(() => renderPeachesKpiRow(BASE_INPUT, { idPrefix: 'a b' }), TypeError);
});

// ------------------------------------------------------------------ FMT-1: rounding of large numbers
import * as KPI from '../fidelity/peaches-kpi-row/peaches-kpi-row.mjs';

test('rounding: more than a million values from 0 to ten million are rounded exactly as before (FMT-1)', () => {
  // The arithmetic all ports were compared with their sources on, copied from the version before the repair.
  const before = (value, decimals) => {
    const factor = 10 ** decimals;
    const scaled = Math.abs(value) * factor;
    const rounded = Math.round(scaled + 1e-9 * Math.max(1, scaled)) / factor;
    return Math.sign(value) * rounded;
  };
  let seed = 20261225;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let compared = 0;
  const differ = [];
  const same = (value, decimals) => {
    compared += 1;
    if (!Object.is(KPI.roundHalfAway(value, decimals), before(value, decimals))) differ.push(`${value} to ${decimals}`);
  };
  for (const decimals of [0, 1, 2, 3]) {
    const half = 5 / 10 ** (decimals + 1);
    for (let k = 0; k < 60000; k += 1) same(Number((k / 10 ** decimals + half).toFixed(decimals + 1)), decimals); // every half from 0 up
    for (const top of [100, 1e4, 1e6, 1e7]) {
      for (let k = 0; k < 30000; k += 1) {
        const value = random() * top;
        same(value, decimals); // any double
        same(Number(value.toFixed(decimals + 1)), decimals); // one digit more than is printed
        same(-Number((Math.floor(value * 10 ** decimals) / 10 ** decimals + half).toFixed(decimals + 1)), decimals); // a half, negative
      }
    }
    same(0, decimals);
    same(1e7, decimals);
  }
  assert.ok(compared > 1.5e6, `${compared} values compared`);
  assert.deepEqual(differ.slice(0, 5), [], `${differ.length} of ${compared} values differ`);
});

test('rounding: above ten million the decimal digits decide, and no exponent is printed (FMT-1, CPI-2)', () => {
  assert.equal(KPI.formatFixed(123456789, '0.0'), '123456789.0'); // was 123456789.1
  assert.equal(KPI.formatFixed(12345678.25, '0.0'), '12345678.3');
  assert.equal(KPI.formatFixed(12345678.35, '0.0'), '12345678.4');
  assert.equal(KPI.formatFixed(-987654321.449, '0.#'), '-987654321.4');
  assert.equal(KPI.formatFixed(600000000.004, '0.##'), '600000000');
  assert.equal(KPI.formatFixed(9876543210, '#,##0'), '9,876,543,210');
  assert.equal(KPI.formatFixed(2 ** 53, '0'), '9007199254740992');
  assert.deepEqual(['0', '0.0', '0.#', '0.##', '#,##0'].map((p) => KPI.formatFixed(1e21, p)),
    ['1000000000000000000000', '1000000000000000000000.0', '1000000000000000000000', '1000000000000000000000', '1,000,000,000,000,000,000,000']);
  // Against integer arithmetic on the printed digits.
  const digits = (value, decimals) => {
    const [whole, fraction = ''] = String(value).split('.');
    const kept = BigInt(whole + fraction.padEnd(decimals, '0').slice(0, decimals)) + ((fraction[decimals] ?? '0') >= '5' ? 1n : 0n);
    return Number(kept) / 10 ** decimals;
  };
  let seed = 7;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 40000; i += 1) {
    const value = Number((1e7 + random() * 10 ** (8 + (i % 5))).toFixed(i % 4));
    const decimals = i % 3;
    assert.equal(KPI.roundHalfAway(value, decimals), digits(value, decimals), `${value} to ${decimals} decimals`);
  }
});

test('rounding: a scaled number above 2 ** 53 keeps its digits (FMT-1)', () => {
  assert.equal(KPI.formatFixed(8476029729936272, '0.##'), '8476029729936272');
  assert.equal(KPI.formatFixed(95381923979148.27, '0.##'), '95381923979148.27');
  assert.equal(KPI.formatFixed(915593250398524.1, '0.0'), '915593250398524.1');
  assert.equal(KPI.roundHalfAway(1000000000000000.5, 6), 1000000000000000.5);
  assert.equal(KPI.roundHalfAway(-95381923979148.25, 1), -95381923979148.3);
  // A number that already has the printed decimals prints as it is, up to 1e15.
  let seed = 11;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 30000; i += 1) {
    const decimals = 1 + (i % 2);
    const text = String(Number(((1 + 8 * random()) * 10 ** (12 + (i % 3))).toFixed(decimals)));
    const kept = (text.split('.')[1] ?? '').length;
    if (kept <= decimals) assert.equal(KPI.formatFixed(Number(text), decimals === 1 ? '0.#' : '0.##'), text);
  }
});
