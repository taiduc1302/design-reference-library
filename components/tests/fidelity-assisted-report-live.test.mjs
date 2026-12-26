// Assisted Report: behaviour while it runs, and figures other than the author's. The browser part is scripts/qa_after_mount.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chartSpec } from '../fidelity/assisted-report/charts.mjs';
import { counterText } from '../fidelity/assisted-report/motion.mjs';
import { createTourEngine, GAP_FULL, GAP_DETAIL } from '../fidelity/assisted-report/tour.mjs';
import { CHAPTERS, FIN, LINES } from '../fidelity/assisted-report/fixtures.mjs';

const widthOf = (s) => s.length * 6;
const drawn = (key, F) => { const spec = chartSpec(key, F); return spec.draw(spec.layout(600, 300, widthOf), 1, null); };
const texts = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

/** A clock moved by hand, and a voice that reads for `reads` seconds; a paused voice stands still. */
function stage(reads) {
  let now = 0;
  let timers = [];
  let id = 0;
  const clock = { now: () => now, setTimeout: (fn, ms) => { timers.push({ id: ++id, at: now + ms, fn }); return id; }, clearTimeout: (x) => { timers = timers.filter((t) => t.id !== x); } };
  const voice = { said: [], left: 0, paused: false };
  const ui = {
    speechStart(text) { voice.said.push(text); voice.left = reads * 1000; voice.paused = false; },
    speechPause() { voice.paused = true; }, speechResume() { voice.paused = false; }, speechStop() { voice.left = 0; voice.paused = false; },
    speechBusy: () => voice.left > 0 && !voice.paused,
  };
  const pass = (ms) => {
    for (const end = now + ms; now < end;) {
      now += 10;
      if (!voice.paused) voice.left = Math.max(0, voice.left - 10);
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      due.forEach((t) => t.fn());
    }
  };
  return { engine: createTourEngine({ chapters: CHAPTERS, lines: LINES, clock, ui }), voice, pass };
}

for (const [mode, choice, first] of [['full briefing', 'full', 0], ['one chapter in detail', '1', 1]]) {
  test(`a pause while the browser voice is still reading after the clock of the chapter: the text is read to its end (${mode})`, () => {
    const chapter = CHAPTERS[first];
    const clockMs = (choice === 'full' ? chapter.duration : chapter.detailDuration) * 1000;
    for (const wait of [50, 5000]) { // shorter and longer than the engine's look at the voice
      const { engine, voice, pass } = stage(clockMs / 1000 + 6);
      engine.start(); engine.pick(choice);
      voice.said.length = 0;
      pass(clockMs + 2000); // four seconds of text left
      engine.togglePause();
      assert.equal(engine.state, 'paused');
      pass(wait);
      const left = voice.left;
      assert.ok(left > 3000);
      engine.togglePause();
      assert.deepEqual([engine.state, engine.index, voice.said.length], ['live', first, 0], 'nothing new is read over the rest');
      pass(left - 200);
      assert.deepEqual([engine.index, voice.said.length], [first, 0]);
      pass(500 + (choice === 'full' ? GAP_FULL : GAP_DETAIL));
      if (choice === 'full') assert.deepEqual([engine.state, engine.index, voice.said.length], ['live', 1, 1]);
      else assert.deepEqual([engine.state, voice.said], ['menu', [LINES.anything.text]]);
      engine.stop();
    }
  });
}

test('a pause in the breath between two chapters goes on with the next one', () => {
  const { engine, voice, pass } = stage(0);
  engine.start(); engine.pick('full');
  pass(CHAPTERS[0].duration * 1000 + 100);
  engine.togglePause(); pass(3000);
  assert.equal(engine.index, 0);
  voice.said.length = 0;
  engine.togglePause();
  assert.deepEqual([engine.state, engine.index, voice.said.length], ['live', 1, 1]);
});

test('region shares that do not add up to 100 are labelled as given, like the tooltip and the text alternative', () => {
  const F = { ...FIN, regions: [{ name: 'North', share: 45 }, { name: 'South', share: 30 }, { name: 'Islands', share: 20.257 }] };
  assert.deepEqual(texts(drawn('region-donut', F)), ['North', '45%', 'South', '30%', 'Islands', '20.26%']);
  assert.match(chartSpec('region-donut', F).label, /North 45%, South 30%, Islands 20\.257%/);
  assert.deepEqual(texts(drawn('region-donut', FIN)), FIN.regions.flatMap((r) => [r.name, `${r.share}%`]));
});

test('a segment or a waterfall step of zero keeps its figure', () => {
  const segments = [{ name: 'Ferries', revenue: 2, growth: 1, margin: 10 }, { name: 'Freight', revenue: 0, growth: 0, margin: 0 }];
  assert.deepEqual(texts(drawn('segment-bars', { ...FIN, segments })), ['Freight', '$0.0B', 'Ferries', '$2.0B']);
  const waterfall = [{ name: 'Revenue', value: 2, type: 'total' }, { name: 'New ships', value: 0 }];
  assert.ok(texts(drawn('cash-waterfall', { ...FIN, waterfall })).includes('+0.0'));
});

test('a tile with a figure below zero writes the minus before the unit, as the waterfall does', () => {
  assert.equal(counterText(-1.52, { prefix: '$', suffix: 'B' }), '\u2212$1.5B');
  assert.equal(counterText(-0.31, { prefix: '$', decimals: 2 }), '\u2212$0.31');
  assert.equal(counterText(-0.04, { prefix: '$', suffix: 'B' }), '$0.0B');
  assert.equal(counterText(48.2, { prefix: '$', suffix: 'B' }), '$48.2B');
});
