import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CASES, normaliseMarkup } from '../kit/dashboard/qa/equivalence.mjs';
import { KitInputError, UPSTREAMS, safeLinkUrl, resolveTone, color, icon, palette, contrastRatio } from '../kit/dashboard/kit-core.mjs';
import * as statCard from '../kit/dashboard/stat-card.mjs';
import * as pageHeader from '../kit/dashboard/page-header.mjs';
import * as controls from '../kit/dashboard/controls.mjs';
import * as reportShell from '../kit/dashboard/report-shell.mjs';
import * as filterPanel from '../kit/dashboard/filter-panel.mjs';
import * as notificationPanel from '../kit/dashboard/notification-panel.mjs';
import * as insightPanel from '../kit/dashboard/insight-panel.mjs';
import * as dataTable from '../kit/dashboard/data-table.mjs';
import { KIT_RENDERERS, renderKitItem } from '../kit/dashboard/items.mjs';
import * as kit from '../kit/dashboard/index.mjs';
import * as blocks from '../kit/dashboard/blocks.mjs';
import * as F from '../kit/dashboard/examples/ferry.mjs';
import * as native from '../fidelity/city-dashboard/city-native.mjs';

const { renderStatCard, EXAMPLE_STAT_CARD } = statCard;
const { renderPageHeader, renderChartHeader, EXAMPLE_PAGE_HEADER, EXAMPLE_CHART_HEADER } = pageHeader;
const { renderToggle, renderTileSlicer, EXAMPLE_TOGGLE, EXAMPLE_TILE_SLICER } = controls;
const { renderReportShell, SHELL_NAV_ICONS } = reportShell;
const { renderFilterPanel, renderFilterOverlay, filterValues, EXAMPLE_FILTER_PANEL } = filterPanel;
const { renderNotificationPanel, renderNotificationOverlay, EXAMPLE_NOTIFICATION_PANEL } = notificationPanel;
const { renderInsightPanel, EXAMPLE_INSIGHT_PANEL } = insightPanel;
const { renderDataTable, tableView, nextTableState, formatNumber, EXAMPLE_DATA_TABLE } = dataTable;

const count = (html, needle) => html.split(needle).length - 1;
const clone = (v) => JSON.parse(JSON.stringify(v));
const throwsKit = (fn, path, pattern = /./) => assert.throws(fn, (e) => e instanceof KitInputError && e.path === path && pattern.test(e.message), `expected KitInputError at ${path}`);
const EXAMPLES = { 'stat-card': EXAMPLE_STAT_CARD, 'page-header': EXAMPLE_PAGE_HEADER, 'chart-header': EXAMPLE_CHART_HEADER, toggle: EXAMPLE_TOGGLE, 'tile-slicer': EXAMPLE_TILE_SLICER, 'filter-panel': EXAMPLE_FILTER_PANEL, 'notification-panel': EXAMPLE_NOTIFICATION_PANEL, 'insight-panel': EXAMPLE_INSIGHT_PANEL, 'data-table': EXAMPLE_DATA_TABLE,
  'bar-list': kit.EXAMPLE_BAR_LIST, 'status-dot': kit.EXAMPLE_STATUS_DOT, tracker: kit.EXAMPLE_TRACKER, 'progress-ring': kit.EXAMPLE_PROGRESS_RING, timeline: kit.EXAMPLE_TIMELINE, 'empty-state': kit.EXAMPLE_EMPTY_STATE, skeleton: kit.EXAMPLE_SKELETON };
const HOSTILE = `<img src=x onerror=alert(1)>"'&`;

// ------------------------------------------------------------------ SSR and equivalence (pixels: scripts/qa_kit_dashboard.py)
test('every render function is pure and deterministic with the examples', () => {
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof globalThis.window, 'undefined');
  assert.deepEqual(Object.keys(EXAMPLES).sort(), Object.keys(KIT_RENDERERS).sort(), 'every registered item has an example');
  for (const [type, input] of Object.entries(EXAMPLES)) {
    const html = renderKitItem(type, input, { idPrefix: 'x' });
    assert.match(html, new RegExp(`^<div class='cty kd' data-kd-item='${type}'>`), type);
    assert.doesNotMatch(html, /NaN|undefined|\[object/, type);
    assert.equal(renderKitItem(type, input, { idPrefix: 'x' }), html, `${type}: deterministic`);
    const bare = renderKitItem(type, input, { idPrefix: 'x', bare: true });
    if (type === 'skeleton') assert.ok(bare.includes("inert><div class='kd-card'") || bare.includes("inert><div class='cty-card'"), 'a bare skeleton holds the bare item');
    else assert.equal(html.includes(bare), true, `${type}: bare is the inner fragment`);
  }
});

test('fed the source report content, each kit body is the port markup', () => {
  let checked = 0;
  for (const [id, c] of Object.entries(CASES)) {
    if (!c.portBody) continue;
    for (const state of c.states) {
      assert.equal(normaliseMarkup(c.kitBody(state)), normaliseMarkup(c.portBody(state)), `${id} / ${state}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 40, `only ${checked} pairs compared`);
});

test('the generic forms in city-native.mjs return the port markup for the report\'s own lists', () => {
  const pages = native.PAGES.map((p) => ({ id: p, label: p }));
  const icons = native.PAGES.map((p) => ({ id: p, ...native.NAV_ICONS[p] }));
  for (const active of native.PAGES) {
    assert.equal(native.renderNavigator(pages, active), native.renderPageNavigator(active));
    assert.equal(native.renderNavIconSet(icons, active), native.renderNavIcons(active));
  }
  const views = ['Trend', 'Compare', 'Ranking'];
  assert.equal(native.renderToggleGroup(views.map((v) => ({ id: v, label: v })), 'Compare'), native.renderViewToggle(views, 'Compare'));
  const tiles = [{ order: 0, name: 'Overall', art: '<svg></svg>' }, { order: 1, name: 'Transit', art: '<svg></svg>' }];
  assert.equal(native.renderTileSlicer(tiles.map((t) => ({ id: t.order, label: t.name, art: t.art })), 1), native.renderMetricTiles(tiles, 1));
  assert.equal(native.renderActionButton({ action: 'tutorial', label: 'Tutorial' }), native.renderTutorialButton());
  assert.ok(Object.values(controls.TILE_ARTWORK).every((art) => /^<svg/.test(art)), 'every artwork name has a drawing');
});

// ------------------------------------------------------------------ provenance
test('every item records the pinned source, and the licence copies sit next to the kit', () => {
  const pins = JSON.parse(readFileSync(new URL('../../catalog/upstreams.json', import.meta.url), 'utf8'));
  const text = JSON.stringify(pins);
  for (const u of Object.values(UPSTREAMS)) {
    assert.ok(text.includes(u.commit), `${u.repository} pin ${u.commit} is the catalogued one`);
    const file = new URL(`../../${u.licenseCopy}`, import.meta.url);
    assert.ok(existsSync(file), u.licenseCopy);
    const licence = readFileSync(file, 'utf8');
    assert.match(licence, /MIT License/);
    assert.match(licence, /Copyright \(c\) 2026 Gus Bavia/);
  }
  for (const [name, mod] of Object.entries({ statCard, pageHeader, controls, reportShell, filterPanel, notificationPanel, insightPanel })) {
    const d = mod.DERIVED_FROM;
    assert.equal(d.commit, UPSTREAMS.city.commit, name);
    assert.ok(d.paths.length > 0 && existsSync(new URL(`../../${d.module}`, import.meta.url)), name);
  }
});

// ------------------------------------------------------------------ escaping
test('caller strings are escaped in every item; only html slots are trusted', () => {
  const card = clone(EXAMPLE_STAT_CARD);
  Object.assign(card, { label: HOSTILE, value: HOSTILE, ariaLabel: HOSTILE, rows: [{ label: HOSTILE, value: HOSTILE }], explanation: { title: HOSTILE, body: [HOSTILE, { strong: HOSTILE }], notes: [{ term: HOSTILE, text: HOSTILE }], footnote: HOSTILE } });
  const outputs = [
    renderStatCard(card),
    renderPageHeader({ title: HOSTILE, context: [{ label: HOSTILE, value: HOSTILE }] }),
    renderChartHeader({ pill: { text: HOSTILE }, title: [HOSTILE, { text: HOSTILE, tone: 'accent' }], headline: HOSTILE, sub: HOSTILE }),
    renderToggle({ ariaLabel: HOSTILE, options: [{ id: 'a', label: HOSTILE }, { id: 'b', label: 'B' }] }),
    renderTileSlicer({ title: HOSTILE, subtitle: HOSTILE, tiles: [{ id: 'a', label: HOSTILE }, { id: 'b', label: 'B' }] }),
    renderFilterPanel({ title: HOSTILE, subtitle: [HOSTILE], groups: [{ id: 'a', label: HOSTILE, hint: HOSTILE, options: [{ id: HOSTILE, label: HOSTILE }], value: HOSTILE, none: { option: HOSTILE, summary: HOSTILE } }, { id: 'b', type: 'multiple', label: HOSTILE, options: [{ id: HOSTILE, label: HOSTILE }], value: [HOSTILE] }], summary: { label: HOSTILE, many: HOSTILE }, footnote: { label: HOSTILE, value: HOSTILE }, actions: { clear: HOSTILE, apply: HOSTILE, close: HOSTILE } }),
    renderNotificationPanel({ title: HOSTILE, subtitle: HOSTILE, badge: HOSTILE, items: [{ title: HOSTILE, label: HOSTILE, meta: HOSTILE, body: [HOSTILE, { value: HOSTILE }, { strong: HOSTILE }] }], footer: { title: HOSTILE, label: HOSTILE, body: HOSTILE }, empty: HOSTILE }),
    renderNotificationPanel({ title: 'T', items: [], empty: HOSTILE }),
    renderInsightPanel({ title: HOSTILE, body: [HOSTILE, { value: HOSTILE }, { strong: HOSTILE }], explanation: HOSTILE }),
    renderDataTable({ caption: HOSTILE, columns: [{ key: 'a', label: HOSTILE }, { key: 'n', label: HOSTILE, format: { prefix: '<b>', suffix: '<i>' } }], rows: [{ id: HOSTILE, a: HOSTILE, n: 1 }], state: { filter: 'img', selected: [HOSTILE] }, features: { selection: true }, labels: { filter: HOSTILE, selectRow: HOSTILE, next: HOSTILE } }),
    renderDataTable({ caption: 'T', columns: [{ key: 'a', label: 'A' }], rows: [], empty: { title: HOSTILE, text: HOSTILE } }),
    renderDataTable({ caption: 'T', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 'x' }], state: { filter: HOSTILE }, labels: { noMatchTitle: HOSTILE, clearFilter: HOSTILE } }),
    renderReportShell({ nav: { title: HOSTILE.slice(0, 20), pages: [{ id: 'p', label: HOSTILE }] }, header: { title: HOSTILE }, actions: [{ id: 'f', label: HOSTILE, icon: 'filter' }], brand: { lines: ['<b>&"\''], monogram: '<i>' }, support: { label: '<b>"\'&', action: { id: 'g', label: '<b>"\'&' } }, visuals: [] }),
  ];
  for (const [i, html] of outputs.entries()) {
    assert.doesNotMatch(html, /<img src=x|<b>|<i>/, `output ${i}`);
    assert.doesNotMatch(html, /'&"|"'&(?!#|amp|lt|gt|quot)/, `output ${i}: raw quotes`);
  }
});

test('ids, links, colours, images and icon paths are allow-listed', () => {
  throwsKit(() => renderToggle({ options: [{ id: "a' onclick='x", label: 'A' }, { id: 'b', label: 'B' }] }), 'toggle.options[0].id', /identifier/);
  throwsKit(() => renderToggle({ options: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] }), 'toggle.options[1].id', /unique/);
  throwsKit(() => renderToggle({ ...clone(EXAMPLE_TOGGLE), active: 'nope' }), 'toggle.active', /one of the ids/);
  const tiles = clone(EXAMPLE_TILE_SLICER);
  tiles.tiles[0].image = 'javascript:alert(1)';
  throwsKit(() => renderTileSlicer(tiles), 'tiles.tiles[0].image');
  tiles.tiles[0] = { id: 'x', label: 'X', colors: ['red;background:url(x)', '#fff'] };
  throwsKit(() => renderTileSlicer(tiles), 'tiles.tiles[0].colors[0]', /colour/);
  assert.equal(safeLinkUrl('javascript:alert(1)'), null);
  assert.equal(safeLinkUrl('data:text/html,x'), null);
  assert.equal(safeLinkUrl("/a' onclick='x"), null);
  assert.equal(safeLinkUrl('../report?page=2#top'), '../report?page=2#top');
  assert.equal(safeLinkUrl('https://example.org/a'), 'https://example.org/a');
  assert.throws(() => color('expression(1)', 'c'), KitInputError);
  assert.throws(() => icon({ paths: ["M0 0' onload='x"] }, {}, 'icon'), KitInputError);
});

test('the tile slicer rejects an idPrefix that is not an identifier', () => {
  throwsKit(() => renderTileSlicer(EXAMPLE_TILE_SLICER, { idPrefix: "x' onload='alert(1)" }), 'opts.idPrefix', /identifier/);
  assert.match(renderTileSlicer(EXAMPLE_TILE_SLICER, { idPrefix: 'page1' }), /id='page1-punctuality'/);
});

// ------------------------------------------------------------------ states
test('stat card: missing value, tones, row limits and stress inputs', () => {
  const card = clone(EXAMPLE_STAT_CARD);
  card.value = null;
  assert.match(renderStatCard(card), /–/);
  assert.match(renderStatCard(card, { placeholder: 'n/a' }), /n\/a/);
  card.rows = Array.from({ length: 5 }, (_, i) => ({ label: `r${i}`, value: i }));
  throwsKit(() => renderStatCard(card), 'statCard.rows', /0 to 4/);
  assert.equal(resolveTone({ delta: -2 }, ['good', 'bad'], 't', 'good'), 'bad');
  assert.equal(resolveTone({ delta: -2, goodWhen: 'down' }, ['good', 'bad'], 't', 'good'), 'good');
  assert.equal(resolveTone({ delta: null }, ['good', 'bad'], 't', 'bad'), 'good');
  for (const [name, input] of Object.entries({ ...F.FERRY_STAT_CARDS, ...F.FERRY_STAT_CARD_STRESS })) assert.doesNotMatch(renderStatCard(input), /NaN|undefined|\[object/, name);
});

test('stat card: without an explanation it is the same face, with nothing to open and no Tab stop', () => {
  for (const explanation of [undefined, null]) {
    const input = { ...clone(EXAMPLE_STAT_CARD), explanation };
    const html = renderStatCard(input);
    assert.doesNotMatch(html, /cty-flip__tip|tabindex|cty-card|undefined|null/);
    assert.match(html, /<div class='kd-card' role='group' aria-label='On-time departures'>/);
    const face = (h) => h.match(/<div class='cty-flip__face'.*?<\/div><\/div><\/div>(?=<\/div>)/)[0];
    assert.equal(face(html), face(renderStatCard(EXAMPLE_STAT_CARD)));
    assert.equal(count(html, '<div'), count(html, '</div>'));
    assert.match(renderStatCard({ ...input, tone: 'bad' }, { palette: { bad: '#B3541E' } }), /stroke='#B3541E'/);
  }
  // Given but wrong is still an error that names its place.
  throwsKit(() => renderStatCard({ ...clone(EXAMPLE_STAT_CARD), explanation: 'text' }), 'statCard.explanation', /an object/);
  throwsKit(() => renderStatCard({ ...clone(EXAMPLE_STAT_CARD), explanation: { title: 'Only a title' } }), 'statCard.explanation.body');
});

test('controls: two to six options, two to eight tiles, one selection', () => {
  const html = renderToggle(EXAMPLE_TOGGLE);
  assert.equal(count(html, "aria-pressed='true'"), 1);
  throwsKit(() => renderToggle({ options: [{ id: 'a', label: 'A' }] }), 'toggle.options', /2 to 6/);
  const tiles = renderTileSlicer(EXAMPLE_TILE_SLICER);
  assert.equal(count(tiles, "role='radio'"), 4);
  assert.equal(count(tiles, "aria-checked='true'"), 1);
  const nine = { title: 'T', tiles: Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, label: `T${i}` })) };
  throwsKit(() => renderTileSlicer(nine), 'tiles.tiles', /2 to 8/);
  assert.match(renderTileSlicer({ ...nine, tiles: nine.tiles.slice(0, 8) }), /--kd-cols:4/);
});

// ------------------------------------------------------------------ report shell
test('report shell: the ferry dashboard renders in every state, with 1 to 12 pages', () => {
  for (const state of [{}, { view: 'routes' }, { pages: 2, actions: 0 }, { pages: 8, actions: 3, longNames: true }, { height: 1200 }]) {
    const html = renderReportShell(F.ferryDashboard(state));
    assert.match(html, /^<div class='cty kd kd-shell'/);
    assert.doesNotMatch(html, /NaN|undefined|\[object/, JSON.stringify(state));
    assert.equal(count(html, "aria-current='page'"), 1);
  }
  const base = { nav: { pages: [] }, header: { title: 'T' }, visuals: [] };
  throwsKit(() => renderReportShell(base), 'shell.nav.pages', /1 to 12/);
  const pages = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `Page ${i}` }));
  assert.equal(count(renderReportShell({ ...base, nav: { pages: pages(12) } }), "class='cty-nav__item'"), 12);
  throwsKit(() => renderReportShell({ ...base, nav: { pages: pages(13) } }), 'shell.nav.pages');
  assert.ok(Object.keys(SHELL_NAV_ICONS).includes('dot'));
});

test('report shell: errors name the path of the bad value', () => {
  const base = () => ({ nav: { pages: [{ id: 'a', label: 'A' }] }, header: { title: 'T' }, visuals: [{ id: 'v', x: 236, y: 98, w: 200, h: 100, html: '<p>slot</p>' }] });
  assert.match(renderReportShell(base()), /<p>slot<\/p>/);
  const bad = (change, path, pattern) => { const b = base(); change(b); throwsKit(() => renderReportShell(b), path, pattern); };
  bad((b) => { b.visuals[0].x = 'left'; }, 'shell.visuals[0].x', /finite number/);
  bad((b) => { b.visuals[0].w = 0; }, 'shell.visuals[0].w', /between/);
  bad((b) => { b.visuals.push({ ...b.visuals[0] }); }, 'shell.visuals[1].id', /unique/);
  bad((b) => { b.nav.pages[0].href = 'javascript:alert(1)'; }, 'shell.nav.pages[0].href');
  bad((b) => { b.canvas = { height: 100 }; }, 'shell.canvas.height', /480/);
  bad((b) => { b.actions = [{ id: 'x', label: 'X', icon: 'rocket' }]; }, 'shell.actions[0].icon', /filter, bell/);
  bad((b) => { delete b.visuals[0].html; b.visuals[0].item = { type: 'gauge', input: {} }; }, 'shell.visuals[0].item.type', /stat-card/);
});

test('the city preset gives the port\'s charts and table in every view', () => {
  const inner = (html, key) => html.split(`data-visual='${key}'`)[1]?.split("class='cty-v'")[0].replace(/^[^>]*>/, '');
  for (const [state, key] of [['base', 'lineChart'], ['compare', 'columnChart'], ['ranking', 'table']]) {
    const c = CASES['report-shell/executive-summary'];
    const port = inner(c.port(state), key);
    assert.ok(port?.length > 300, `${state}: port draws ${key}`);
    assert.ok(c.kit(state).includes(port.slice(0, port.lastIndexOf('</table>') > 0 ? port.lastIndexOf('</table>') : port.lastIndexOf('</svg>'))), `${state}: ${key} differs from the port`);
  }
});

test('tile slicer: every tile draws its own gradient, whatever the ids and the prefix', () => {
  const two = { title: 'T', tiles: [{ id: 'a b', label: 'A', colors: ['#111111', '#222222'] }, { id: 'a_b', label: 'B', colors: ['#333333', '#444444'] }] };
  const html = renderTileSlicer(two, { idPrefix: 'my page' });
  const ids = [...html.matchAll(/<linearGradient id='([^']*)'/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, 2, 'similar tile ids do not share a gradient');
  assert.deepEqual([...html.matchAll(/url\(#([^)]*)\)/g)].map((m) => m[1]), ids);
  for (const id of ids) assert.doesNotMatch(id, /\s/, 'a space would break url(#...)');
});

test('report shell: a low canvas keeps the sidebar section inside the frame and clear of the navigation', () => {
  const shell = (height, pages, support = { label: 'SUPPORT', action: { id: 'help', label: 'Help' } }) => renderReportShell({ canvas: { height }, nav: { pages: Array.from({ length: pages }, (_, i) => ({ id: `p${i}`, label: `Page ${i}` })) }, support, header: { title: 'T' }, visuals: [] });
  const y = (html, key) => { const m = html.match(new RegExp(`data-visual='${key}' style='--x:[\\d.]+;--y:([\\d.]+);--w:[\\d.]+;--h:([\\d.]+)`)); return { top: Number(m[1]), bottom: Number(m[1]) + Number(m[2]) }; };
  const label = (html) => Number(html.match(/<text x='29' y='([\d.]+)'/)[1]);
  assert.equal(y(shell(720, 5), 'tutorial').top, 591.11, "the author's place at the author's height");
  assert.equal(label(shell(720, 5)), 580.4);
  assert.equal(y(shell(1200, 5), 'tutorial').top, 591.11, 'a taller canvas keeps it');
  for (const [height, pages] of [[480, 5], [500, 8], [560, 12], [700, 12]]) {
    const html = shell(height, pages);
    assert.ok(y(html, 'tutorial').bottom <= height, `${height} px, ${pages} pages: the button is inside`);
    assert.ok(label(html) - 12 >= y(html, 'nav').bottom, `${height} px, ${pages} pages: the label is below the navigation`);
    assert.ok(label(html) < y(html, 'tutorial').top, `${height} px, ${pages} pages: the label is above the button`);
  }
  throwsKit(() => shell(480, 12), 'shell.canvas.height', /at least \d+ for 12 pages and a sidebar section/);
  assert.match(renderReportShell({ canvas: { height: 480 }, nav: { pages: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, label: 'P' })) }, header: { title: 'T' }, visuals: [] }), /kd-shell/, 'without the section the low canvas is fine');
});

test('ids: two on one page keep their own names and shapes', () => {
  const first = renderTileSlicer(EXAMPLE_TILE_SLICER);
  const second = renderTileSlicer({ ...clone(EXAMPLE_TILE_SLICER), title: 'Another one' });
  const ids = (html) => [...html.matchAll(/ id='([^']*)'/g)].map((m) => m[1]);
  assert.equal(ids(first).filter((id) => ids(second).includes(id)).length, 0, 'no id is used twice');
  const named = second.match(/aria-labelledby='([^']*)'/)[1];
  assert.match(second, new RegExp(`id='${named.replace('.', '\\.')}'>Another one<`));
  assert.match(native.renderTileSlicer([], null), /aria-labelledby='cty-tiles-title'/, 'the port keeps its id');
  // The frame clips to its own height: shells of different heights must not share the clip.
  const clip = (height) => renderReportShell({ canvas: { height }, nav: { pages: [{ id: 'a', label: 'A' }] }, header: { title: 'T' }, visuals: [] }).match(/<clipPath id='([^']*)'/)[1];
  assert.equal(clip(720), 'cty-clip');
  assert.notEqual(clip(1200), clip(720));
});

test('names from Object.prototype are refused like any unknown name', () => {
  for (const name of ['constructor', 'toString', '__proto__']) {
    throwsKit(() => renderKitItem(name, {}), 'item.type', /one of stat-card/);
    throwsKit(() => icon(name, { bell: '<path/>' }, 'icon'), 'icon', /one of the icons bell/);
  }
  throwsKit(() => palette({ good: '#fff' }, { constructor: '#000' }), 'opts.palette.constructor', /colour roles good/);
});

// ------------------------------------------------------------------ filter panel
test('filter panel: single and multiple choice, the chosen values and what is written for them', () => {
  const html = renderFilterPanel(EXAMPLE_FILTER_PANEL, { idPrefix: 'fp' });
  assert.deepEqual(filterValues(EXAMPLE_FILTER_PANEL), { season: 'summer-2026', route: ['kestrel', 'tidewater'] });
  assert.match(html, /<select data-filter='season'[^>]*><option value=''>All seasons<\/option><option value='summer-2026' selected>/);
  assert.equal(count(html, "type='checkbox'"), 5);
  assert.equal(count(html, ' checked>'), 2);
  assert.match(html, /data-filter-summary='route'[^>]*>Kestrel Sound, Tidewater Loop</, 'two chosen labels are written out');
  assert.match(html, /data-filter-count='route'>\(2\)</);
  const three = clone(EXAMPLE_FILTER_PANEL);
  three.groups[1].value = ['kestrel', 'marrow', 'skerries'];
  assert.match(renderFilterPanel(three), /data-filter-summary='route'[^>]*>3 selected</);
  three.groups[1].value = [];
  three.groups[0].value = null;
  const none = renderFilterPanel(three);
  assert.match(none, /data-filter-summary='route'[^>]*>All routes</);
  assert.match(none, /data-filter-action='clear'[^>]*aria-disabled='true'/, 'nothing chosen: nothing to clear');
  assert.deepEqual(filterValues(three), { season: null, route: [] });
});

test('filter panel: names, descriptions and states are in the markup for assistive technology', () => {
  const html = renderFilterPanel(EXAMPLE_FILTER_PANEL, { idPrefix: 'fp' });
  const ids = [...html.matchAll(/ id='([^']*)'/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'every id once');
  for (const ref of [...html.matchAll(/ aria-(?:labelledby|describedby)='([^']*)'/g)].map((m) => m[1])) assert.ok(ids.includes(ref), `${ref} points at an element`);
  assert.match(html, /class='kd-filter' role='group' aria-labelledby='fp-title'/);
  assert.match(html, /id='fp-title' role='heading' aria-level='2'>Filters</);
  assert.match(html, /<div class='kd-filter__list' role='group' aria-labelledby='fp-label-1' aria-describedby='fp-hint-1'/);
  assert.match(html, /<select data-filter='season' data-kd-focus='g0' aria-describedby='fp-hint-0'>/);
  assert.match(html, /role='status' aria-live='polite'/, 'the summary of active filters is announced');
  assert.match(html, /data-filter-action='clear'[^>]*aria-disabled='false'/);
  assert.match(html, /data-filter-mode='instant'/);
  const staged = renderFilterPanel({ ...clone(EXAMPLE_FILTER_PANEL), actions: { apply: 'Apply' } });
  assert.match(staged, /data-filter-mode='apply'/);
  assert.match(staged, /data-filter-action='apply'[^>]*aria-disabled='true'>Apply</, 'Apply waits for a change');
  const a = renderFilterPanel(EXAMPLE_FILTER_PANEL);
  const b = renderFilterPanel(EXAMPLE_FILTER_PANEL);
  assert.equal([...a.matchAll(/ id='([^']*)'/g)].filter((m) => b.includes(` id='${m[1]}'`)).length, 0, 'two panels on one page share no id');
});

test('filter panel: optional parts leave nothing behind, wrong parts are named', () => {
  const bare = renderFilterPanel({ title: 'T', groups: [{ id: 'g', label: 'G', options: [{ id: 'a' }, { id: 'b', label: 'B' }], none: { option: false } }], summary: false, actions: { clear: false } });
  assert.doesNotMatch(bare, /undefined|null|NaN|\[object|<option value=''>|kd-filter__actions|role='status'|aria-describedby/);
  assert.match(bare, /<option value='a' selected>a<\/option>/, 'a required choice starts at the first option; a missing label shows the id');
  const bad = (change, path, pattern) => { const b = clone(EXAMPLE_FILTER_PANEL); change(b); throwsKit(() => renderFilterPanel(b), path, pattern); };
  bad((b) => { delete b.title; }, 'filter.title');
  bad((b) => { b.groups = []; }, 'filter.groups', /1 to 8/);
  bad((b) => { b.groups[0].value = 'spring-2031'; }, 'filter.groups[0].value', /option ids of group "season"/);
  bad((b) => { b.groups[0].value = ['summer-2026']; }, 'filter.groups[0].value', /single choice/);
  bad((b) => { b.groups[1].value = 'kestrel'; }, 'filter.groups[1].value', /an array/);
  bad((b) => { b.groups[1].id = 'season'; }, 'filter.groups[1].id', /unique/);
  bad((b) => { b.groups[1].options.push({ id: 'kestrel', label: 'Again' }); }, 'filter.groups[1].options[5].id', /unique/);
  bad((b) => { b.groups[0].type = 'range'; }, 'filter.groups[0].type', /single, multiple/);
  bad((b) => { b.groups[0].color = 'red;x:y'; }, 'filter.groups[0].color', /colour/);
  throwsKit(() => renderFilterPanel(EXAMPLE_FILTER_PANEL, { idPrefix: "x' onload='1" }), 'opts.idPrefix');
  for (const [name, input] of Object.entries(F.FERRY_FILTERS)) assert.doesNotMatch(renderFilterPanel(input), /undefined|NaN|\[object/, name);
});

test('filter panel over a report shell: a dialog with the port\'s parts, opened from plain data', () => {
  const pane = renderFilterOverlay(EXAMPLE_FILTER_PANEL, { idPrefix: 'fp' });
  assert.match(pane, /^<div class='cty-panel kd-panel' data-panel='filter' role='dialog' aria-modal='true' aria-labelledby='fp-title'>/);
  for (const part of ['dim', 'backdrop', 'panel', 'close']) assert.equal(count(pane, `data-visual='${part}'`), 1, part);
  assert.match(pane, /class='cty-close' data-action='close' aria-label='Close filters'/);
  assert.doesNotMatch(pane, /data-visual='slicer-/, 'controls sit under their labels unless the caller places them');
  const placed = renderFilterOverlay({ ...clone(EXAMPLE_FILTER_PANEL), groups: [{ ...EXAMPLE_FILTER_PANEL.groups[0], at: { x: 222.5, y: 144.44, w: 183.33, h: 43.33 } }] });
  assert.match(placed, /data-visual='slicer-0' style='--x:222.5;--y:144.44;--w:183.33;--h:43.33;--z:0'><label class='cty-slicer'>/);
  assert.doesNotMatch(renderFilterPanel({ ...clone(EXAMPLE_FILTER_PANEL), groups: [{ ...EXAMPLE_FILTER_PANEL.groups[0], at: { x: 222.5, y: 144.44, w: 183.33, h: 43.33 } }] }), /slicer-0/, 'the block form keeps the control in its group');
  const shell = renderReportShell({ ...F.ferryDashboard({ panel: 'filter', filters: { season: null, route: ['marrow'] } }) });
  assert.equal(count(shell, "role='dialog'"), 1);
  assert.match(shell, /data-action='filter' aria-haspopup='dialog' aria-expanded='true'/);
  assert.match(renderReportShell(F.ferryDashboard()), /data-action='filter' aria-haspopup='dialog' aria-expanded='false'/);
  assert.doesNotMatch(renderReportShell(F.ferryDashboard()), /kd-panel/);
  throwsKit(() => renderReportShell({ ...F.ferryDashboard(), overlay: { item: { type: 'toString', input: {} } } }), 'shell.overlay.item.type', /one of filter-panel, notification-panel/);
});

// ------------------------------------------------------------------ notification panel
test('notification panel: a missing text leaves no element and no "undefined"', () => {
  const html = renderNotificationPanel({ title: 'Notices', items: [{ title: 'Ramp closed' }] }, { idPrefix: 'n' });
  assert.doesNotMatch(html, /undefined|null|NaN|\[object/);
  for (const part of ['cnp-sub', 'cnp-context', 'cnp-badge', 'cnp-label', 'cnp-meta', 'cnp-text', 'cnp-card--light', 'kd-notes__empty']) assert.equal(html.includes(part), false, `${part} is left out`);
  assert.match(html, /<li class="cnp-card" data-tone="blue"><div class="cnp-card-top"><div class="cnp-tag"><svg class="cnp-icon"[^>]*stroke="#66B2FF"[^>]*>.+?<\/svg><\/div><\/div><h3 class="cnp-title">Ramp closed<\/h3><\/li>/, 'tone info and its icon are the defaults');
  assert.match(html, /<section class="cnp" aria-labelledby="n-h"><div class="cnp-panel"><header class="cnp-head"><h2 class="cnp-h" id="n-h">Notices<\/h2><\/header>/);
  const one = renderNotificationPanel({ title: 'T', subtitle: 'All routes', items: [{ title: 'A', meta: 'Today' }] });
  assert.match(one, /<div class="cnp-sub"><span class="cnp-context">All routes<\/span><\/div>/);
  assert.match(one, /<\/div><span class="cnp-meta">Today<\/span><\/div>/);
  for (const [name, input] of Object.entries(F.FERRY_NOTICES)) assert.doesNotMatch(renderNotificationPanel(input), /undefined|NaN|\[object/, name);
});

test('notification panel: a missing or wrong part is named', () => {
  const bad = (change, path, pattern) => { const b = clone(EXAMPLE_NOTIFICATION_PANEL); change(b); throwsKit(() => renderNotificationPanel(b), path, pattern); };
  throwsKit(() => renderNotificationPanel(undefined), 'notifications', /an object/);
  bad((b) => { delete b.title; }, 'notifications.title', /non-empty string/);
  bad((b) => { delete b.items; }, 'notifications.items', /an array/);
  bad((b) => { delete b.items[1].title; }, 'notifications.items[1].title', /non-empty string/);
  bad((b) => { b.items[0].tone = 'red'; }, 'notifications.items[0].tone', /critical, warning, info/);
  bad((b) => { b.items[0].icon = 'rocket'; }, 'notifications.items[0].icon', /one of the icons trend, star/);
  bad((b) => { b.items[0].body = [{ em: 'x' }]; }, 'notifications.items[0].body[0]', /value, strong/);
  bad((b) => { b.items[0].body = [{ value: 'x', tone: 'green' }]; }, 'notifications.items[0].body[0].tone');
  bad((b) => { b.footer = { label: 'Tip' }; }, 'notifications.footer.title');
  bad((b) => { b.badge = { tone: 'critical' }; }, 'notifications.badge.text');
  bad((b) => { b.items = Array.from({ length: 9 }, () => ({ title: 'x' })); }, 'notifications.items', /0 to 8/);
  throwsKit(() => renderNotificationPanel(EXAMPLE_NOTIFICATION_PANEL, { height: 'tall' }), 'opts.height');
});

test('notification panel: empty state, more than three cards, sizes and the pane over a shell', () => {
  const empty = renderNotificationPanel({ title: 'Notices', items: [] }, { idPrefix: 'n' });
  assert.match(empty, /<ul class="cnp-cards" role="list"><li class="kd-notes__empty" role="status">No notifications<\/li><\/ul>/);
  assert.match(renderNotificationPanel(F.FERRY_NOTICES.empty), /role="status">No notices for the routes you chose\.</);
  const six = renderNotificationPanel(F.FERRY_NOTICES.six, { idPrefix: 'n' });
  assert.equal(count(six, '<li class="cnp-card"'), 6);
  assert.match(six, /<ul class="cnp-cards" role="list" tabindex="0" aria-label="Service notices">/, 'a list that scrolls is a Tab stop with a name');
  assert.doesNotMatch(renderNotificationPanel(F.FERRY_NOTICES.six, { height: 'auto' }), /tabindex/);
  assert.doesNotMatch(renderNotificationPanel(EXAMPLE_NOTIFICATION_PANEL), /tabindex|style=/);
  assert.match(renderNotificationPanel(EXAMPLE_NOTIFICATION_PANEL, { width: 320, height: 'auto' }), /<section class="cnp" aria-labelledby="[^"]*" style="--cnp-width:320px;--cnp-height:auto">/);
  assert.match(six, /<path d='M3 17l1\.5 4h15L21 17z'\/>/, 'an icon from path data');
  const pane = renderNotificationOverlay(EXAMPLE_NOTIFICATION_PANEL, { idPrefix: 'n' });
  assert.match(pane, /^<div class='cty-panel kd-panel' data-panel='notifications' role='dialog' aria-modal='true' aria-labelledby='n-h'>/);
  assert.match(pane, /id="n-h">Service notices</);
  assert.match(pane, /aria-label='Close notifications'/);
  const shell = renderReportShell(F.ferryDashboard({ panel: 'notifications' }));
  assert.equal(count(shell, "role='dialog'"), 1);
  assert.match(shell, /data-action='notifications' aria-haspopup='dialog' aria-expanded='true'/);
});

// ------------------------------------------------------------------ insight panel
test('insight panel: highlighted values, the rule colour, the explanation and the heading level', () => {
  const html = renderInsightPanel(EXAMPLE_INSIGHT_PANEL, { bare: true });
  assert.match(html, /^<section class="cpi"><div class="cpi-box"><h3 class="cpi-head">Kestrel Sound runs ahead of the network<\/h3><p class="cpi-text">On-time departures reached <span class="cpi-em">92\.4 %<\/span>, <span class="cpi-em" data-tone="good">3\.3 points above<\/span>/);
  assert.match(html, /<span class="cpi-strong">3 of 4 measures<\/span> beat the average\.<\/p><p class="cpi-text kd-insight__why">Each measure is compared/);
  const plain = renderInsightPanel({ title: 'T', body: 'B' }, { bare: true, headingLevel: 2 });
  assert.equal(plain, '<section class="cpi"><div class="cpi-box"><h2 class="cpi-head">T</h2><p class="cpi-text">B</p></div></section>', 'no explanation: no second paragraph');
  assert.match(renderInsightPanel({ title: 'T', body: 'B', tone: 'bad' }, { bare: true }), /^<section class="cpi" data-kd-tone="bad">/);
  throwsKit(() => renderInsightPanel({ body: 'B' }), 'insight.title');
  throwsKit(() => renderInsightPanel({ title: 'T' }), 'insight.body', /text or an array/);
  throwsKit(() => renderInsightPanel({ title: 'T', body: [{ em: 'x' }] }), 'insight.body[0]', /value, strong/);
  throwsKit(() => renderInsightPanel({ title: 'T', body: [{ value: 'x', tone: 'blue' }] }), 'insight.body[0].tone', /accent, good, bad/);
  throwsKit(() => renderInsightPanel({ title: 'T', body: 'B', tone: 'warm' }), 'insight.tone');
  throwsKit(() => renderInsightPanel({ title: 'T', body: 'B' }, { headingLevel: 7 }), 'opts.headingLevel');
  for (const [name, input] of Object.entries(F.FERRY_INSIGHTS)) assert.doesNotMatch(renderInsightPanel(input), /undefined|NaN|\[object/, name);
  assert.match(renderReportShell({ nav: { pages: [{ id: 'a', label: 'A' }] }, header: { title: 'T' }, visuals: [{ id: 'why', x: 236, y: 98, w: 471, h: 210, item: { type: 'insight-panel', input: EXAMPLE_INSIGHT_PANEL } }] }), /data-kd-type='insight-panel'[^>]*><section class="cpi">/, 'the shell takes it as an item');
});

// ------------------------------------------------------------------ data table (original code, no port)
const routes = () => clone(F.FERRY_TABLES.base);
const order = (input) => tableView(input).rows.map((r) => r.id);

test('data table: original work with its ideas named, nothing copied', () => {
  const d = dataTable.DERIVED_FROM;
  assert.equal(d.original, true);
  assert.deepEqual(d.copied, []);
  const matrix = JSON.parse(readFileSync(new URL('../../catalog/high-star-opportunity-matrix.json', import.meta.url), 'utf8'));
  for (const idea of d.ideasFrom) assert.ok(matrix.records.some((r) => r.id === idea.split(' ')[0]), `${idea} is a record of the sweep`);
});

test('data table: columns from a definition, numbers right-aligned with tabular figures, every cell labelled', () => {
  const html = renderDataTable(EXAMPLE_DATA_TABLE, { idPrefix: 't' });
  assert.match(html, /<table role='table' id='t-grid' aria-labelledby='t-cap' aria-describedby='t-status'>/);
  assert.equal(count(html, "role='columnheader' scope='col'"), 5);
  assert.match(html, /<th role='rowheader' scope='row' class='kd-table__first' data-label='Route' data-align='start'>Marrow Point – Old Quay<\/th>/, 'the first column names the row');
  assert.match(html, /<td role='cell' data-label='On time' data-align='end' data-num=''>94\.8 %<\/td>/);
  assert.match(html, /<td role='cell' data-label='Change' data-align='end' data-num='' data-tone='bad'>−2\.4 pts<\/td>/);
  assert.match(html, /<td role='cell' data-label='Passengers' data-align='end' data-num=''>184,200<\/td>/);
  assert.match(html, /data-label='Vessel class' data-align='start'>–<\/td>/, 'a missing value is a dash');
  assert.doesNotMatch(html, /undefined|NaN|null|\[object/);
  const css = readFileSync(new URL('../kit/dashboard/kit-table.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-align='end'\] \{ text-align: right; \}/);
  assert.match(css, /\[data-num\] \{ font-variant-numeric: tabular-nums; \}/);
  assert.match(css, /@container \(max-width: 520px\)[\s\S]*content: attr\(data-label\)/, 'narrow: each value carries its column label');
  assert.match(css, /\.kd-table__first \{ position: sticky; left: 0;/);
  assert.equal(formatNumber(-1234567.891, { decimals: 2 }), '−1,234,567.89');
  assert.equal(formatNumber(-0.04, { decimals: 1, signed: true }), '0.0', 'a rounded zero has no sign');
  assert.equal(formatNumber(1234.5, { decimals: 1, group: ' ', decimal: ',', prefix: '€ ' }), '€ 1 234,5');
});

test('data table: sorting by state, with aria-sort, missing values last and ties in the given order', () => {
  const t = routes();
  t.state = { sort: { key: 'punctuality', dir: 'asc' }, pageSize: 20 };
  assert.deepEqual(order(t).slice(0, 2), ['outer', 'skerries']);
  const html = renderDataTable(t);
  assert.equal(count(html, "aria-sort='ascending'"), 1);
  assert.equal(count(html, "aria-sort='none'"), 3);
  assert.match(html, /<th role='columnheader' scope='col' data-align='start'><span>Vessel class<\/span><\/th>/, 'a column that cannot be sorted has no button and no aria-sort');
  const view = tableView(t);
  assert.deepEqual(nextTableState(view, { type: 'sort', key: 'punctuality' }).sort, { key: 'punctuality', dir: 'desc' });
  assert.equal(nextTableState(tableView({ ...t, state: { sort: { key: 'punctuality', dir: 'desc' } } }), { type: 'sort', key: 'punctuality' }).sort, null, 'third press: original order');
  assert.deepEqual(nextTableState(view, { type: 'sort', key: 'route' }).sort, { key: 'route', dir: 'asc' });
  assert.equal(nextTableState(view, { type: 'sort', key: 'vessel' }), view.state, 'not sortable: no change');
  const gaps = { caption: 'T', columns: [{ key: 'n', label: 'N' }, { key: 'v', label: 'V', format: {} }], rows: [{ n: 'a', v: 2 }, { n: 'b', v: null }, { n: 'c', v: 10 }, { n: 'd', v: 2 }] };
  assert.deepEqual(order({ ...gaps, state: { sort: { key: 'v', dir: 'asc' } } }), ['0', '3', '2', '1']);
  assert.deepEqual(order({ ...gaps, state: { sort: { key: 'v', dir: 'desc' } } }), ['2', '0', '3', '1'], 'the gap stays last, the tie keeps its order');
  const names = { caption: 'T', columns: [{ key: 'n', label: 'N' }], rows: [{ n: 'Route 10' }, { n: 'route 9' }, { n: 'Route 2' }], state: { sort: { key: 'n', dir: 'asc' } } };
  assert.deepEqual(order(names), ['2', '1', '0'], 'text sorts without regard to case and with numbers as numbers');
});

test('data table: plain numbers sort by value without a `format` too, before text; numbers in quotes stay text', () => {
  const cells = (values, dir = 'asc') => tableView({ caption: 'T', columns: [{ key: 'n', label: 'N' }, { key: 'v', label: 'V' }], rows: values.map((v, i) => ({ n: `row ${i}`, v })), state: { sort: { key: 'v', dir }, pageSize: 50 } }).rows.map((r) => r.cells[1]);
  assert.deepEqual(cells([1.5, 1.25, -3, null, -10, 100, 20, 0]), ['-10', '-3', '0', '1.25', '1.5', '20', '100', '–']);
  assert.deepEqual(cells([1.5, 1.25, -3, null, -10, 100, 20, 0], 'desc'), ['100', '20', '1.5', '1.25', '0', '-3', '-10', '–']);
  assert.deepEqual(cells([1e21, 5, 1e-7, 0.5]), ['1e-7', '0.5', '5', '1e+21'], 'whatever way a number is written');
  // One order for a mixed column: without it the result would depend on the order the rows came in.
  const mixed = [10, 'n/a', 2, 'closed', -1, '7'];
  for (const values of [mixed, [...mixed].reverse(), [...mixed].sort()]) assert.deepEqual(cells(values), ['-1', '2', '10', '7', 'closed', 'n/a']);
  assert.deepEqual(cells(['1.10', '1.9', '1.2']), ['1.2', '1.9', '1.10'], 'text such as a version keeps the order of versions');
});

test('data table: the filter finds a number as it is drawn and as it is typed', () => {
  const rows = [{ id: 'a', n: 'Kestrel', v: 1234.56 }, { id: 'b', n: 'Marrow', v: -2.4 }, { id: 'c', n: 'Two-ended', v: null }, { id: 'd', n: 'Skerries', v: 5 }];
  const found = (filter, format = { decimals: 1 }) => tableView({ caption: 'T', columns: [{ key: 'n', label: 'N' }, { key: 'v', label: 'V', format }], rows, state: { filter } }).rows.map((r) => r.id).join('');
  assert.equal(found('1,234.6'), 'a', 'as drawn');
  assert.equal(found('1234.6'), 'a', 'without the thousands separator');
  assert.equal(found('kestrel 1234'), 'a', 'together with a word');
  assert.equal(found('−2.4') + found('-2.4'), 'bb', 'with the minus sign that is drawn and with the hyphen of the keyboard');
  assert.equal(found('1234.56'), '', 'digits that nobody sees are not searched');
  const euro = { decimals: 1, group: '.', decimal: ',', prefix: '€ ', suffix: ' k' };
  assert.equal(found('1.234,6', euro) + found('1234,6', euro) + found('-2,4', euro), 'aab', 'with the signs of the column, and past a prefix');
  assert.equal(found('12345'), '', 'and nothing else');
});

test('number format: one sign for thousands and decimals is refused, in the table, the bar list and the function', () => {
  const table = (format) => () => renderDataTable({ caption: 'T', columns: [{ key: 'v', label: 'V', format }], rows: [{ v: 1234.5 }] });
  const bars = (format) => () => kit.renderBarList({ title: 'T', format, items: [{ label: 'a', value: 1234.5 }] });
  for (const same of [{ decimals: 1, group: '.' }, { decimals: 1, decimal: ',' }, { decimals: 2, group: ',', decimal: ',' }]) {
    throwsKit(table(same), 'table.columns[0].format.decimal', /another sign than `group`/);
    throwsKit(bars(same), 'barList.format.decimal', /another sign than `group`/);
    throwsKit(() => formatNumber(1234.5, same), 'format.decimal');
  }
  assert.match(table({ decimals: 1, group: '.', decimal: ',' })(), />1\.234,5</);
  assert.match(table({ decimals: 1, group: false, decimal: ',' })(), />1234,5</);
  assert.match(table({ group: '.' })(), />1\.235</, 'without decimals there is no decimal sign to mix up');
  assert.match(bars({ decimals: 1, group: ' ', decimal: ',' })(), />1 234,5</);
});

test('data table: a row without an id never takes the id of another row', () => {
  const ids = (...given) => tableView({ caption: 'T', columns: [{ key: 'n', label: 'N' }], rows: given.map((id) => ({ ...(id === undefined ? {} : { id }), n: 'x' })) }).rows.map((r) => r.id);
  assert.deepEqual(ids(undefined, undefined), ['0', '1'], 'its position');
  assert.deepEqual(ids(1, undefined), ['1', '#1'], 'the position is taken');
  assert.deepEqual(ids(undefined, 0, '#0', undefined), ['##0', '0', '#0', '3'], 'before and after the row that has it');
  throwsKit(() => ids(1, undefined, '1'), 'table.rows[2].id', /unique/);
  const chosen = tableView({ caption: 'T', columns: [{ key: 'n', label: 'N' }], rows: [{ id: 1, n: 'x' }, { n: 'y' }], features: { selection: true }, state: { selected: ['#1'] } });
  assert.equal(chosen.selectedCount, 1);
  assert.match(renderDataTable({ caption: 'T', columns: [{ key: 'n', label: 'N' }], rows: [{ id: 1, n: 'x' }, { n: 'y' }], features: { selection: true }, state: { selected: ['#1'] } }), /data-row='#1' data-selected>/);
});

test('data table: text filter, pages and the counts that are shown', () => {
  const t = routes();
  t.state = { filter: 'CATAMARAN', pageSize: 3 };
  const v = tableView(t);
  assert.equal(v.matched, 5);
  assert.equal(v.total, 9);
  assert.equal(v.pages, 2);
  assert.equal(v.rows.length, 3);
  assert.match(renderDataTable(t), /role='status' aria-live='polite'>0 selected · 1–3 of 5 matching rows \(9 in all\)</);
  const typed = (filter) => /class='kd-table__status'[^>]* data-filter='([^']*)'/.exec(renderDataTable({ ...t, state: { filter } }))?.[1];
  assert.deepEqual([typed('CATAMARAN'), typed(' <b> two '), typed('  '), typed()], ['CATAMARAN', '&lt;b&gt; two', '', ''], 'the words for paper, where the field is hidden');
  assert.match(renderDataTable(t), /data-table-page='prev' data-kd-focus='prev' aria-disabled='true'>Previous<\/button><span class='kd-table__page'>Page 1 of 2<\/span><button type='button' class='kd-table__btn' data-table-page='next' data-kd-focus='next' aria-disabled='false'>/);
  const second = tableView({ ...t, state: nextTableState(v, { type: 'page', page: 'next' }) });
  assert.deepEqual([second.state.page, second.rows.length, second.from, second.to], [2, 2, 4, 5]);
  assert.equal(nextTableState(second, { type: 'page', page: 'next' }).page, 2, 'no page after the last');
  assert.equal(tableView({ ...t, state: { ...t.state, page: 99 } }).state.page, 2, 'a page beyond the end is the last page');
  assert.equal(nextTableState(second, { type: 'filter', value: 'double' }).page, 1, 'a new filter starts at page 1');
  assert.equal(tableView({ ...t, state: { filter: 'catamaran 94.8' } }).matched, 1, 'every word must be found; numbers are searched as drawn');
  assert.doesNotMatch(renderDataTable({ ...t, features: { pagination: false } }), /kd-table__pager/);
  assert.equal(tableView({ ...t, state: {}, features: { pagination: false } }).rows.length, 9);
  assert.doesNotMatch(renderDataTable({ ...t, features: { filter: false } }), /type='search'/);
});

test('data table: selection with a count, across pages and filters', () => {
  const t = routes();
  const html = renderDataTable(t);
  assert.match(html, /role='status' aria-live='polite'>2 selected · 1–5 of 9 rows</);
  assert.equal(count(html, "type='checkbox' data-table-select="), 5);
  assert.match(html, /<tr role='row' data-row='saltmarsh' data-selected><td role='cell' class='kd-table__sel'><input type='checkbox' data-table-select='saltmarsh' data-kd-focus='sel-saltmarsh' aria-label='Select Saltmarsh Shuttle' checked>/);
  assert.match(html, /data-table-select-page data-kd-focus='sel-page' aria-label='Select all rows on this page' aria-checked='mixed' data-mixed>/);
  // "outer" is on the second page of this order.
  const v = tableView({ ...t, state: { ...t.state, selected: ['kestrel', 'outer'] } });
  assert.equal(v.pageSelection, 'some');
  const all = nextTableState(v, { type: 'select-page', checked: true });
  assert.equal(all.selected.length, 5 + 1, 'the page, plus the row chosen on another page');
  assert.equal(tableView({ ...t, state: all }).pageSelection, 'all');
  assert.deepEqual(nextTableState(tableView({ ...t, state: all }), { type: 'select-page', checked: false }).selected, ['outer'], 'clearing the page keeps the other page');
  assert.deepEqual(nextTableState(v, { type: 'select', id: 'kestrel', checked: false }).selected, ['outer']);
  assert.deepEqual(nextTableState(v, { type: 'select', id: 'marrow', checked: true }).selected, ['kestrel', 'outer', 'marrow']);
  assert.equal(tableView({ ...t, state: { selected: ['kestrel', 'gone'], filter: 'zzz' } }).selectedCount, 1, 'an id that is not a row is dropped; a filter keeps the selection');
  assert.doesNotMatch(renderDataTable({ ...t, features: {} }), /checkbox|selected ·/, 'no selection unless asked for');
});

test('data table: empty states, and wrong input named by its path', () => {
  const none = renderDataTable(F.FERRY_TABLES.empty);
  assert.match(none, /<div class='kd-table__empty'><strong>No cancellations<\/strong><span>Every sailing of today/);
  assert.doesNotMatch(none, /<table|type='search'|kd-table__pager/);
  assert.match(none, /role='status' aria-live='polite'>0 rows</);
  const miss = renderDataTable(F.FERRY_TABLES.noMatch);
  assert.match(miss, /<tbody role='rowgroup'><\/tbody>/);
  assert.match(miss, /<strong>No rows match the filter<\/strong>.*data-table-clear data-kd-focus='clear'>Clear filter<\/button>/);
  assert.match(miss, /value='hovercraft'/);
  for (const [name, input] of Object.entries(F.FERRY_TABLES)) assert.doesNotMatch(renderDataTable(input), /undefined|NaN|\[object/, name);
  const bad = (change, path, pattern) => { const b = routes(); change(b); throwsKit(() => renderDataTable(b), path, pattern); };
  bad((b) => { delete b.caption; }, 'table.caption');
  bad((b) => { b.columns = []; }, 'table.columns', /1 to 24/);
  bad((b) => { b.columns[1].key = 'route'; }, 'table.columns[1].key', /unique/);
  bad((b) => { b.columns[1].key = "x' onclick='1"; }, 'table.columns[1].key', /identifier/);
  bad((b) => { b.columns[1].align = 'right'; }, 'table.columns[1].align', /start, end, center/);
  bad((b) => { b.columns[1].format.decimals = 9; }, 'table.columns[1].format.decimals');
  bad((b) => { b.columns[0].tone = { goodWhen: 'up' }; }, 'table.columns[0].tone', /numeric column/);
  bad((b) => { b.rows[2].punctuality = '88,2'; }, 'table.rows[2].punctuality', /finite number/);
  bad((b) => { b.rows[1].id = 'kestrel'; }, 'table.rows[1].id', /unique/);
  bad((b) => { b.rows[0].route = { name: 'x' }; }, 'table.rows[0].route');
  bad((b) => { b.state.sort = { key: 'vessel' }; }, 'table.state.sort.key', /sortable column keys route, punctuality/);
  bad((b) => { b.state.pageSize = 0; }, 'table.state.pageSize');
  bad((b) => { b.labels = { nxt: 'Weiter' }; }, 'table.labels.nxt', /one of filter, sortBy/);
  assert.match(renderDataTable({ ...routes(), labels: { next: 'Weiter', page: 'Seite {page} von {pages}' } }), /Seite 1 von 2<\/span>.*>Weiter<\/button>/);
});

import { cityExecutiveShell } from '../kit/dashboard/presets/city.mjs';
import { BASE as CITY_BASE } from '../fidelity/city-dashboard/fixtures.mjs';
test('the city preset follows the port: the all-years label in the header, the same errors for a wrong city or year', () => {
  const year = (input) => cityExecutiveShell({ ...CITY_BASE, ...input }).header.context.find((c) => c.label === 'Year').value;
  assert.equal(year({ year: null, allYearsLabel: 'All years' }), 'All years');
  assert.equal(year({ year: null }), String(new Date().getFullYear()));
  assert.equal(year({ year: 2024, allYearsLabel: 'All years' }), '2024');
  assert.throws(() => cityExecutiveShell({ ...CITY_BASE, year: 2030 }), { name: 'RangeError', message: 'year 2030 has no row in data.rows' });
  assert.throws(() => cityExecutiveShell({ ...CITY_BASE, city: 'Nowhere' }), { name: 'RangeError', message: 'city "Nowhere" is not in data.cities' });
});

// ------------------------------------------------------------------ contrast (measured on the painted page: scripts/qa_kit_dashboard.py, step aa)
test('contrast: the option marks the root, leaves the markup alone and is refused when misspelt', () => {
  const marked = " data-kd-contrast='aa'";
  for (const [type, input] of Object.entries(EXAMPLES)) {
    const plain = renderKitItem(type, input, { idPrefix: 'x' });
    const aa = renderKitItem(type, input, { idPrefix: 'x', contrast: 'aa' });
    assert.equal(plain.includes('data-kd-contrast'), false, `${type}: nothing without the option`);
    assert.equal(aa, plain.replace(/>/, `${marked}>`), `${type}: one attribute on the root, nothing else`);
    assert.equal(renderKitItem(type, input, { idPrefix: 'x', contrast: 'author' }), plain);
    throwsKit(() => renderKitItem(type, input, { contrast: 'AA' }), 'opts.contrast', /author, aa/);
  }
  const page = F.ferryDashboard();
  assert.match(renderReportShell(page, { contrast: 'aa' }), /^<div class='cty kd kd-shell' data-page='overview' data-kd-contrast='aa'>/);
  assert.equal(count(renderReportShell(page, { contrast: 'aa' }), 'data-kd-contrast'), 1);
});

test('contrast: ratios as WCAG defines them, and a caller palette that cannot be read is refused', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} is not ${b}`);
  near(contrastRatio('#000000'), 21);
  near(contrastRatio('#999999'), 2.849);
  near(contrastRatio('#C75B5B'), 4.135);
  near(contrastRatio('rgb(199, 91, 91)', '#fff'), 4.135);
  near(contrastRatio('#00000080'), contrastRatio('#7F7F7F'));
  near(contrastRatio('#FFFFFF80', '#000'), contrastRatio('#808080', '#000'));
  throwsKit(() => contrastRatio('red'), 'text', /colour/);
  const own = { palette: { bad: '#C75B5B' } };
  assert.match(renderStatCard(F.FERRY_STAT_CARDS.weakest, own), /color:#C75B5B/);
  throwsKit(() => renderStatCard(F.FERRY_STAT_CARDS.weakest, { ...own, contrast: 'aa' }), 'opts.palette.bad', /4\.5:1 on white .*4\.13:1/);
  throwsKit(() => renderChartHeader(EXAMPLE_CHART_HEADER, { palette: { muted: '#999999' }, contrast: 'aa' }), 'opts.palette.muted');
  throwsKit(() => renderPageHeader(EXAMPLE_PAGE_HEADER, { palette: { accent: '#6BA8E5' }, contrast: 'aa' }), 'opts.palette.accent');
  assert.match(renderStatCard(F.FERRY_STAT_CARDS.weakest, { palette: { bad: '#B3541E' }, contrast: 'aa' }), /color:#B3541E/);
});

test('contrast: every colour of the source that the sheet replaces is one the kit really writes', () => {
  // A changed colour in a port would leave the rule without effect; the browser check then fails too.
  const css = readFileSync(new URL('../kit/dashboard/kit-contrast.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const written = [renderStatCard(F.FERRY_STAT_CARDS.weakest), renderPageHeader(EXAMPLE_PAGE_HEADER), renderFilterPanel(EXAMPLE_FILTER_PANEL)].join('');
  const wanted = [...css.matchAll(/\[(style|stroke)[*]?='([^']+)'\]/g)];
  assert.ok(wanted.length >= 10, `${wanted.length} colour selectors`);
  for (const [, attr, value] of wanted) assert.ok(written.includes(attr === 'stroke' ? `stroke='${value}'` : value), `no item writes ${attr} ${value}`);
  for (const rule of css.split('}').map((r) => r.trim()).filter(Boolean)) assert.ok(rule.startsWith("[data-kd-contrast='aa'] "), `applies without the option: ${rule.slice(0, 80)}`);
});

// ------------------------------------------------------------------ original blocks: bar list, status dot, progress ring, timeline, empty state, skeleton
const BLOCKS = ['bar-list', 'status-dot', 'tracker', 'progress-ring', 'timeline', 'empty-state', 'skeleton'];
const plainText = (html) => html.replace(/<[^>]*>/g, ' ');

test('blocks: original work with its ideas named, nothing copied', async () => {
  const matrix = JSON.parse(readFileSync(new URL('../../catalog/high-star-opportunity-matrix.json', import.meta.url), 'utf8'));
  for (const name of BLOCKS) {
    const d = (await import(`../kit/dashboard/${name}.mjs`)).DERIVED_FROM;
    assert.equal(d.original, true, name);
    assert.deepEqual(d.copied, [], name);
    assert.ok(d.ideasFrom.length > 0, name);
    for (const idea of d.ideasFrom) assert.ok(matrix.records.some((r) => r.id === idea), `${idea} is a record of the sweep`);
  }
});

test('blocks: caller strings are escaped, links are allow-listed, titles take their place in the outline', () => {
  const html = [
    kit.renderBarList({ title: HOSTILE, nameLabel: HOSTILE, items: [{ label: HOSTILE, value: 1, display: '<b>', note: HOSTILE, href: '#a' }, { label: 'b', value: 2 }], limit: 1, more: HOSTILE, sort: 'none' }),
    kit.renderStatusDot({ title: HOSTILE, items: [{ label: HOSTILE, detail: HOSTILE, hideLabel: true }] }),
    kit.renderTracker({ title: HOSTILE, display: HOSTILE.slice(0, 40), words: { good: HOSTILE }, notes: HOSTILE, from: HOSTILE, items: [{ label: HOSTILE, tone: 'good', detail: HOSTILE }] }),
    kit.renderProgressRing({ label: HOSTILE, value: 5, display: '<i>5</i>', target: 9, targetLabel: HOSTILE, caption: HOSTILE }),
    kit.renderTimeline({ title: HOSTILE, currentLabel: '<b>now</b>', items: [{ time: HOSTILE, title: HOSTILE, body: [HOSTILE, { strong: HOSTILE }], group: HOSTILE, current: true }] }),
    kit.renderEmptyState({ title: HOSTILE, text: HOSTILE, actions: [{ id: 'a', label: HOSTILE }] }),
    kit.renderSkeleton({ item: 'bar-list', label: HOSTILE }),
  ].join('');
  assert.doesNotMatch(html, /<img|<i>|<b>/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  const bad = 'javascript:alert(1)';
  throwsKit(() => kit.renderBarList({ title: 'T', items: [{ label: 'a', value: 1, href: bad }] }), 'barList.items[0].href');
  throwsKit(() => kit.renderTimeline({ title: 'T', items: [{ time: '1', title: 'a', href: bad }] }), 'timeline.items[0].href');
  throwsKit(() => kit.renderEmptyState({ title: 'T', actions: [{ id: 'a', label: 'a', href: bad }] }), 'emptyState.actions[0].href');
  for (const render of [(o) => kit.renderBarList(kit.EXAMPLE_BAR_LIST, o), (o) => kit.renderTracker(kit.EXAMPLE_TRACKER, o), (o) => kit.renderTimeline(kit.EXAMPLE_TIMELINE, o), (o) => kit.renderEmptyState(kit.EXAMPLE_EMPTY_STATE, o)]) {
    assert.match(render({}), /<h3 class='kd-block__title/);
    assert.match(render({ headingLevel: 2 }), /<h2 class='kd-block__title[^>]*>[^<]*<\/h2>/);
    throwsKit(() => render({ headingLevel: 1 }), 'opts.headingLevel');
    throwsKit(() => render({ headingLevel: 2.5 }), 'opts.headingLevel');
  }
  assert.deepEqual(blocks.BLOCK_TONES.slice().sort(), Object.keys(kit.STATUS_SHAPES).sort());
});

test('bar list: order, missing values, the scale, the ones left out and the formats', () => {
  const items = [{ label: 'a', value: 5 }, { label: 'b', value: null }, { label: 'c', value: 20 }, { label: 'd', value: 5 }, { label: 'e', value: 0 }];
  const names = (extra) => kit.barListRows({ title: 'T', items, ...extra }).rows.map((r) => r.label).join('');
  assert.equal(names(), 'cadeb');
  assert.equal(names({ sort: 'asc' }), 'eadcb');
  assert.equal(names({ sort: 'none' }), 'abcde');
  const { rows, more } = kit.barListRows({ title: 'T', items, limit: 2 });
  assert.deepEqual(rows.map((r) => r.share), [1, 0.25]);
  assert.equal(more, 3);
  assert.deepEqual(kit.barListRows({ title: 'T', items, max: 40 }).rows.map((r) => r.share), [0.5, 0.125, 0.125, 0, null]);
  assert.deepEqual(kit.barListRows({ title: 'T', items: [{ label: 'a', value: 0 }] }).rows[0].share, 0, 'only zeros: no bar, no NaN');
  const html = kit.renderBarList({ title: 'T', items, limit: 4, format: { decimals: 1, suffix: ' %' }, idPrefix: 'x' });
  assert.equal(count(html, "class='kd-bars__bar'"), 3, 'a zero has no bar');
  assert.match(html, />20\.0 %</);
  assert.match(html, /1 more not shown/);
  assert.match(html, /<ol class='kd-bars__list'/);
  assert.match(kit.renderBarList({ title: 'T', items, sort: 'none' }), /<ul class='kd-bars__list'/, 'an order that means nothing is not numbered');
  assert.match(kit.renderBarList({ title: 'T', items: [] }), /Nothing to show/);
  throwsKit(() => kit.renderBarList({ title: 'T', items: [{ label: 'a', value: -1 }] }), 'barList.items[0].value', /one direction/);
  throwsKit(() => kit.renderBarList({ title: 'T', items, max: 19 }), 'barList.max', /at least the largest value, 20/);
  throwsKit(() => kit.renderBarList({ title: 'T', items: [{ label: 'a', value: '5' }] }), 'barList.items[0].value');
  throwsKit(() => kit.renderBarList({ title: 'T', items, limit: 1.5 }), 'barList.limit');
  throwsKit(() => kit.renderBarList({ title: 'T', items, format: { decimals: 9 } }), 'barList.format.decimals');
});

test('tracker: every mark says its day and state, the legend counts, the details open', () => {
  const html = kit.renderTracker(kit.EXAMPLE_TRACKER);
  assert.equal(count(html, "<li class='kd-track__cell'"), 30);
  assert.match(html, /title='11 June: Closed, east wind, 19 m\/s'><span class='cty-sr'>11 June: Closed, east wind, 19 m\/s<\/span>/);
  assert.deepEqual([...html.matchAll(/<\/span>([^<]+) <strong>(\d+)<\/strong>/g)].map((m) => [m[1], Number(m[2])]), [['Open', 24], ['Open with delays', 2], ['Closed', 2], ['No service planned', 2]]);
  assert.match(html, /<summary>4 with a note<\/summary>/);
  assert.match(html, /<span>1 June<\/span><span>30 June<\/span>/);
  const one = kit.renderTracker({ title: 'T', words: { bad: 'Closed' }, items: [{ label: 'a', tone: 'bad' }] });
  assert.doesNotMatch(one, /<details|kd-track__figure/);
  assert.equal(count(one, '<span>a</span>'), 1, 'one mark has one end');
  throwsKit(() => kit.renderTracker({ title: 'T', items: [{ label: 'a', tone: 'bad' }] }), 'tracker.words');
  throwsKit(() => kit.renderTracker({ title: 'T', words: { good: 'Open' }, items: [{ label: 'a', tone: 'good' }, { label: 'b', tone: 'bad' }] }), 'tracker.words.bad', /tracker\.items\[1\]/);
  throwsKit(() => kit.renderTracker({ title: 'T', words: { closed: 'Closed' }, items: [{ label: 'a', tone: 'bad' }] }), 'tracker.words, a name');
  throwsKit(() => kit.renderTracker({ title: 'T', words: { good: 'Open' }, items: [{ label: 'a' }] }), 'tracker.items[0].tone');
  throwsKit(() => kit.renderTracker({ title: 'T', words: { good: 'Open' }, items: [] }), 'tracker.items');
});

test('status dot: always with words, one alone or a named list', () => {
  const one = kit.renderStatusDot({ label: 'In service', tone: 'good' });
  assert.match(one, /<span class='kd-status' data-tone='good'>/);
  assert.match(plainText(one), /In service/);
  const hidden = kit.renderStatusDot({ label: 'In service', hideLabel: true, tone: 'good' });
  assert.match(hidden, /title='In service'/);
  assert.match(hidden, /<span class='cty-sr'>In service<\/span>/);
  throwsKit(() => kit.renderStatusDot({ tone: 'good' }), 'status.label');
  throwsKit(() => kit.renderStatusDot({ items: [{ label: 'a' }] }), 'status.title');
  throwsKit(() => kit.renderStatusDot({ title: 'T', items: [] }), 'status.items');
  throwsKit(() => kit.renderStatusDot({ label: 'a', tone: 'red' }), 'status.tone', /accent, good/);
  assert.match(kit.renderStatusDot({ title: 'T', items: [{ label: 'a', hideLabel: true }] }), /data-marks/);
  assert.doesNotMatch(kit.renderStatusDot({ title: 'T', items: [{ label: 'a', hideLabel: true }, { label: 'b' }] }), /data-marks/);
});

test('progress ring: the percentage never claims what is not so, the arc never leaves the ring', () => {
  assert.deepEqual([0, 0.002, 0.005, 0.5, 0.994, 0.997, 0.99999, 1, 1.24].map((v) => kit.formatShare(v)), ['0%', '<1%', '1%', '50%', '99%', '>99%', '>99%', '100%', '124%']);
  assert.deepEqual([0.0004, 0.924, 0.9996].map((v) => kit.formatShare(v, 1)), ['<0.1%', '92.4%', '>99.9%']);
  const ring = (extra) => kit.renderProgressRing({ label: 'L', value: 50, ...extra });
  assert.match(ring(), /stroke-dasharray='50 100'/);
  assert.match(ring({ value: 124 }), /stroke-dasharray='100 100'/);
  assert.match(ring({ value: 124 }), />124%</);
  assert.doesNotMatch(ring({ value: 0 }), /kd-ring__arc/, 'nothing is not a dot');
  assert.doesNotMatch(ring({ value: null }), /kd-ring__arc/);
  assert.match(ring({ value: null }), />–</);
  assert.match(ring({ value: 6, max: 24, target: 12 }), /rotate\(180 50 50\)[\s\S]*Target 50%/);
  throwsKit(() => ring({ value: -1 }), 'ring.value');
  throwsKit(() => ring({ max: 0 }), 'ring.max', /more than 0/);
  throwsKit(() => ring({ target: 101 }), 'ring.target');
  throwsKit(() => ring({ decimals: 0.5 }), 'ring.decimals');
  throwsKit(() => ring({ display: 'far too long for a ring' }), 'ring.display');
  throwsKit(() => kit.renderProgressRing({ label: 'L', value: 1 }, { size: 20 }), 'opts.size');
});

test('timeline: the given order, times for machines, one event that is now, groups', () => {
  const html = kit.renderTimeline(kit.EXAMPLE_TIMELINE, { idPrefix: 't' });
  assert.equal(count(html, '<li '), 4);
  assert.match(html, /<time class='kd-tl__time' datetime='2026-06-29T06:10'>06:10<\/time>/);
  assert.equal(count(html, "aria-current='true'"), 1);
  assert.match(html, /<span class='kd-tl__now'>Now<\/span>/);
  const grouped = kit.renderTimeline(F.FERRY_TIMELINES.byDay, { idPrefix: 't' });
  assert.equal(count(grouped, '<ol '), 2);
  assert.match(grouped, /<h4 class='kd-tl__group' id='t-g0'>Monday 29 June<\/h4><ol class='kd-tl__list' role='list' aria-labelledby='t-g0'>/);
  const item = (extra) => () => kit.renderTimeline({ title: 'T', items: [{ time: '1', title: 'a', ...extra }] });
  for (const datetime of ['2026', '29 June', '2026-13-01', '2026-06-29 06:10', '2026-06-29T25:00', 5]) throwsKit(item({ datetime }), 'timeline.items[0].datetime');
  for (const datetime of ['2026-06', '2026-06-29', '2026-06-29T06:10Z', '2026-06-29T06:10:30+02:00']) item({ datetime })();
  for (const datetime of ['2026-02-31', '2026-02-29', '2100-02-29', '2026-04-31T06:10', '2026-11-31T06:10Z', '0000-01-01']) throwsKit(item({ datetime }), 'timeline.items[0].datetime', /a date that exists/);
  for (const datetime of ['2024-02-29', '2000-02-29T23:59', '2026-12-31', '2026-02']) item({ datetime })();
  throwsKit(() => kit.renderTimeline({ title: 'T', items: [{ time: '1', title: 'a', current: true }, { time: '2', title: 'b', current: true }] }), 'timeline.items[1].current', /one event/);
  throwsKit(() => kit.renderTimeline({ title: 'T', items: [{ title: 'a' }] }), 'timeline.items[0].time');
  assert.match(kit.renderTimeline({ title: 'T', items: [] }), /Nothing to show/);
});

test('empty state: icon by kind, status for a filter and an error, at most two actions', () => {
  const html = kit.renderEmptyState(kit.EXAMPLE_EMPTY_STATE);
  assert.match(html, /role='status'/);
  assert.equal(count(html, '<button '), 2);
  assert.equal(count(html, 'kd-empty__btn--main'), 1);
  assert.doesNotMatch(kit.renderEmptyState({ title: 'No routes yet' }), /role=|<button|kd-empty__text/);
  assert.doesNotMatch(kit.renderEmptyState({ title: 'T', icon: false }), /<svg/);
  assert.match(kit.renderEmptyState({ title: 'T', icon: { paths: ['M3 12h18'] } }), /M3 12h18/);
  assert.match(kit.renderEmptyState({ title: 'T', actions: [{ id: 'a', label: 'Status', href: '#s' }] }), /<a class='kd-empty__btn kd-empty__btn--main' href='#s'/);
  throwsKit(() => kit.renderEmptyState({ title: 'T', actions: [1, 2, 3].map((i) => ({ id: `a${i}`, label: 'x' })) }), 'emptyState.actions');
  throwsKit(() => kit.renderEmptyState({ title: 'T', kind: 'none' }), 'emptyState.kind');
  throwsKit(() => kit.renderEmptyState({ text: 'x' }), 'emptyState.title');
});

test('skeleton: every kit item has one, drawn by the item itself, with none of its words', () => {
  const others = Object.keys(KIT_RENDERERS).filter((k) => k !== 'skeleton');
  assert.deepEqual(Object.keys(kit.SKELETON_INPUTS).sort(), others.slice().sort(), 'a default shape for every item');
  const tags = (html) => [...html.matchAll(/<(\w+)/g)].map((m) => m[1]).filter((t) => t !== 'span').join(' ');
  for (const item of others) {
    const real = renderKitItem(item, EXAMPLES[item], { idPrefix: 'x' });
    const html = kit.renderSkeleton({ item, input: EXAMPLES[item] }, { idPrefix: 'x' });
    const shape = html.slice(html.indexOf("aria-hidden='true' inert>") + 25, -'</div></div></div></div>'.length);
    assert.equal(plainText(shape).trim(), '', `${item}: no readable character`);
    assert.ok(count(shape, "class='kd-bone'") > 0, `${item}: bars`);
    assert.equal(tags(shape), tags(real), `${item}: the same elements as the item`);
    const words = new Set(JSON.stringify(EXAMPLES[item]).match(/[A-Z][a-z]{4,}/g));
    for (const word of words) assert.ok(!shape.includes(word), `${item}: "${word}" is still in the markup`);
    assert.doesNotMatch(shape, / (?:aria-label|role|title|href|src|data-(?:action|card|view|order|label|row|kd-focus|filter[a-z-]*|table-[a-z-]*))=/, item);
    assert.doesNotMatch(kit.renderSkeleton({ item }).replace(/\u2007/g, ''), /xx|NaN|undefined/, `${item}: default shape`);
  }
  assert.match(kit.renderSkeleton({ item: 'stat-card' }), /<span class='cty-sr' role='status'>Loading<\/span>/);
  assert.match(kit.renderSkeleton({ item: 'block', height: 225 }), /height:225px/);
  assert.match(kit.renderSkeleton({ item: 'progress-ring', itemOpts: { size: 80 } }), /--kd-ring:80px/);
  for (const item of ['skeleton', 'chart', 'constructor']) throwsKit(() => kit.renderSkeleton({ item }), 'skeleton.item', /one of block, stat-card/);
  throwsKit(() => kit.renderSkeleton({ item: 'bar-list', input: { title: 'T' } }), 'barList.items');
});

test('skeleton: bars keep the length of the words and break where the words break', () => {
  const html = kit.renderSkeleton({ item: 'status-dot', input: { label: 'Kestrel & Sound', detail: 'in service' } });
  const bars = [...html.matchAll(/<span class='kd-bone'>([^<]*)<\/span>/g)].map((m) => m[1].replace(/\u2007/g, 'x'));
  assert.deepEqual(bars, ['xxxxxxx x xxxxx', 'xx xxxxxxx'], 'an entity counts as one character');
});

test('skeleton in a report shell: the frame stacks like the item that is loading', () => {
  const page = (item) => renderReportShell({ nav: { pages: [{ id: 'a', label: 'A' }] }, header: { title: 'T' }, visuals: [{ id: 'v', x: 236, y: 98, w: 222, h: 173, item }] });
  const frame = (html) => html.match(/<div[^>]*data-kd-id='v'[^>]*>/)[0];
  for (const item of ['stat-card', 'tile-slicer', 'data-table']) {
    assert.equal(frame(page({ type: 'skeleton', input: { item } })), frame(page({ type: item, input: EXAMPLES[item] })), item);
  }
  assert.match(frame(page({ type: 'skeleton', input: { item: 'stat-card' } })), /data-kd-span='1'/);
});

// ------------------------------------------------------------------ README
test('README: every link works in an exported copy too', () => {
  const index = JSON.parse(readFileSync(new URL('../../catalog/library-index.json', import.meta.url), 'utf8'));
  const exported = index.items.find((i) => i.id === 'kit-dashboard').export_files;
  const readme = readFileSync(new URL('../kit/dashboard/README.md', import.meta.url), 'utf8');
  const links = [...readme.matchAll(/\]\((?!https?:|#)([^)#]+)/g)].map((m) => new URL(m[1], 'file:///components/kit/dashboard/README.md').pathname.slice(1));
  assert.ok(links.length >= 3, `${links.length} links`);
  for (const link of links) assert.ok(exported.some((f) => f === link || (link.endsWith('/') && f.startsWith(link))), `${link} is not part of an export: name it without a link and say where it is`);
});
