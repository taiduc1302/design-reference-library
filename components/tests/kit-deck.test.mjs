import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderDeck, renderDeckPage, startPlayer, mountDeck, DocumentError, LAYOUT_NAMES, EXAMPLE_DECK } from '../kit/deck/index.mjs';

const refused = (slides, message, more) => assert.throws(() => renderDeck({ title: 'T', slides, ...more }), (e) => e instanceof DocumentError && message.test(e.message), String(message));

test('the example uses each layout but one, every slide is a named section with one heading', () => {
  const html = renderDeck(EXAMPLE_DECK); const n = EXAMPLE_DECK.slides.length;
  assert.deepEqual([...LAYOUT_NAMES].filter((l) => !EXAMPLE_DECK.slides.some((s) => s.layout === l)), ['section']);
  assert.equal(html.match(/<section class="kk-slide /g).length, n); assert.equal(html.match(/<h1 /g).length, 1); assert.equal(html.match(/<h2 /g).length, n - 1);
  assert.ok(html.includes(`id="risks" aria-roledescription="slide" aria-label="Slide 6 of ${n}"`));
  assert.equal(html.match(/class="kk-notes"/g).length, EXAMPLE_DECK.slides.filter((s) => s.notes).length);
});

test('texts are escaped in every layout; bold and links work', () => {
  const evil = '<img src=x onerror=1>"';
  const swap = (v, key) => (typeof v === 'string' && !['layout', 'id', 'align', 'src', 'html', 'theme'].includes(key) ? evil : Array.isArray(v) ? v.map((x) => swap(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, k)])) : v);
  const html = renderDeck({ ...swap(EXAMPLE_DECK), labels: { next: evil } }); assert.doesNotMatch(html, /<img/); assert.ok(html.includes('&lt;img src=x onerror=1&gt;&quot;'));
  assert.match(renderDeck({ title: 'T', slides: [{ layout: 'points', title: '**A**', points: ['[b](https://b.org)'] }] }), /<strong>A<\/strong>.*<a href="https:\/\/b\.org">b<\/a>/);
});

test('wrong slides are refused with their path', () => {
  const ok = { layout: 'title', title: 'A' };
  refused([], /^slides must be a list with at least 1/); refused([null], /^slides\[0\] must be an object/); refused([{ layout: 'hero', title: 'A' }], /^slides\[0\]\.layout must be one of/); refused([{ layout: 'constructor', title: 'A' }], /layout must be one of/);
  refused([{ layout: 'title' }], /^slides\[0\]\.title must be a text/); refused([{ ...ok, points: ['x'] }], /^slides\[0\]\.points is not a field here; use layout, id, title, notes, subtitle, meta/);
  refused([ok, { layout: 'points', title: 'B' }], /^slides\[1\]\.points must be a list/); refused([{ layout: 'steps', title: 'B', steps: [{ title: 'one' }] }], /steps must be a list with at least 2/);
  refused([{ ...ok, id: 'a' }, { ...ok, id: 'a' }], /^slides\[1\]\.id "a" is used twice/); refused([{ ...ok, id: '1"' }], /id must start with a letter/); refused([ok, { ...ok, id: 'slide-1' }], /used twice/);
  refused([{ layout: 'figure', title: 'F', figure: { src: 'javascript:1', alt: '' } }], /figure\.src/); refused([ok], /^theme must be/, { theme: 'blue' }); refused([ok], /^labels\.nope is not a label/, { labels: { nope: 'x' } });
  assert.throws(() => mountDeck(null, EXAMPLE_DECK), /target must be a DOM element/);
  for (const [options, name] of [[{ start: 'x' }, 'start'], [{ start: 2.5 }, 'start'], [{ mode: 'foo' }, 'mode'], [{ keys: 'Page' }, 'keys'], [{ address: 'yes' }, 'address']]) assert.throws(() => startPlayer({}, options), new RegExp(`^RangeError: options\\.${name} must be`));
});

test('a page can hold the player and styles as text without their closing tags getting out', () => {
  const html = renderDeckPage(EXAMPLE_DECK, { styles: [{ css: 'a{}</style><b>' }], player: { js: 'export function startPlayer() {} // </script><b>' } });
  assert.equal(html.match(/<\/script>/g).length, 1); assert.equal(html.match(/<\/style>/g).length, 1);
  assert.match(renderDeckPage(EXAMPLE_DECK, { styles: ['deck.css'], player: './player.mjs' }), /import \{ startPlayer \} from "\.\/player\.mjs";/);
  assert.match(renderDeckPage({ ...EXAMPLE_DECK, title: '**North** [Quay](https://a.org)' }), /<title>North Quay<\/title>/);
  assert.doesNotMatch(renderDeckPage(EXAMPLE_DECK), /<script/); assert.throws(() => renderDeckPage(EXAMPLE_DECK, { lang: '"' }), /options\.lang/);
  assert.doesNotMatch(readFileSync(new URL('../kit/deck/player.mjs', import.meta.url), 'utf8'), /^import /m, 'the player is put into pages as text, so it cannot import');
});

test('the stylesheet asks for nothing from outside', () => {
  assert.doesNotMatch(readFileSync(new URL('../kit/deck/kit-deck.css', import.meta.url), 'utf8'), /https?:|@import|url\(/);
});
