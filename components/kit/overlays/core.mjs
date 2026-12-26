/** Overlay kit, shared parts: errors, escaping, ids, placement near an anchor and the floating box in the top layer. */
export class OverlayError extends TypeError {
  constructor(message) { super(message); this.name = 'OverlayError'; }
}
export const fail = (message) => { throw new OverlayError(message); };

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
export const text = (v, path) => (typeof v === 'string' && v.trim() ? v : fail(`${path} must be a text`));
export const element = (v, path = 'target') => (v && typeof v.addEventListener === 'function' && typeof v.replaceChildren === 'function' ? v : fail(`${path} must be a DOM element`));
export const callback = (v, path) => (v === undefined || typeof v === 'function' ? v : fail(`${path} must be a function`));

let serial = 0;
/** An id no other part of this kit has given out on the page. */
export const nextId = (doc = globalThis.document) => { let id; do { serial += 1; id = `ko-${serial}`; } while (doc?.getElementById?.(id)); return id; };

const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

/**
 * Where a box of `size` stands beside `anchor` so that it is inside `view`. Plain numbers in, plain numbers out.
 * The wanted side is kept while the box fits there, then the opposite side is tried, then the roomier of the two is taken
 * and `maxHeight`/`maxWidth` say how much of the box fits. Along the anchor the box is shifted, never cut.
 *
 * @param {{ left: number, top: number, right: number, bottom: number }} anchor
 * @param {{ width: number, height: number }} size
 * @param {{ width: number, height: number }} view
 * @param {{ side?: 'top'|'right'|'bottom'|'left', align?: 'start'|'center'|'end', gap?: number, pad?: number }} [options]
 * @returns {{ left: number, top: number, side: string, maxWidth: number, maxHeight: number, arrow: number, hidden: boolean }}
 *   arrow: distance from the box's start edge to the point that faces the anchor's middle; hidden: the anchor is out of view.
 */
export function placeNear(anchor, size, view, { side = 'bottom', align = 'center', gap = 6, pad = 8 } = {}) {
  if (!Object.hasOwn(OPPOSITE, side)) fail('side must be "top", "right", "bottom" or "left"');
  if (!['start', 'center', 'end'].includes(align)) fail('align must be "start", "center" or "end"');
  const room = { top: anchor.top - gap - pad, bottom: view.height - anchor.bottom - gap - pad, left: anchor.left - gap - pad, right: view.width - anchor.right - gap - pad };
  const upright = side === 'top' || side === 'bottom';
  const need = upright ? size.height : size.width;
  let used = side;
  if (need > room[side] && (need <= room[OPPOSITE[side]] || room[OPPOSITE[side]] > room[side])) used = OPPOSITE[side];
  const wide = Math.max(0, view.width - 2 * pad); const high = Math.max(0, view.height - 2 * pad);
  const maxWidth = upright ? wide : clamp(room[used], 0, wide);
  const maxHeight = upright ? clamp(room[used], 0, high) : high;
  const width = Math.min(size.width, maxWidth); const height = Math.min(size.height, maxHeight);
  const along = (from, to, length, limit) => clamp(align === 'start' ? from : align === 'end' ? to - length : (from + to - length) / 2, pad, Math.max(pad, limit - pad - length));
  const left = upright ? along(anchor.left, anchor.right, width, view.width) : clamp(used === 'left' ? anchor.left - gap - width : anchor.right + gap, pad, Math.max(pad, view.width - pad - width));
  const top = upright ? clamp(used === 'top' ? anchor.top - gap - height : anchor.bottom + gap, pad, Math.max(pad, view.height - pad - height)) : along(anchor.top, anchor.bottom, height, view.height);
  const middle = upright ? (anchor.left + anchor.right) / 2 - left : (anchor.top + anchor.bottom) / 2 - top;
  const length = upright ? width : height;
  return { left, top, side: used, maxWidth, maxHeight, arrow: clamp(middle, Math.min(10, length / 2), Math.max(length - 10, length / 2)), hidden: anchor.bottom <= 0 || anchor.right <= 0 || anchor.top >= view.height || anchor.left >= view.width };
}

/**
 * Shows `box` beside `anchor` in the browser's top layer, so no parent can clip or cover it, and keeps it there while the
 * page scrolls or changes size. Returns a function that hides it.
 */
export function float(box, anchor, options, onHidden) {
  const doc = anchor.ownerDocument; const win = doc.defaultView;
  box.setAttribute('popover', 'manual');
  if (!box.isConnected) {
    // Inside an open modal dialog everything outside it is inert, so the box joins the dialog.
    (anchor.closest('dialog[open]') ?? doc.body).append(box);
  }
  if (!box.matches(':popover-open')) box.showPopover();
  let frame = 0;
  const place = () => {
    frame = 0;
    if (!anchor.isConnected) { onHidden?.(); return; }
    box.style.maxWidth = ''; box.style.maxHeight = '';
    const view = { width: doc.documentElement.clientWidth, height: win.innerHeight };
    const natural = { width: box.offsetWidth, height: box.offsetHeight };
    const p = placeNear(anchor.getBoundingClientRect(), natural, view, options);
    if (p.hidden) { onHidden?.(); return; }
    box.style.left = `${p.left}px`; box.style.top = `${p.top}px`; box.style.maxWidth = `${p.maxWidth}px`; box.style.maxHeight = `${p.maxHeight}px`;
    box.style.setProperty('--ko-arrow', `${p.arrow}px`); box.dataset.side = p.side;
  };
  const later = () => { frame ||= win.requestAnimationFrame(place); };
  place();
  win.addEventListener('scroll', later, { capture: true, passive: true }); win.addEventListener('resize', later);
  const watch = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(later) : null;
  watch?.observe(anchor);
  return () => {
    if (frame) win.cancelAnimationFrame(frame);
    watch?.disconnect();
    win.removeEventListener('scroll', later, { capture: true }); win.removeEventListener('resize', later);
    if (box.isConnected && box.matches(':popover-open')) box.hidePopover();
  };
}
