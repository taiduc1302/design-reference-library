import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SOURCE as TUT_SOURCE, TUTORIAL_GUIDES, GUIDE_KEYS, GUIDE_ICONS, BUTTON_ART, CARD_PALETTE, PANEL_WIDTH,
  computeTutorialModel, renderTutorialGuide, renderHowToReadButton, mountTutorialGuide,
} from '../fidelity/peaches-tutorial/peaches-tutorial.mjs';
import { TUTORIAL_STATES } from '../fidelity/peaches-tutorial/fixtures.mjs';

const css = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ids = (html) => {
  for (const ref of html.matchAll(/aria-(?:labelledby|describedby|controls)="([^"]+)"/g)) {
    for (const id of ref[1].split(' ')) assert.ok(html.includes(`id="${id}"`), `missing id ${id}`);
  }
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ================================================================ peaches-tutorial
test('tutorial: source pin, four measures in page order', () => {
  assert.equal(TUT_SOURCE.commit, '0692068e53acf75550c0290824f0fc0aa6090a8a');
  assert.equal(TUT_SOURCE.license, 'MIT');
  assert.deepEqual([...GUIDE_KEYS], ['overview', 'production', 'trade', 'tabular']);
  assert.deepEqual(GUIDE_KEYS.map((k) => TUTORIAL_GUIDES[k].path), TUT_SOURCE.paths.slice(0, 4));
  assert.deepEqual(GUIDE_KEYS.map((k) => TUTORIAL_GUIDES[k].variant), ['panel', 'panel', 'panel', 'card']);
});

test('tutorial: guide content matches the measures (titles, counts, note, verbatim apostrophes)', () => {
  assert.deepEqual(GUIDE_KEYS.map((k) => TUTORIAL_GUIDES[k].title), ['Overview Guide', 'Production Guide', 'Trade Guide', 'Tabular View Guide']);
  assert.deepEqual(['overview', 'production', 'trade'].map((k) => TUTORIAL_GUIDES[k].items.length), [7, 7, 5]);
  assert.equal(TUTORIAL_GUIDES.trade.note, 'Use the Trade Flow slicer (Export / Import) to filter all visuals.');
  assert.ok(TUTORIAL_GUIDES.trade.items[1].description.includes("region''s"), 'DAX does not escape single quotes: kept verbatim (SOURCE.md N3)');
  assert.equal(TUTORIAL_GUIDES.tabular.sections.length, 5);
  assert.equal(TUTORIAL_GUIDES.tabular.sections[3].items.length, 6);
  assert.equal(CARD_PALETTE._Accent, '#C96A3A');
});

test('tutorial: close-icon boxes derive from the report geometry and match the stylesheet', () => {
  const sheet = css('../fidelity/peaches-tutorial/peaches-tutorial.css');
  for (const key of GUIDE_KEYS) {
    const m = computeTutorialModel(key);
    const { visual: v, close: c } = TUTORIAL_GUIDES[key].report;
    if (m.variant === 'panel') {
      assert.equal(m.close.left, Math.round(((c.x - v.x) - (v.width - PANEL_WIDTH)) * 100) / 100);
      const right = Math.round((v.width - (c.x - v.x) - c.width) * 100) / 100;
      assert.ok(sheet.includes(`.wpt[data-guide="${key}"] .wpt-close { right: ${right}px; top: ${m.close.top}px;`), `${key} close position in CSS`);
    } else {
      assert.ok(sheet.includes(`.wpt[data-guide="${key}"] .wpt-close { left: ${m.close.left}px; top: ${m.close.top}px;`), `${key} close position in CSS`);
    }
  }
  assert.deepEqual(computeTutorialModel('overview').close, { left: 243.87, top: 64.52, width: 22, height: 21 });
  assert.deepEqual(computeTutorialModel('tabular').close, { left: 228.82, top: 53.33, width: 21.11, height: 21.11 });
});

test('tutorial: panel markup — dialog semantics, every item, note after the list, hidden until opened', () => {
  for (const key of ['overview', 'production', 'trade']) {
    const html = renderTutorialGuide(key, { idPrefix: `t-${key}` });
    ids(html);
    assert.match(html, /^<div class="wpt" id="t-\w+" data-variant="panel" data-guide="\w+" hidden>/);
    assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="t-\w+-title" aria-describedby="t-\w+-sub"/);
    for (const it of TUTORIAL_GUIDES[key].items) {
      assert.ok(html.includes(esc(it.title)) && html.includes(esc(it.description)) && html.includes(esc(it.tip)), `${key}: ${it.title}`);
    }
    assert.equal((html.match(/class="wpt-item"/g) ?? []).length, TUTORIAL_GUIDES[key].items.length);
    assert.equal(html.includes('</ol><p class="wpt-note">'), key === 'trade');
  }
  assert.ok(!renderTutorialGuide('overview', { open: true }).includes(' hidden>'));
});

test('tutorial: card markup — sections, dividers, tones, rich text, tip', () => {
  const html = renderTutorialGuide('tabular', { idPrefix: 'c' });
  ids(html);
  assert.equal((html.match(/class="wpt-section"/g) ?? []).length, 5);
  assert.equal((html.match(/class="wpt-divider"/g) ?? []).length, 5); // between sections and before the tip, as in the measure
  assert.ok(html.includes('<span class="wpt-pill" data-tone="accent">Continent</span> groups by 5 world regions. '));
  assert.ok(html.includes('<span class="wpt-em" data-tone="accent" data-weight="600">terracotta ▼</span>'));
  assert.ok(html.includes('<b>Pro tip:</b> Sort by <b>Import $</b> + <b>Top 5</b>'));
  assert.ok(html.includes('Dropped &gt;10% YoY or large deficit'));
  assert.deepEqual([...html.matchAll(/class="wpt-mark" data-tone="(\w+)"/g)].map((m) => m[1]).join(','), 'warm,accentStrong,warm,warm,accentSoft,accentSoft,accentSoft,accentSoft,green,accentSoft');
});

test('tutorial: icons come from the source registry only; svgs are decorative', () => {
  const html = renderTutorialGuide('production');
  assert.equal((html.match(/<svg /g) ?? []).length, 8);
  assert.equal((html.match(/aria-hidden="true" focusable="false"/g) ?? []).length, 8);
  assert.ok(html.includes(GUIDE_ICONS.podium.body));
  assert.throws(() => computeTutorialModel({ variant: 'panel', title: 'X', items: [{ icon: '<script>', title: 'a', description: 'b' }] }), RangeError);
});

test('tutorial: custom guides are validated and escaped', () => {
  const evil = '<img src=x onerror=alert(1)>"\'&';
  const html = renderTutorialGuide({ variant: 'panel', title: evil, items: [{ icon: 'pin', title: evil, description: evil, tip: evil }], note: evil });
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes(esc(evil)));
  assert.ok(html.includes('data-guide="custom"'));
  const card = renderTutorialGuide({ variant: 'card', title: evil, sections: [{ icon: 'grid', title: evil, items: [{ description: [evil, { pill: evil, tone: 'ink' }, { strong: evil }] }] }], tip: { text: evil } });
  assert.ok(!card.includes('<img src=x'));
  assert.throws(() => computeTutorialModel('page5'), RangeError);
  assert.throws(() => computeTutorialModel({ variant: 'modal', title: 'x', items: [] }), RangeError);
  assert.throws(() => computeTutorialModel({ variant: 'panel', title: 'x', items: [] }), TypeError);
  assert.throws(() => computeTutorialModel({ variant: 'card', title: 'x', sections: [{ title: 'y', items: [{ description: [{ pill: 'p', tone: 'neon' }] }] }] }), RangeError);
  assert.throws(() => computeTutorialModel({ variant: 'panel', title: ' ', items: [{ title: 'a', description: 'b' }] }), TypeError);
  for (const state of Object.values(TUTORIAL_STATES)) assert.doesNotThrow(() => renderTutorialGuide(state));
});

test('tutorial: how-to-read trigger is a disclosure button with the theme art', () => {
  const html = renderHowToReadButton({ id: 'b', controls: 'g-dialog' });
  assert.match(html, /^<button type="button" class="wpt-trigger" id="b" aria-haspopup="dialog" aria-expanded="false" aria-controls="g-dialog" aria-label="How to read: Learn how to use this report">/);
  assert.equal((html.match(/<img /g) ?? []).length, 3);
  for (const state of ['default', 'hover', 'press']) assert.ok(html.includes(`src="${BUTTON_ART.trigger[state]}"`));
  assert.ok(BUTTON_ART.close.default.startsWith('data:image/svg+xml;charset=utf-8,%3Csvg'));
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(decodeURIComponent(Object.values(BUTTON_ART.trigger).join(''))));
});

test('tutorial: null options are no options (WPT-1); accessible names fall back or throw (WPT-2)', () => {
  assert.match(renderTutorialGuide('overview', null), /^<div class="wpt" id="wpt-\d+" data-variant="panel" data-guide="overview" hidden>/);
  assert.equal(renderHowToReadButton(null), renderHowToReadButton());
  const names = (labels) => [...renderTutorialGuide('overview', { idPrefix: 'n', labels }).matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(names({ close: null, contents: undefined }), ['Close guide', 'Guide contents']);
  assert.deepEqual(names({ close: 'Fermer' }), ['Fermer', 'Guide contents']);
  for (const [labels, message] of [
    [{ contents: 5 }, 'labels.contents must be a non-empty string'], [{ close: '' }, 'labels.close must be a non-empty string'],
    ['Fermer', 'labels must be an object'], [['Fermer'], 'labels must be an object'],
  ]) assert.throws(() => names(labels), { name: 'TypeError', message });
  assert.throws(() => renderHowToReadButton({ label: 5 }), { name: 'TypeError', message: 'label must be a non-empty string' });
  // The mount checks the names before it touches the host.
  const host = { append() { throw new Error('touched'); } };
  assert.throws(() => mountTutorialGuide(host, 'overview', { labels: { trigger: 7 } }), { name: 'TypeError', message: 'labels.trigger must be a non-empty string' });
});

test('tutorial: the handle tells whether the guide is open, and open() stays a method (WPT-3)', () => {
  // The smallest host the mount needs; the real behaviour is checked in Chromium by scripts/qa_fidelity_misc_templates.py.
  const layer = { hidden: true, querySelectorAll: () => [], querySelector: () => null, contains: () => false, remove() {} };
  const doc = { defaultView: null, activeElement: null, body: null, addEventListener() {}, removeEventListener() {}, createElement: () => ({ content: { firstElementChild: layer } }) };
  const host = { ownerDocument: doc, children: [], style: {}, append() {}, addEventListener() {}, removeEventListener() {} };
  const guide = mountTutorialGuide(host, 'overview', null);
  assert.equal(guide.isOpen, false);
  assert.equal(typeof guide.open, 'function');
  guide.open();
  assert.deepEqual([guide.isOpen, layer.hidden], [true, false]);
  guide.toggle();
  assert.deepEqual([guide.isOpen, layer.hidden], [false, true]);
  guide.destroy();
});

test('tutorial: mount rejects a missing host', () => {
  assert.throws(() => mountTutorialGuide(null, 'overview'), TypeError);
});

test('tutorial: stylesheet keeps the source declarations and the motion/forced-colour rules', () => {
  const sheet = css('../fidelity/peaches-tutorial/peaches-tutorial.css');
  for (const decl of ['background: rgba(255,255,255,0.55); backdrop-filter: blur(6px)', 'width: min(340px, 100%)', 'box-shadow: -8px 0 30px rgba(0,0,0,0.04)',
    'padding: 32px 24px 20px 28px', 'letter-spacing: 0.25em', 'transition: background 0.25s ease, transform 0.2s ease', 'transform: translateX(4px)',
    'border-bottom: 2px solid #EDEBE8', 'scrollbar-color: #EDEBE8 transparent', 'border-radius: 999px', 'font-size: 11.5px']) {
    assert.ok(sheet.includes(decl), decl);
  }
  assert.match(sheet, /prefers-reduced-motion: reduce[\s\S]*\.wpt \.wpt-item:hover \{ transform: none; \}/);
  assert.match(sheet, /forced-colors: active[\s\S]*CanvasText/);
  assert.ok(!sheet.includes('googleapis'));
});

// ================================================================ city-ranking-cells
import {
  SOURCE as RANK_SOURCE, CELL_COLORS, daxSub, computeGapModel, computeYoyModel, computeSparklineModel,
  gapCellSvg, yoyCellSvg, sparklineCellSvg, renderGapCell, renderSparklineCell, renderGapCellImage, renderYoyCellImage, renderSparklineCellImage,
  gapCellLabel, mountRankingCell,
} from '../fidelity/city-ranking-cells/city-ranking-cells.mjs';
import { RANKING_CITIES, RANKING_ROWS, RANKING_STATES } from '../fidelity/city-ranking-cells/fixtures.mjs';

const byCity = (fn) => Object.fromEntries(RANKING_ROWS.map((r) => { const m = fn(r); return [r.city, `${m.FormattedValue} ${m.state}`]; }));

test('ranking: source pin, three measures, table image size', () => {
  assert.equal(RANK_SOURCE.commit, '87020be37c73b8b5e34c91407919987e55e75780');
  assert.equal(RANK_SOURCE.paths.length, 3);
  assert.deepEqual({ ...RANK_SOURCE.referenceSize }, { width: 77, height: 22 });
  assert.deepEqual(CELL_COLORS.top, { bg: '#E3F2FD', text: '#1565C0' });
});

test('ranking: DAX BLANK subtraction', () => {
  assert.equal(daxSub(null, null), null);
  assert.equal(daxSub(5, null), 5);
  assert.equal(daxSub(null, 5), -5);
  assert.equal(daxSub(7, 2), 5);
});

test('ranking: gap = value - all-cities average; three largest blue, three smallest red', () => {
  assert.equal(computeGapModel(RANKING_ROWS[0]).BenchmarkValue, 472.2 / 8);
  assert.deepEqual(byCity(computeGapModel), {
    Larkhaven: '+3.7 top', Marrowdale: '-2.6 bottom', 'Port Elm-Vale': '+0.6 none', Quillmere: '+9.9 top',
    Sablecross: '-14.9 bottom', Tidewick: '+1.5 none', 'Varrow Heights': '-0.8 bottom', Brindleford: '+2.8 top',
  });
});

test('ranking: YoY = CurrentYear - previous year; TOPN over all cities', () => {
  assert.deepEqual(byCity(computeYoyModel), {
    Larkhaven: '+1.2 top', Marrowdale: '-0.9 bottom', 'Port Elm-Vale': '+1.8 top', Quillmere: '+0.7 none',
    Sablecross: '-1.1 bottom', Tidewick: '+0.1 none', 'Varrow Heights': '-0.9 bottom', Brindleford: '+1.9 top',
  });
  assert.equal(computeYoyModel(RANKING_STATES.negativeZero).FormattedValue, '-0.0');
});

test('ranking: boundary ties, missing years and per-row MAX(Year) follow DAX', () => {
  const tie = Object.keys(RANKING_STATES.tie.cities).filter((city) => computeGapModel({ city, cities: RANKING_STATES.tie.cities }).state === 'top');
  assert.equal(tie.length, 4);
  assert.deepEqual([computeYoyModel(RANKING_STATES.missingPrev).FormattedValue, computeYoyModel(RANKING_STATES.missingPrev).state], ['+59.6', 'top']);
  assert.equal(computeGapModel(RANKING_STATES.stale).CurrentYear, 2023);
  const other = computeGapModel(RANKING_STATES.staleOther);
  assert.equal(other.state, 'none'); // the BLANK 2024 Sablecross takes the third red place
  assert.ok(other.Top3Negative.includes('Sablecross'));
  assert.equal(computeGapModel(RANKING_STATES.selected2020).CurrentYear, 2020);
});

test('ranking: sparkline VARs (X, Y, Points, selected-year dot)', () => {
  const m = computeSparklineModel(RANKING_ROWS[0]);
  assert.equal(m.Points, '5,12 13,18 21,13 29,7 37,3 46,16 54,19 62,13 70,10 79,5');
  assert.equal(m.HasYearFilter, false);
  const red = computeSparklineModel(RANKING_STATES.selected2020);
  assert.deepEqual([red.SelectedX, red.SelectedY, red.BulletColor], [46, 16, '#C75B5B']);
  assert.equal(computeSparklineModel(RANKING_STATES.selected2018).BulletColor, '#0066CC');
  assert.equal(computeSparklineModel(RANKING_STATES.selected2015).BulletColor, '#0066CC'); // Diff = value - BLANK >= 0
  assert.equal(computeSparklineModel(RANKING_STATES.flat).Points.split(' ').every((p) => p.endsWith(',19')), true);
  assert.equal(computeSparklineModel(RANKING_STATES.sparse).Points.split(' ')[4], '37,306'); // BLANK - YMin: below the box (N5)
  assert.equal(renderSparklineCell(RANKING_STATES.noCity), '');
  assert.equal(computeSparklineModel({ city: 'Port Elm-Vale', cities: RANKING_CITIES }).GradID, 'gradPortElm-Vale');
});

test('ranking: SVG text is the measure text; URIs are fully encoded', () => {
  assert.equal(gapCellSvg(RANKING_ROWS[0]), "<svg xmlns='http://www.w3.org/2000/svg' width='240' height='75'>\n    <rect x='0' y='0' width='240' height='75' rx='38' fill='#E3F2FD'/>\n    <text x='120' y='50' text-anchor='middle' font-family='system-ui,-apple-system,Segoe UI,sans-serif' font-size='40' font-weight='600' letter-spacing='-0.02em' fill='#1565C0'>+3.7</text>\n    </svg>");
  assert.equal(yoyCellSvg(RANKING_ROWS[5]).includes("fill='transparent'"), true);
  const uri = renderGapCell(RANKING_ROWS[0]);
  assert.ok(uri.startsWith('data:image/svg+xml;utf8,%3Csvg'));
  assert.ok(!/[#<>"' ]/.test(uri.slice(25)));
  assert.equal(decodeURIComponent(uri.slice(24)), gapCellSvg(RANKING_ROWS[0]));
  const still = sparklineCellSvg(RANKING_STATES.selected2020, { animate: false });
  assert.ok(!still.includes('<animate') && !still.includes('stroke-dasharray'));
  assert.ok(sparklineCellSvg(RANKING_STATES.selected2020).includes("<animate attributeName='stroke-dashoffset' from='500' to='0' dur='1.2s'"));
});

test('ranking: <img> cells carry escaped text alternatives; hostile names cannot break out', () => {
  assert.match(renderGapCellImage(RANKING_ROWS[0], { metric: 'Livability' }), /^<img class="crc" data-kind="gap" src="data:image\/svg\+xml;utf8,%3Csvg[^"]*" alt="Larkhaven 2024: Livability \+3\.7 vs the all-cities benchmark, among the three largest gaps" width="77" height="22" decoding="sync">$/);
  assert.match(renderYoyCellImage(RANKING_ROWS[1]), /alt="Marrowdale: -0\.9 from 2023 to 2024, among the three smallest changes"/);
  const evil = `x"><script>alert(1)</script>'&`;
  const cities = { [evil]: [{ year: 2024, value: 1 }, { year: 2023, value: 2 }], B: [{ year: 2024, value: 3 }] };
  for (const html of [renderGapCellImage({ city: evil, cities }), renderSparklineCellImage({ city: evil, cities })]) {
    assert.ok(!html.includes('<script>'));
    assert.equal((html.match(/"/g) ?? []).length % 2, 0);
  }
  assert.ok(!sparklineCellSvg({ city: evil, cities }).includes('<script>'));
  assert.ok(gapCellLabel({ city: evil, cities }).startsWith(evil));
});

test('ranking: a row city without any row has no year, and its YoY text alternative names none', () => {
  const cities = { ...RANKING_CITIES, Larkhaven: [] };
  const m = computeYoyModel({ city: 'Larkhaven', cities });
  assert.deepEqual([m.CurrentYear, m.PrevYear, m.Change, m.FormattedValue], [null, null, null, '']);
  // Until 2026-12-25 the text went on with ", among the three largest changes": blanks tie, so the empty cell is blue (CRC-2).
  assert.match(renderYoyCellImage({ city: 'Larkhaven', cities }), /alt="Larkhaven: no value from – to –"/);
  assert.deepEqual(m.warnings, ['Larkhaven has no row: the cell has no year and no value.']);
});

test('ranking: invalid input throws; mount needs an element', () => {
  assert.throws(() => computeGapModel({ city: 'Nowhere', cities: RANKING_CITIES }), RangeError);
  assert.throws(() => computeGapModel({ city: 'A', cities: { A: [{ year: 2024, value: 'x' }] } }), TypeError);
  assert.throws(() => computeGapModel({ city: 'A', cities: { A: [{ year: 2024, value: 1 }, { year: 2024, value: 2 }] } }), RangeError);
  assert.throws(() => computeGapModel({ city: null, cities: RANKING_CITIES }), TypeError);
  assert.throws(() => mountRankingCell(null, 'gap', RANKING_ROWS[0]), TypeError);
  assert.throws(() => mountRankingCell({ replaceChildren() {}, ownerDocument: {} }, 'rank', RANKING_ROWS[0]), RangeError);
});

// ================================================================ peaches-test-donut
import { SOURCE as DONUT_SOURCE, DONUT, apportion, computeDonutModel, donutSvg, renderTestDonut, mountTestDonut } from '../fidelity/peaches-test-donut/peaches-test-donut.mjs';
import { DONUT_BASE, DONUT_STATES } from '../fidelity/peaches-test-donut/fixtures.mjs';

test('donut: recorded as the author\'s test draft', () => {
  assert.equal(DONUT_SOURCE.status, 'TEST_DRAFT');
  assert.equal(DONUT_SOURCE.commit, '0692068e53acf75550c0290824f0fc0aa6090a8a');
  assert.deepEqual(DONUT_SOURCE.paths, ['dax/_Test-Donut-SVG.dax', 'html-components/_Test-Donut-SVG.html']);
});

test('donut: base reproduces the measure\'s dash arrays and offsets', () => {
  const m = computeDonutModel(DONUT_BASE);
  assert.deepEqual(m.arcs.map((a) => `${a.dasharray}|${a.dashoffset}`), ['216 349|0', '126 439|-216', '90 475|-342', '133 432|-432']);
  const svg = donutSvg(DONUT_BASE, { idPrefix: 'd' });
  assert.ok(svg.includes("  <circle cx='150' cy='150' r='90' fill='none' stroke='rgba(201,106,58,0.35)' stroke-width='24' stroke-dasharray='216 349' stroke-dashoffset='0'/>\n"));
  assert.ok(svg.includes(">SHARE</text>") && svg.includes(">63.2%</text>"));
  assert.equal(DONUT.circumference, 565);
});

test('donut: apportion sums to the circumference; earlier part wins ties', () => {
  for (const s of Object.values(DONUT_STATES)) assert.equal(apportion(s.segments.map((x) => x.value), 565).reduce((a, b) => a + b, 0), 565);
  assert.deepEqual(apportion([1, 1], 5), [3, 2]);
  assert.deepEqual(computeDonutModel(DONUT_STATES.one).arcs[0].dasharray, '565 0');
});

test('donut: text alternative, escaping and validation', () => {
  const html = renderTestDonut({ segments: [{ label: '<b>x</b>', value: 1 }], label: '<i>', valueText: '"&' }, { idPrefix: 'z' });
  assert.ok(!html.includes('<b>') && !html.includes('<i>'));
  assert.match(html, /role="img" aria-labelledby="z-t"><title id="z-t">&lt;i&gt; &quot;&amp;\. &lt;b&gt;x&lt;\/b&gt; 100%<\/title>/);
  assert.throws(() => computeDonutModel({ segments: [], valueText: '1' }), RangeError);
  assert.throws(() => computeDonutModel({ segments: Array(5).fill({ label: 'a', value: 1 }), valueText: '1' }), RangeError);
  assert.throws(() => computeDonutModel({ segments: [{ label: 'a', value: -1 }], valueText: '1' }), RangeError);
  assert.throws(() => computeDonutModel({ segments: [{ label: 'a', value: 1 }] }), TypeError);
  assert.throws(() => mountTestDonut(null, DONUT_BASE), TypeError);
});

test('donut: ids are unique and checked, null options are no options (WTD-1)', () => {
  const id = (html) => /<title id="([^"]+)">/.exec(html)[1];
  const seen = [donutSvg(DONUT_BASE), donutSvg(DONUT_BASE), donutSvg(DONUT_BASE, null), renderTestDonut(DONUT_BASE), renderTestDonut(DONUT_BASE, null)].map(id);
  assert.equal(new Set(seen).size, seen.length, seen.join(' '));
  for (const s of seen) assert.match(s, /^wtd-\d+-t$/);
  assert.equal(id(donutSvg(DONUT_BASE, { idPrefix: 'harbour' })), 'harbour-t');
  for (const idPrefix of ['a b', '1a', '"><b>', 5]) assert.throws(() => donutSvg(DONUT_BASE, { idPrefix }), { name: 'TypeError', message: /^idPrefix must start with a letter/ });
});

test('donut: a value of the wrong type is a TypeError, an endless sum is refused, an empty caption leaves no gap (WTD-2)', () => {
  const values = (...list) => ({ ...DONUT_BASE, segments: list.map((value, i) => ({ label: `Part ${i + 1}`, value })) });
  for (const bad of ['5', null, undefined, NaN, Infinity]) assert.throws(() => computeDonutModel(values(1, bad)), { name: 'TypeError', message: 'segments[1].value must be a finite number' });
  assert.throws(() => computeDonutModel(values(0)), { name: 'RangeError', message: 'segments[0].value must be a positive number' });
  assert.throws(() => computeDonutModel(values(1e308, 1e308)), { name: 'RangeError', message: 'segments: the sum of the values is too large' });
  assert.match(donutSvg({ ...values(1), label: '' }), /<title id="[^"]+">63\.2%\. Part 1 100%<\/title>/);
  assert.match(donutSvg(values(1)), /<title id="[^"]+">SHARE 63\.2%\. Part 1 100%<\/title>/);
});

// ================================================================ city-shared/metric-image (Field-Parameter---Icon-URL)
import { METRIC_PARAMETER_ORDER, METRIC_PLACEHOLDERS, metricForParameterOrder, selectMetricImage } from '../fidelity/city-shared/metric-image.mjs';

test('metric image: SWITCH order of the field parameter, BLANK otherwise', () => {
  assert.deepEqual([...METRIC_PARAMETER_ORDER], ['livability', 'affordability', 'transit', 'greenSpace', 'emissions']);
  assert.deepEqual([0, 1, 2, 3, 4].map(metricForParameterOrder), ['livability', 'affordability', 'transit', 'greenSpace', 'emissions']);
  for (const order of [null, undefined, -1, 5, 1.5, '1']) assert.equal(selectMetricImage(order), null);
});

test('metric image: placeholders are original inline art; caller images win; unsafe URLs are refused', () => {
  for (const [key, uri] of Object.entries(METRIC_PLACEHOLDERS)) {
    assert.ok(uri.startsWith('data:image/svg+xml;utf8,%3Csvg'), key);
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(decodeURIComponent(uri)), `${key} has no external host`);
  }
  assert.equal(selectMetricImage(3), METRIC_PLACEHOLDERS.greenSpace);
  assert.equal(selectMetricImage(4, { emissions: '/img/smoke.png' }), '/img/smoke.png');
  assert.equal(selectMetricImage(0, { livability: 'javascript:alert(1)' }), null);
  // Until 2026-12-25 a metric left out of `images` gave null, although `images` is documented as partial (MIM-1).
  assert.equal(selectMetricImage(2, {}), METRIC_PLACEHOLDERS.transit);
});

// ------------------------------------------------------------------ City defects closed on 2026-12-25, second pass
import { mountRankingCell as mountCell, renderSparklineCell as sparkCell, sparklineCellSvg as cellSvg, gapCellLabel as gapLabel, yoyCellLabel as yoyLabel, sparklineCellLabel as trendLabel, computeGapModel as gapModel, computeYoyModel as yoyModel, computeSparklineModel as trendModel, renderGapCellImage as gapImage, renderYoyCellImage as yoyImage, renderSparklineCellImage as trendImage } from '../fidelity/city-ranking-cells/city-ranking-cells.mjs';

const smallTable = (n, more = {}) => ({ city: 'City 1', cities: Object.fromEntries(Array.from({ length: n }, (_, i) => [`City ${i + 1}`, [{ year: 2023, value: 50 + i }, { year: 2024, value: 50 + i * 2 }]])), ...more });

test('ranking: a selected year without a place in the image is not called marked (CRC-1)', () => {
  const at = (selectedYear) => ({ city: 'Larkhaven', cities: RANKING_CITIES, selectedYear });
  assert.equal(trendLabel(at(2020)), 'Larkhaven trend 2015–2024; 2020 marked, down from 2019');
  assert.equal(trendLabel(at(1999)), 'Larkhaven trend 2015–2024');
  assert.deepEqual(trendModel(at(1999)).warnings, ['selectedYear 1999 is outside 2015 to 2024, the years of the image: no dot marks it.']);
  // A year inside the axis without a row for the city: BLANK counts as 0, so the dot falls below the image.
  const gapYear = { ...at(2019), city: 'Tidewick', cities: { ...RANKING_CITIES, Tidewick: RANKING_CITIES.Tidewick.filter((r) => r.year !== 2019) } };
  assert.ok(trendModel(gapYear).SelectedY > 22);
  assert.equal(trendLabel(gapYear), 'Tidewick trend 2015–2024');
  assert.deepEqual(trendModel(gapYear).warnings, ['Tidewick has no row for selectedYear 2019: it counts as 0, so the dot falls outside the image.']);
  assert.deepEqual(trendModel(at(2020)).warnings, []);
  assert.deepEqual(trendModel(at(null)).warnings, []);
});

test('ranking: the models say when the colours stop meaning "top and bottom three" (CRC-2)', () => {
  for (const model of [gapModel, yoyModel]) {
    assert.deepEqual(model(smallTable(8)).warnings, [], 'eight cities: some cells stay without colour');
    assert.deepEqual(model(smallTable(6)).warnings, ['all 6 cities are among the three largest or the three smallest, so every cell is coloured (blue wins when a city is in both).']);
    assert.deepEqual(model(smallTable(6, { selectedYear: 1999 })).warnings, ['no city has a value for 1999: every cell is empty and blue, because blanks tie.']);
    for (const row of RANKING_ROWS) assert.deepEqual(model(row).warnings, []);
  }
  assert.equal(gapLabel(smallTable(6, { selectedYear: 1999 })), 'City 1 1999: no value vs the all-cities benchmark', 'an empty cell is not "among the three largest"');
  assert.equal(yoyLabel(smallTable(6, { selectedYear: 1999 })), 'City 1: no value from 1998 to 1999');
  const late = { ...smallTable(8, { selectedYear: 2024 }) }; late.cities['City 1'] = [{ year: 2023, value: 50 }];
  assert.deepEqual(gapModel(late).warnings, ['City 1 has no value for 2024: it counts as 0, so the gap is the benchmark with a minus sign.']);
  assert.deepEqual(yoyModel(late).warnings, ['City 1 has no value for 2024: it counts as 0, so the change is not a real one.']);
  assert.deepEqual(yoyModel(smallTable(8, { selectedYear: 2023 })).warnings, ['City 1 has no value for 2022: it counts as 0, so the change is not a real one.']);
});

test('ranking: benchmarks that are not an object by year are refused, null means none; a missing year is reported (CRC-2)', () => {
  const table = smallTable(8);
  for (const benchmarks of [[60], 'x', 60, true]) {
    assert.throws(() => gapModel({ ...table, benchmarks }), { name: 'TypeError', message: 'benchmarks must be an object { year: value }' }, String(benchmarks));
  }
  assert.deepEqual(gapModel({ ...table, benchmarks: null }), gapModel(table));
  assert.deepEqual(yoyModel({ ...table, benchmarks: 'x' }), yoyModel(table), 'the change does not use it');
  assert.equal(gapModel({ ...table, benchmarks: { 2024: 60 } }).Gap, -10);
  assert.deepEqual(gapModel({ ...table, benchmarks: { 2024: 60 } }).warnings, []);
  assert.deepEqual(gapModel({ ...table, benchmarks: { 2019: 60 } }).warnings, ['benchmarks has no entry for 2024: the mean of the cities is used.']);
});

test('ranking: the sparkline does not look at year and benchmarks, which it does not use (CRC-2)', () => {
  const table = smallTable(8, { selectedYear: 2024 });
  assert.equal(cellSvg({ ...table, year: '2020', benchmarks: 'x' }), cellSvg(table));
  assert.throws(() => gapModel({ ...table, year: '2020' }), /year must be an integer year/);
});

test('ranking: null options and an array as input (OPT-1, CPI-1)', () => {
  const row = RANKING_ROWS[0];
  for (const fn of [gapImage, yoyImage, trendImage, cellSvg, sparkCell, gapLabel, yoyLabel, trendLabel]) assert.equal(fn(row, null), fn(row), fn.name);
  for (const fn of [gapModel, yoyModel, trendModel]) assert.throws(() => fn([]), { name: 'TypeError', message: 'input must be an object' });
  const host = { replaceChildren() {}, ownerDocument: { createElement: () => ({ content: null, set innerHTML(html) { host.html = html; } }) } };
  mountCell(host, 'sparkline', row, null);
  assert.equal(host.html, trendImage(row));
});

test('metric image: a metric left out of the images keeps its placeholder, null means no picture (MIM-1, OPT-1)', () => {
  const images = { emissions: '/img/smoke.png', transit: null, livability: 'http://cdn.example/x.png', greenSpace: undefined };
  assert.equal(selectMetricImage(4, images), '/img/smoke.png');
  assert.equal(selectMetricImage(1, images), METRIC_PLACEHOLDERS.affordability, 'left out');
  assert.equal(selectMetricImage(3, images), METRIC_PLACEHOLDERS.greenSpace, 'undefined is left out');
  assert.equal(selectMetricImage(2, images), null, 'null: no picture for this metric');
  assert.equal(selectMetricImage(0, images), null, 'a refused address is not replaced');
  assert.equal(selectMetricImage(0, null), METRIC_PLACEHOLDERS.livability, 'null images are no images');
  for (const bad of ['x', 5, ['/a.png']]) assert.throws(() => selectMetricImage(0, bad), { name: 'TypeError', message: 'images must be an object { metric: url }' });
  assert.equal(selectMetricImage(null, images), null);
});

test('sparkline cell: a selected year without a row is not called marked, wherever its dot lands (CRC-1)', () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const cities = Object.fromEntries(['A', 'B', 'C'].map((city, k) => [city, values.map((value, i) => ({ year: 2015 + i, value: value + k })).filter((r) => city !== 'A' || r.year !== 2018)]));
  const input = { city: 'A', selectedYear: 2018, cities };
  const model = trendModel(input);
  assert.equal(model.dotVisible, true, 'the blank counts as 0, and the dot lies inside the image');
  assert.equal(trendLabel(input), 'A trend 2015–2024');
  assert.match(trendLabel({ ...input, selectedYear: 2019 }), /; 2019 marked/);
});
