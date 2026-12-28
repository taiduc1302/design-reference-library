/**
 * Deck kit, the player. No imports, so that a build script can put this file into a page as it is.
 *
 * startPlayer(root, options) on the markup of renderDeck:
 *   mode: 'present' | 'overview' | 'read' (default: 'present', and 'read' where the deck is narrower than 640 px)
 *   start: number of the first slide, from 0
 *   keys: 'deck' (default: keys count while the focus is in the deck) or 'page' (always, for a page that is only a deck)
 *   address: true keeps the slide in the address (#id) and follows it
 * Keys: right, down, Page Down, Space forward; left, up, Page Up, Shift+Space back; Home, End; O all slides; N notes; F full screen.
 */
export function startPlayer(root, options) {
  const { keys = 'deck', address = false, start = 0 } = options ?? {};
  const oneOf = (name, value, all) => { if (value !== undefined && !all.includes(value)) throw new RangeError(`options.${name} must be ${all.map((v) => JSON.stringify(v)).join(' or ')}`); };
  oneOf('keys', keys, ['deck', 'page']); oneOf('mode', options?.mode, ['present', 'overview', 'read']); oneOf('address', address, [true, false]);
  if (!Number.isInteger(start)) throw new RangeError('options.start must be a whole number');
  const doc = root.ownerDocument; const win = doc.defaultView;
  let slides; let bar; let count;
  const find = () => { slides = [...root.querySelectorAll('.kk-slide')]; bar = root.querySelector('.kk-bar'); count = root.querySelector('.kk-count'); };
  find();
  const NARROW = 640;
  let at = Math.max(0, Math.min(start, slides.length - 1));
  let mode = options?.mode ?? (root.clientWidth < NARROW ? 'read' : 'present');
  let quiet = 0; let held = Boolean(options?.mode);

  // While the slides are a page to read, one rule says which one is shown: the slide in view. It is looked up at every scroll, whoever moved the page: the reader, the browser after a reload, an address. When the telephone is turned, the slide seen before counts.
  let put = at; let pane = doc; let width = root.clientWidth; // the slide put in place last, what scrolls the deck, the width at which slides are looked up
  const view = () => { const page = pane === doc; const box = page ? doc.scrollingElement : pane; const high = page ? win.innerHeight : box.clientHeight; return { top: page ? 0 : box.getBoundingClientRect().top, high, end: box.scrollTop + high >= box.scrollHeight - 2 }; };
  const half = (e, { top, high } = view()) => { const r = e.getBoundingClientRect(); return Math.min(r.bottom, top + high) - Math.max(r.top, top) >= Math.min(r.height, high) / 2; }; // it is half seen, or fills half of the window
  const seen = () => {
    const v = view(); if (!half(root, v)) return at; // something else is read
    // At the end of the page a slide may be too low to reach the top: the one that was put there counts as long as it is seen from its beginning, else the last one.
    if (v.end) { const y = slides[put].getBoundingClientRect().top; return y > v.top - 2 && y < v.top + v.high ? put : slides.length - 1; }
    const i = slides.findIndex((s) => half(s, v)); return i < 0 ? at : i;
  };
  const look = () => { if (mode !== 'read' || root.clientWidth !== width) return; const i = seen(); if (i !== at) { at = i; show(); locate(); } };
  const onScroll = (event) => { if (event.target !== doc && !event.target.contains(root)) return; pane = event.target; look(); };
  const bring = () => { put = at; (mode === 'present' ? root : slides[at]).scrollIntoView(mode === 'overview' ? { block: 'nearest' } : { block: mode === 'read' ? 'start' : 'nearest', behavior: 'instant' }); };

  const show = () => {
    const had = root.contains(doc.activeElement);
    root.dataset.mode = mode;
    slides.forEach((s, i) => { s.toggleAttribute('data-current', i === at); });
    bar.hidden = mode === 'read';
    count.textContent = root.dataset.countLabel.replace('{n}', at + 1).replace('{all}', slides.length);
    bar.querySelector('[data-do=previous]').disabled = at === 0; bar.querySelector('[data-do=next]').disabled = at === slides.length - 1;
    bar.querySelector('[data-do=overview]').setAttribute('aria-pressed', String(mode === 'overview'));
    bar.querySelector('[data-do=notes]').setAttribute('aria-pressed', String(root.hasAttribute('data-notes')));
    bar.querySelector('[data-do=notes]').hidden = !root.querySelector('.kk-notes');
    // Long notes are scrolled with the keys once the focus is in them.
    for (const s of root.querySelectorAll('.kk-slide, .kk-notes')) { if (mode === (s.matches('.kk-slide') ? 'overview' : 'present')) s.tabIndex = 0; else s.removeAttribute('tabindex'); }
    keep(had);
  };
  // Keys count while the focus is in the deck: when what has it goes away (a button at the last slide, a link on the slide before), the deck itself or its marked slide takes it.
  const keep = (had) => { const e = doc.activeElement; if (keys === 'deck' && had && e !== root && (!root.contains(e) || e.disabled || !e.getClientRects().length || (e.matches('.kk-slide') && mode !== 'overview'))) (mode === 'overview' ? slides[at] : root).focus({ preventScroll: true }); };
  if (keys === 'deck') root.tabIndex = -1;
  // Some places (a sandboxed frame) forbid changing the address; the deck works without it.
  const locate = () => { if (address) try { win.history.replaceState(null, '', `#${slides[at].id}`); } catch { /* no address */ } };
  const go = (i) => {
    const next = Math.max(0, Math.min(i, slides.length - 1));
    if (next === at) return;
    const here = half(root); at = next; show();
    if (mode !== 'present' || here && !half(root)) bring(); // Safari follows the address once more, to the slide that is hidden now: to the top of the page
    locate();
  };
  const setMode = (next) => {
    mode = next; show();
    if (mode === 'overview') slides[at].focus({ preventScroll: true });
    if (mode !== 'present') bring();
  };
  let finger = false; // it leaves :hover behind on the button it pressed
  const wake = (event) => { if (event?.pointerType) finger = event.pointerType === 'touch'; root.removeAttribute('data-quiet'); win.clearTimeout(quiet); quiet = win.setTimeout(() => { if (mode === 'present' && !bar.querySelector(':focus-visible') && !(bar.matches(':hover') && !finger)) root.setAttribute('data-quiet', ''); }, 2500); };
  const doIt = {
    previous: () => go(at - 1), next: () => go(at + 1), overview: () => setMode(mode === 'overview' ? 'present' : 'overview'),
    notes: () => { root.toggleAttribute('data-notes'); show(); },
    fullscreen: () => { if (doc.fullscreenElement) doc.exitFullscreen(); else root.requestFullscreen?.().catch(() => {}); },
  };
  const pick = (event) => { const s = event.target.closest?.('.kk-slide'); if (mode !== 'overview' || !s) return false; at = slides.indexOf(s); setMode('present'); locate(); return true; };
  const onKey = (event) => { unseen = false;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || mode === 'read') return;
    if (keys !== 'page' && !root.contains(event.target)) return;
    const el = event.target;
    if (el.closest?.('input, textarea, select, [contenteditable=""], [contenteditable=true], [role=slider], dialog')) return;
    const pressable = el.closest?.('button, a[href], summary, video, audio');
    if (mode === 'overview' && (event.key === 'Enter' || event.key === ' ') && !pressable && pick(event)) { event.preventDefault(); return; }
    if ((event.key === ' ' || event.key === 'Enter') && pressable) return;
    if (el.closest?.('.kk-notes') && !/^(Arrow(Left|Right)|[onf]|Escape)$/i.test(event.key)) return;
    const step = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, ' ': event.shiftKey ? -1 : 1 }[event.key];
    if (step) go(at + step); else if (event.key === 'Home') go(0); else if (event.key === 'End') go(slides.length - 1);
    else if (/^[onf]$/i.test(event.key) && !event.shiftKey) doIt[{ o: 'overview', n: 'notes', f: 'fullscreen' }[event.key.toLowerCase()]]();
    else if (event.key === 'Escape' && mode === 'overview') setMode('present');
    else return;
    if (mode === 'overview') slides[at].focus({ preventScroll: true });
    event.preventDefault(); wake();
  };
  let unseen = false; // the touch that brings the faded bar back presses no button of it. A click that comes without a finger (detail 0, as from a screen reader) counts
  const onClick = (event) => { const lost = unseen && event.detail > 0; unseen = false; if (lost && bar.contains(event.target)) return; const b = event.target.closest('[data-do]'); if (b && bar.contains(b)) doIt[b.dataset.do](); else if (!event.target.closest('a[href], button')) pick(event); };
  let from = null;
  const onDown = (event) => { unseen = event.pointerType === 'touch' && root.hasAttribute('data-quiet'); wake(event); from = event.pointerType === 'mouse' || mode !== 'present' ? null : [event.clientX, event.clientY]; };
  const onUp = (event) => { if (!from) return; const [dx, dy] = [event.clientX - from[0], event.clientY - from[1]]; from = null; if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(dy)) go(at + (dx < 0 ? 1 : -1)); };
  const onHash = () => { const i = slides.findIndex((s) => `#${s.id}` === win.location.hash); if (i >= 0) { at = i; show(); bring(); } };
  // Another width: the slide that was read is shown, the slide that was shown stands at the top of the window. A deck that is not in view leaves the page and the address as they are.
  const refit = () => {
    const next = held ? mode : root.clientWidth < NARROW ? 'read' : mode === 'read' ? 'present' : mode; const turned = root.clientWidth !== width; width = root.clientWidth;
    if (next !== mode) { const here = half(root); mode = next; show(); if (here) { bring(); locate(); } return; }
    if (mode !== 'read') return;
    if (turned) { if (seen() !== at) bring(); } else if (!half(slides[at])) look(); // turned, but still too narrow for slides; or the page has grown while it loads
  };
  // The width of its place decides between slides and reading, unless the caller asked for a mode.
  let sized = 0;
  const watch = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(() => { win.cancelAnimationFrame(sized); sized = win.requestAnimationFrame(refit); }) : null; // in the next frame: a change of the layout inside the observer is an error in Safari's console

  const listeners = [[doc, 'keydown', onKey], [root, 'click', onClick], [root, 'pointerdown', onDown], [root, 'pointerup', onUp], [root, 'pointercancel', () => { from = null; }], [root, 'pointermove', wake], [root, 'focusin', wake], [doc, 'scroll', onScroll, true], ...(address ? [[win, 'hashchange', onHash]] : [])];
  for (const [on, name, run, all] of listeners) on.addEventListener(name, run, all); // all: also what scrolls inside the page
  if (address && win.location.hash) onHash();
  show(); if (win.scrollY) look(); wake(); watch?.observe(root); // the browser may have put the page back already
  return {
    go, setMode(next) { held = next === 'read'; setMode(next); }, next: doIt.next, previous: doIt.previous,
    get index() { return at; }, get mode() { return mode; },
    /** Takes the slides of another deck, `other` as renderDeck makes it. The place, the mode, open notes and the keys stay. */
    replace(other) {
      const had = root.contains(doc.activeElement);
      Object.assign(root.dataset, { theme: other.dataset.theme, countLabel: other.dataset.countLabel }); root.replaceChildren(...other.childNodes);
      find(); at = Math.min(at, slides.length - 1); show(); keep(had); locate(); put = Math.min(put, slides.length - 1);
    },
    destroy() { root.removeAttribute('tabindex'); watch?.disconnect(); win.cancelAnimationFrame(sized); win.clearTimeout(quiet); for (const [on, name, run, all] of listeners) on.removeEventListener(name, run, all); },
  };
}

/** Slides whose content does not fit their canvas: [{ id, by }], `by` in thousandths of the canvas height. For a test or a build script. */
export function findOverflow(root) {
  const before = root.dataset.mode; root.dataset.mode = 'measure';
  const out = [];
  for (const slide of root.querySelectorAll('.kk-slide')) {
    const canvas = slide.querySelector('.kk-canvas'); const inner = slide.querySelector('.kk-in');
    const box = canvas.getBoundingClientRect(); const area = inner.getBoundingClientRect(); let over = Math.max(inner.scrollHeight - inner.clientHeight, inner.scrollWidth - inner.clientWidth);
    for (const e of inner.querySelectorAll('*')) { if (e.closest('svg') && e.tagName !== 'svg') continue; const r = e.getBoundingClientRect(); if (r.width && r.height) over = Math.max(over, r.bottom - area.bottom, r.right - area.right, area.left - r.left, area.top - r.top); }
    if (over > 1.5) out.push({ id: slide.id, by: Math.round((over / box.height) * 1000) });
  }
  root.dataset.mode = before;
  return out;
}
