/**
 * Tour kit: steps that show a page to somebody new. One spot is lit, a card beside it says what it is for.
 *   startTour(steps, options) → { next, previous, go, end, index }
 *   renderTourCard(step, index, count, options) → HTML string of one card
 * A step is { title, text, target?, side? }; `target` is a selector or an element, without one the card stands in the middle.
 * The tour is a modal dialog: the page behind cannot be pressed, the focus stays inside, Escape ends it. Original code; it is
 * the common form of the two tutorial ports of this library, without their looks.
 */
import { esc, fail, text, callback, nextId, openModal, placeNear, OverlayError } from '../overlays/core.mjs';

export { OverlayError as TourError };
export const LIMITS = Object.freeze({ steps: 12 });
export const LABELS = Object.freeze({ next: 'Next', previous: 'Back', done: 'Done', skip: 'Skip', step: '{n} of {all}' });
const SIDES = ['top', 'right', 'bottom', 'left'];

function readSteps(steps) {
  if (!Array.isArray(steps) || !steps.length) fail('steps must be a list with at least 1');
  if (steps.length > LIMITS.steps) fail(`steps has ${steps.length} entries; the limit is ${LIMITS.steps}. Nobody reads a longer tour`);
  return steps.map((s, i) => {
    const at = `steps[${i}]`; if (!s || typeof s !== 'object') fail(`${at} must be an object`);
    for (const k of Object.keys(s)) if (!['title', 'text', 'target', 'side'].includes(k)) fail(`${at}.${k} is not a field here; use title, text, target, side`);
    if (s.target !== undefined && !(typeof s.target === 'string' && s.target.trim()) && s.target?.nodeType !== 1) fail(`${at}.target must be a selector or an element`);
    if (s.side !== undefined && !SIDES.includes(s.side)) fail(`${at}.side must be one of ${SIDES.join(', ')}`);
    return { title: text(s.title, `${at}.title`), text: text(s.text, `${at}.text`), target: s.target ?? null, side: s.side ?? 'bottom' };
  });
}

function readOptions(options) {
  const o = options ?? {}; const allowed = ['start', 'theme', 'labels', 'onStep', 'onEnd', 'document'];
  for (const k of Object.keys(o)) if (!allowed.includes(k)) fail(`options.${k} is not an option; use ${allowed.join(', ')}`);
  const { start = 0, theme = 'light' } = o; if (!Number.isInteger(start) || start < 0) fail('options.start must be a whole number from 0'); if (!['light', 'dark', 'auto'].includes(theme)) fail('options.theme must be "light", "dark" or "auto"');
  const labels = { ...LABELS }; for (const [k, v] of Object.entries(o.labels ?? {})) { if (!Object.hasOwn(LABELS, k)) fail(`options.labels.${k} is not a label`); labels[k] = text(v, `options.labels.${k}`); }
  return { start, theme, labels, onStep: callback(o.onStep, 'options.onStep'), onEnd: callback(o.onEnd, 'options.onEnd'), doc: o.document ?? globalThis.document };
}

const card = (step, i, count, labels, id) => `<div class="kg-card" tabindex="-1" role="group" aria-labelledby="${id}-title" aria-describedby="${id}-text"><p class="kg-count">${esc(labels.step.replace('{n}', i + 1).replace('{all}', count))}</p><h2 class="kg-title" id="${id}-title">${esc(step.title)}</h2><p class="kg-text" id="${id}-text">${esc(step.text)}</p><div class="kg-actions">${i === count - 1 ? '' : `<button type="button" class="kg-button kg-button--quiet" data-do="skip">${esc(labels.skip)}</button>`}<span class="kg-space"></span>${i ? `<button type="button" class="kg-button" data-do="previous">${esc(labels.previous)}</button>` : ''}<button type="button" class="kg-button kg-button--main" data-do="next">${esc(i === count - 1 ? labels.done : labels.next)}</button></div></div>`;

export function renderTourCard(step, index = 0, count = 1, options) { return card(readSteps([step])[0], index, count, readOptions(options).labels, nextId()); }

export function startTour(steps, options) {
  const list = readSteps(steps); const o = readOptions(options); const { doc } = o; if (!doc?.body) fail('options.document must be a page'); const win = doc.defaultView;
  // Selectors are tried before anything is shown: a wrong one is a mistake in the page, a missing element is not.
  for (const [i, s] of list.entries()) if (typeof s.target === 'string') { try { doc.querySelector(s.target); } catch { fail(`steps[${i}].target is not a selector: ${s.target}`); } }
  if (doc.querySelector('dialog.kg[open]')) fail('a tour is running already');
  const back = doc.activeElement; const id = nextId(doc); const host = doc.createElement('dialog'); host.className = 'kg'; host.dataset.theme = o.theme; host.setAttribute('aria-labelledby', `${id}-title`);
  host.innerHTML = '<svg class="kg-shade" aria-hidden="true"><path fill-rule="evenodd"/></svg><div class="kg-slot"></div>'; doc.body.append(host);
  const slot = host.querySelector('.kg-slot'); const shade = host.querySelector('path'); let at = Math.min(o.start, list.length - 1); let open = true; let frame = 0;

  // The part of an element that is left to see inside its parents that cut off what is too large; null when nothing is.
  const seen = (e, cut) => {
    const css = (n) => win.getComputedStyle(n); let { left, top, right, bottom } = e.getBoundingClientRect(); let how = css(e).position;
    for (let p = e.parentElement; p && p !== doc.body && how !== 'fixed'; p = p.parentElement) {
      const s = css(p); if (how === 'absolute' && s.position === 'static') continue;
      const r = p.getBoundingClientRect(); how = s.position;
      if (cut.test(s.overflowX)) { left = Math.max(left, r.left); right = Math.min(right, r.right); }
      if (cut.test(s.overflowY)) { top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
    }
    return right - left > 0 && bottom - top > 0 ? { left, top, right, bottom } : null;
  };
  // Not one that is hidden for good; one in a box that scrolls can be brought into view.
  const targetOf = (s) => { const e = typeof s.target === 'string' ? doc.querySelector(s.target) : s.target; return e?.isConnected && e.checkVisibility?.({ visibilityProperty: true }) !== false && seen(e, /hidden|clip/) ? e : null; };
  const place = () => {
    frame = 0; const s = list[at]; const e = targetOf(s); const r = e && seen(e, /hidden|clip|auto|scroll/); const box = slot.firstElementChild; const view = { width: doc.documentElement.clientWidth, height: win.innerHeight };
    const all = `M0 0H${win.innerWidth}V${view.height}H0Z`; host.toggleAttribute('data-alone', !r); box.style.cssText = '';
    if (!r) { shade.setAttribute('d', all); return; }
    const g = 6; const c = 8; const [x0, y0, x1, y1] = [Math.max(2, r.left - g), Math.max(2, r.top - g), Math.min(view.width - 2, r.right + g), Math.min(view.height - 2, r.bottom + g)];
    const w = x1 - x0; const h = y1 - y0; const q = Math.max(0, Math.min(c, w / 2, h / 2));
    shade.setAttribute('d', w > 0 && h > 0 ? `${all}M${x0 + q} ${y0}H${x1 - q}Q${x1} ${y0} ${x1} ${y0 + q}V${y1 - q}Q${x1} ${y1} ${x1 - q} ${y1}H${x0 + q}Q${x0} ${y1} ${x0} ${y1 - q}V${y0 + q}Q${x0} ${y0} ${x0 + q} ${y0}Z` : all);
    const size = { width: box.offsetWidth, height: box.offsetHeight }; const anchor = { left: x0, top: y0, right: x1, bottom: y1 };
    // The wanted side, then the others: the first where the card fits without covering the lit part. A target as large as the window leaves none.
    const spots = [s.side, ...SIDES.filter((k) => k !== s.side)].map((side) => placeNear(anchor, size, view, { side, gap: 10, pad: 10 })); const fits = (p) => size.width <= p.maxWidth && size.height <= p.maxHeight;
    const p = spots.find(fits) ?? { left: (view.width - size.width) / 2, top: view.height - size.height - 10 };
    box.style.left = `${Math.max(10, p.left)}px`; box.style.top = `${Math.max(10, p.top)}px`;
  };
  const later = () => { if (!frame) frame = win.requestAnimationFrame(place); };
  const show = () => {
    const s = list[at]; const e = targetOf(s); slot.innerHTML = card(s, at, list.length, o.labels, id);
    if (e) { const r = e.getBoundingClientRect(); const free = slot.firstElementChild.offsetHeight + 40; const v = seen(e, /auto|scroll/); if (!v || v.top > r.top || v.bottom < r.bottom || v.left > r.left || v.right < r.right || r.top < 10 || r.bottom + Math.min(free, 260) > win.innerHeight) e.scrollIntoView({ block: r.height > win.innerHeight * 0.6 ? 'start' : 'center', behavior: 'instant' }); }
    place(); slot.firstElementChild.focus({ preventScroll: true }); o.onStep?.(at);
  };
  const go = (i) => { if (!open || !Number.isInteger(i) || i < 0 || i >= list.length || i === at) return; at = i; show(); };
  const end = (reason = 'ended') => {
    if (!open) return; open = false; win.cancelAnimationFrame(frame); win.removeEventListener('resize', later); win.removeEventListener('scroll', later, true); watch?.disconnect();
    host.close(); host.remove(); if (back?.isConnected) back.focus?.({ preventScroll: true }); o.onEnd?.(reason, at);
  };
  const next = () => { if (at === list.length - 1) end('done'); else go(at + 1); };
  const previous = () => go(at - 1);
  host.addEventListener('click', (event) => { const what = event.target.closest('[data-do]')?.dataset.do; if (what === 'next') next(); else if (what === 'previous') previous(); else if (what === 'skip') end('skipped'); });
  host.addEventListener('keydown', (event) => { if (event.ctrlKey || event.metaKey || event.altKey) return; const [on, off] = win.getComputedStyle(host).direction === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft']; if (event.key === on) next(); else if (event.key === off) previous(); else return; event.preventDefault(); });
  // Escape: the browser asks a dialog to close; the tour ends with its reason.
  host.addEventListener('cancel', (event) => { event.preventDefault(); end('skipped'); });
  win.addEventListener('resize', later); win.addEventListener('scroll', later, true); const watch = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(later) : null; watch?.observe(doc.body);
  openModal(host); show();
  return { next, previous, go, end: () => end(), get index() { return at; } };
}

export const EXAMPLE_STEPS = Object.freeze([
  { title: 'Three quays at a glance', text: 'Every card is one quay. The number is the share of departures within five minutes of the timetable.', target: '#cards', side: 'bottom' },
  { title: 'Closed days', text: 'North Quay was closed on 23 days, always with wind from the east.', target: '#closed', side: 'top' },
  { title: 'Choose a season', text: 'Everything on the page follows this choice.', target: '#season', side: 'left' },
  { title: 'That is all', text: 'You can start this tour again under Help.' },
]);
