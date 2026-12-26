import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { SOURCE, TARGET_IDS, HERO_SHADER, renderAssistedReport, validateReport, escapeHtml } from '../fidelity/assisted-report/assisted-report.mjs';
import {
  nice, niceScale, smoothPath, crisp, waterfallLayout, heatmapCells, pieAngles, pieLabel, sectorPath, roundRectPath,
  rotatedRect, chartSpec, labelStep, waterfallSign, fmtB, escapeXml, fontString,
} from '../fidelity/assisted-report/charts.mjs';
import {
  EASE, gsapTransform, triggerScroll, scrollProgress, ENTER_FROM, HERO_TO, counterText, parallaxOffset, createTween, mix,
} from '../fidelity/assisted-report/motion.mjs';
import {
  cueIndexAt, tourProgress, chapterLabel, glidePlan, glideDuration, matchSpokenTopic, spokenExamples, createNarration, createTourEngine,
  voiceBars, GAP_FULL, GAP_DETAIL, RESUME_HOVER, RESUME_SCROLL, SCROLL_KEYS,
} from '../fidelity/assisted-report/tour.mjs';
import { REPORT, FIN, CHAPTERS, LINES } from '../fidelity/assisted-report/fixtures.mjs';

const clone = (o) => JSON.parse(JSON.stringify(o));
const nums = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

/* ------------------------------------------------------------- provenance */
test('source pin, chapter targets and hero shader options are recorded', () => {
  assert.equal(SOURCE.commit, '93d90e32f713d51234150fd0a1725f9531967625');
  assert.equal(SOURCE.license, 'MIT');
  assert.deepEqual([...TARGET_IDS], ['top', 'chart-revenue', 'chart-margin', 'chart-segbars', 'chart-regions', 'chart-waterfall', 'chart-table', 'chart-aging', 'closing']);
  assert.deepEqual(CHAPTERS.map((c) => c.target), [...TARGET_IDS]);
  assert.equal(HERO_SHADER.variant, 'ember');
  assert.deepEqual([...HERO_SHADER.focus], [1.22, 0.6]);
});

test('fixture: cue sentences join to the narration text and fit inside the measured audio', () => {
  for (const c of CHAPTERS) {
    assert.equal(c.cues.map((q) => q.text).join(' '), c.text, c.id);
    assert.equal(c.detailCues.map((q) => q.text).join(' '), c.detail, c.id);
    assert.ok(c.duration >= c.cues.at(-1).t1 && c.duration - c.cues.at(-1).t1 < 0.1, c.id);
    assert.ok(c.detailDuration >= c.detailCues.at(-1).t1, c.id);
  }
  assert.equal(LINES.greeting.text, 'Good morning, sir. Would you like the full briefing, or shall I detail a specific section?');
  // data.js stays internally consistent: segments sum to revenue, waterfall ends at free cash flow
  assert.equal(+FIN.segments.reduce((a, s) => a + s.revenue, 0).toFixed(1), FIN.kpi.revenue.value);
  assert.equal(FIN.regions.reduce((a, r) => a + r.share, 0), 100);
});

/* ------------------------------------------------------------- ECharts maths */
test('nice() and niceScale() reproduce ECharts interval ticks', () => {
  assert.equal(nice(2.56, true), 3);
  assert.equal(nice(9.64, true), 10);
  assert.equal(nice(1.22, true), 1);
  assert.equal(nice(0.37, true), 0.3);
  assert.deepEqual(niceScale(7.4, 12.8).ticks, [0, 3, 6, 9, 12, 15]);       // revenue-area
  assert.deepEqual(niceScale(21.1, 24.1, { min: 18 }).ticks, [18, 19, 20, 21, 22, 23, 24, 25]); // margin-line min 18
  assert.deepEqual(niceScale(0, 48.2).ticks, [0, 10, 20, 30, 40, 50]);       // waterfall
  assert.equal(niceScale(0, 18.6).max, 21);                                  // segment bars
});

test('an axis shorter than 0.00001 has ticks too: its step is written with an exponent', () => {
  // run apart from this process: the old code went round for ever here and filled the memory
  const module = new URL('../fidelity/assisted-report/charts.mjs', import.meta.url).href;
  const script = `const { niceScale } = await import(${JSON.stringify(module)});
    console.log(JSON.stringify([[0, 1e-6], [18, 18.000000000000004, { min: 18 }], [1e-25, 2e-25]].map((a) => niceScale(...a).ticks)));`;
  const run = spawnSync(process.execPath, ['--max-old-space-size=200', '--input-type=module', '-e', script], { encoding: 'utf8', timeout: 20000 });
  assert.equal(run.status, 0, 'the axis came to an end');
  const [small, noise, tiny] = JSON.parse(run.stdout);
  assert.deepEqual(small, [0, 2e-7, 4e-7, 6e-7, 8e-7, 1e-6]);
  assert.deepEqual(noise, [18, 18.000000000000004]); // four equal margins with the rounding of a division in one of them
  assert.equal(tiny.length, 5);
});

test('smoothPath() matches the ECharts 5.5.1 sparkline path (smooth 0.25, 302 x 42)', () => {
  const echarts = 'M0 37.4926C0 37.4926 20.5281 36.4665 27.2727 35.4623C34.1645 34.4362 47.6683 29.3712 54.5455 29.3712C61.3047 29.3712 75.0701 32.6198 81.8182 32.6198C88.7064 32.6198 102.2511 27.6503 109.0909 26.1227C115.8875 24.6047 129.5788 20.4377 136.3636 20.4377C143.2152 20.4377 156.7497 27.3409 163.6364 27.3409C170.3861 27.3409 184.1162 24.4433 190.9091 23.2802C197.7526 22.1084 211.395 18.0013 218.1818 18.0013C225.0314 18.0013 238.7313 24.4984 245.4545 24.4984C252.3676 24.4984 265.9091 17.4937 272.7273 15.1588C279.5454 12.8239 300 5.8192 300 5.8192';
  const L = chartSpec('spark-revenue', FIN).layout(302, 42, () => 0);
  const mine = nums(smoothPath(L.pts, 0.25));
  const ref = nums(echarts);
  assert.equal(mine.length, ref.length);
  mine.forEach((v, i) => assert.ok(Math.abs(v - ref[i]) < 0.01, `#${i}: ${v} vs ${ref[i]}`));
});

test('crisp() snaps 1 px lines to half pixels like zrender', () => {
  assert.equal(crisp(370.2984), 370.5);
  assert.equal(crisp(34), 34.5);
  assert.equal(crisp(101.2597), 101.5);
});

test('waterfall stacking, colours and signed labels follow charts.js', () => {
  const wf = waterfallLayout(FIN.waterfall);
  assert.deepEqual(wf.map((b) => b.label), ['48.2', '−26.9', '−7.1', '−2.6', '11.6', '−0.9', '−2.6', '−1.4', '+0.1', '6.8']);
  assert.deepEqual(wf.map((b) => b.color), ['#20252E', '#e5484d', '#e5484d', '#e5484d', '#20252E', '#e5484d', '#e5484d', '#e5484d', '#12b76a', '#20252E']);
  assert.deepEqual([wf[1].base, wf[1].len], [21.3, 26.9]);
  assert.deepEqual([wf[4].base, wf[4].len], [0, 11.6]);
  assert.deepEqual([wf[8].base, wf[8].len], [6.7, 0.1]);
  assert.equal(waterfallSign({ type: 'total', value: 6.8 }), '');
});

test('heatmap cells: hue by bucket, alpha by amount / column max, ink threshold 0.55', () => {
  const cells = heatmapCells(FIN.aging);
  assert.equal(cells.length, 25);
  assert.equal(cells[0].color, '#12b76aff');
  assert.equal(cells[0].ink, '#ffffff');
  const c = cells.find((x) => x.i === 4 && x.j === 0); // $35M, Current
  assert.equal(c.color, '#12b76a' + Math.round((0.14 + 0.86 * 35 / 1240) * 255).toString(16).padStart(2, '0'));
  assert.equal(c.ink, '#20252E');
  assert.equal(c.label, '$35M');
});

test('pie angles and outer labels match the ECharts layout (588 x 300 donut)', () => {
  const a = pieAngles([42, 31, 27]);
  assert.ok(Math.abs(a[0].start + Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(a[2].end - Math.PI * 1.5) < 1e-9);
  assert.deepEqual(a.map((x) => x.percent), [42, 31, 27]);
  const L = chartSpec('region-donut', FIN).layout(588, 300);
  assert.equal(L.r, 126); assert.equal(L.r0, 93);
  const refs = [[416.0415, 118.6651, 430.5702, 114.9347, 445.5702, 114.9347], [236.7972, 262.2668, 229.9873, 275.6319, 214.9873, 275.6319], [199.486, 66.6747, 188.2343, 56.755, 173.2343, 56.755]];
  a.forEach((x, i) => {
    const lab = pieLabel(L.cx, L.cy, L.r, x.mid);
    lab.points.flat().forEach((v, k) => assert.ok(Math.abs(v - refs[i][k]) < 0.01, `slice ${i} point ${k}`));
  });
  assert.equal(pieLabel(L.cx, L.cy, L.r, a[0].mid).align, 'left');
  assert.equal(pieLabel(L.cx, L.cy, L.r, a[1].mid).align, 'right');
  assert.match(sectorPath(294, 150, 93, 126, a[0].start, a[0].end), /^M294 24A126 126 0 0 1 354\.7 260\.41L338\.8 231\.5A93 93 0 0 0 294 57Z$/);
});

test('geometry helpers: rounded bars and rotated label boxes', () => {
  assert.equal(roundRectPath(0, 0, 0, 10, [2, 2, 0, 0]), '');
  assert.match(roundRectPath(10, 20, 36, 50, [2, 2, 0, 0]), /^M12 20H44A2 2 0 0 1 46 22V70H10V22A2 2 0 0 1 12 20Z$/);
  const r = rotatedRect(75.2, 11, 18);
  assert.ok(Math.abs(r.height - 33.7) < 0.1);
  assert.equal(fontString(11), 'normal normal 11px sans-serif');
});

test('chart specs exist for every data-chart key and lay out with containLabel', () => {
  const keys = ['spark-revenue', 'spark-ebitda', 'spark-fcf', 'spark-eps', 'revenue-area', 'margin-line', 'segment-bars', 'cash-waterfall', 'aging-heatmap', 'region-donut'];
  const measure = (s) => s.length * 6;
  for (const k of keys) {
    const spec = chartSpec(k, FIN);
    assert.ok(spec && spec.label.length > 10, k);
    const L = spec.layout(600, 300, measure);
    const svg = spec.draw(L, 1, null);
    assert.ok(!/NaN|undefined/.test(svg), `${k} draws finite numbers`);
  }
  assert.equal(chartSpec('nope', FIN), null);
  const L = chartSpec('revenue-area', FIN).layout(1104, 420, measure);
  assert.equal(L.gx, 8 + 4 * 6 + 8); // widest y label "$12B"/"$15B" at 6 px per char
  assert.equal(fmtB(12.8), '$12.8B');
  assert.equal(escapeXml('<a&"b">'), '&lt;a&amp;&quot;b&quot;&gt;');
});

/* ------------------------------------------------------------- motion */
test('easings and GSAP-style transforms', () => {
  assert.equal(EASE.lenisExpoOut(1), 1);
  assert.equal(EASE.power2InOut(0.5), 0.5);
  assert.equal(EASE.power3Out(1), 1);
  assert.ok(Math.abs(EASE.cubicOut(0.5) - 0.875) < 1e-12);
  assert.equal(gsapTransform({ perspective: 1400 }), 'perspective(1400px)');
  assert.equal(gsapTransform({ perspective: 1400, ...ENTER_FROM.iso }), 'perspective(1400px) translate3d(0px, 90px, 0px) rotateX(16deg) scale(0.96, 0.96)');
  assert.equal(gsapTransform({ perspective: 1200, ...mix({ rotateX: 0, scale: 1, y: 0 }, HERO_TO, 1) }), 'perspective(1200px) translate3d(0px, -70px, 0px) rotateX(10deg) scale(0.92, 0.92)');
  assert.equal(gsapTransform({ rotateY: -30, rotateX: 7 }), 'rotateY(-30deg) rotateX(7deg)');
  assert.equal(gsapTransform({}), 'none');
});

test('ScrollTrigger start/end maths', () => {
  assert.equal(triggerScroll('top 99%', 2000, 400, 900), 2000 - 891);
  assert.equal(triggerScroll('top 48%', 2000, 400, 900), 2000 - 432);
  assert.equal(triggerScroll('bottom top', 0, 900, 900), 900);
  assert.equal(triggerScroll('bottom 0%', 5000, 300, 900), 5300);
  assert.equal(triggerScroll('top 100%', 5000, 300, 900), 4100);
  assert.equal(scrollProgress(1300, 1109, 1568), (1300 - 1109) / (1568 - 1109));
  assert.equal(scrollProgress(0, 100, 200), 0);
  assert.equal(scrollProgress(500, 100, 200), 1);
});

test('counters, parallax and the tween stepper', () => {
  assert.equal(counterText(48.2, { prefix: '$', suffix: 'B', decimals: 1 }), '$48.2B');
  assert.equal(counterText(0, { prefix: '$', decimals: 2 }), '$0.00');
  assert.equal(parallaxOffset(1000, 200, 900, 0.08), -52);
  let t = 0;
  const seen = [];
  const tw = createTween({ from: 0, to: 100, duration: 1, ease: EASE.none, now: () => t, onUpdate: (v) => seen.push(v) });
  t = 500; tw.step(t);
  tw.pause(); t = 900; tw.step(t); tw.resume();
  t = 1400; tw.step(t);
  assert.deepEqual(seen, [50, 100]);
  assert.ok(tw.done);
});

/* ------------------------------------------------------------- briefing logic */
test('cue window, progress, labels and glide plan follow voice.js', () => {
  const cues = CHAPTERS[0].cues;
  assert.equal(cueIndexAt(cues, 0), 0);
  assert.equal(cueIndexAt(cues, 3.982 + 0.1), 0);          // tail 0.22 s keeps the first sentence
  assert.equal(cueIndexAt(cues, 3.982 + 0.25), 1);
  assert.equal(cueIndexAt(cues, 9.938 + 0.3), -1);
  assert.equal(cueIndexAt(null, 1), -1);
  assert.equal(tourProgress('full', 2, 9, 5, 10), 2.5 / 9);
  assert.equal(tourProgress('detail', 2, 9, 5, 10), 0.5);
  assert.equal(tourProgress('full', 0, 9, 1, 0), null);
  assert.equal(chapterLabel('full', 2, CHAPTERS), 'Briefing · 03/09');
  assert.equal(chapterLabel('detail', 5, CHAPTERS), 'Cash flow · in detail');
  assert.equal(glidePlan({ top: 300, bottom: 700, height: 400 }, 1000, 900), 1300 - Math.max(96, 500 * 0.45));
  assert.equal(glidePlan({ top: 0, bottom: 1200, height: 1200 }, 0, 900), 1200 - 900 + 36);
  assert.equal(glidePlan({ top: -500, bottom: -100, height: 400 }, 0, 900), 0);
  assert.equal(glideDuration(100, 900, 10, false), 2.2);
  assert.equal(glideDuration(9000, 900, 10, false), 7);
  assert.equal(glideDuration(9000, 900, 1, false), 2);
  assert.equal(glideDuration(9000, 900, 10, true), 0);
  assert.equal(matchSpokenTopic('Give me the FULL briefing please'), 'full');
  assert.equal(matchSpokenTopic('cash flow'), '5');
  assert.equal(matchSpokenTopic('hello'), null);
  assert.ok(SCROLL_KEYS.includes(' '));
});

function fakeClock() {
  let now = 0, seq = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        timers.delete(next[0]); now = next[1].at; next[1].fn();
      }
      now = end;
    },
  };
}
function harness() {
  const clock = fakeClock();
  const log = [];
  const ui = new Proxy({}, { get: (_, k) => (...args) => { log.push([k, ...args]); return k === 'speechBusy' ? false : undefined; } });
  const engine = createTourEngine({ chapters: CHAPTERS, lines: LINES, clock, ui });
  const last = (k) => [...log].reverse().find((e) => e[0] === k);
  return { clock, log, engine, last };
}

test('silent narration clock pauses and resumes without losing time', () => {
  const clock = fakeClock();
  let ended = 0;
  const n = createNarration({ duration: 2, clock, onEnded: () => ended++ });
  n.play(); clock.advance(500); n.pause(); clock.advance(5000);
  assert.equal(n.currentTime, 0.5);
  n.play(); clock.advance(1499); assert.equal(ended, 0);
  clock.advance(1); assert.equal(ended, 1); assert.ok(n.ended);
});

test('engine: menu, full briefing, chapter holds, gaps and finish', () => {
  const { clock, engine, last, log } = harness();
  engine.start();
  assert.equal(engine.state, 'menu');
  assert.deepEqual(last('setState'), ['setState', 'menu', 'At your service']);
  engine.tick();
  assert.deepEqual(last('showCue'), ['showCue', 'Good morning, sir.']);
  engine.pick('full');
  assert.equal(engine.state, 'live');
  assert.deepEqual(last('glide'), ['glide', 0, CHAPTERS[0].duration]);
  assert.deepEqual(last('setState'), ['setState', 'live', 'Briefing · 01/09']);
  clock.advance(4300); engine.tick();
  assert.equal(last('showCue')[1], CHAPTERS[0].cues[1].text);
  clock.advance(CHAPTERS[0].duration * 1000 - 4300);
  assert.equal(engine.index, 0);                   // holding: the 1050 ms breath
  clock.advance(GAP_FULL - 1);
  assert.equal(engine.index, 0);
  clock.advance(1);
  assert.equal(engine.index, 1);
  assert.deepEqual(last('glide'), ['glide', 1, CHAPTERS[1].duration]);
  for (let i = 1; i < CHAPTERS.length; i++) clock.advance(CHAPTERS[i].duration * 1000 + GAP_FULL);
  assert.equal(engine.state, 'idle');
  assert.deepEqual(last('setState'), ['setState', 'idle', 'Briefing complete']);
  assert.ok(log.some((e) => e[0] === 'announce' && e[1] === 'Briefing complete.'));
});

test('engine: attention pause resumes 1.1 s after the pointer leaves; scroll 1.8 s after the last scroll', () => {
  const { clock, engine, last } = harness();
  engine.start(); engine.pick('full');
  clock.advance(3000);
  engine.attentionEnter();
  assert.equal(engine.state, 'paused');
  assert.equal(last('setState')[2], 'Paused · resumes when you step away');
  const t = engine.narrationTime();
  clock.advance(10000);
  assert.equal(engine.narrationTime(), t);         // narration frozen
  engine.attentionLeave();
  clock.advance(RESUME_HOVER - 1); assert.equal(engine.state, 'paused');
  clock.advance(1); assert.equal(engine.state, 'live');
  assert.deepEqual(last('glide'), ['glide', 0, Math.max(1.5, CHAPTERS[0].duration - t)]);
  engine.userScroll();
  assert.equal(engine.state, 'paused');
  assert.equal(last('killGlide')[0], 'killGlide');
  clock.advance(1000); engine.userScroll();        // still scrolling: timer restarts
  clock.advance(RESUME_SCROLL - 1); assert.equal(engine.state, 'paused');
  clock.advance(1); assert.equal(engine.state, 'live');
});

test('engine: user pause holds until resumed; orb resumes; Esc stops', () => {
  const { clock, engine } = harness();
  engine.start(); engine.pick('3');
  assert.equal(engine.mode, 'detail');
  engine.togglePause();
  assert.equal(engine.state, 'paused');
  assert.equal(engine.pauseReason, 'user');
  engine.attentionEnter(); engine.attentionLeave(); engine.userScroll();
  clock.advance(60000);
  assert.equal(engine.state, 'paused');            // never auto-resumes
  engine.orbClick();
  assert.equal(engine.state, 'live');
  engine.togglePause(); engine.togglePause();
  assert.equal(engine.state, 'live');
  assert.equal(engine.escape(), true);
  assert.equal(engine.state, 'idle');
  assert.equal(engine.escape(), false);
});

test('engine: a deep dive returns to the menu with "Anything else, sir?"', () => {
  const { clock, engine, last } = harness();
  engine.start(); engine.pick('5');
  assert.deepEqual(last('setState'), ['setState', 'live', 'Cash flow · in detail']);
  clock.advance(CHAPTERS[5].detailDuration * 1000);
  assert.equal(engine.state, 'live');
  clock.advance(GAP_DETAIL);
  assert.equal(engine.state, 'menu');
  engine.tick();
  assert.deepEqual(last('showCue'), ['showCue', 'Anything else, sir?']);
  engine.orbClick();                                // live or menu: orb stops
  assert.equal(engine.state, 'idle');
});

test('engine: pausing in the breath between chapters resumes into the next chapter', () => {
  const { clock, engine } = harness();
  engine.start(); engine.pick('full');
  clock.advance(CHAPTERS[0].duration * 1000 + 300);
  engine.userScroll();
  assert.equal(engine.state, 'paused');
  clock.advance(GAP_FULL);
  assert.equal(engine.index, 0);
  clock.advance(RESUME_SCROLL);
  assert.equal(engine.state, 'live');
  assert.equal(engine.index, 1);
});

test('synthetic voice bars are deterministic and silent between sentences', () => {
  assert.deepEqual(voiceBars(1234, false), [0, 0, 0, 0, 0]);
  assert.deepEqual(voiceBars(1234, true), voiceBars(1234, true));
  assert.deepEqual(voiceBars(1234, true, true), [0.25, 0.5, 0.7, 0.5, 0.25]);
  assert.ok(voiceBars(987, true).every((v) => v >= 0 && v <= 1));
});

/* ------------------------------------------------------------- rendering */
test('renders the whole page from the fixture without scripts or remote URLs', () => {
  const html = renderAssistedReport(REPORT);
  assert.ok(!/<script/i.test(html));
  assert.ok(!/https?:\/\//.test(html.replace(/http:\/\/www\.w3\.org/g, '')));
  for (const id of TARGET_IDS) assert.match(html, new RegExp(`id="ar-${id}"`));
  assert.equal((html.match(/data-chart="/g) || []).length, 10);
  assert.equal((html.match(/class="ar-seg-card"/g) || []).length, 4);
  assert.match(html, /<i style="width: 100%"><\/i>[\s\S]*<i style="width: 67%">[\s\S]*<i style="width: 53%">[\s\S]*<i style="width: 40%">/);
  assert.match(html, /data-count="48.2" data-prefix="\$" data-suffix="B" data-decimals="1">\$48\.2B</);
  assert.match(html, /data-count="9.42" data-prefix="\$" data-suffix="" data-decimals="2">\$9\.42</);
  for (const c of CHAPTERS) assert.ok(html.includes(escapeHtml(c.detail)), `transcript has ${c.id}`);
  assert.match(html, /<em class="ar-hl">\$51\.2B annualized run rate<\/em>/);
});

test('escapes every caller string and validates input with named fields', () => {
  const bad = clone(REPORT);
  bad.copy.hero.display = '<img src=x onerror=alert(1)>';
  bad.copy.growth.body = ['a ', { hl: '<b>"x"</b>' }];
  bad.fin.segments[0].name = '"><script>alert(1)</script>';
  bad.briefing.chapters[0].title = '<svg onload=alert(1)>';
  const html = renderAssistedReport(bad, { idPrefix: 'q-1' });
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<svg onload'));
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /id="q-1-chart-revenue"/);
  assert.throws(() => renderAssistedReport(REPORT, { idPrefix: '1bad"' }), /idPrefix/);
  const t1 = clone(REPORT); t1.fin.kpi.eps.value = 'x';
  assert.throws(() => validateReport(t1), /fin\.kpi\.eps\.value/);
  const t2 = clone(REPORT); t2.fin.revenueByQuarter.pop();
  assert.throws(() => validateReport(t2), /fin\.revenueByQuarter/);
  const t3 = clone(REPORT); t3.briefing.chapters[2].target = 'javascript:alert(1)';
  assert.throws(() => validateReport(t3), /briefing\.chapters\[2\]\.target/);
  const t4 = clone(REPORT); t4.briefing.chapters[1].cues[0].t1 = -1;
  assert.throws(() => validateReport(t4), /briefing\.chapters\[1\]\.cues\[0\]/);
  const t5 = clone(REPORT); t5.fin.regions.pop();
  assert.throws(() => validateReport(t5), /fin\.regions/);
  assert.throws(() => validateReport(null), TypeError);
});

/* the keys of every member of a report, with the first two items of each array */
function memberPaths(value, keys = [], out = []) {
  if (keys.length) out.push(keys);
  if (Array.isArray(value)) value.slice(0, 2).forEach((v, i) => memberPaths(v, [...keys, i], out));
  else if (value && typeof value === 'object') for (const k of Object.keys(value)) memberPaths(value[k], [...keys, k], out);
  return out;
}
const dotted = (keys) => keys.map((k) => (typeof k === 'number' ? `[${k}]` : `.${k}`)).join('').slice(1);
/* fin members of the author's data.js that no part of the page reads */
const UNREAD = ['company', 'fiscalYear', 'revenueByYear', 'ebitdaByYear', 'fcfByYear', 'epsByYear', 'months'].map((k) => `fin.${k}`);
const OPTIONAL = [...UNREAD, 'copy.title', ...[0, 1].flatMap((i) => [`copy.kpis[${i}].chart`, `copy.hero.cube[${i}].tone`, `copy.closing.orbit[${i}].tone`, `fin.waterfall[${i}].type`, `briefing.chapters[${i}].id`]),
  ...['revenue', 'ebitda', 'freeCashFlow', 'eps'].flatMap((k) => ['prefix', 'suffix', 'delta', 'decimals'].map((m) => `fin.kpi.${k}.${m}`))];
/* a rule about two members names the one that no longer fits */
const NAMED_ELSEWHERE = (path) => (/^fin\.kpi(\.\w+)?$/.test(path) ? /^copy\.kpis\[\d\]\.key / : null);

test('every member the page reads: a missing or wrong one throws a TypeError that names its path', () => {
  const author = renderAssistedReport(REPORT);
  const paths = memberPaths(REPORT);
  assert.ok(paths.length > 300, `${paths.length} members`);
  const faults = [];
  const attempt = (keys, label, change) => {
    const report = clone(REPORT), last = keys.at(-1);
    change(keys.slice(0, -1).reduce((v, k) => v[k], report), last);
    try {
      const html = renderAssistedReport(report);
      const text = html.replace(/<[^>]*>/g, ' ');
      if (/undefined|NaN|\[object|\bnull\b/.test(text) || /="[^"]*(?:undefined|NaN|\[object|null)[^"]*"/.test(html)) faults.push(`${dotted(keys)} ${label}: prints undefined, null, NaN or [object Object]`);
      return html;
    } catch (error) {
      const named = /^assisted-report: ([^ ]+) /.exec(error.message)?.[1];
      const path = dotted(keys);
      const known = named && (path === named || path.startsWith(`${named}.`) || path.startsWith(`${named}[`) || named.startsWith(`${path}.`) || named.startsWith(`${path}[`) || NAMED_ELSEWHERE(path)?.test(`${named} `));
      if (error.constructor !== TypeError || !known) faults.push(`${path} ${label}: ${error.constructor.name}: ${error.message}`);
      return null;
    }
  };
  for (const keys of paths) {
    const path = dotted(keys);
    if (typeof keys.at(-1) !== 'number') {
      const html = attempt(keys, 'missing', (parent, k) => { delete parent[k]; });
      if ((html !== null) !== OPTIONAL.includes(path)) faults.push(`${path} missing: ${html === null ? 'throws although it is optional' : 'accepted although the page reads it'}`);
      if (UNREAD.includes(path)) assert.equal(html, author, `${path} is read after all`);
    } else if (!UNREAD.includes(dotted(keys.slice(0, -1))) && attempt(keys, 'a hole in the list', (parent, k) => { delete parent[k]; }) !== null) faults.push(`${path} a hole in the list: accepted`);
    for (const wrong of [undefined, null, true, NaN, Infinity, -1, 5, '', ' ', 'text', [], [null], {}, { a: 1 }, () => 'x']) attempt(keys, `= ${typeof wrong === 'function' ? 'a function' : JSON.stringify(wrong) ?? 'undefined'}`, (parent, k) => { parent[k] = wrong; });
  }
  assert.deepEqual(faults, []);
});

test('validation: rules about more than one member, and what is left to the caller', () => {
  const change = (fn) => { const r = clone(REPORT); fn(r); return () => renderAssistedReport(r); };
  const refuses = (fn, message) => assert.throws(change(fn), (error) => { assert.equal(error.constructor, TypeError); assert.equal(error.message, `assisted-report: ${message}`); return true; });
  refuses((r) => { delete r.copy; }, 'copy must be an object');
  refuses((r) => { delete r.copy.hero; }, 'copy.hero must be an object');
  refuses((r) => { delete r.copy.segments.headline; }, 'copy.segments.headline must be a non-empty string');
  refuses((r) => { r.copy.kpis[1].key = 'constructor'; }, 'copy.kpis[1].key must name a member of fin.kpi');
  refuses((r) => { r.copy.kpis[1].chart = 'toString'; }, 'copy.kpis[1].chart must be one of spark-revenue, spark-ebitda, spark-fcf, spark-eps');
  refuses((r) => { delete r.fin.epsTrailing; }, 'fin.epsTrailing must be an array of one or more finite numbers');
  refuses((r) => { r.copy.nav.links[0][0] = 'grwoth'; }, 'copy.nav.links[0][0] must be one of growth, margin, segments, regions, cashflow, summary, aging, transcript, top, chart-revenue, chart-margin, chart-segbars, chart-regions, chart-waterfall, chart-table, chart-aging, closing');
  refuses((r) => { r.fin.aging.values.pop(); }, 'fin.aging.values must be an array of 5 rows, one per band');
  refuses((r) => { r.fin.regions[0].share = '42'; }, 'fin.regions[0].share must be a finite number >= 0');
  refuses((r) => { r.copy.summary.rows[1].pop(); }, 'copy.summary.rows[1] must be an array of 7 cells, one per column');
  refuses((r) => { r.copy.hero.cube.push(r.copy.hero.cube[0]); }, 'copy.hero.cube must be an array of 1 to 4 faces');
  refuses((r) => { r.copy.growth.body = [{ hl: 5, strong: 'x' }]; }, 'copy.growth.body[0] must be a string, { hl } or { strong }');
  refuses((r) => { r.briefing.menuTitle = ' '; }, 'briefing.menuTitle must be a non-empty string');
  refuses((r) => { r.briefing.lines.greeting.cues[0].t1 = 'x'; }, 'briefing.lines.greeting.cues[0] must be { text, t0 >= 0, t1 >= t0 }');
  // a figure under any name, a tile without a sparkline, years as numbers, empty secondary texts, null as left out
  const own = change((r) => {
    r.fin.kpi.onTime = { value: 96.4, prefix: null, suffix: '%', delta: null, decimals: null };
    r.copy.kpis[3] = { key: 'onTime', label: 'On time', chart: null };
    delete r.fin.kpi.eps; delete r.fin.epsTrailing;
    r.fin.years = [2021, 2022, 2023, 2024, 2025];
    r.copy.hero.tag = ''; r.copy.growth.chart.unit = ''; r.copy.nav.links = []; r.copy.footer = [];
  })();
  assert.match(own, /data-prefix="" data-suffix="%" data-decimals="1">96\.4%</);
  assert.match(own, /<div class="ar-kpi-spark" aria-hidden="true">/);
  assert.match(own, /Adjusted EBITDA margin by year: 2021 21\.1%/);
  assert.equal(renderAssistedReport(REPORT, null), renderAssistedReport(REPORT));
});

test('a shorter report: fewer faces, quarters and chapters; other years', () => {
  const r = clone(REPORT);
  const faces = (html, from, to) => html.slice(html.indexOf(from)).split(to)[0].match(/<div class="ar-face3d[^>]*>/g);
  assert.ok([...faces(renderAssistedReport(r), 'ar-hero-cube"', 'ar-scroll-cue'), ...faces(renderAssistedReport(r), 'ar-orbit"', '</section>')].every((tag) => !tag.includes('style')), 'the author has four and six: the stylesheet places them');
  r.copy.hero.cube.length = 3; r.copy.closing.orbit.length = 2;
  assert.deepEqual(faces(renderAssistedReport(r), 'ar-hero-cube"', 'ar-scroll-cue').map((tag) => /style="([^"]*)"/.exec(tag)[1]),
    ['transform: rotateY(0deg) translateZ(72.17px)', 'transform: rotateY(120deg) translateZ(72.17px)', 'transform: rotateY(240deg) translateZ(72.17px)']);
  assert.deepEqual(faces(renderAssistedReport(r), 'ar-orbit"', '</section>').map((tag) => /style="([^"]*)"/.exec(tag)[1]),
    ['transform: rotateY(0deg) translateZ(310px)', 'transform: rotateY(180deg) translateZ(310px)']);

  // one to three tiles or segment cards fill their row; four or more keep the source's grid
  assert.ok(!renderAssistedReport(REPORT).includes('ar-few'));
  const three = clone(REPORT); three.copy.kpis.length = 3; three.fin.segments.length = 2;
  assert.match(renderAssistedReport(three), /class="ar-kpis ar-few"/);
  assert.match(renderAssistedReport(three), /class="ar-seg-grid ar-few"/);

  // the axis of the quarterly chart: the source's 20 quarters keep one label of four, a short series is not left with one
  assert.deepEqual([1, 4, 5, 6, 8, 10, 12, 16, 20, 40].map(labelStep), [1, 1, 1, 2, 2, 2, 4, 4, 4, 8]);
  const labels = (n) => {
    const spec = chartSpec('revenue-area', { ...FIN, quarters: FIN.quarters.slice(0, n), revenueByQuarter: FIN.revenueByQuarter.slice(0, n) });
    return [...spec.draw(spec.layout(600, 300, (s) => s.length * 6), 1, null).matchAll(/>(Q\d \d\d)</g)].map((m) => m[1]);
  };
  assert.deepEqual(labels(20), ['Q1 21', 'Q1 22', 'Q1 23', 'Q1 24', 'Q1 25']);
  assert.deepEqual(labels(4), ['Q1 21', 'Q2 21', 'Q3 21', 'Q4 21']);

  // the year in the text alternatives is the last of fin.years
  r.fin.years = ['FY27', 'FY28', 'FY29', 'FY30', 'FY31'];
  const html = renderAssistedReport(r);
  assert.match(html, /aria-label="FY31 revenue by segment: /);
  assert.match(html, /aria-label="FY31 financial waterfall, USD billions: /);
  assert.match(html, /aria-label="Revenue by region, share of FY31 revenue: /);
  assert.ok(!/aria-label="[^"]*FY25/.test(html));
  const bars = chartSpec('segment-bars', r.fin);
  assert.equal(bars.tip(bars.layout(600, 300, () => 50), { index: 0 }).rows[0].name, 'FY31 revenue');

  // a spoken answer starts the chapter that shows the topic, wherever it stands in this briefing
  for (const said of ['Give me the FULL briefing please', 'overview', 'growth', 'margins', 'segments', 'regions', 'cash flow', 'five year', 'overdue', 'outlook', 'digital', 'hello']) {
    assert.equal(matchSpokenTopic(said, CHAPTERS), matchSpokenTopic(said), said);
  }
  const few = [CHAPTERS[0], CHAPTERS[5], { ...CHAPTERS[4], title: 'Revenue by route' }];
  assert.deepEqual(['full briefing', 'cash flow', 'the regions', 'revenue by route', 'receivables', 'hello'].map((said) => matchSpokenTopic(said, few)), ['full', '1', '2', '2', null, null]);
  assert.deepEqual(spokenExamples(CHAPTERS), ['segments', 'cash flow']);
  assert.deepEqual(spokenExamples(few), ['cash flow', 'overview']);
});

test('a year that ends below zero: the total hangs from the zero line inside the plot', () => {
  const waterfall = [{ name: 'Revenue', value: 2, type: 'total' }, { name: 'Costs', value: -1.8 }, { name: 'New ships', value: -0.6 }, { name: 'Free cash flow', value: -0.4, type: 'total' }];
  const last = waterfallLayout(waterfall)[3];
  assert.deepEqual([last.base, last.len, last.label], [-0.4, 0.4, '−0.4']);
  const L = chartSpec('cash-waterfall', { ...FIN, waterfall }).layout(600, 300, (s) => s.length * 6);
  for (const b of L.bars) assert.ok(b.top >= L.gy - 0.01 && b.bottom <= L.gy + L.gh + 0.01 && b.bottom > b.top, `${b.name}: ${b.top} to ${b.bottom}, plot ${L.gy} to ${L.gy + L.gh}`);
});

test('fitLabels keeps long names, column labels and many bars apart on a phone; without it the drawing is the source\'s', () => {
  const measure = (s) => s.length * 6.4;
  const F = clone(FIN);
  F.regions = [{ name: 'Inner Sound', share: 48 }, { name: 'Outer Isles', share: 33 }, { name: 'Skerry Coast', share: 19 }];
  F.aging.buckets = ['Current', '1-30 days', '31-60 days', '61-90 days', '90+ days'];
  F.waterfall = Array.from({ length: 11 }, (_, i) => ({ name: `Step ${i}`, value: 1 }));
  const W = 310, H = 300;

  // donut: the outer end of each name, from the same leader line the drawing uses
  const ends = (options) => {
    const spec = chartSpec('region-donut', F, options), L = spec.layout(W, H, measure);
    return pieAngles(F.regions.map((r) => r.share)).map((a, i) => {
      const nx = Math.cos(a.mid), dir = nx >= 0 ? 1 : -1;
      return L.cx + nx * (L.r + 15) + dir * (15 + 5 + measure(F.regions[i].name));
    });
  };
  assert.ok(ends({}).some((x) => x > W || x < 0), 'the source lets them run off');
  assert.ok(ends({ fitLabels: true }).every((x) => x >= -0.01 && x <= W + 0.01), String(ends({ fitLabels: true })));

  // the second line of a label is the share as it is printed, which can be longer than the name and than the angle in per cent
  for (const share of [[0.5, 0.25, 0.25], [12.35, 37.05, 49.4], [45, 30, 20.257]]) {
    const spec = chartSpec('region-donut', { ...F, regions: ['EU', 'US', 'UK'].map((name, i) => ({ name, share: share[i] })) }, { fitLabels: true });
    for (const [, x, anchor, label] of spec.draw(spec.layout(W, H, measure), 1, null).matchAll(/<text x="([-\d.]+)"[^>]*text-anchor="(\w+)"[^>]*>([^<]*)</g)) {
      const far = anchor === 'start' ? +x + measure(label) : +x - measure(label);
      assert.ok(far >= -0.01 && far <= W + 0.01, `${label} of ${share} ends at ${far}`);
    }
  }

  const heads = (options) => chartSpec('aging-heatmap', F, options).layout(W, 420, measure);
  assert.deepEqual(heads({}).heads, F.aging.buckets.map((b) => [b]));
  assert.deepEqual(heads({ fitLabels: true }).heads, [['Current'], ['1-30', 'days'], ['31-60', 'days'], ['61-90', 'days'], ['90+', 'days']]);
  assert.ok(heads({ fitLabels: true }).gy > heads({}).gy, 'the second line gets its own room');

  const bars = (options) => chartSpec('cash-waterfall', F, options).layout(W, 420, measure).bars;
  const gaps = (list) => list.slice(1).map((b, i) => b.x - (list[i].x + list[i].w));
  assert.ok(gaps(bars({})).some((g) => g < 0), 'the source lets them overlap');
  assert.ok(gaps(bars({ fitLabels: true })).every((g) => g > 0));

  // where there is room the option changes nothing
  for (const key of ['region-donut', 'aging-heatmap', 'cash-waterfall']) {
    const draw = (options) => { const s = chartSpec(key, FIN, options); return s.draw(s.layout(900, 420, measure), 1, null); };
    assert.equal(draw({ fitLabels: true }), draw({}), key);
  }
});

test('figures of other companies stay inside the plots and keep their sign', () => {
  const F = clone(FIN);
  F.marginByYear = F.marginByYear.map((v) => v - 12);
  const m = chartSpec('margin-line', F).layout(600, 300, (s) => s.length * 6);
  for (const [, y] of m.pts) assert.ok(y >= m.gy - 0.01 && y <= m.gy + m.gh + 0.01, `margin point at ${y}, plot ${m.gy} to ${m.gy + m.gh}`);
  for (const series of [[0, 0, 0], [-2, -1, -3], [-1, 2, 1]]) {
    const s = chartSpec('spark-fcf', { ...F, fcfMonthly: series }).layout(200, 40);
    for (const [, y] of s.pts) assert.ok(y >= s.gy - 0.01 && y <= s.gy + s.gh + 0.01, `spark ${series}: ${y}`);
  }
  for (const c of heatmapCells({ buckets: ['a', 'b'], values: [[0, 1], [0, 2]] })) assert.match(c.color, /^#[0-9a-f]{8}$/i);
  const report = clone(REPORT);
  report.fin.segments[0].growth = -3.2;
  const html = renderAssistedReport(report);
  assert.match(html, /<span>\u22123\.2% YoY<\/span>/);
  assert.doesNotMatch(html, /\+-/);
});

test('money below zero has its minus before the "$" in every chart, and the bars of a small company are not rounded', () => {
  const F = clone(FIN);
  F.revenueByQuarter = F.revenueByQuarter.map((v, i, all) => (i === all.length - 1 ? -1.5 : v));
  F.waterfall = [{ name: 'Sales', value: 0.045, type: 'total' }, { name: 'Wages', value: -0.004 }, { name: 'Fuel', value: -0.061 }, { name: 'Result', value: -0.02, type: 'total' }];
  F.aging.values[0][0] = -3;
  const out = ['revenue-area', 'cash-waterfall', 'aging-heatmap'].map((key) => { const s = chartSpec(key, F); return s.label + s.draw(s.layout(600, 300, (t) => String(t).length * 6), 1, null); }).join('');
  assert.doesNotMatch(out, /\$[-\u2212]/);
  for (const want of ['\u2212$1.5B', '\u2212$3B', '\u2212$0.02B', '\u2212$3M']) assert.ok(out.includes(want), want);
  assert.deepEqual(waterfallLayout(F.waterfall).map((b) => [b.base, b.len]), [[0, 0.045], [0.041, 0.004], [-0.02, 0.061], [-0.02, 0.02]]);
});
