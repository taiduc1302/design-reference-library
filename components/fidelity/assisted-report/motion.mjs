/**
 * Motion for the Assisted Report port (VF-06): replaces Lenis (assets/motion.js)
 * and GSAP ScrollTrigger (assets/sheets.js) of gusbavia/assisted-report @ 93d90e3
 * (MIT, Copyright (c) 2026 Gus Bavia) with native scroll, IntersectionObserver
 * and a small requestAnimationFrame tween that reproduces the author's easings,
 * durations, scrub lag and transform order.
 *
 * Pure helpers (easings, transform strings, trigger maths, tween stepping) are
 * exported for Node tests; DOM wiring is in initMotion().
 */

/* ------------------------------------------------------------------ easings */
export const EASE = {
  none: (t) => t,
  /* Lenis option in motion.js: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) */
  lenisExpoOut: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  /* counters in charts.js */
  expoOut: (t) => 1 - Math.pow(2, -10 * t),
  /* GSAP power2.inOut (tour glide in voice.js) */
  power2InOut: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  /* GSAP power3 / power3.out (scrub catch-up, quickTo cursor and hero parallax) */
  power3Out: (t) => 1 - Math.pow(1 - t, 3),
  /* ECharts animationEasing 'cubicOut' */
  cubicOut: (t) => { const u = t - 1; return u * u * u + 1; },
};

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * A time-based tween stepped by the caller (or by rAF in the browser).
 * duration in seconds; ease from EASE. Returns a controller.
 */
export function createTween({ from, to, duration, ease = EASE.none, onUpdate, onComplete, now }) {
  const clock = now || (() => performance.now());
  let start = clock();
  let pausedAt = null;
  let done = false;
  let killed = false;
  const value = (t) => from + (to - from) * ease(t);
  const ctrl = {
    get done() { return done; },
    get killed() { return killed; },
    progressAt(ms) {
      if (duration <= 0) return 1;
      return clamp01((ms - start) / (duration * 1000));
    },
    step(ms = clock()) {
      if (killed || done || pausedAt !== null) return;
      const p = ctrl.progressAt(ms);
      const v = value(p);
      if (onUpdate) onUpdate(v, p);
      if (p >= 1) { done = true; if (onComplete) onComplete(); }
    },
    pause() { if (pausedAt === null && !done) pausedAt = clock(); },
    resume() { if (pausedAt !== null) { start += clock() - pausedAt; pausedAt = null; } },
    get paused() { return pausedAt !== null; },
    kill() { killed = true; },
  };
  return ctrl;
}

/** Runs tweens on requestAnimationFrame (browser only). kill() takes back the frame that was asked for. */
export function rafTween(opts) {
  const t = createTween(opts);
  const end = t.kill;
  let raf = 0;
  const loop = () => {
    if (t.killed || t.done) return;
    t.step();
    if (!t.done && !t.killed) raf = requestAnimationFrame(loop);
  };
  t.kill = () => { end(); cancelAnimationFrame(raf); };
  t.step();
  if (!t.done) raf = requestAnimationFrame(loop);
  return t;
}

/**
 * gsap.quickTo equivalent: each call retargets a tween from the current value
 * with the full duration (power3.out); kill() stops it where it is.
 */
export function quickTo(apply, { duration, ease = EASE.power3Out, initial = 0 }) {
  let current = initial;
  let tween = null;
  const to = (target) => {
    if (tween) tween.kill();
    tween = rafTween({ from: current, to: target, duration, ease, onUpdate: (v) => { current = v; apply(v); } });
  };
  to.kill = () => { if (tween) tween.kill(); };
  return to;
}

/**
 * GSAP CSSPlugin transform string: perspective, translate, rotateY, rotateX,
 * scale - in that order, zero components omitted (as GSAP 3 does).
 */
export function gsapTransform({ perspective = 0, x = 0, y = 0, rotateY = 0, rotateX = 0, scale = 1 }) {
  const f = (n) => +n.toFixed(4);
  let s = '';
  if (perspective) s += `perspective(${perspective}px) `;
  if (x || y) s += `translate3d(${f(x)}px, ${f(y)}px, 0px) `;
  if (rotateY) s += `rotateY(${f(rotateY)}deg) `;
  if (rotateX) s += `rotateX(${f(rotateX)}deg) `;
  if (scale !== 1) s += `scale(${f(scale)}, ${f(scale)}) `;
  return s.trim() || 'none';
}

/** Interpolate numeric props of two state objects. */
export function mix(from, to, p) {
  const out = {};
  for (const k of Object.keys(to)) out[k] = lerp(from[k] ?? to[k], to[k], p);
  return out;
}

/**
 * ScrollTrigger start/end position ("top 99%", "bottom top", "top top") to a
 * scroll offset, given the trigger's document top, height and viewport height.
 */
export function triggerScroll(spec, top, height, vh) {
  const [edge, at] = spec.trim().split(/\s+/);
  const el = edge === 'bottom' ? top + height : edge === 'center' ? top + height / 2 : top;
  let vp;
  if (at === 'top') vp = 0;
  else if (at === 'bottom') vp = vh;
  else if (at === 'center') vp = vh / 2;
  else if (/%$/.test(at)) vp = (parseFloat(at) / 100) * vh;
  else vp = parseFloat(at) || 0;
  return el - vp;
}

export function scrollProgress(scroll, start, end) {
  if (end === start) return scroll >= end ? 1 : 0;
  return clamp01((scroll - start) / (end - start));
}

/* panel entrance "from" states, sheets.js FROM */
export const ENTER_FROM = {
  left:  { x: -110, rotateY: 9,  y: 0,  rotateX: 0,  scale: 1,    autoAlpha: 0 },
  right: { x: 110,  rotateY: -9, y: 0,  rotateX: 0,  scale: 1,    autoAlpha: 0 },
  iso:   { x: 0,    rotateY: 0,  y: 90, rotateX: 16, scale: 0.96, autoAlpha: 0 },
};
export const ENTER_TO = { x: 0, y: 0, rotateX: 0, rotateY: 0, scale: 1, autoAlpha: 1 };
export const HERO_FROM = { rotateX: 0, scale: 1, y: 0, autoAlpha: 1 };
export const HERO_TO = { rotateX: 10, scale: 0.92, y: -70, autoAlpha: 0.35 };

/** Counter text, charts.js initCounters render(). A figure below zero has its minus before the unit, as in the waterfall. */
export function counterText(value, { prefix = '', suffix = '', decimals = 1 } = {}) {
  const digits = Math.abs(value).toFixed(decimals);
  return (value < 0 && Number(digits) !== 0 ? '\u2212' : '') + prefix + digits + suffix;
}

/** Parallax offset, motion.js applyParallax (rect includes the current transform, as upstream). */
export function parallaxOffset(rectTop, rectHeight, vh, factor) {
  const mid = rectTop + rectHeight / 2 - vh / 2;
  return +(-mid * factor).toFixed(2);
}

/* ------------------------------------------------------------------ DOM */

/** motion.js splitWords() */
export function splitWords(root) {
  root.querySelectorAll('[data-split]').forEach((el) => {
    if (el.dataset.splitDone) return;
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' ')); // VF-06: read as one phrase
    el.textContent = '';
    el.dataset.splitDone = '1';
    el.setAttribute('data-stagger', el.getAttribute('data-stagger') || '');
    words.forEach((w) => {
      const outer = document.createElement('span');
      outer.className = 'ar-gl-word';
      outer.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span');
      inner.className = 'ar-gl-word-in';
      inner.textContent = w;
      inner.setAttribute('data-reveal', 'up');
      outer.appendChild(inner);
      el.appendChild(outer);
      el.appendChild(document.createTextNode(' '));
    });
  });
}

/**
 * What a link to `el` does besides scrolling: Tab goes on from there. The glide replaces the browser's own jump, so the
 * place is moved here. The section holds the focus, unmarked, until the reader goes on: Safari forgets a place that lost it.
 */
export function moveReadingPosition(el) {
  if (el.hasAttribute('tabindex')) { el.focus({ preventScroll: true }); return; }
  const { outline } = el.style;
  el.setAttribute('tabindex', '-1');
  el.style.outline = 'none';
  el.addEventListener('blur', () => { el.removeAttribute('tabindex'); el.style.outline = outline; }, { once: true });
  el.focus({ preventScroll: true });
}

/** options.repairSource: a large section word that is wider than its column is set smaller until it fits, on one line. */
export function fitWords(root) {
  root.querySelectorAll('.ar-divider-word').forEach((el) => {
    el.style.fontSize = '';
    const range = document.createRange();
    range.selectNodeContents(el);
    const room = el.getBoundingClientRect().width, width = range.getBoundingClientRect().width;
    if (room > 0 && width > room) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * room / width * 100) / 100}px`;
  });
}

/**
 * Wire reveals, scrubbed scroll choreography, parallax, anchor glides, cursor,
 * spotlight and hero mouse parallax inside `root`. Returns { destroy, update, scrollToY }.
 * repair (options.repairSource): the large section words are fitted to their column, and the dot and the ring begin at the
 * first movement of the pointer, where it is.
 */
export function initMotion(root, { reduce, fine, onAnchor, repair = false } = {}) {
  const cleanups = [];
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)); };
  const ios = [];

  /* 1. split words + 2. reveals (motion.js) */
  splitWords(root);
  const items = [...root.querySelectorAll('[data-reveal]')];
  if (reduce || typeof IntersectionObserver === 'undefined') {
    items.forEach((el) => el.classList.add('ar-is-revealed'));
  } else {
    const bySentinel = new Map();
    items.forEach((el) => {
      let s = el;
      if (el.classList.contains('ar-gl-word-in') || el.getAttribute('data-reveal') === 'mask') s = el.parentElement || el;
      if (!bySentinel.has(s)) bySentinel.set(s, []);
      bySentinel.get(s).push(el);
    });
    const reveal = (el) => {
      const parent = el.closest('[data-stagger]');
      let delay = 0;
      if (parent && root.contains(parent)) {
        const step = parseFloat(parent.dataset.stagger) || 70;
        const sibs = [...parent.querySelectorAll('[data-reveal]')];
        delay = sibs.indexOf(el) * step;
      }
      el.style.transitionDelay = delay + 'ms';
      el.classList.add('ar-is-revealed');
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        (bySentinel.get(entry.target) || []).forEach(reveal);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    bySentinel.forEach((_, s) => io.observe(s));
    ios.push(io);
  }

  /* 3. scrubbed choreography (sheets.js), skipped under reduced motion */
  const scrubs = [];
  const addScrub = (el, trigger, start, end, scrub, apply) => {
    scrubs.push({ el, trigger, start, end, scrub, apply, progress: null, tween: null, box: null });
  };
  const applyEnter = (el, variant) => (p) => {
    const from = ENTER_FROM[variant] || ENTER_FROM.iso;
    const s = mix(from, ENTER_TO, p);
    el.style.transformOrigin = '50% 100%';
    el.style.transform = gsapTransform({ perspective: 1400, ...s });
    // Without the visibility: hidden of autoAlpha: it draws the same, but Tab and screen readers would skip the panel.
    el.style.opacity = String(+s.autoAlpha.toFixed(4));
  };
  if (!reduce) {
    const sheet = root.querySelector('.ar-hero-sheet');
    const hero = root.querySelector('.ar-hero');
    if (sheet && hero) {
      addScrub(sheet, hero, 'top top', 'bottom top', 1.2, (p) => {
        const s = mix(HERO_FROM, HERO_TO, p);
        sheet.style.transformOrigin = '50% 85%';
        sheet.style.transform = gsapTransform({ perspective: 1200, ...s });
        sheet.style.opacity = String(+s.autoAlpha.toFixed(4));
      });
    }
    root.querySelectorAll('[data-enter]').forEach((el) => {
      addScrub(el, el, 'top 99%', 'top 48%', 1.4, applyEnter(el, el.dataset.enter));
    });
    root.querySelectorAll('.ar-hl').forEach((el) => {
      addScrub(el, el, 'top 88%', 'top 55%', 1.2, (p) => { el.style.backgroundSize = `${+(p * 100).toFixed(3)}% 72%`; });
    });
    const cube = root.querySelector('.ar-orbit');
    const stage = root.querySelector('.ar-cube-stage');
    if (cube && stage) {
      addScrub(cube, stage, 'top 100%', 'bottom 0%', 1.2, (p) => {
        cube.style.transform = gsapTransform({ rotateY: lerp(-30, 330, p), rotateX: 7 });
      });
    }
  } else {
    root.querySelectorAll('.ar-hl').forEach((el) => { el.style.backgroundSize = '100% 72%'; });
  }

  /*
   * Trigger boxes are measured the way ScrollTrigger does it in the source: at refresh
   * (mount, resize, web fonts ready) with getBoundingClientRect. When the trigger is the
   * animated panel itself, ScrollTrigger measures it in its "from" state (observed in the
   * source: at 390 px the revenue panel starts at 940 px, not at its transform-free 772 px).
   */
  const measure = () => {
    for (const s of scrubs) {
      const own = s.trigger === s.el && s.el.hasAttribute('data-enter');
      if (own) s.apply(0);
      const r = s.trigger.getBoundingClientRect();
      s.box = { top: r.top + scrollY, height: r.height };
      if (own && s.progress !== null) s.apply(s.progress);
    }
  };
  const target = (s) => {
    if (!s.box) measure();
    const vh = innerHeight;
    const a = triggerScroll(s.start, s.box.top, s.box.height, vh);
    const b = triggerScroll(s.end, s.box.top, s.box.height, vh);
    return scrollProgress(scrollY, a, b);
  };
  const updateScrubs = (instant) => {
    for (const s of scrubs) {
      const goal = target(s);
      if (s.progress === null || instant) {
        if (s.tween) s.tween.kill();
        s.progress = goal; s.goal = goal; s.apply(goal);
        continue;
      }
      if (goal === s.goal) continue;
      s.goal = goal;
      if (s.tween) s.tween.kill();
      s.tween = rafTween({ from: s.progress, to: goal, duration: s.scrub, ease: EASE.power3Out,
        onUpdate: (v) => { s.progress = v; s.apply(v); } });
    }
  };

  /* 4. parallax (applied on scroll only, as motion.js does through Lenis' scroll event) */
  const parallaxEls = reduce ? [] : [...root.querySelectorAll('[data-parallax]')].map((el) => ({ el, f: parseFloat(el.dataset.parallax) || 0.15 }));
  const applyParallax = () => {
    for (const p of parallaxEls) {
      const rect = p.el.getBoundingClientRect();
      p.el.style.transform = `translate3d(0, ${parallaxOffset(rect.top, rect.height, innerHeight, p.f)}px, 0)`;
    }
  };

  on(window, 'scroll', () => { applyParallax(); updateScrubs(false); }, { passive: true });
  const refresh = () => { if (repair) fitWords(root); measure(); updateScrubs(true); };
  on(window, 'resize', refresh, { passive: true });
  refresh();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
  on(window, 'load', refresh);

  /* anchor links: Lenis scrollTo(id, { offset: -20 }), duration 1.55 s expo-out */
  let anchorTween = null;
  const scrollToY = (y, { duration = 1.55, ease = EASE.lenisExpoOut } = {}) => {
    if (anchorTween) anchorTween.kill();
    const max = document.documentElement.scrollHeight - innerHeight;
    const to = Math.max(0, Math.min(max, y));
    if (reduce || duration <= 0) { window.scrollTo({ top: to, behavior: 'instant' }); return null; }
    anchorTween = rafTween({ from: scrollY, to, duration, ease, onUpdate: (v) => window.scrollTo({ top: v, behavior: 'instant' }) });
    return anchorTween;
  };
  root.querySelectorAll('a[href^="#"]').forEach((a) => {
    on(a, 'click', (ev) => {
      const id = a.getAttribute('href').slice(1);
      const el = id && root.querySelector(`[id="${CSS.escape(id)}"]`);
      if (!el) return;
      ev.preventDefault();
      scrollToY(el.getBoundingClientRect().top + scrollY - 20);
      if (onAnchor) onAnchor(el);
    });
  });
  const stopAnchor = () => { if (anchorTween) { anchorTween.kill(); anchorTween = null; } };
  on(window, 'wheel', stopAnchor, { passive: true });
  on(window, 'touchstart', stopAnchor, { passive: true });

  /* 5. life layer (sheets.js 3a-3c) */
  const follow = (...args) => { const to = quickTo(...args); cleanups.push(to.kill); return to; };
  if (!reduce && fine) {
    const dot = root.querySelector('.ar-cur-dot');
    const ring = root.querySelector('.ar-cur-ring');
    if (dot && ring) {
      const pos = { dx: 0, dy: 0, rx: 0, ry: 0 };
      const paint = () => {
        dot.style.transform = `translate(-50%, -50%) translate3d(${pos.dx}px, ${pos.dy}px, 0px)`;
        ring.style.transform = `translate(-50%, -50%) translate3d(${pos.rx}px, ${pos.ry}px, 0px)`;
      };
      let moveTo = null;
      const begin = (x, y) => {
        root.classList.add('ar-has-cursor');
        Object.assign(pos, { dx: x, dy: y, rx: x, ry: y });
        const dx = follow((v) => { pos.dx = v; paint(); }, { duration: 0.12, initial: x });
        const dy = follow((v) => { pos.dy = v; paint(); }, { duration: 0.12, initial: y });
        const rx = follow((v) => { pos.rx = v; paint(); }, { duration: 0.45, initial: x });
        const ry = follow((v) => { pos.ry = v; paint(); }, { duration: 0.45, initial: y });
        moveTo = (px, py) => { dx(px); dy(py); rx(px); ry(py); };
      };
      if (!repair) begin(0, 0); // as the source: both wait in the top left corner
      on(window, 'pointermove', (e) => { if (!moveTo) begin(e.clientX, e.clientY); moveTo(e.clientX, e.clientY); }, { passive: true });
      root.querySelectorAll('a, .ar-btn, .ar-seg-card, .ar-kpi').forEach((el) => {
        on(el, 'pointerenter', () => ring.classList.add('ar-is-hover'));
        on(el, 'pointerleave', () => ring.classList.remove('ar-is-hover'));
      });
    }
    const inner = root.querySelector('.ar-hero-inner');
    if (inner) {
      const hp = { x: 0, y: 0 };
      const paint = () => { inner.style.transform = `translate(${hp.x.toFixed(3)}px, ${hp.y.toFixed(3)}px)`; };
      const px = follow((v) => { hp.x = v; paint(); }, { duration: 0.9 });
      const py = follow((v) => { hp.y = v; paint(); }, { duration: 0.9 });
      on(window, 'pointermove', (e) => {
        px(((e.clientX / innerWidth) - 0.5) * -14);
        py(((e.clientY / innerHeight) - 0.5) * -8);
      }, { passive: true });
    }
  }
  if (fine) {
    root.querySelectorAll('.ar-seg-card, .ar-kpi, .ar-chart-panel').forEach((card) => {
      on(card, 'pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--ar-mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        card.style.setProperty('--ar-my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      }, { passive: true });
    });
  }

  root.classList.add('ar-ready');
  return {
    update: refresh,
    scrollToY,
    stopAnchor,
    destroy() {
      cleanups.forEach((f) => f());
      ios.forEach((io) => io.disconnect());
      scrubs.forEach((s) => s.tween && s.tween.kill());
      stopAnchor();
    },
  };
}

/** Animated KPI counters (charts.js initCounters): [data-count] with prefix/suffix/decimals. */
export function initCounters(root, { reduce } = {}) {
  const els = [...root.querySelectorAll('[data-count]')];
  const render = (el, v) => {
    el.textContent = counterText(v, { prefix: el.dataset.prefix || '', suffix: el.dataset.suffix || '', decimals: parseInt(el.dataset.decimals || '1', 10) });
  };
  if (reduce || typeof IntersectionObserver === 'undefined') {
    els.forEach((el) => render(el, parseFloat(el.dataset.count)));
    return { destroy() {} };
  }
  const running = [];
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const goal = parseFloat(el.dataset.count);
      running.push(rafTween({ from: 0, to: goal, duration: 1.6, ease: EASE.expoOut, onUpdate: (v, p) => render(el, p >= 1 ? goal : v) }));
      io.unobserve(el);
    });
  }, { threshold: 0.5 });
  els.forEach((el) => io.observe(el));
  return { destroy() { io.disconnect(); running.forEach((t) => t.kill()); } };
}
