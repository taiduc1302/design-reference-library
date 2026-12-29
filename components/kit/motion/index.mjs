/**
 * Motion kit: two movements that carry meaning, and the times they take.
 *   reveal(elements, options) → { destroy }: a part that scrolls into view for the first time rises a little into its place
 *   moveList(container, change, options) → Promise: after a sort or a filter, items travel from their old places to the new ones
 *   motionOff(doc) → true where the reader asked for less motion; both helpers then change at once
 * Everything is visible without a script, in print and when something goes wrong: no stylesheet hides anything, and `reveal` only
 * what stands less than half a window below the lower edge, where nobody sees it yet.
 * Original code.
 */
export const MOTION = Object.freeze({ fast: 120, base: 200, slow: 320, out: 'cubic-bezier(0.2, 0, 0, 1)', in: 'cubic-bezier(0.4, 0, 1, 1)' });

export class MotionError extends TypeError {
  constructor(message) { super(message); this.name = 'MotionError'; }
}
const fail = (message) => { throw new MotionError(message); };
export const motionOff = (doc) => Boolean(doc?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

function numbers(options, defaults) {
  const o = options ?? {};
  if (typeof o !== 'object') fail('options must be an object');
  for (const [k, v] of Object.entries(o)) { if (!(k in defaults)) fail(`options.${k} is not an option; use ${Object.keys(defaults).join(', ')}`); if (typeof v !== 'number' || !(v >= 0 && v <= 2000)) fail(`options.${k} must be a number from 0 to 2000`); }
  return { ...defaults, ...o };
}

/**
 * distance in px, duration and stagger in ms. A part that has been seen stays as it is: one that is in view when the page opens, or
 * that the reader jumped to, does not move. The others wait at the start of their movement just before they come into view.
 */
export function reveal(elements, options) {
  const list = elements?.nodeType === 1 ? [elements] : typeof elements?.[Symbol.iterator] === 'function' ? [...elements] : fail('elements must be an element or a list of elements');
  if (list.some((e) => e?.nodeType !== 1)) fail('elements must be an element or a list of elements');
  const { distance, duration, stagger } = numbers(options, { distance: 12, duration: MOTION.slow, stagger: 40 });
  const doc = list[0]?.ownerDocument; const win = doc?.defaultView;
  if (!win || motionOff(doc) || typeof win.IntersectionObserver !== 'function' || typeof list[0].animate !== 'function') return { destroy() {} };
  const seen = new WeakSet(); const waiting = new Map(); const running = new Set(); const paper = win.matchMedia?.('print');
  const meet = (entries) => {
    let n = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || seen.has(target)) continue;
      seen.add(target); view.unobserve(target); near.unobserve(target);
      const a = waiting.get(target); if (!a) continue;
      waiting.delete(target); if (motionOff(doc)) { a.cancel(); continue; }
      a.effect.updateTiming({ delay: Math.min(n, 5) * stagger }); a.play(); n += 1; running.add(a); a.finished.catch(() => {}).then(() => running.delete(a));
    }
  };
  const view = new win.IntersectionObserver(meet);
  // Ahead of the reader, and only from below: a part above the window has been passed already. The second margin is for boxes that
  // scroll; for the window Chromium takes both, 1.2 times 1.2, which is less than half a window ahead.
  const near = new win.IntersectionObserver((entries) => {
    meet(view.takeRecords());
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || seen.has(target) || waiting.has(target) || paper?.matches) continue;
      // No end is named, so the part ends in its own look; the way is added to a place or a turn of its own.
      const a = target.animate([{ offset: 0, opacity: 0 }, { offset: 0, translate: `0 ${distance}px`, composite: 'add' }], { duration, easing: MOTION.out, fill: 'backwards' });
      a.pause(); waiting.set(target, a);
    }
  }, { rootMargin: '0px 0px 20% 0px', scrollMargin: '0px 0px 20% 0px' });
  const show = () => { for (const [target, a] of waiting) { a.cancel(); seen.add(target); } waiting.clear(); for (const a of running) a.finish(); };
  win.addEventListener('beforeprint', show); paper?.addEventListener?.('change', show);
  list.forEach((e) => { view.observe(e); near.observe(e); });
  return { destroy() { view.disconnect(); near.disconnect(); win.removeEventListener('beforeprint', show); paper?.removeEventListener?.('change', show); show(); for (const a of running) a.cancel(); running.clear(); } };
}

// Items that are on their way: element → { animation, x, y }, where x and y are the way it started with.
const travelling = new WeakMap();
/** What is left of the way of an item, in px. */
const rest = (e) => { const t = travelling.get(e); const done = t?.animation.effect.getComputedTiming().progress; return typeof done === 'number' ? { x: t.x * (1 - done), y: t.y * (1 - done) } : { x: 0, y: 0 }; };
/** The place of an item in its list, without the movement it is in. */
const placeOf = (e) => { const r = e.getBoundingClientRect(); const way = rest(e); return { x: r.left - way.x, y: r.top - way.y }; };

/**
 * Runs `change`, then lets each child of `container` travel from where it was seen, also when it is still on its way from the
 * change before. New children fade in. A focus that the change dropped is given back; one that the reader has moved stays.
 */
export async function moveList(container, change, options) {
  if (container?.nodeType !== 1) fail('container must be a DOM element');
  if (typeof change !== 'function') fail('change must be a function');
  const { duration } = numbers(options, { duration: MOTION.base });
  const doc = container.ownerDocument; const before = new Map([...container.children].map((e) => [e, placeOf(e)])); const focus = container.contains(doc.activeElement) ? doc.activeElement : null;
  await change();
  if (focus && container.contains(focus) && (!doc.activeElement || doc.activeElement === doc.body)) focus.focus({ preventScroll: true });
  if (motionOff(doc) || typeof container.animate !== 'function') return;
  const timing = { duration, easing: MOTION.out }; const moves = [];
  for (const [e, now, way] of [...container.children].map((c) => [c, placeOf(c), rest(c)])) {
    const old = before.get(e);
    if (!old) { moves.push(e.animate([{ offset: 0, opacity: 0 }], timing)); continue; }
    if (Math.hypot(old.x - now.x, old.y - now.y) < 0.1) { if (way.x || way.y) moves.push(travelling.get(e).animation); continue; }
    const [x, y] = [old.x + way.x - now.x, old.y + way.y - now.y]; travelling.get(e)?.animation.cancel();
    const animation = e.animate([{ offset: 0, translate: `${x}px ${y}px`, composite: 'add' }], timing); travelling.set(e, { animation, x, y }); moves.push(animation);
  }
  await Promise.all(moves.map((a) => a.finished.catch(() => {})));
}
