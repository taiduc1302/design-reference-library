import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ICONS, ALIASES, LUCIDE_COMMIT } from '../kit/icons/lucide.mjs';
import { ICON_NAMES, renderIcon, resolveIconName, iconGroups, mountIcon } from '../kit/icons/index.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('every drawing is the Lucide file at the pinned commit: rebuilt from the stored shapes, its git id is the recorded one', () => {
  const head = '<svg\n  xmlns="http://www.w3.org/2000/svg"\n  width="24"\n  height="24"\n  viewBox="0 0 24 24"\n  fill="none"\n  stroke="currentColor"\n  stroke-width="2"\n  stroke-linecap="round"\n  stroke-linejoin="round"\n>\n';
  assert.ok(ICON_NAMES.length >= 80);
  for (const [name, [, blob, shapes]] of Object.entries(ICONS)) {
    const file = `${head}${shapes.replace(/ \/>/g, ' />\n').replace(/^</gm, '  <')}</svg>\n`;
    assert.equal(createHash('sha1').update(`blob ${Buffer.byteLength(file)}\0${file}`).digest('hex'), blob, name);
  }
  const pinned = JSON.parse(read('../../catalog/upstreams.json')).vendored.find((v) => v.upstream === 'lucide-icons/lucide');
  assert.equal(pinned.upstream_sha, LUCIDE_COMMIT);
});

test('drawings hold plain shapes only: nothing that runs, loads or links', () => {
  for (const [name, [, , shapes]] of Object.entries(ICONS)) {
    assert.match(shapes, /^(<(path|circle|rect|line|polyline|polygon|ellipse)( (d|points|cx|cy|r|rx|ry|x|y|x1|x2|y1|y2|width|height)="[\dA-Za-z.,\s-]+")+ \/>)+$/, name);
  }
});

test('the licence file holds both notices', () => {
  const text = read('../kit/icons/LICENSE-lucide.txt');
  assert.match(text, /^ISC License/); assert.match(text, /Copyright \(c\) 2026 Lucide Icons and Contributors/);
  assert.match(text, /The MIT License/); assert.match(text, /Copyright \(c\) 2013-present Cole Bemis/);
});

test('an icon is hidden from assistive technology without a label and named with one', () => {
  const plain = renderIcon('ship');
  assert.match(plain, / aria-hidden="true">/); assert.doesNotMatch(plain, /role=|aria-label/);
  const named = renderIcon('ship', { label: 'Ferry "Kestrel" <b>&' });
  assert.match(named, / role="img" aria-label="Ferry &quot;Kestrel&quot; &lt;b&gt;&amp;">/); assert.doesNotMatch(named, /aria-hidden/);
  assert.equal(renderIcon('ship', null), plain);
});

test('size, stroke and class are checked, so no option can leave its attribute', () => {
  assert.match(renderIcon('x', { size: 16 }), /width="16" height="16" viewBox="0 0 24 24"/);
  assert.match(renderIcon('x', { size: '1em' }), /width="1em" height="1em"/);
  assert.match(renderIcon('x', { className: 'a b-c' }), /class="ki a b-c"/);
  for (const size of [0, 7, 257, NaN, Infinity, '16', '0em', '0.1em', '9999em', '1em" onload="x', '', null, {}]) assert.throws(() => renderIcon('x', { size }), RangeError, String(size));
  for (const strokeWidth of [0, 5, NaN, '2', null]) assert.throws(() => renderIcon('x', { strokeWidth }), RangeError, String(strokeWidth));
  for (const label of ['', '  ', 5, {}]) assert.throws(() => renderIcon('x', { label }), TypeError, String(label));
  assert.match(renderIcon('x', { size: '1.25rem' }), /width="1.25rem"/);
  assert.throws(() => renderIcon('x', { lable: 'Late' }), { name: 'TypeError', message: /^lable is not an option; use size, label/ });
  for (const options of ['x', 5, true, ['label']]) assert.throws(() => renderIcon('x', options), { name: 'TypeError', message: 'options must be an object' }, String(options));
  for (const className of ['a"b', '<', 5, null]) assert.throws(() => renderIcon('x', { className }), TypeError, String(className));
});

test('unknown names are refused with close ones; inherited object keys are not icons', () => {
  assert.throws(() => renderIcon('chart'), { name: 'RangeError', message: /unknown icon "chart"; close names: chart-line/ });
  for (const name of ['constructor', '__proto__', 'toString', '', null, undefined, 5, {}]) {
    assert.equal(resolveIconName(name), null, String(name));
    assert.throws(() => renderIcon(name), RangeError, String(name));
  }
});

test('aliases point at icons and hide none; groups hold every icon once', () => {
  for (const [alias, name] of Object.entries(ALIASES)) {
    assert.ok(ICONS[name], alias); assert.equal(ICONS[alias], undefined, alias);
    assert.equal(renderIcon(alias), renderIcon(name));
  }
  assert.deepEqual([...iconGroups().values()].flat().sort(), [...ICON_NAMES].sort());
});

test('mountIcon draws, redraws and clears; a target that is no element is refused', () => {
  const target = { innerHTML: '', replaceChildren() { this.innerHTML = ''; } };
  const icon = mountIcon(target, 'play'); assert.equal(target.innerHTML, renderIcon('play'));
  icon.update('pause', { size: 20 }); assert.equal(target.innerHTML, renderIcon('pause', { size: 20 }));
  icon.destroy(); assert.equal(target.innerHTML, '');
  assert.throws(() => mountIcon(null, 'play'), /target must be a DOM element/);
});
