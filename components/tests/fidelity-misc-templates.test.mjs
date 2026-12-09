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
