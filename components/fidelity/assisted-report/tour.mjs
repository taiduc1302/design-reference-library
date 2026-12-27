/**
 * Briefing engine for the Assisted Report port (VF-06), after assets/voice.js
 * of gusbavia/assisted-report @ 93d90e3 (MIT, Copyright (c) 2026 Gus Bavia).
 *
 * The source plays pre-generated ElevenLabs mp3 files and reads sentence cues
 * from the JSON files next to them. This port does not ship the audio: a
 * silent narration clock runs for each chapter's measured audio duration and
 * drives the captions, the progress arc, the glide and the chapter holds from
 * the same cue timings. All logic here is DOM-free and takes an injected clock
 * so it can be tested in Node.
 */

import { LABELS, fill } from './labels.mjs';

/* voice.js caption window: a cue shows from t0 - 0.08 s until t1 + 0.22 s */
export const CUE_LEAD = 0.08;
export const CUE_TAIL = 0.22;
/* voice.js timings (ms) */
export const GAP_FULL = 1050;       // breath between chapters in a full briefing
export const GAP_DETAIL = 700;      // pause before "Anything else, sir?"
export const RESUME_HOVER = 1100;   // pointer left a data panel
export const RESUME_SCROLL = 1800;  // last manual scroll
export const MOVE_WINDOW = 400;     // pointer must have moved within this window to count as attention

export function cueIndexAt(cues, t) {
  if (!cues) return -1;
  return cues.findIndex((c) => t >= c.t0 - CUE_LEAD && t < c.t1 + CUE_TAIL);
}

/** Arc progress: detail = chapter fraction; full = (index + fraction) / chapters. */
export function tourProgress(mode, idx, count, t, duration) {
  if (!duration) return null;
  const f = Math.min(1, t / duration);
  return mode === 'detail' ? f : (idx + f) / count;
}

export function chapterLabel(mode, i, chapters, labels = LABELS) {
  const c = chapters[i];
  return mode === 'detail'
    ? fill(labels.stateDetail, { title: c.title || c.id })
    : fill(labels.stateChapter, { n: String(i + 1).padStart(2, '0'), count: String(chapters.length).padStart(2, '0') });
}

/**
 * voice.js glidePlan(): end scroll offset that frames the target. Targets
 * taller than the viewport minus 120 px end bottom-aligned (+36 px).
 */
export function glidePlan(rect, scrollY, vh) {
  let y;
  if (rect.height >= vh - 120) y = rect.bottom + scrollY - vh + 36;
  else y = rect.top + scrollY - Math.max(96, (vh - rect.height) * 0.45);
  return Math.max(0, y);
}

/** voice.js glide() duration: scales with distance, arrives with ~1/3 of the narration left. */
export function glideDuration(dist, vh, remaining, reduce) {
  if (reduce) return 0;
  const cap = Math.max(2, (remaining || 6) * 0.7);
  return Math.min(Math.max((dist / vh) * 2.4, 2.2), cap);
}

/* voice.js TOPIC_RX: spoken answers in the briefing menu (opt-in here) */
export const TOPIC_RX = [
  [/full|everything|all of it|complete|whole/, 'full'],
  [/overview|record year|headline/, '0'],
  [/growth|revenue|quarter/, '1'],
  [/margin|ebitda/, '2'],
  [/segment|automation|digital/, '3'],
  [/region|geograph|apac|america/, '4'],
  [/cash|waterfall|free cash/, '5'],
  [/summary|five.year|table/, '6'],
  [/receivab|aging|overdue/, '7'],
  [/outlook|closing|guidance|next year/, '8'],
];
/* the part of the page each topic number stands for: the targets of the author's nine chapters, in order */
const TOPIC_TARGETS = ['top', 'chart-revenue', 'chart-margin', 'chart-segbars', 'chart-regions', 'chart-waterfall', 'chart-table', 'chart-aging', 'closing'];
/**
 * What a spoken answer asks for: 'full', a chapter number as a string, or null. Without `chapters` the number counts the
 * author's nine; with them it is the chapter whose title was said, or the one that shows the part of the page the words
 * stand for, so a briefing with fewer or other chapters does not start the wrong one. In another language than English the
 * words of the source mean nothing: the titles and the name of the full briefing are left. That name does not count where
 * it is a part of a longer title that was said ("Bericht" in "Lagebericht").
 */
export function matchSpokenTopic(heard, chapters, labels = LABELS) {
  const h = String(heard).toLowerCase();
  if (!chapters) { for (const [rx, target] of TOPIC_RX) if (rx.test(h)) return target; return null; }
  const at = (test) => { const i = chapters.findIndex(test); return i < 0 ? null : String(i); };
  const title = (c) => String(c.title || c.id || '').toLowerCase();
  const said = at((c) => title(c) === h.trim());
  if (said) return said;
  const full = labels.full.toLowerCase(), english = /^en\b/i.test(labels.lang);
  const titles = chapters.map((c, i) => [title(c), String(i)]).filter(([t]) => t && h.includes(t));
  if (!english) titles.sort(([a], [b]) => b.length - a.length); // the longest title said, not one that is a part of it
  if (h.includes(full) && !titles.some(([t]) => t !== full && t.includes(full))) return 'full';
  if (english) for (const [rx, target] of TOPIC_RX) {
    if (!rx.test(h)) continue;
    const i = target === 'full' ? target : at((c) => c.target === TOPIC_TARGETS[target]);
    if (i) return i;
  }
  return titles.length ? titles[0][1] : null;
}
/** Two chapter titles for the "say …" hint of the menu: segments and cash flow as in the source, else the first ones. */
export function spokenExamples(chapters) {
  const first = chapters.filter((c) => c.target === 'chart-segbars' || c.target === 'chart-waterfall');
  return [...new Set([...first, ...chapters].map((c) => String(c.title || c.id).toLowerCase()))].slice(0, 2);
}

/** Keys that scroll the page (voice.js): they count as the user taking over. */
export const SCROLL_KEYS = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'];

/**
 * Silent stand-in for an HTMLAudioElement: currentTime advances with the
 * clock while playing; onEnded fires once at `duration`.
 */
export function createNarration({ duration, clock, onEnded }) {
  let startedAt = null;
  let offset = 0;
  let ended = false;
  let timer = null;
  const stopTimer = () => { if (timer !== null) { clock.clearTimeout(timer); timer = null; } };
  return {
    duration,
    get currentTime() { return startedAt === null ? offset : Math.min(duration, offset + (clock.now() - startedAt) / 1000); },
    get paused() { return startedAt === null; },
    get ended() { return ended; },
    play() {
      if (ended || startedAt !== null) return;
      startedAt = clock.now();
      timer = clock.setTimeout(() => {
        timer = null; ended = true; offset = duration; startedAt = null;
        if (onEnded) onEnded();
      }, Math.max(0, (duration - offset) * 1000));
    },
    pause() {
      if (startedAt === null) return;
      offset = Math.min(duration, offset + (clock.now() - startedAt) / 1000);
      startedAt = null;
      stopTimer();
    },
    stop() { stopTimer(); startedAt = null; },
  };
}

const noop = () => {};

/**
 * The tour engine. `ui` receives view updates; every member is optional:
 *   setState(state, label)   state: idle | menu | live | paused
 *   showCue(text|null)       caption (null hides)
 *   setProgress(p|null)      arc, 0..1 (null resets)
 *   glide(index, remainingSeconds), killGlide(), pauseGlide()
 *   openMenu(greet), closeMenu()
 *   announce(text)           sparse screen-reader status
 *   speechStart(text), speechPause(), speechResume(), speechStop(), speechBusy() -> bool
 *   chapterStart(index, mode)
 */
export function createTourEngine({ chapters, lines = {}, clock, ui = {}, labels = LABELS }) {
  const u = new Proxy(ui, { get: (t, k) => (typeof t[k] === 'function' ? t[k].bind(t) : noop) });
  const N = chapters.length;
  let state = 'idle';
  let mode = 'full';
  let idx = 0;
  let narration = null;
  let line = null;
  let lineCues = null;
  let cues = null;
  let cueIdx = -1;
  let hovering = false;
  let resumeTimer = null;
  let pauseReason = null;
  let endTimer = null; // the next look whether the browser voice has finished a chapter whose clock is over
  let reading = false; // paused in that moment: the rest of the text is still to be read
  const pending = new Set();
  const later = (fn, ms) => {
    const id = clock.setTimeout(() => { pending.delete(id); fn(); }, ms);
    pending.add(id);
    return id;
  };
  const clearLater = (id) => { if (id !== null && id !== undefined) { clock.clearTimeout(id); pending.delete(id); } };

  function setState(s, label) { state = s; u.setState(s, label); }

  function speakLine(name) {
    const l = lines[name];
    stopLine();
    if (!l) return;
    lineCues = l.cues || [];
    line = createNarration({ duration: l.duration, clock, onEnded: () => { if (state === 'menu') u.showCue(null); } });
    line.play();
    u.speechStart(l.text);
  }
  function stopLine() { if (line) { line.stop(); line = null; } }

  function openMenu(greet) {
    setState('menu', labels.stateMenu);
    u.openMenu(greet);
    speakLine(greet ? 'greeting' : 'anything');
    const l = lines[greet ? 'greeting' : 'anything'];
    if (l) u.announce(fill(labels.sayMenu, { text: l.text }));
  }
  function closeMenu() {
    u.closeMenu();
    stopLine();
    u.speechStop();
    u.showCue(null);
  }

  function pick(what) {
    if (state !== 'menu') return;
    closeMenu();
    state = 'live';
    if (what === 'full') { mode = 'full'; playChapter(0); }
    else { mode = 'detail'; const i = parseInt(what, 10); playChapter(Number.isFinite(i) && i >= 0 && i < N ? i : 0); }
  }

  function chapterEnded(i) {
    if (state === 'idle' || idx !== i) return;
    // opt-in browser voice still talking: hold the chapter until it finishes
    if (u.speechBusy() === true) { endTimer = later(() => chapterEnded(i), 200); return; }
    u.showCue(null);
    if (mode === 'detail') {
      later(() => { if (state === 'live' && idx === i) openMenu(false); }, GAP_DETAIL);
      return;
    }
    later(() => { if (state === 'live' && idx === i) playChapter(i + 1); }, GAP_FULL);
  }

  function playChapter(i) {
    if (state !== 'live') return;
    if (i >= N) { finish(); return; }
    idx = i;
    const ch = chapters[i];
    const detail = mode === 'detail';
    setState('live', chapterLabel(mode, i, chapters, labels));
    cues = (detail ? ch.detailCues : ch.cues) || [];
    cueIdx = -1;
    if (narration) narration.stop();
    const duration = detail ? ch.detailDuration : ch.duration;
    narration = createNarration({ duration, clock, onEnded: () => chapterEnded(i) });
    u.chapterStart(i, mode);
    u.announce(detail ? fill(labels.sayDetail, { title: ch.title }) : fill(labels.sayChapter, { n: String(i + 1), count: String(N), title: ch.title }));
    u.glide(i, duration); // upstream: on loadedmetadata, with the full audio duration
    narration.play();
    u.speechStart(detail ? ch.detail : ch.text);
    tick();
  }

  function start() { if (state === 'idle') openMenu(true); }

  function stop(msg) {
    const was = state;
    state = 'idle';
    mode = 'full';
    clearLater(resumeTimer); resumeTimer = null;
    pending.forEach((id) => clock.clearTimeout(id)); pending.clear();
    hovering = false;
    pauseReason = null;
    reading = false;
    u.killGlide();
    closeMenu();
    if (narration) { narration.stop(); narration = null; }
    stopLine();
    u.speechStop();
    u.showCue(null);
    u.setProgress(null);
    setState('idle', msg || labels.stateIdle);
    if (was !== 'idle') u.announce(msg === labels.stateDone ? labels.sayDone : labels.sayStopped);
  }
  function finish() { stop(labels.stateDone); }

  function pauseTour(reason = 'attention') {
    if (state !== 'live') return false;
    pauseReason = reason;
    reading = !!(narration && narration.ended) && u.speechBusy() === true;
    clearLater(endTimer); endTimer = null;
    if (narration) narration.pause();
    u.pauseGlide();
    u.speechPause();
    setState('paused', reason === 'user' ? labels.statePaused : labels.stateWaiting);
    u.announce(labels.sayPaused);
    return true;
  }

  function resumeNow() {
    if (state !== 'paused') return;
    clearLater(resumeTimer); resumeTimer = null;
    pauseReason = null;
    state = 'live';
    setState('live', chapterLabel(mode, idx, chapters, labels));
    u.announce(labels.sayResumed);
    if (narration && !narration.ended && narration.currentTime > 0) {
      narration.play();
      u.speechResume();
      u.glide(idx, Math.max(1.5, (narration.duration || 6) - narration.currentTime));
    } else if (narration && !narration.ended) {
      narration.play();
      u.speechResume();
    } else if (reading) {
      reading = false;
      u.speechResume();
      endTimer = later(() => chapterEnded(idx), 200);
    } else if (mode === 'detail') {
      openMenu(false);
    } else {
      playChapter(idx + 1);
    }
  }

  function scheduleResume(delay) {
    if (state !== 'paused' || pauseReason === 'user') return;
    clearLater(resumeTimer);
    resumeTimer = later(() => { resumeTimer = null; if (!hovering) resumeNow(); }, delay);
  }

  /* attention pause: pointer (or keyboard focus) on a data panel */
  function attentionEnter() {
    if (state !== 'live' && state !== 'paused') return;
    hovering = true;
    clearLater(resumeTimer); resumeTimer = null;
    pauseTour('attention');
  }
  function attentionLeave() {
    if (!hovering) return;
    hovering = false;
    scheduleResume(RESUME_HOVER);
  }
  /* manual scroll (wheel / touch / scroll keys) */
  function userScroll() {
    if (state === 'live') { u.killGlide(); pauseTour('attention'); }
    if (state === 'paused' && !hovering) scheduleResume(RESUME_SCROLL);
  }

  function orbClick() {
    if (state === 'idle') start();
    else if (state === 'paused') resumeNow();
    else stop();
  }
  function toggle() { if (state === 'idle') start(); else stop(); }
  /* VF-06 addition: explicit user pause that does not auto-resume */
  function togglePause() {
    if (state === 'live') pauseTour('user');
    else if (state === 'paused') resumeNow();
  }
  function escape() { if (state !== 'idle') { stop(); return true; } return false; }

  /** Called every animation frame by the view (and by tests). */
  function tick() {
    if (state === 'menu' && line && lineCues) {
      const i = cueIndexAt(lineCues, line.currentTime);
      u.showCue(i >= 0 ? lineCues[i].text : null);
      return { cue: i, t: line.currentTime };
    }
    if (!narration || (state !== 'live' && state !== 'paused')) return null;
    const t = narration.currentTime;
    const i = cueIndexAt(cues, t);
    if (i !== cueIdx) { cueIdx = i; u.showCue(i >= 0 ? cues[i].text : null); }
    const p = tourProgress(mode, idx, N, t, narration.duration);
    if (p !== null) u.setProgress(p);
    return { cue: i, t, progress: p };
  }

  return {
    start, stop, pick, toggle, orbClick, togglePause, escape, tick,
    pauseTour, resumeNow, attentionEnter, attentionLeave, userScroll,
    get state() { return state; },
    get mode() { return mode; },
    get index() { return idx; },
    get pauseReason() { return pauseReason; },
    get hovering() { return hovering; },
    get speaking() { return !!(narration && !narration.paused && !narration.ended) || !!(line && !line.paused && !line.ended); },
    /** current cue text, for the synthetic voice bars */
    activeCue() {
      if (state === 'menu' && line && lineCues) { const i = cueIndexAt(lineCues, line.currentTime); return i >= 0 && !line.paused ? lineCues[i] : null; }
      if (state === 'live' && narration && cues && !narration.paused) { const i = cueIndexAt(cues, narration.currentTime); return i >= 0 ? cues[i] : null; }
      return null;
    },
    narrationTime() { return narration ? narration.currentTime : 0; },
  };
}

/**
 * Deterministic stand-in for the source's WebAudio analyser bars (5 bands,
 * 0..1) while a sentence is active; 0 between sentences. Not a real analysis.
 */
export function voiceBars(ms, active, reduce = false) {
  if (!active) return [0, 0, 0, 0, 0];
  if (reduce) return [0.25, 0.5, 0.7, 0.5, 0.25];
  const t = ms / 1000;
  return [0, 1, 2, 3, 4].map((k) => {
    const v = 0.45 + 0.28 * Math.sin(t * (7.1 + k * 1.7) + k * 1.3) + 0.2 * Math.sin(t * (13.3 - k * 1.1) + k * 2.1);
    return Math.max(0, Math.min(1, +(v * (1 - Math.abs(k - 2) * 0.12)).toFixed(3)));
  });
}
