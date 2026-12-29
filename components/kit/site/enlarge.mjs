/**
 * Pictures of a section with `enlarge` in a dialog: arrow keys, buttons and a swipe go on, Escape and a press beside the picture close it.
 * Without this file the same links open the picture itself.
 */
import { esc } from '../print/blocks.mjs';

export const ENLARGE_LABELS = Object.freeze({ dialog: 'Picture', close: 'Close', before: 'Picture before', after: 'Next picture', count: '{n} of {all}' });

export function enlargePictures(host, { labels = {} } = {}) {
  if (typeof host?.querySelectorAll !== 'function') throw new TypeError('host must be an element'); for (const k of Object.keys(labels)) if (!Object.hasOwn(ENLARGE_LABELS, k)) throw new TypeError(`labels.${k} is not a label; use ${Object.keys(ENLARGE_LABELS).join(', ')}`);
  const l = { ...ENLARGE_LABELS, ...labels }; const doc = host.ownerDocument ?? host; const box = doc.createElement('dialog'); box.className = 'ku-look'; let all = []; let at = 0;
  box.innerHTML = `<figure><img alt=""><figcaption></figcaption></figure><div class="ku-look-bar"><button type="button" data-go="-1" aria-label="${esc(l.before)}">←</button><span aria-live="polite"></span><button type="button" data-go="1" aria-label="${esc(l.after)}">→</button><button type="button" data-go="0">${esc(l.close)}</button></div>`; box.setAttribute('aria-label', l.dialog);
  const [img, caption, count] = ['img', 'figcaption', 'span'].map((s) => box.querySelector(s));
  const show = (i) => {
    at = (i + all.length) % all.length; const from = all[at]; const small = from.querySelector('img'); img.src = from.href; img.alt = small.alt;
    for (const k of ['width', 'height']) img.setAttribute(k, small.getAttribute(k)); caption.innerHTML = from.parentElement.querySelector('figcaption')?.innerHTML ?? ''; caption.hidden = !caption.innerHTML; count.textContent = l.count.replace('{n}', at + 1).replace('{all}', all.length); for (const b of box.querySelectorAll('[data-go="-1"], [data-go="1"]')) b.hidden = all.length < 2;
  };
  const onClick = (event) => {
    const a = event.target.closest?.('a.ku-enlarge'); if (!a || !host.contains(a) || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); all = [...a.closest('.ku-pictures').querySelectorAll('a.ku-enlarge')]; a.closest('.ku').append(box); show(all.indexOf(a)); box.showModal(); box.querySelector('[data-go="0"]').focus();
  };
  const onBox = (event) => { const b = event.target.closest('button'); if (b ? b.dataset.go === '0' : event.target === box) box.close(); else if (b) show(at + Number(b.dataset.go)); };
  const onKey = (event) => { const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (step && all.length > 1) { event.preventDefault(); show(at + step); } };
  // One finger sideways goes on. Two fingers enlarge the picture, and then one finger moves it.
  let from = null;
  const onDown = (event) => { from = event.isPrimary && event.pointerType === 'touch' && all.length > 1 && !(doc.defaultView.visualViewport?.scale > 1.01) ? [event.clientX, event.clientY] : null; };
  const onUp = (event) => { if (!from) return; const [dx, dy] = [event.clientX - from[0], event.clientY - from[1]]; from = null; if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(dy)) show(at + (dx < 0 ? 1 : -1)); };
  const onLost = () => { from = null; };
  // The focus goes back to the picture that was shown last, not to the one that was pressed first.
  const onClose = () => { all[at]?.focus(); img.removeAttribute('src'); };
  host.addEventListener('click', onClick); box.addEventListener('click', onBox); box.addEventListener('keydown', onKey); box.addEventListener('close', onClose);
  box.addEventListener('pointerdown', onDown); box.addEventListener('pointerup', onUp); box.addEventListener('pointercancel', onLost);
  return { destroy() { host.removeEventListener('click', onClick); if (box.open) box.close(); box.remove(); } };
}
