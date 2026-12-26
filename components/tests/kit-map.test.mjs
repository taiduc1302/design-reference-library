import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderMap, mountMap, project, unproject, scaleBar, tilesFor, MapError, EXAMPLE_MAP, EXAMPLE_KINDS, EXAMPLE_STEPS, LIMITS } from '../kit/map/index.mjs';
import { fit, zoomAt, placer } from '../kit/map/geo.mjs';

const point = (coordinates, more) => ({ type: 'Feature', properties: { name: 'P', ...more }, geometry: { type: 'Point', coordinates } });
const input = (features, more) => ({ title: 'T', features: { type: 'FeatureCollection', features }, ...more });
const refused = (value, message, options) => assert.throws(() => renderMap(value, options), (e) => e instanceof MapError && message.test(e.message), String(message));

test('Mercator: known places, and back', () => {
  assert.deepEqual(project([0, 0]), [0.5, 0.5]); assert.ok(Math.abs(project([0, LIMITS.lat])[1]) < 1e-6);
  // 49.25 N, 122.5 W lies in tile 10/163/350 of the usual scheme (worked out by hand from its formula).
  const [x, y] = project([-122.5, 49.25]); assert.deepEqual([Math.floor(x * 1024), Math.floor(y * 1024)], [163, 350]);
  for (const p of [[-122.5, 49.25], [12.5, -33.9], [179.9, 80]]) unproject(project(p)).forEach((v, i) => assert.ok(Math.abs(v - p[i]) < 1e-9));
});

test('the scale bar is right on the equator and at 60 degrees, where a pixel is half as long', () => {
  const at = (lat, zoom) => { const [x, y] = project([0, lat]); return scaleBar({ x, y, zoom }); };
  const length = (s) => s.metres / s.pixels; assert.ok(Math.abs(length(at(0, 10)) - 152.87) < 2); assert.ok(Math.abs(length(at(60, 10)) - 76.44) < 1); assert.equal(at(0, 10).label, '10 km'); assert.equal(at(0, 17).label, '100 m');
  for (let z = 0; z <= 20; z += 0.25) { const s = at(49, z); assert.ok(s.pixels <= 120 && s.pixels >= 45, `${z}: ${s.pixels}`); assert.match(String(s.metres), /^[125]0*$|^0\.[0125]+$/); }
});

test('zoom keeps the place under the pointer; fit shows everything; tiles cover the frame', () => {
  const size = { width: 700, height: 400 }; const view = { x: 0.4, y: 0.35, zoom: 9 }; const at = [120, 333]; const next = zoomAt(view, 1.5, at, size);
  const s = 256 * 2 ** view.zoom; const place = [view.x + (at[0] - 350) / s, view.y + (at[1] - 200) / s]; placer(next, size)(place).forEach((v, i) => assert.ok(Math.abs(v - at[i]) < 1e-6));
  const box = [0.41, 0.35, 0.4102, 0.3506]; const put = placer(fit(box, size), size); for (const p of [[box[0], box[1]], [box[2], box[3]]]) { const [x, y] = put(p); assert.ok(x >= 47 && x <= 653 && y >= 47 && y <= 353); }
  const tiles = tilesFor({ x: 0.4, y: 0.35, zoom: 9.4 }, size); assert.ok(Math.min(...tiles.map((t) => t.left)) <= 0 && Math.max(...tiles.map((t) => t.left + t.size)) >= 700 && Math.min(...tiles.map((t) => t.top)) <= 0 && Math.max(...tiles.map((t) => t.top + t.size)) >= 400); assert.ok(tiles.every((t) => t.z === 9)); assert.equal(tilesFor({ x: 0.5, y: 0.5, zoom: 12 }, size, { maxZoom: 10 })[0].z, 10);
});

test('the still map: names, list, escaping, attribution, and no address besides the given ones', () => {
  const html = renderMap(EXAMPLE_MAP); for (const n of ['North Quay', 'Café Pier', 'Line 2, winter detour']) assert.ok(html.includes(`>${n}</text>`), n); assert.match(html, /<li><span>North Quay<\/span> <span class="kx-more">closed on 23 days/); assert.doesNotMatch(html, /https?:|<button|<img/);
  const evil = '<img src=x onerror=1>"'; const bad = renderMap(input([point([1, 2], { name: evil, text: evil })], { title: evil, attribution: [{ text: evil, href: 'https://a.org/"><b>' }] }), { labels: { list: evil } }); assert.doesNotMatch(bad, /<img|<b>/);
  assert.equal(renderMap({ title: 'Empty', center: [1, 2] }).includes('kx-point'), false);
});

test('kinds: a shape and a colour each, a key, and the kind in the list', () => {
  const html = renderMap(EXAMPLE_KINDS); assert.equal((html.match(/class="kx-point kx-normal kx-kind kx-kind-1"/g) ?? []).length, 5); for (const n of [2, 3, 4]) assert.equal((html.match(new RegExp(`<path class="kx-point kx-normal kx-kind kx-kind-${n}"`, 'g')) ?? []).length, 3, `${n}`);
  assert.match(html, /<ul class="kx-key" aria-label="Kinds of places"><li><svg/); assert.match(html, /<span>Harbour Café<\/span> <span class="kx-more">Café, daily from 6:30/); assert.doesNotMatch(html, /<button/); assert.match(html, /kx-area kx-quiet"/); assert.doesNotMatch(renderMap(EXAMPLE_MAP), /kx-key|kx-kind/);
  const steps = renderMap(EXAMPLE_STEPS); assert.deepEqual([...new Set([...steps.matchAll(/kx-area kx-normal kx-step" style="--kx-share:(\d+)%"/g)].map((m) => +m[1]))].sort((a, b) => a - b), [20, 47, 73, 100]); assert.match(steps, /kx-line kx-strong"/);
  const sized = renderMap(input([point([1, 2], { kind: 'a' }), point([1.1, 2], { kind: 'b' })], { order: true, kinds: [{ id: 'a', label: 'few' }, { id: 'b', label: 'many' }] })); assert.match(sized, /r="4\.5"/); assert.match(sized, /r="11"/);
});

test('kinds that cannot work are refused', () => {
  const two = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]; const with_ = (more, p) => input([point([1, 2], p)], more); refused(with_({}, { kind: 'a' }), /^features\[0\]\.properties\.kind is "a", which is not in kinds$/); refused(with_({ kinds: two }, { kind: 'c' }), /not in kinds \(a, b\)/); refused(with_({ kinds: two.slice(1) }), /two or more/); refused(with_({ kinds: [...two, two[0]] }), /"a" is there twice/); refused(with_({ kinds: 5 }), /must be a list/); refused(with_({ kinds: [{ id: 'a', label: 'A', color: 'red' }, two[1]] }), /kinds\[0\]\.color is not a field/); refused(with_({ order: true }), /order is about kinds/); refused(with_({ order: 1, kinds: two }), /order must be true or false/);
  const n = (k) => Array.from({ length: k }, (_, i) => ({ id: `${i}`, label: `${i}` })); refused(with_({ kinds: n(5) }), /more than 4 cannot be told apart.*order: true/); refused(with_({ kinds: n(7), order: true }), /more than 6/); assert.ok(renderMap(with_({ kinds: n(6), order: true })));
});

test('wrong input is refused with its path', () => {
  refused(null, /^input must be an object/); refused(input([]), /^center is needed/); refused({ title: 'T', features: [] }, /^features must be a GeoJSON/); refused(input([point([200, 0])]), /^features\[0\]\.geometry\.coordinates\[0\] is outside the world/); refused(input([point(['1', 2])]), /must be \[longitude, latitude\]/);
  refused(input([point([1, 2], { name: 5 })]), /^features\[0\]\.properties\.name must be a text/); refused(input([point([1, 2], { tone: 'red' })]), /tone must be one of/); refused(input([{ type: 'Feature', properties: { name: 'x' }, geometry: { type: 'constructor' } }]), /geometry\.type must be/); refused(input([{ type: 'Feature', properties: { name: 'x' }, geometry: null }]), /geometry\.type must be/);
  refused(input([point([1, 2])], { tiles: { url: 'https://t.org/{z}/{x}/{y}.png' } }), /^attribution is required with tiles/); refused(input([point([1, 2])], { tiles: { url: 'https://t.org/1.png' }, attribution: [{ text: 'a' }] }), /^tiles\.url must be/); refused(input([point([1, 2])], { attribution: [{ text: 'a', href: 'javascript:1' }] }), /href must be/);
  refused(input([point([1, 2])], { zoom: 40 }), /^zoom must be/); refused(input(Array(501).fill(point([1, 2]))), /limit is 500/); refused(input([point([1, 2])]), /^options\.nope/, { nope: 1 }); refused(input([point([1, 2])]), /^options\.height/, { height: 5 }); assert.throws(() => mountMap(null, EXAMPLE_MAP), MapError);
});

test('tiles: only addresses the kit can fill in, only known fields, few pictures at every zoom', () => {
  const tiles = (value) => input([point([1, 2])], { tiles: value, attribution: [{ text: 'a' }] }); const path = '{z}/{x}/{y}.png';
  for (const url of [`https://t.org/${path}`, `http://127.0.0.1:80/${path}`, `/tiles/${path}`, `./${path}`, 'https://t.org/?x={x}&y={y}&z={z}']) renderMap(tiles({ url }));
  for (const url of [`//host/${path}`, `file:///c:/${path}`, `ftp://t.org/${path}`, 'vbscript:{z}{x}{y}', 'java\nscript:{z}{x}{y}', 'nonsense {z} {x} {y}', `https://t.org/a b/${path}`]) refused(tiles({ url }), /^tiles\.url must be an address/);
  refused(tiles({ url: `https://{s}.t.org/${path}` }), /^tiles\.url holds \{s\}/); refused(tiles({ url: 'https://t.org/{z}/{x}/{y}{r}.png' }), /holds \{r\}/); refused(tiles({ url: `/${path}`, maxzoom: 3 }), /^tiles\.maxzoom is not a field/); refused(tiles({ url: `/${path}`, minZoom: 9, maxZoom: 5 }), /^tiles\.minZoom is above/);
  const size = { width: 720, height: 420 }; for (let zoom = 0; zoom <= 20; zoom += 0.25) for (const minZoom of [0, 6, 14]) { const n = tilesFor({ x: 0.5, y: 0.5, zoom }, size, { minZoom, maxZoom: 14 }).length; assert.ok(n <= 60, `${n} at ${zoom}`); assert.equal(n > 0, zoom >= minZoom - 1); }
  const v = zoomAt({ x: 0.5, y: 0.5, zoom: 6.5 }, -4, [0, 0], size, 14, 6); assert.equal(v.zoom, 6); assert.equal(zoomAt({ x: 0.5, y: 0.5, zoom: 3 }, -1, [0, 0], size, 14, 6).zoom, 3);
});

test('the still map: the scale bar is a part of the drawing, a title is taken as it is', () => {
  const svg = /<svg[\s\S]*<\/svg>/.exec(renderMap(EXAMPLE_MAP))[0]; assert.match(svg, /<g class="kx-scale"><rect x="8" y="394" width="88" height="18"\/>.*>2 km<\/text>/);
  assert.match(renderMap({ title: "Costs $& and $' $$", center: [1, 2] }), /aria-label="Map: Costs \$&amp; and \$&#39; \$\$"/);
  assert.match(renderMap(input([point([1, 2])], { tiles: { url: '/{z}/{x}/{y}', maxZoom: 3 }, attribution: [{ text: 'a' }] })), />2000 km</, 'one place is shown no closer than the tiles go');
});

test('the name of an area stands inside of it', () => {
  const area = (coordinates, type = 'Polygon') => ({ type: 'Feature', properties: { name: 'Isle' }, geometry: { type, coordinates } });
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
  const name = (f, more) => { const html = renderMap(input([f], more), { list: false }); const at = /class="kx-name" x="([\d.]+)" y="([\d.]+)"/.exec(html); const d = [...html.matchAll(/M([^Z]+)Z/g)].map((m) => m[1].split('L').map((q) => q.split(' ').map(Number))); return at && [Number(at[1]), Number(at[2]) - 4, d]; };
  const inner = (rings, x, y) => rings.filter((l) => l.reduce((n, p, i) => { const q = l.at(i - 1); return n !== (p[1] > y !== q[1] > y && x < q[0] + ((y - q[1]) / (p[1] - q[1])) * (p[0] - q[0])); }, false)).length % 2 === 1;
  for (const [what, f] of [['L', area([[[0, 0], [10, 0], [10, 2], [2, 2], [2, 10], [0, 10], [0, 0]]])], ['ring', area([box(0, 0, 10, 10), box(2, 2, 6, 6)])], ['islands', area([[box(0, 0, 4, 3)], [box(8, 7, 4, 3)]], 'MultiPolygon')]]) { const [x, y, d] = name(f); for (const k of [0, 24]) assert.ok(inner(d, x + k, y), `${what} at ${x + k}, ${y}`); }
  assert.equal(name(area([[[0, 0], [10, 0], [10, 2], [2, 2], [2, 10], [0, 10], [0, 0]]]), { center: [6, 6], zoom: 9 }), null, 'an empty corner in the frame holds no name');
});

test('the stylesheet asks for nothing from outside', () => assert.doesNotMatch(readFileSync(new URL('../kit/map/kit-map.css', import.meta.url), 'utf8'), /https?:|@import|url\(/));
