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

  // While the slides are a page to read: the slide the reader has scrolled to, for the moment the telephone is turned. -1 as long as the page stands where opening, an address or a turn has put it.
  let read = -1; let stood = 0; let size = '';
  const measure = () => `${root.clientWidth} ${root.clientHeight} ${win.innerHeight}`;
  const stand = () => { read = -1; stood = slides[at].getBoundingClientRect().top; size = measure(); };
  const onScroll = (event) => {
    const page = event.target === doc; if (mode !== 'read' || !page && !event.target.contains(root)) return;
    const now = measure();
    // The page also moves by itself: when it is turned, and when it grows while it loads.
    if (read < 0 && now !== size) { stand(); return; }
    if (read >= 0 && parseFloat(now) !== parseFloat(size)) return;
    const box = page ? doc.scrollingElement : event.target; const [top, high] = page ? [0, win.innerHeight] : [box.getBoundingClientRect().top, box.clientHeight]; const end = box.scrollTop + high >= box.scrollHeight - 2;
    // At the end of the page a slide that has not reached the top was put there and not scrolled to: the browser follows an address once more when the letters have come.
    if (read < 0) { const y = slides[at].getBoundingClientRect().top; if (Math.abs(y - stood) < 2) return; if (end && y > top - 2 && y < top + high) { stood = y; return; } }
    // The first slide that is still half seen, or fills half of the window; at the end of the page the last one, which may be too low to reach the top.
    const i = end ? -1 : slides.findIndex((s) => { const r = s.getBoundingClientRect(); return r.bottom - Math.max(r.top, top) >= Math.min(r.height, high) / 2; });
    read = i < 0 ? slides.length - 1 : i; size = now;
  };
  const bring = (block) => { slides[at].scrollIntoView(mode === 'read' ? { block, behavior: 'instant' } : { block }); stand(); };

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
    at = next; show();
    if (mode !== 'present') bring('nearest');
    locate();
  };
  const setMode = (next) => {
    mode = next; show();
    if (mode === 'overview') slides[at].focus({ preventScroll: true });
    if (mode !== 'present') bring('nearest');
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
  const onHash = () => { const i = slides.findIndex((s) => `#${s.id}` === win.location.hash); if (i >= 0) { at = i; show(); if (mode !== 'present') bring(mode === 'read' ? 'start' : 'nearest'); } };
  // Another form at the same place: the slide that was read is shown, the slide that was shown stands at the top of the window. A deck that is not in view leaves the page where it is.
  const refit = () => {
    const box = root.getBoundingClientRect(); const here = box.top < win.innerHeight / 2 && box.bottom > win.innerHeight / 2;
    if (mode === 'read' && read >= 0) at = read;
    mode = mode === 'read' ? 'present' : 'read'; show(); locate();
    if (here) (mode === 'read' ? slides[at] : root).scrollIntoView({ block: mode === 'read' ? 'start' : 'nearest', behavior: 'instant' });
    stand();
  };
  // The width of its place decides between slides and reading, unless the caller asked for a mode.
  let sized = 0;
  const watch = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(() => { win.cancelAnimationFrame(sized); sized = win.requestAnimationFrame(() => { if (!held && root.clientWidth < NARROW !== (mode === 'read')) refit(); else if (read < 0) stand(); else size = measure(); }); }) : null; // in the next frame: a change of the layout inside the observer is an error in Safari's console

  const listeners = [[doc, 'keydown', onKey], [root, 'click', onClick], [root, 'pointerdown', onDown], [root, 'pointerup', onUp], [root, 'pointercancel', () => { from = null; }], [root, 'pointermove', wake], [root, 'focusin', wake], [doc, 'scroll', onScroll, true], ...(address ? [[win, 'hashchange', onHash]] : [])];
  for (const [on, name, run, all] of listeners) on.addEventListener(name, run, all); // all: also what scrolls inside the page
  if (address && win.location.hash) onHash();
  show(); stand(); wake(); watch?.observe(root);
  return {
    go, setMode(next) { held = next === 'read'; setMode(next); }, next: doIt.next, previous: doIt.previous,
    get index() { return at; }, get mode() { return mode; },
    /** Takes the slides of another deck, `other` as renderDeck makes it. The place, the mode, open notes and the keys stay. */
    replace(other) {
      const had = root.contains(doc.activeElement);
      Object.assign(root.dataset, { theme: other.dataset.theme, countLabel: other.dataset.countLabel }); root.replaceChildren(...other.childNodes);
      find(); at = Math.min(at, slides.length - 1); show(); keep(had); locate(); if (read < 0) stand(); else read = Math.min(read, slides.length - 1);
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
