import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TUTORIALS, MEASURES, SOURCE, CANVAS, computeTutorialStep, renderTutorialStep, renderTutorialCard, mountTutorial, arrowPoints,
} from '../fidelity/city-tutorial/city-tutorial.mjs';
import { ALL_STEPS, DEMO_PAGES, placeholderRegions } from '../fidelity/city-tutorial/fixtures.mjs';

const ids = (html) => {
  for (const ref of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) {
    for (const id of ref[1].split(' ')) assert.ok(html.includes(`id="${id}"`), `missing id ${id}`);
  }
};

test('source: pin, licence, the 23 tutorial measures', () => {
  assert.equal(SOURCE.commit, '87020be37c73b8b5e34c91407919987e55e75780');
  assert.equal(SOURCE.license, 'MIT');
  assert.equal(SOURCE.paths.length, 23);
  assert.equal(new Set(SOURCE.paths).size, 23);
  for (const p of SOURCE.paths) assert.match(p, /^dax\/02-tutorial-walkthrough\/Tutorial-Page-[1-4]---0[1-7]-[A-Za-z-]+\.dax$/);
  assert.deepEqual({ ...CANVAS }, { width: 1280, height: 720 });
});

test('pages: five report pages, seven bookmark groups each, measures in report order', () => {
  assert.deepEqual(Object.keys(TUTORIALS), ['executive-summary', 'performance', 'ranking', 'temporal-analysis', 'ten-year-overview']);
  const order = (k) => TUTORIALS[k].steps.map((s) => s.measure);
  assert.deepEqual(order('executive-summary'), ['P1-01', 'P1-02', 'P1-03', 'P1-04', 'P1-05', 'P1-06', 'P1-07']);
  assert.deepEqual(order('performance'), ['P2-01', 'P1-02', 'P2-02', 'P2-03', 'P2-04', 'P1-06', 'P2-07']);
  assert.deepEqual(order('ranking'), ['P3-01', 'P3-02', 'P3-03', 'P3-04', 'P3-05', 'P1-06', 'P3-06']);
  assert.deepEqual(order('temporal-analysis'), ['P4-01', 'P1-02', 'P4-02', 'P4-03', 'P4-04', 'P1-06', 'P4-07']);
  assert.deepEqual(order('ten-year-overview'), order('temporal-analysis'));
  // every one of the 23 measures is used by some reachable page
  const used = new Set(Object.values(TUTORIALS).filter((t) => t.reachable).flatMap((t) => t.steps.map((s) => s.measure)));
  assert.deepEqual([...used].sort(), Object.keys(MEASURES).sort());
  assert.equal(TUTORIALS['ten-year-overview'].reachable, false);
  assert.equal(TUTORIALS['ten-year-overview'].trigger, null);
  assert.equal(TUTORIALS['ten-year-overview'].dim.radius, 0);
  assert.deepEqual({ ...TUTORIALS.performance.trigger }, { x: 28.89, y: 591.11, w: 100, h: 40 });
  assert.deepEqual({ ...TUTORIALS.ranking.dim }, { color: '#002F49', transparency: 53, radius: 30 });
});

test('geometry equals the extracted report layout (group children resolved to absolute boxes)', () => {
  const lay = JSON.parse(readFileSync(new URL('../../catalog/visual-fidelity/report-layouts/city.json', import.meta.url), 'utf8'));
  const names = { 'executive-summary': 'Executive Summary', performance: 'Performance', ranking: 'Ranking', 'temporal-analysis': 'Temporal Analysis', 'ten-year-overview': '10 Year Overview' };
  const r = (v) => Math.round(v * 100) / 100;
  for (const [key, name] of Object.entries(names)) {
    const page = lay.pages.find((p) => p.name === name);
    const groups = page.visuals.filter((v) => v.type === 'group' && (v.title ?? '').startsWith('Tutorial')).sort((a, b) => a.z - b.z);
    assert.equal(groups.length, 7, key);
    groups.forEach((g, i) => {
      const s = TUTORIALS[key].steps[i];
      assert.equal(s.group, g.folder);
      const html = page.visuals.find((v) => v.parent === g.id && v.type.startsWith('htmlContent'));
      assert.equal(html.fields[0], `_Measures.${MEASURES[s.measure].measureName}`, `${key} ${i + 1}`);
      assert.deepEqual([s.visual.x, s.visual.y, s.visual.w, s.visual.h], [r(html.abs.x), r(html.abs.y), r(html.abs.width), r(html.abs.height)]);
      const arrow = page.visuals.find((v) => v.parent === g.id && v.type === 'shape' && !v.title.startsWith('Background Filter'));
      if (arrow) {
        assert.equal(arrow.objects.shape[0].tileShape, 'triangleRight');
        assert.deepEqual([s.arrow.x, s.arrow.y, s.arrow.angle], [r(arrow.abs.x), r(arrow.abs.y), arrow.objects.rotation[0].angle]);
      } else {
        assert.equal(s.arrow, null);
      }
    });
  }
});

test('step labels and progress widths are verbatim, including the source inconsistencies', () => {
  assert.equal(MEASURES['P2-04'].kicker, 'Tutorial · Step 5 of 6'); // N1
  assert.equal(MEASURES['P2-02'].kicker, 'Tutorial · Step 3 of 7');
  assert.equal(MEASURES['P4-02'].progress, '28.6%'); // same width as step 2 (N2)
  assert.equal(MEASURES['P3-02'].progress, '28.6%');
  assert.equal(MEASURES['P1-02'].progress, '28%');
  assert.equal(MEASURES['P1-06'].progress, '85.7%');
  assert.deepEqual(TUTORIALS.performance.steps.map((s) => s.kicker.replace('Tutorial · ', '')),
    ['Step 1 of 7', 'Step 2 of 7', 'Step 3 of 7', 'Step 4 of 7', 'Step 5 of 6', 'Step 6 of 7', 'Step 7 of 7']);
  assert.equal(MEASURES['P3-06'].title, "You're Ready to Compare!");
  assert.ok(MEASURES['P3-03'].body.includes('highlighted in blue'));
  assert.ok(MEASURES['P1-05'].wide);
});

test('computeTutorialStep: buttons, sequence and validation', () => {
  const first = computeTutorialStep({ page: 'temporal-analysis' });
  assert.equal(first.step, 1);
  assert.deepEqual(first.buttons.map((b) => b.kind), ['close', 'start']);
  assert.equal(first.isFirst, true);
  assert.equal(first.prev, null);
  const mid = computeTutorialStep({ page: 'temporal-analysis', step: 3 });
  assert.deepEqual(mid.buttons.map((b) => [b.kind, b.action]), [['back', 'prev'], ['close', 'close'], ['next', 'next']]);
  const back = mid.buttons[0];
  assert.equal(back.added, true);
  assert.equal(back.y, 451.78);
  assert.ok(back.x + back.w < mid.buttons[1].x);
  assert.deepEqual([mid.prev, mid.next, mid.title, mid.target.key], [2, 4, 'Trend Line Chart', 'line-charts']);
  const last = computeTutorialStep({ page: 'executive-summary', step: 7 });
  assert.deepEqual(last.buttons.map((b) => [b.kind, b.action]), [['back', 'prev'], ['finish', 'close']]);
  assert.equal(last.isLast, true);
  assert.equal(last.next, null);
  assert.throws(() => computeTutorialStep({ page: 'nope' }), RangeError);
  assert.throws(() => computeTutorialStep({ page: 'ranking', step: 0 }), RangeError);
  assert.throws(() => computeTutorialStep({ page: 'ranking', step: 8 }), RangeError);
  assert.throws(() => computeTutorialStep({ page: 'ranking', step: 2.5 }), RangeError);
  assert.throws(() => computeTutorialStep(null), TypeError);
});

test('renderTutorialStep: dialog semantics, no script or remote URLs, images only the report button SVGs, only custom properties inline', () => {
  for (const { page, step } of ALL_STEPS) {
    const html = renderTutorialStep({ page, step }, { idPrefix: `t-${page}-${step}` });
    ids(html);
    assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="[^"]+-title"/);
    assert.ok(!/<script|<iframe|\bon\w+=/i.test(html), `${page} ${step}`);
    for (const m of html.matchAll(/<img\b[^>]*>/g)) assert.match(m[0], /^<img class="ctu-btn__img[^"]*" src="data:image\/svg\+xml;charset=utf-8,%3Csvg[^"\s]*" alt="">$/);
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(decodeURIComponent(html.replace(/%(?![0-9A-F]{2})/g, '%25'))), `${page} ${step}: remote URL`);
    for (const m of html.matchAll(/style="([^"]*)"/g)) assert.match(m[1], /^(--[\w-]+:[^;]+;?)+$/, m[1]);
    for (const m of html.matchAll(/<button\b[^>]*>/g)) {
      assert.match(m[0], /type="button"/);
      assert.match(m[0], /aria-label="[^"]+"/);
    }
  }
  assert.throws(() => renderTutorialStep({ page: 'ranking' }, { layout: 'modal' }), RangeError);
  assert.match(renderTutorialStep({ page: 'ranking' }, { layout: 'sheet', idPrefix: 's' }), /data-layout="sheet"/);
});

test('renderTutorialCard: measure blocks', () => {
  const filters = renderTutorialCard('P1-02', { idPrefix: 'f' });
  assert.ok(filters.includes('<span class="ctu-num">①</span> Click the <strong>Filter icon</strong> <svg class="ctu-ico ctu-ico--filter"'));
  assert.ok(filters.includes('--ctu-progress:28%'));
  const kpi = renderTutorialCard('P1-03', { idPrefix: 'k' });
  assert.equal((kpi.match(/class="ctu-tile"/g) ?? []).length, 4);
  assert.ok(kpi.includes('💡 <strong>Tip:</strong> Hover for tooltips'));
  const modes = renderTutorialCard('P1-05', { idPrefix: 'm' });
  assert.ok(modes.includes('ctu-card ctu-card--wide'));
  assert.ok(modes.includes('<li class="ctu-pill" data-active="true">Trend</li>'));
  const complete = renderTutorialCard('P2-07', { idPrefix: 'c' });
  assert.ok(complete.includes('class="ctu-ico__dot"'));
  assert.ok(complete.includes('Check dimension cards &amp; sparklines'));
  assert.ok(complete.includes('data-h="50" data-gap="9"'));
  const exec = renderTutorialCard('P1-07', { idPrefix: 'e' });
  assert.ok(!exec.includes('ctu-protip'));
  assert.ok(exec.includes('data-h="28" data-gap="9"'));
  assert.ok(renderTutorialCard('P3-03', { idPrefix: 'b' }).includes('<strong class="ctu-blue">highlighted in blue</strong>'));
  assert.ok(renderTutorialCard('P3-04', { idPrefix: 'a' }).includes('you&#39;ll see the selected city&#39;s'));
  assert.throws(() => renderTutorialCard('P9-01'), RangeError);
});

test('arrow: right angle at the pointer corner, outline inside the box', () => {
  assert.equal(arrowPoints({ w: 43.33, h: 41.11, angle: 0 }), '0.5,0.5 0.5,40.61 42.83,40.61');
  assert.equal(arrowPoints({ w: 43.33, h: 41.11, angle: 90 }), '0.5,0.5 42.83,0.5 0.5,40.61');
  assert.equal(arrowPoints({ w: 43.33, h: 41.11, angle: 180 }), '0.5,0.5 42.83,0.5 42.83,40.61');
  assert.equal(arrowPoints({ w: 43, h: 41, angle: 270 }), '42.5,0.5 42.5,40.5 0.5,40.5');
  assert.throws(() => arrowPoints({ w: 10, h: 10, angle: 45 }), RangeError);
});

test('fixtures and mount guards', () => {
  assert.equal(ALL_STEPS.length, 35);
  assert.equal(DEMO_PAGES.length, 5);
  assert.deepEqual(placeholderRegions('executive-summary').map((r) => r.key), ['sidebar', 'header', 'filter-icon', 'kpi-cards', 'metric-tiles', 'view-toggle', 'page-navigator']);
  assert.throws(() => placeholderRegions('nope'), RangeError);
  assert.throws(() => mountTutorial(null, { page: 'ranking' }), TypeError);
  assert.throws(() => mountTutorial({ append() {}, ownerDocument: {} }, { page: 'x' }), RangeError);
  assert.throws(() => mountTutorial({ append() {}, ownerDocument: {} }, { page: 'ranking', layout: 'grid' }), RangeError);
});

test('a page name that is a member of Object.prototype is refused like any unknown page; null options mean no options', () => {
  const unknown = { name: 'RangeError', message: 'page must be one of executive-summary, performance, ranking, temporal-analysis, ten-year-overview' };
  for (const page of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.throws(() => computeTutorialStep({ page }), unknown, page);
    assert.throws(() => renderTutorialStep({ page, step: 1 }), unknown, page);
  }
  assert.equal(renderTutorialStep({ page: 'ranking', step: 2 }, null).replace(/ctu-\d+/g, 'ctu-N'), renderTutorialStep({ page: 'ranking', step: 2 }).replace(/ctu-\d+/g, 'ctu-N'));
  assert.equal(renderTutorialCard('P1-02', null).replace(/ctu-\d+/g, 'ctu-N'), renderTutorialCard('P1-02').replace(/ctu-\d+/g, 'ctu-N'));
  assert.equal(renderTutorialStep.length, 1);
});
