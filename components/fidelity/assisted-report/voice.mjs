/**
 * Voice-guided briefing view for the Assisted Report port (VF-06), after
 * assets/voice.js of gusbavia/assisted-report @ 93d90e3 (MIT, Copyright (c)
 * 2026 Gus Bavia): orb with progress arc and voice bars, CC toggle, cinema
 * captions, briefing menu, chapter glide-and-hold, attention pause, Esc.
 *
 * Differences from the source (see SOURCE.md): no audio files - a silent clock
 * replays the author's cue timings; optional browser speechSynthesis voice and
 * optional speech recognition, both off until the reader turns them on; a
 * pause/resume button; menu focus management; keyboard focus on a chart
 * pauses like the pointer does; sparse screen-reader announcements.
 */
import { createTourEngine, glidePlan, glideDuration, matchSpokenTopic, spokenExamples, SCROLL_KEYS, MOVE_WINDOW, voiceBars } from './tour.mjs';
import { rafTween, EASE } from './motion.mjs';
import { LABELS, fill } from './labels.mjs';

const ARC_LEN = 2 * Math.PI * 37;
const PANELS = '.ar-chart-panel, .ar-kpi, .ar-seg-card, .ar-fin-table, .ar-cube-stage, .ar-hero-cube-stage';
const STATE_CLASS = { idle: 'ar-is-idle', menu: 'ar-is-menu', live: 'ar-is-live', paused: 'ar-is-paused' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function storage(key) {
  return {
    get() { try { return localStorage.getItem(key); } catch { return null; } },
    set(v) { try { localStorage.setItem(key, v); } catch { /* storage unavailable */ } },
  };
}

/**
 * Build the briefing UI inside `root` and return its controller.
 * options: { chapters, lines, menuTitle, idPrefix, reduce, targetOf(index) -> Element, storageKey, labels }
 */
export function mountVoice(root, { chapters, lines, menuTitle = 'How shall I proceed, sir?', idPrefix, reduce, targetOf, storageKey = 'assisted-report-cc', labels = LABELS }) {
  const cleanups = [];
  const on = (t, type, fn, opts) => { t.addEventListener(type, fn, opts); cleanups.push(() => t.removeEventListener(type, fn, opts)); };
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const synth = typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;

  /* ---------------- markup (voice.js root / cap / menu) ---------------- */
  const vo = document.createElement('div');
  vo.className = 'ar-vo ar-is-idle';
  vo.innerHTML = `
    <span class="ar-vo-label" aria-hidden="true">${esc(labels.stateIdle)}</span>
    <button class="ar-vo-cc" type="button" aria-pressed="true" aria-label="${esc(labels.captionsName)}">${esc(labels.captions)}</button>
    <button class="ar-vo-pause" type="button" aria-pressed="false" aria-label="${esc(labels.pause)}"><svg viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="1" width="2.4" height="8" rx="0.6"/><rect x="6.1" y="1" width="2.4" height="8" rx="0.6"/></svg></button>
    <button class="ar-vo-orb" type="button" aria-pressed="false" aria-haspopup="dialog" aria-label="${esc(labels.start)}">
      <svg class="ar-vo-arc" viewBox="0 0 78 78" aria-hidden="true">
        <circle class="ar-track" cx="39" cy="39" r="37"/>
        <circle class="ar-prog"  cx="39" cy="39" r="37"/>
      </svg>
      <span class="ar-vo-ring" aria-hidden="true"></span>
      <span class="ar-vo-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    </button>`;
  const cap = document.createElement('div');
  cap.className = 'ar-vo-cap';
  cap.setAttribute('aria-hidden', 'true'); // VF-06: the transcript and the status line carry the text
  const status = document.createElement('div');
  status.className = 'ar-sr-only';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const menuId = `${idPrefix}-briefing-menu`;
  const menu = document.createElement('div');
  menu.className = 'ar-vo-menu';
  menu.innerHTML = `
    <div class="ar-vo-menu-panel" id="${menuId}" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="${menuId}-h">
      <span class="ar-vo-menu-eyebrow">${esc(labels.menu)}</span>
      <h3 id="${menuId}-h">${esc(menuTitle)}</h3>
      <button class="ar-vo-menu-full" type="button" data-pick="full">${esc(labels.full)}</button>
      <div class="ar-vo-menu-grid">
        ${chapters.map((c, i) => `<button type="button" data-pick="${i}">${esc(c.title || c.id)}</button>`).join('')}
      </div>
      ${SR || synth ? `<p class="ar-vo-menu-hint">${SR ? `<span class="ar-dot" aria-hidden="true"></span><button class="ar-vo-optin" type="button" data-optin="listen" aria-pressed="false">${esc(labels.answer)}</button>` : ''}${synth ? `<button class="ar-vo-optin" type="button" data-optin="speak" aria-pressed="false">${esc(labels.readAloud)}</button>` : ''}</p>` : ''}
    </div>`;
  root.append(vo, cap, menu, status);

  const orbBtn = vo.querySelector('.ar-vo-orb');
  const ccBtn = vo.querySelector('.ar-vo-cc');
  const pauseBtn = vo.querySelector('.ar-vo-pause');
  const label = vo.querySelector('.ar-vo-label');
  const bars = [...vo.querySelectorAll('.ar-vo-bars i')];
  const arc = vo.querySelector('.ar-vo-arc .ar-prog');
  arc.style.strokeDasharray = ARC_LEN;
  arc.style.strokeDashoffset = ARC_LEN;
  const toggles = [...root.querySelectorAll('[data-voice-toggle]')];

  /* ---------------- captions toggle (persisted like 'finreport-cc') ---------------- */
  const store = storage(storageKey);
  let captionsOn = store.get() !== '0';
  const renderCc = () => {
    ccBtn.classList.toggle('ar-is-on', captionsOn);
    ccBtn.setAttribute('aria-pressed', String(captionsOn));
    if (!captionsOn) cap.classList.remove('ar-is-on');
  };
  on(ccBtn, 'click', () => { captionsOn = !captionsOn; store.set(captionsOn ? '1' : '0'); renderCc(); });
  renderCc();

  /* ---------------- glide (GSAP proxy tween -> native scroll) ---------------- */
  let tween = null;
  const killGlide = () => { if (tween) { tween.kill(); tween = null; } };
  const glide = (i, remaining) => {
    const el = targetOf(i);
    if (!el) return;
    const y = glidePlan(el.getBoundingClientRect(), scrollY, innerHeight);
    const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const to = Math.min(max, y);
    const d = glideDuration(Math.abs(to - scrollY), innerHeight, remaining, reduce);
    killGlide();
    if (d <= 0) { window.scrollTo({ top: to, behavior: 'instant' }); return; }
    tween = rafTween({ from: scrollY, to, duration: d, ease: EASE.power2InOut, onUpdate: (v) => window.scrollTo({ top: v, behavior: 'instant' }) });
  };

  /* ---------------- opt-in speech ---------------- */
  let speakOn = false;
  let listenOn = false;
  let rec = null;
  const listenStart = () => {
    if (!SR || rec || !listenOn) return;
    try {
      rec = new SR();
      rec.lang = labels.lang; rec.continuous = true; rec.interimResults = false;
      rec.onresult = (e) => {
        const heard = [...e.results].map((r) => r[0].transcript).join(' ');
        const target = matchSpokenTopic(heard, chapters, labels);
        if (target && engine.state === 'menu') engine.pick(target);
      };
      const own = rec;
      rec.onerror = (e) => { if (rec === own && e.error !== 'no-speech') listenFailed(); };
      rec.onend = () => { if (rec === own) { rec = null; listenStart(); } }; // the browser ends it after a silence
      rec.start();
    } catch { listenFailed(); }
  };
  /* no permission, no microphone, no service: the button must not go on saying "Listening" */
  const listenFailed = () => {
    rec = null; listenOn = false;
    const button = menu.querySelector('[data-optin="listen"]');
    button.setAttribute('aria-pressed', 'false');
    button.textContent = labels.noMicrophone;
  };
  const listenStop = () => { if (rec) { try { rec.stop(); } catch { /* already stopped */ } rec = null; } };

  /* cancel() leaves a paused voice paused, for the whole page: the next text would never be read */
  const hush = () => { synth.cancel(); synth.resume(); };

  /* ---------------- menu ---------------- */
  let returnFocus = null;
  let sayTimer = 0;
  const focusables = () => [...menu.querySelectorAll('button')];
  const ui = {
    setState(s, text) {
      vo.className = 'ar-vo ' + STATE_CLASS[s];
      label.textContent = text;
      orbBtn.setAttribute('aria-pressed', String(s !== 'idle'));
      orbBtn.setAttribute('aria-label', s === 'idle' ? labels.start : s === 'paused' ? labels.resume : labels.stop);
      pauseBtn.setAttribute('aria-pressed', String(s === 'paused'));
      pauseBtn.setAttribute('aria-label', s === 'paused' ? labels.goOn : labels.pause);
      pauseBtn.innerHTML = s === 'paused'
        ? '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.2 1.2 8.8 5 2.2 8.8Z"/></svg>'
        : '<svg viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="1" width="2.4" height="8" rx="0.6"/><rect x="6.1" y="1" width="2.4" height="8" rx="0.6"/></svg>';
      toggles.forEach((b) => {
        b.classList.toggle('ar-is-live', s !== 'idle');
        const t = b.querySelector('[data-voice-text]') || b;
        t.textContent = s !== 'idle' ? (b.dataset.labelLive || 'Stop the briefing') : (b.dataset.labelIdle || 'Guided briefing');
      });
      if (s === 'idle') { arc.style.strokeDashoffset = ARC_LEN; setBars(false); }
      ensureLoop();
    },
    showCue(text) {
      if (!text || !captionsOn) { cap.classList.remove('ar-is-on'); return; }
      if (cap.textContent !== text) cap.textContent = text;
      cap.classList.add('ar-is-on');
    },
    setProgress(p) { arc.style.strokeDashoffset = p === null ? ARC_LEN : (ARC_LEN * (1 - p)).toFixed(1); },
    glide, killGlide,
    pauseGlide() { if (tween) tween.pause(); },
    openMenu() {
      if (!menu.classList.contains('ar-is-open')) returnFocus = document.activeElement;
      menu.classList.add('ar-is-open');
      const first = menu.querySelector('[data-pick="full"]');
      if (first) first.focus({ preventScroll: true });
      listenStart();
    },
    closeMenu() {
      const wasOpen = menu.classList.contains('ar-is-open');
      menu.classList.remove('ar-is-open');
      listenStop();
      if (wasOpen && menu.contains(document.activeElement)) {
        const back = returnFocus && root.contains(returnFocus) && returnFocus.isConnected ? returnFocus : orbBtn;
        back.focus({ preventScroll: true });
      }
    },
    announce(text) { status.textContent = ''; clearTimeout(sayTimer); sayTimer = setTimeout(() => { status.textContent = text; }, 30); },
    speechStart(text) {
      if (!speakOn || !synth) return;
      hush();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = labels.lang;
      synth.speak(u);
    },
    speechPause() { if (speakOn && synth) synth.pause(); },
    speechResume() { if (speakOn && synth) synth.resume(); },
    speechStop() { if (synth && speakOn) hush(); },
    speechBusy() { return !!(speakOn && synth && synth.speaking && !synth.paused); },
  };

  const clock = { now: () => performance.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id) };
  const engine = createTourEngine({ chapters, lines, clock, ui, labels });

  on(menu, 'click', (e) => {
    const opt = e.target.closest('[data-optin]');
    if (opt) {
      if (opt.dataset.optin === 'listen') {
        listenOn = !listenOn;
        opt.setAttribute('aria-pressed', String(listenOn));
        opt.textContent = listenOn ? fill(labels.listening, { examples: [labels.full.toLowerCase(), ...spokenExamples(chapters)].map((t) => fill(labels.example, { text: t })).join(', ') }) : labels.answer;
        if (listenOn) listenStart(); else listenStop();
      } else {
        speakOn = !speakOn;
        opt.setAttribute('aria-pressed', String(speakOn));
        if (!speakOn && synth) hush();
      }
      return;
    }
    const b = e.target.closest('[data-pick]');
    if (b) { engine.pick(b.dataset.pick); return; }
    if (!e.target.closest('.ar-vo-menu-panel')) engine.stop(); // backdrop = dismiss
  });
  on(menu, 'keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = focusables();
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });

  /* ---------------- frame loop: cues, arc, synthetic voice bars ---------------- */
  let raf = 0;
  const setBars = (active) => {
    const v = voiceBars(performance.now(), active, reduce);
    bars.forEach((b, i) => b.style.setProperty('--ar-h', String(v[i])));
    orbBtn.style.setProperty('--ar-beat', (v.reduce((a, b) => a + b, 0) / v.length).toFixed(3));
  };
  const loop = () => {
    raf = 0;
    if (engine.state === 'idle') { setBars(false); return; }
    engine.tick();
    setBars(!!engine.activeCue() && engine.state !== 'paused');
    raf = requestAnimationFrame(loop);
  };
  function ensureLoop() { if (!raf && engine && engine.state !== 'idle') raf = requestAnimationFrame(loop); }

  /* ---------------- attention pause ---------------- */
  let lastMove = 0;
  on(window, 'pointermove', () => { lastMove = performance.now(); }, { passive: true });
  on(root, 'mouseover', (e) => {
    if (engine.state !== 'live' && engine.state !== 'paused') return;
    if (!e.target.closest) return;
    if (performance.now() - lastMove > MOVE_WINDOW) return; // page moved, not the mouse
    if (e.target.closest(PANELS)) engine.attentionEnter();
  });
  /* The browser sends mouseover before the pointermove it belongs to, so a pointer that enters a panel with the first move
     after a rest is judged above by the movement before the rest. The movement itself decides then; a finger has no mouseout. */
  on(root, 'pointermove', (e) => {
    if (!engine.hovering && e.pointerType !== 'touch' && e.target.closest?.(PANELS)) engine.attentionEnter();
  }, { passive: true });
  on(root, 'mouseout', (e) => {
    if (!engine.hovering) return;
    const to = e.relatedTarget;
    if (!to || !to.closest || !to.closest(PANELS)) engine.attentionLeave();
  });
  on(root, 'focusin', (e) => {
    if (e.target.matches && e.target.matches('.ar-chart-panel') && e.target.matches(':focus-visible')) engine.attentionEnter();
  });
  on(root, 'focusout', (e) => {
    if (e.target.matches && e.target.matches('.ar-chart-panel')) engine.attentionLeave();
  });
  const userScroll = () => engine.userScroll();
  on(window, 'wheel', userScroll, { passive: true });
  on(window, 'touchmove', userScroll, { passive: true });
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape' && engine.state !== 'idle') { engine.escape(); return; }
    if (!SCROLL_KEYS.includes(e.key)) return;
    const t = e.target;
    // VF-06: Space/arrows on a control operate the control, not the page
    if (t && t.closest && t.closest('button, a[href], input, select, textarea, summary, [contenteditable="true"], [role="slider"]')) return;
    userScroll();
  });

  /* ---------------- controls ---------------- */
  on(orbBtn, 'click', () => engine.orbClick());
  on(pauseBtn, 'click', () => engine.togglePause());
  toggles.forEach((b) => on(b, 'click', () => engine.toggle()));

  return {
    engine,
    elements: { vo, orb: orbBtn, cc: ccBtn, pause: pauseBtn, caption: cap, menu, status },
    destroy() {
      engine.stop();
      clearTimeout(sayTimer);
      cancelAnimationFrame(raf);
      killGlide();
      listenStop();
      cleanups.forEach((f) => f());
      vo.remove(); cap.remove(); menu.remove(); status.remove();
    },
  };
}
