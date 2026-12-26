/**
 * Motion kit: two movements that carry meaning, and the times they take.
 *   reveal(elements, options) → { destroy }: a part that scrolls into view for the first time rises a little into its place
 *   moveList(container, change, options) → Promise: after a sort or a filter, items travel from their old places to the new ones
 *   motionOff(doc) → true where the reader asked for less motion; both helpers then change at once
 * Everything is visible without a script, in print and when something goes wrong: nothing is hidden by a stylesheet.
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

/** distance in px, duration and stagger in ms. Parts that are in view when the page opens do not move. */
export function reveal(elements, options) {
  const list = elements?.nodeType === 1 ? [elements] : [...(elements ?? fail('elements must be an element or a list of elements'))];
  if (list.some((e) => e?.nodeType !== 1)) fail('elements must be an element or a list of elements');
  const { distance, duration, stagger } = numbers(options, { distance: 12, duration: MOTION.slow, stagger: 40 });
  const win = list[0]?.ownerDocument.defaultView; const running = new Set();
  if (!win || motionOff(list[0].ownerDocument) || typeof win.IntersectionObserver !== 'function' || typeof list[0].animate !== 'function') return { destroy() {} };
  const met = new Set();
  const watch = new win.IntersectionObserver((entries) => {
    let n = 0;
    for (const { target, isIntersecting } of entries) {
      const first = !met.has(target); met.add(target);
      if (!isIntersecting) continue;
      watch.unobserve(target);
      // The first report comes at once for every part: what is in view then has been seen already.
      if (first) continue;
      const a = target.animate([{ opacity: 0, transform: `translateY(${distance}px)` }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(n, 5) * stagger, easing: MOTION.out, fill: 'backwards' });
      n += 1; running.add(a); a.finished.catch(() => {}).then(() => running.delete(a));
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  list.forEach((e) => watch.observe(e));
  return { destroy() { watch.disconnect(); for (const a of running) a.cancel(); running.clear(); } };
}

/** Runs `change`, then lets each child of `container` travel from where it was. New children fade in; the focus is kept. */
export async function moveList(container, change, options) {
  if (container?.nodeType !== 1) fail('container must be a DOM element');
  if (typeof change !== 'function') fail('change must be a function');
  const { duration } = numbers(options, { duration: MOTION.base });
  const doc = container.ownerDocument; const before = new Map([...container.children].map((e) => [e, e.getBoundingClientRect()])); const focus = container.contains(doc.activeElement) ? doc.activeElement : null;
  await change();
  if (focus && focus !== doc.activeElement && container.contains(focus)) focus.focus({ preventScroll: true });
  if (motionOff(doc) || typeof container.animate !== 'function') return;
  const moves = [];
  for (const e of container.children) {
    const old = before.get(e); const now = e.getBoundingClientRect();
    if (!old) moves.push(e.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: MOTION.out }));
    else if (old.left !== now.left || old.top !== now.top) moves.push(e.animate([{ transform: `translate(${old.left - now.left}px, ${old.top - now.top}px)` }, { transform: 'none' }], { duration, easing: MOTION.out }));
  }
  await Promise.all(moves.map((a) => a.finished.catch(() => {})));
}
