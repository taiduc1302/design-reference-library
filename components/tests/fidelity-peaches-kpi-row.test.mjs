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
