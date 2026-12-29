import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeNear, searchCommands, renderTabs, mountTabs, attachMenu, attachTooltip, openDialog, openCommandMenu, createToaster, bindHotkey, OverlayError, EXAMPLE_TABS } from '../kit/overlays/index.mjs';

const view = { width: 1000, height: 800 };
const at = (left, top, width = 100, height = 30) => ({ left, top, right: left + width, bottom: top + height });

test('placeNear: the wanted side while there is room, then the other side, then the roomier one with its room', () => {
  const size = { width: 200, height: 150 };
  assert.deepEqual(placeNear(at(400, 300), size, view), { left: 350, top: 336, side: 'bottom', maxWidth: 984, maxHeight: 456, arrow: 100, hidden: false });
  assert.equal(placeNear(at(400, 700), size, view).side, 'top'); assert.equal(placeNear(at(400, 700), size, view).top, 544);
  assert.equal(placeNear(at(400, 20), size, view, { side: 'top' }).side, 'bottom');
  assert.equal(placeNear(at(850, 300), size, view, { side: 'right' }).side, 'left'); assert.equal(placeNear(at(20, 300), size, view, { side: 'left' }).side, 'right');
  const tight = placeNear(at(400, 250), { width: 200, height: 900 }, view);
  assert.equal(tight.side, 'bottom'); assert.equal(tight.maxHeight, 800 - 280 - 6 - 8); assert.equal(tight.top, 286);
  assert.equal(placeNear(at(400, 500), { width: 200, height: 900 }, view).side, 'top');
});

test('placeNear: the box is always inside the view and never on its anchor, at every corner, side and size', () => {
  let n = 0;
  for (const v of [view, { width: 390, height: 700 }, { width: 320, height: 480 }]) for (const left of [0, 3, 150, v.width - 60, v.width - 40]) for (const top of [0, 5, 200, v.height - 40, v.height - 30])
    for (const size of [{ width: 60, height: 24 }, { width: 220, height: 180 }, { width: 700, height: 1200 }]) for (const side of ['top', 'right', 'bottom', 'left']) for (const align of ['start', 'center', 'end']) {
      const anchor = at(left, top, 40); const p = placeNear(anchor, size, v, { side, align }); const name = JSON.stringify({ v, left, top, size, side, align });
      const w = Math.min(size.width, p.maxWidth); const h = Math.min(size.height, p.maxHeight);
      assert.ok(p.left >= 8 && p.top >= 8 && p.left + w <= v.width - 8 + 1e-9 && p.top + h <= v.height - 8 + 1e-9, `outside: ${name}`);
      const apart = p.left >= anchor.right || p.left + w <= anchor.left || p.top >= anchor.bottom || p.top + h <= anchor.top;
      assert.ok(apart || w === 0 || h === 0, `covers its anchor: ${name}`);
      assert.ok(p.arrow >= 0 && p.arrow <= (p.side === 'top' || p.side === 'bottom' ? w : h) + 1e-9, `arrow: ${name}`);
      n += 1;
    }
  assert.equal(n, 2700);
});

test('placeNear: alignment, and an anchor that has left the view', () => {
  const size = { width: 200, height: 50 };
  assert.equal(placeNear(at(400, 300), size, view, { align: 'start' }).left, 400); assert.equal(placeNear(at(400, 300), size, view, { align: 'end' }).left, 300);
  for (const a of [at(400, -40), at(400, 801), at(-120, 300), at(1001, 300)]) assert.equal(placeNear(a, size, view).hidden, true);
  assert.throws(() => placeNear(at(0, 0), size, view, { side: 'below' }), OverlayError); assert.throws(() => placeNear(at(0, 0), size, view, { align: 'middle' }), OverlayError);
});

const items = [
  { id: 'a', label: 'Open North Quay', keywords: ['berth'] }, { id: 'b', label: 'Print' }, { id: 'c', label: 'Export for print' }, { id: 'd', label: 'Café pier' }, { id: 'e', label: 'Blueprint' }, { id: 'f', label: 'Save', keywords: ['print copy'] }, { id: 'g', label: 'Открыть причал' },
];
const found = (query) => searchCommands(items, query).map((k) => k.id).join('');
test('searchCommands: every word must match; start of label, start of a word, inside, then keywords', () => {
  assert.equal(found(''), 'abcdefg'); assert.equal(found('  '), 'abcdefg');
  assert.equal(found('print'), 'bcef'); assert.equal(found('quay open'), 'a'); assert.equal(found('berth'), 'a'); assert.equal(found('CAFE'), 'd'); assert.equal(found('cafÉ'), 'd');
  assert.equal(found('причал'), 'g'); assert.equal(found('open print'), ''); assert.equal(found('.*'), ''); assert.equal(found('('), '');
});

test('tabs: one selected tab in the tab order, panels wired to tabs, texts escaped', () => {
  const html = renderTabs({ label: '"<b>', tabs: [{ id: 'one', label: '<img src=x>', text: '<script>' }, { id: 'two', label: 'Two', html: '<em>trusted</em>' }], selected: 'two' }, { id: 'p1' });
  assert.doesNotMatch(html, /<img|<script|<b>/); assert.match(html, /<em>trusted<\/em>/);
  assert.equal(html.match(/aria-selected="true"/g).length, 1); assert.equal(html.match(/role="tab" [^>]*tabindex="0"/g).length, 1);
  for (const id of ['one', 'two']) { assert.ok(html.includes(`id="p1-tab-${id}" aria-controls="p1-panel-${id}"`)); assert.ok(html.includes(`id="p1-panel-${id}" aria-labelledby="p1-tab-${id}"`)); }
  assert.match(html, /id="p1-panel-one"[^>]* hidden>/); assert.doesNotMatch(html, /id="p1-panel-two"[^>]* hidden>/);
  assert.equal(renderTabs(EXAMPLE_TABS).match(/role="tabpanel"/g).length, 3);
  const tab = { id: 'a', label: 'A', text: 'x' };
  for (const [input, message] of [[null, /input must be/], [{ tabs: [tab] }, /label must be a text/], [{ label: 'L', tabs: [] }, /at least one tab/], [{ label: 'L', tabs: [tab, tab] }, /used twice/], [{ label: 'L', tabs: [{ ...tab, id: 'a b' }] }, /tabs\[0\]\.id must hold/], [{ label: 'L', tabs: [{ id: 'a', label: 'A' }] }, /either text or html/], [{ label: 'L', tabs: [{ ...tab, html: 'y' }] }, /either text or html/], [{ label: 'L', tabs: [tab], selected: 'z' }, /id of no tab/]]) assert.throws(() => renderTabs(input), message);
  for (const id of ['1a', 'a"', '', 5]) assert.throws(() => renderTabs(EXAMPLE_TABS, { id }), /options\.id/);
  assert.throws(() => renderTabs(EXAMPLE_TABS, { theme: '"' }), /options\.theme/);
});

test('wrong input is refused before anything is put into the page', () => {
  const node = { addEventListener() {}, replaceChildren() {} };
  assert.throws(() => mountTabs(null, EXAMPLE_TABS), /target must be a DOM element/); assert.throws(() => attachMenu(null, {}), /button must be a DOM element/);
  for (const [list, message] of [[undefined, /at least one item/], [[], /at least one item/], [[{ id: 'a' }], /items\[0\]\.label/], [[{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }], /used twice/], [[null], /items\[0\] must be an object/], [[{ id: 'a', label: 'A', checked: 1 }], /checked/]]) assert.throws(() => attachMenu(node, { items: list }), message);
  assert.throws(() => attachTooltip(node, { text: '' }), /options\.text/); assert.throws(() => attachTooltip(node, { text: 'x', delay: -1 }), /delay/);
  for (const [options, message] of [[undefined, /options\.title/], [{ title: 'T', content: '<b>' }, /must be a DOM node/], [{ title: 'T', kind: 'loud' }, /options\.kind/], [{ title: 'T', actions: [] }, /at least one action/], [{ title: 'T', actions: [{ id: 'a', label: 'A', kind: 'x' }] }, /actions\[0\]\.kind/]]) assert.throws(() => openDialog(options), message);
  assert.throws(() => openCommandMenu({}), /options\.items/); assert.throws(() => openCommandMenu({ items: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] }), /used twice/);
  assert.throws(() => createToaster({ limit: 0 }), /limit/); assert.throws(() => createToaster({ duration: 10 }), /duration/); assert.throws(() => bindHotkey('Enter', () => {}), /key must be/); assert.throws(() => bindHotkey('k'), /action must be/);
  const a = { id: 'a', label: 'A' }; const named = (run, message) => assert.throws(run, (e) => e instanceof OverlayError && message.test(e.message), String(message));
  for (const [options, message] of [[{ items: [{ ...a, icon: 'nope' }] }, /^options\.items\[0\]\.icon /], [{ items: [{ ...a, keywords: [5] }] }, /^options\.items\[0\]\.keywords /], [{ items: [a], emptyText: 5 }, /^options\.emptyText /], [{ items: [a], countText: 'x' }, /^options\.countText /], [{ items: [a], theme: 'Dark' }, /^options\.theme /]]) named(() => openCommandMenu(options), message);
  named(() => attachMenu(node, { items: [{ ...a, icon: 'nope' }] }), /^options\.items\[0\]\.icon /); named(() => attachMenu(node, { items: [a], side: 'below' }), /^options\.side /); named(() => attachTooltip(node, { text: 'x', align: 'middle' }), /^options\.align /);
  named(() => openDialog({ title: 'T', theme: 'Dark' }), /^options\.theme /); named(() => createToaster({ theme: 'Dark' }), /^options\.theme /); named(() => searchCommands(null, 'a'), /^items must be a list/); named(() => placeNear(), /^anchor must hold/); named(() => placeNear(at(0, 0), {}, view), /^size must hold/);
});

test('the stylesheet asks for nothing from outside and gives every theme the same roles', () => {
  const css = readFileSync(new URL('../kit/overlays/kit-overlays.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /https?:|@import|url\(/);
  const roles = (block) => [...block.matchAll(/(--ko-[\w-]+):/g)].map((m) => m[1]).filter((r) => r !== '--ko-radius').sort();
  const blocks = [/\.ko \{([\s\S]*?)\n\}/, /\.ko:where\(\[data-theme='dark'\]\) \{([\s\S]*?)\n\}/, /\.ko:where\(\[data-theme='auto'\]\) \{([\s\S]*?)\n {2}\}/].map((r) => r.exec(css)[1]);
  assert.deepEqual(roles(blocks[1]), roles(blocks[0])); assert.equal(blocks[2].replace(/\s+/g, ' ').trim(), blocks[1].replace(/\s+/g, ' ').trim());
});
