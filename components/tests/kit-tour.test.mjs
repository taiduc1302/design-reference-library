import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { renderTourCard, startTour, TourError, EXAMPLE_STEPS, LIMITS } from '../kit/tour/index.mjs';

const refused = (run, message) => assert.throws(run, (e) => e instanceof TourError && message.test(e.message), String(message));

test('one card: place in the row, the right buttons, escaped texts', () => {
  const first = renderTourCard(EXAMPLE_STEPS[0], 0, 4); assert.match(first, /1 of 4/); assert.match(first, /data-do="skip">Skip/); assert.doesNotMatch(first, /data-do="previous"/); assert.match(first, /data-do="next">Next</);
  const last = renderTourCard(EXAMPLE_STEPS[3], 3, 4); assert.doesNotMatch(last, /data-do="skip"/); assert.match(last, /data-do="previous">Back/); assert.match(last, /data-do="next">Done</);
  const evil = '<img src=x onerror=1>"'; const html = renderTourCard({ title: evil, text: evil }, 1, 3, { labels: { next: evil, previous: evil, skip: evil, step: evil } }); assert.doesNotMatch(html, /<img/);
  // Several cards on one help page: each is named by its own title and described by its own text.
  const cards = [first, last, html].map((h) => /role="group" aria-labelledby="([\w-]+)" aria-describedby="([\w-]+)"/.exec(h).slice(1)); assert.equal(new Set(cards.flat()).size, 6);
  [first, last, html].forEach((h, i) => { assert.ok(h.includes(`<h2 class="kg-title" id="${cards[i][0]}"`)); assert.ok(h.includes(`<p class="kg-text" id="${cards[i][1]}"`)); });
});

test('the class names and custom properties are its own: the type kit puts .kt on <body>', () => {
  const kit = new URL('../kit/', import.meta.url); const names = (css) => new Set(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/\.k[\w-]+|--k[\w-]+(?=:)/g) ?? []);
  const tour = names(readFileSync(new URL('tour/kit-tour.css', kit), 'utf8')); let read = 0;
  for (const dir of readdirSync(kit, { withFileTypes: true })) if (dir.isDirectory() && dir.name !== 'tour') for (const f of readdirSync(new URL(`${dir.name}/`, kit)).filter((n) => n.endsWith('.css'))) { read += 1; const both = [...names(readFileSync(new URL(`${dir.name}/${f}`, kit), 'utf8'))].filter((n) => tour.has(n)); assert.deepEqual(both, [], f); }
  assert.ok(read > 10 && tour.has('.kg'));
});

test('wrong steps and options are refused before anything is shown', () => {
  const s = { title: 'A', text: 'B' }; refused(() => startTour([]), /^steps must be a list/); refused(() => startTour(Array(LIMITS.steps + 1).fill(s)), /limit is 12/); refused(() => startTour([s, { title: 'A' }]), /^steps\[1\]\.text must be a text/); refused(() => startTour([{ ...s, target: 5 }]), /^steps\[0\]\.target must be/);
  refused(() => startTour([{ ...s, side: 'middle' }]), /^steps\[0\]\.side/); refused(() => startTour([{ ...s, colour: 1 }]), /^steps\[0\]\.colour is not a field/); refused(() => startTour([s], { nope: 1 }), /^options\.nope/); refused(() => startTour([s], { start: -1 }), /^options\.start/); refused(() => startTour([s], { onEnd: 5 }), /onEnd must be a function/); refused(() => startTour([s], { labels: { x: 'y' } }), /labels\.x/);
  refused(() => startTour([s]), /^options\.document must be a page/);
});

test('the stylesheet asks for nothing from outside', () => assert.doesNotMatch(readFileSync(new URL('../kit/tour/kit-tour.css', import.meta.url), 'utf8'), /https?:|@import|url\(/));
